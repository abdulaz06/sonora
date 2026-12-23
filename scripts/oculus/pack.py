"""Oculus (1.3): packs the baked light maps for the app.

    python -I scripts/oculus/pack.py [room …] [--in verify/oculus-build/raw] [--out src/assets/oculus]

<room>-a.png / -b.png (three lights each, 8 bits, fourth root) become lossless WebP; the empty texels between charts are
filled from their neighbours (smaller files, and nothing dark to bleed in at an edge). The rooms' .bin notes (which face
has which chart) go into one charts.json, so the style has them without another request.
"""
import argparse
import base64
import json
import os

import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--in', dest='src', default='verify/oculus-build/raw')
ap.add_argument('--out', default='src/assets/oculus')
ap.add_argument('rooms', nargs='*', help='only these (the others keep their maps)')
a = ap.parse_args()
ROOMS = ['oculus', 'cross', 'baths', 'atrium', 'portals', 'stair']
notes = os.path.join(a.out, 'charts.json')
charts, total = (json.load(open(notes)) if os.path.exists(notes) else {}), 0
for r in a.rooms or ROOMS:
    b = open(os.path.join(a.src, f'{r}.bin'), 'rb').read()
    charts[r] = base64.b64encode(b).decode()
    used = int.from_bytes(b[10:12], 'little')
    size = int.from_bytes(b[8:10], 'little')
    n = int.from_bytes(b[4:8], 'little')
    own = np.zeros((used, size), bool)
    for i in range(n):
        f = np.frombuffer(b, '<u2', 9, 40 + i * 18)
        if f[0]:
            own[f[2]:f[2] + f[4], f[1]:f[1] + f[3]] = True
    for k in 'ab':
        im = np.asarray(Image.open(os.path.join(a.src, f'{r}-{k}.png')).convert('RGB')).copy()
        # Two rings of neighbours, then the row's last value carried along (cheap to store).
        ok = own.copy()
        for _ in range(2):
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                src, so = np.roll(im, (dy, dx), (0, 1)), np.roll(ok, (dy, dx), (0, 1))
                m = so & ~ok
                im[m] = src[m]
                ok |= m
        for y in range(used):
            row = ok[y]
            if row.any():
                last = np.maximum.accumulate(np.where(row, np.arange(size), 0))
                im[y] = im[y][last]
        p = os.path.join(a.out, f'{r}-{k}.webp')
        Image.fromarray(im).save(p, lossless=True, quality=100, method=6)
        total += os.path.getsize(p)
        print(os.path.basename(p), im.shape, f'{os.path.getsize(p) / 1e6:.2f} MB')
json.dump(charts, open(os.path.join(a.out, 'charts.json'), 'w', newline='\n'), indent=1)
print(f'total {total / 1e6:.2f} MB')
