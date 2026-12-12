"""Monolith (1.3): packs the concrete materials (ambientCG, CC0) for the app (D120).

    python -I scripts/build-monolith-tex.py [--size 1024]

From local-media/monolith-src/<Material>/<Material>_2K-JPG_*.jpg (git-ignored) writes src/assets/monolith/<name>-a.jpg
(albedo, sRGB, with its ambient occlusion baked in) and <name>-n.png (RGB, linear: R, G the OpenGL normal's x and y,
B roughness). Credits in ASSETS.md.
"""
import argparse
import os

import numpy as np
from PIL import Image

MATS = {'panels': 'Concrete028', 'weathered': 'Concrete035', 'ribbed': 'Concrete013'}
ap = argparse.ArgumentParser()
ap.add_argument('--size', type=int, default=1024)
a = ap.parse_args()
out = os.path.join('src', 'assets', 'monolith')
os.makedirs(out, exist_ok=True)
for name, m in MATS.items():
    d = os.path.join('local-media', 'monolith-src', m)
    def load(kind, mode='RGB'):
        p = os.path.join(d, f'{m}_2K-JPG_{kind}.jpg')
        if not os.path.exists(p):
            return None
        return Image.open(p).convert(mode).resize((a.size, a.size), Image.LANCZOS)
    col = np.asarray(load('Color')).astype(np.float32) / 255
    ao = load('AmbientOcclusion', 'L')
    if ao is not None:
        col = col * (np.asarray(ao).astype(np.float32)[..., None] / 255) ** 0.6
    Image.fromarray((np.clip(col, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, f'{name}-a.jpg'), quality=88, optimize=True)
    nrm = np.asarray(load('NormalGL')).astype(np.uint8)
    rough = np.asarray(load('Roughness', 'L')).astype(np.uint8)
    Image.fromarray(np.stack([nrm[..., 0], nrm[..., 1], rough], -1), 'RGB').save(os.path.join(out, f'{name}-n.png'), optimize=True)
    for x in ('-a.jpg', '-n.png'):
        print(name + x, f'{os.path.getsize(os.path.join(out, name + x)) / 1e6:.2f} MB')
