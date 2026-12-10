"""Stick-figure sheets of Echo clips at chosen times (front view, facing the camera), for review pages.

  python scripts/echo/stick-sheet.py <out.png> <spec.json>

spec: {"title": str, "rows": [{"label": str, "file": moves.bin, "clip": name, "times": [s, ...], "note": str}], "cols": n}
"""
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

_cache = {}


def load(path):
    if path in _cache:
        return _cache[path]
    buf = Path(path).read_bytes()
    o = 4
    ver, n, nj, nb = struct.unpack_from('<IIII', buf, o)
    o += 16
    bones = [struct.unpack_from('<BB', buf, o + 2 * i) for i in range(nb)]
    o += 2 * nb
    clips = {}
    for _ in range(n):
        L = buf[o]
        o += 1
        name = buf[o:o + L].decode()
        o += L
        fps, F, per, first = struct.unpack_from('<fIff', buf, o)
        o += 16
        J = np.frombuffer(buf, dtype='<i2', count=F * nj * 3, offset=o).reshape(F, nj, 3) / 1000.0
        o += F * nj * 6
        clips[name] = (fps, J)
    _cache[path] = (bones, clips)
    return _cache[path]


def figure(draw, J, bones, cx, base, scale, colour):
    hx, hz = J[17, 0] - J[22, 0], J[17, 2] - J[22, 2]
    a = math.atan2(hz, -hx)
    ca, sa = math.cos(-a), math.sin(-a)
    r = J[0]

    def pt(j):
        x, z = J[j, 0] - r[0], J[j, 2] - r[2]
        return (cx + (x * ca + z * sa) * scale, base - J[j, 1] * scale)
    for i, k in bones:
        draw.line([pt(i), pt(k)], fill=colour, width=3)
    hx2, hy2 = pt(6)
    draw.ellipse([hx2 - 7, hy2 - 7, hx2 + 7, hy2 + 7], fill=colour)


def main():
    out, spec = sys.argv[1], json.loads(Path(sys.argv[2]).read_text())
    cols = spec.get('cols', 8)
    FW, FH, LW = 120, 200, 330
    rows = spec['rows']
    W, H = LW + cols * FW + 20, 60 + len(rows) * (FH + 16)
    im = Image.new('RGB', (W, H), (12, 12, 16))
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 15)
    big = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 20)
    d.text((16, 16), spec.get('title', ''), fill=(240, 240, 240), font=big)
    for ri, row in enumerate(rows):
        y0 = 60 + ri * (FH + 16)
        bones, clips = load(row['file'])
        fps, J = clips[row['clip']]
        d.text((16, y0 + 10), row['label'], fill=(240, 240, 240), font=font)
        for li, line in enumerate(row.get('note', '').split('\n')):
            d.text((16, y0 + 34 + li * 20), line, fill=(170, 170, 180), font=font)
        col = tuple(row.get('colour', (235, 200, 160)))
        for ci, t in enumerate(row['times'][:cols]):
            f = min(len(J) - 1, max(0, int(round(t * fps))))
            cx = LW + ci * FW + FW / 2
            d.line([(cx - FW / 2 + 6, y0 + FH - 8), (cx + FW / 2 - 6, y0 + FH - 8)], fill=(60, 60, 70), width=1)
            figure(d, J[f], bones, cx, y0 + FH - 8, 100, col)
            d.text((cx - 18, y0 + FH - 4), f'{t:.1f}s', fill=(120, 120, 130), font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 11))
    im.save(out)
    print(out, im.size)


if __name__ == '__main__':
    main()
