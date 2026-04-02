#!/usr/bin/env python3
"""Generate extension icons by compositing a happy face onto the Chromium logo."""

import struct
import zlib
import os

SRC = os.path.join(os.path.dirname(__file__), 'chromium-source-icon.png')
OUT_DIR = os.path.join(os.path.dirname(__file__), 'icons')


# ── PNG decode ────────────────────────────────────────────────────────────────

def read_png_rgba(path):
    with open(path, 'rb') as f:
        data = f.read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', "Not a PNG"

    idat = b''
    i = 8
    width = height = None
    while i < len(data):
        length = struct.unpack('>I', data[i:i+4])[0]
        ctype  = data[i+4:i+8]
        chunk  = data[i+8:i+8+length]
        if ctype == b'IHDR':
            width, height = struct.unpack('>II', chunk[:8])
            assert chunk[8] == 8  # bit depth
            assert chunk[9] == 6  # RGBA
        elif ctype == b'IDAT':
            idat += chunk
        i += 12 + length

    raw = zlib.decompress(idat)
    stride = 1 + width * 4
    pixels = []
    for y in range(height):
        filt = raw[y * stride]
        row  = bytearray(raw[y * stride + 1 : y * stride + 1 + width * 4])
        prev = pixels[-1] if pixels else bytearray(width * 4)
        # Apply PNG filter
        if filt == 1:   # Sub
            for x in range(4, len(row)):
                row[x] = (row[x] + row[x-4]) & 0xff
        elif filt == 2: # Up
            for x in range(len(row)):
                row[x] = (row[x] + prev[x]) & 0xff
        elif filt == 3: # Average
            for x in range(len(row)):
                a = row[x-4] if x >= 4 else 0
                b = prev[x]
                row[x] = (row[x] + (a + b) // 2) & 0xff
        elif filt == 4: # Paeth
            for x in range(len(row)):
                a = row[x-4] if x >= 4 else 0
                b = prev[x]
                c = prev[x-4] if x >= 4 else 0
                pa, pb, pc = abs(b-c), abs(a-c), abs(a+b-2*c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                row[x] = (row[x] + pr) & 0xff
        pixels.append(bytes(row))

    # Return flat RGBA bytearray
    return width, height, bytearray(b''.join(pixels))


# ── PNG encode ────────────────────────────────────────────────────────────────

def write_png(path, width, height, pixels):
    def png_chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    raw = b''
    for y in range(height):
        row = bytes(pixels[y * width * 4 : (y+1) * width * 4])
        raw += b'\x00' + row  # filter None

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(raw, 9)

    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(png_chunk(b'IHDR', ihdr))
        f.write(png_chunk(b'IDAT', idat))
        f.write(png_chunk(b'IEND', b''))


# ── Image ops ─────────────────────────────────────────────────────────────────

def bilinear_resize(src_w, src_h, src_px, dst_w, dst_h):
    dst = bytearray(dst_w * dst_h * 4)
    for dy in range(dst_h):
        for dx in range(dst_w):
            sx = (dx + 0.5) * src_w / dst_w - 0.5
            sy = (dy + 0.5) * src_h / dst_h - 0.5
            x0, y0 = int(sx), int(sy)
            x1, y1 = min(x0+1, src_w-1), min(y0+1, src_h-1)
            x0, y0 = max(x0, 0), max(y0, 0)
            fx, fy = sx - int(sx), sy - int(sy)
            fx, fy = max(0.0, min(1.0, fx)), max(0.0, min(1.0, fy))
            di = (dy * dst_w + dx) * 4
            for c in range(4):
                tl = src_px[(y0 * src_w + x0) * 4 + c]
                tr = src_px[(y0 * src_w + x1) * 4 + c]
                bl = src_px[(y1 * src_w + x0) * 4 + c]
                br = src_px[(y1 * src_w + x1) * 4 + c]
                dst[di + c] = round(tl*(1-fx)*(1-fy) + tr*fx*(1-fy) +
                                    bl*(1-fx)*fy     + br*fx*fy)
    return dst


def blend(pixels, width, x, y, r, g, b, a):
    """Alpha-blend RGBA (r,g,b,a) at pixel (x,y)."""
    if x < 0 or x >= width: return
    h = len(pixels) // (width * 4)
    if y < 0 or y >= h: return
    i = (y * width + x) * 4
    sa = a / 255
    da = pixels[i+3] / 255
    oa = sa + da * (1 - sa)
    if oa == 0: return
    pixels[i+0] = round((r * sa + pixels[i+0] * da * (1-sa)) / oa)
    pixels[i+1] = round((g * sa + pixels[i+1] * da * (1-sa)) / oa)
    pixels[i+2] = round((b * sa + pixels[i+2] * da * (1-sa)) / oa)
    pixels[i+3] = round(oa * 255)


def fill_circle(pixels, width, cx, cy, radius, r, g, b, a=255):
    for py in range(round(cy - radius - 1), round(cy + radius + 2)):
        for px in range(round(cx - radius - 1), round(cx + radius + 2)):
            d = ((px - cx)**2 + (py - cy)**2) ** 0.5
            alpha = max(0.0, min(1.0, radius + 0.5 - d))
            if alpha > 0:
                blend(pixels, width, px, py, r, g, b, round(a * alpha))


def draw_arc(pixels, width, cx, cy, radius, start_rad, end_rad, thickness, r, g, b, a=255):
    import math
    steps = max(32, round(radius * abs(end_rad - start_rad) * 3))
    for i in range(steps + 1):
        t = i / steps
        angle = start_rad + (end_rad - start_rad) * t
        px = cx + radius * math.cos(angle)
        py = cy + radius * math.sin(angle)
        fill_circle(pixels, width, px, py, thickness / 2, r, g, b, a)


# ── Draw happy face overlay ───────────────────────────────────────────────────

def draw_face(pixels, size):
    import math

    cx = cy = size / 2
    face_r = size * 0.33   # face lives in the inner blue circle

    # White eye whites
    eye_ox = face_r * 0.35
    eye_oy = face_r * 0.30
    eye_r  = face_r * 0.16
    fill_circle(pixels, size, cx - eye_ox, cy - eye_oy, eye_r, 255, 255, 255)
    fill_circle(pixels, size, cx + eye_ox, cy - eye_oy, eye_r, 255, 255, 255)

    # Dark pupils
    fill_circle(pixels, size, cx - eye_ox, cy - eye_oy, eye_r * 0.52, 30, 30, 60)
    fill_circle(pixels, size, cx + eye_ox, cy - eye_oy, eye_r * 0.52, 30, 30, 60)

    # Smile
    thick = max(1.5, size * 0.038)
    draw_arc(pixels, size,
             cx, cy + face_r * 0.1,
             face_r * 0.48,
             math.pi * 0.18, math.pi * 0.82,
             thick, 255, 255, 255)

    # Rosy cheeks (only at ≥48px)
    if size >= 48:
        fill_circle(pixels, size, cx - face_r * 0.62, cy + face_r * 0.15,
                    face_r * 0.16, 255, 130, 130, 160)
        fill_circle(pixels, size, cx + face_r * 0.62, cy + face_r * 0.15,
                    face_r * 0.16, 255, 130, 130, 160)


# ── Main ──────────────────────────────────────────────────────────────────────

os.makedirs(OUT_DIR, exist_ok=True)

src_w, src_h, src_px = read_png_rgba(SRC)

for size in [16, 48, 128]:
    scaled = bilinear_resize(src_w, src_h, src_px, size, size)
    draw_face(scaled, size)
    out = os.path.join(OUT_DIR, f'icon{size}.png')
    write_png(out, size, size, scaled)
    print(f'Generated icons/icon{size}.png')
