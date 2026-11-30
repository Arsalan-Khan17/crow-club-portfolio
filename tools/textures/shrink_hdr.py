"""Downscale a Radiance .hdr environment map (box filter in linear light).

python tools/textures/shrink_hdr.py in.hdr out.hdr 256
Reads flat or new-style RLE scanlines; writes flat RGBE (small at 256 x 128).
"""
import sys
import numpy as np


def read_hdr(path):
    data = open(path, "rb").read()
    header_end = data.index(b"\n\n") + 2
    size_end = data.index(b"\n", header_end)
    parts = data[header_end:size_end].split()
    height, width = int(parts[1]), int(parts[3])
    pos, rows = size_end + 1, []
    for _ in range(height):
        if data[pos] == 2 and data[pos + 1] == 2 and (data[pos + 2] << 8 | data[pos + 3]) == width:
            pos += 4
            row = np.zeros((4, width), np.uint8)
            for c in range(4):
                x = 0
                while x < width:
                    count = data[pos]; pos += 1
                    if count > 128:
                        count -= 128
                        row[c, x:x + count] = data[pos]; pos += 1
                    else:
                        row[c, x:x + count] = np.frombuffer(data, np.uint8, count, pos); pos += count
                    x += count
            rows.append(row.T)
        else:
            rows.append(np.frombuffer(data, np.uint8, width * 4, pos).reshape(width, 4)); pos += width * 4
    rgbe = np.stack(rows).astype(np.float32)
    scale = np.where(rgbe[..., 3:] > 0, np.ldexp(1.0, (rgbe[..., 3:] - 136).astype(np.int32)), 0)
    return rgbe[..., :3] * scale


def write_hdr(path, rgb):
    height, width = rgb.shape[:2]
    peak = rgb.max(axis=2)
    mantissa, exponent = np.frexp(peak)
    scale = np.where(peak > 1e-32, mantissa * 256.0 / np.maximum(peak, 1e-32), 0)
    rgbe = np.zeros((height, width, 4), np.uint8)
    rgbe[..., :3] = np.clip(rgb * scale[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(peak > 1e-32, exponent + 128, 0).astype(np.uint8)
    with open(path, "wb") as f:
        f.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n")
        f.write(f"-Y {height} +X {width}\n".encode())
        f.write(rgbe.tobytes())


src, dst, width = sys.argv[1], sys.argv[2], int(sys.argv[3])
image = read_hdr(src)
h, w = image.shape[:2]
k = w // width
small = image[: h // k * k, : w // k * k].reshape(h // k, k, w // k, k, 3).mean(axis=(1, 3))
write_hdr(dst, small)
print(f"{src}: {w}x{h} -> {small.shape[1]}x{small.shape[0]}, mean {image.mean():.4f} -> {small.mean():.4f}")
