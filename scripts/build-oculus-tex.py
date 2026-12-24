"""Oculus (1.3): packs the concrete materials (ambientCG and Poly Haven, CC0) for the app (D121, D124, D127).

    python -I scripts/build-oculus-tex.py [name …]

From the git-ignored local-media/ (<Material>_2K-JPG_*.jpg, or 4K) writes to src/assets/oculus/:
  <name>-a.jpg   albedo, sRGB, with its ambient occlusion baked in
  <name>-n.png   RGB, linear: R, G the OpenGL normal's x and y, B roughness (the 2048 ones as JPEG without colour
                 subsampling: a quarter of the size, and at this size its marks are smaller than the pores)
Credits in ASSETS.md.
"""
import argparse
import os

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
# name: material, where it was unpacked, its files' size, size in the app.
MATS = {
    'concrete': ('Concrete028', 'monolith-src', '2K', 1024), 'stone': ('Concrete035', 'monolith-src', '2K', 1024),
    'boards': ('Concrete044A', 'oculus-src', '4K', 2048), 'cast': ('Concrete042A', 'oculus-src', '4K', 2048), 'damp': ('Concrete033', 'oculus-src', '4K', 2048),
    'panels': ('Concrete031', 'oculus-src', '4K', 2048), 'planks': ('Concrete029', 'oculus-src', '4K', 2048), 'plaster': ('Concrete034', 'oculus-src', '4K', 2048),
    'strata': ('concrete_layers_02', 'oculus-src', 'PH', 2048), 'ribs': ('ph_concrete', 'oculus-src', 'PH', 2048),
}
# Poly Haven names its files its own way.
PH = {'Color': 'diff', 'NormalGL': 'nor_gl', 'Roughness': 'rough'}
ap = argparse.ArgumentParser()
ap.add_argument('names', nargs='*', help='only these')
a = ap.parse_args()
out = os.path.join('src', 'assets', 'oculus')
os.makedirs(out, exist_ok=True)
for name in a.names or MATS:
    m, src, res, size = MATS[name]
    d = os.path.join('local-media', src, m)

    def load(kind, mode='RGB'):
        p = os.path.join(d, f"{m.replace('ph_', '')}_{PH.get(kind)}_4k.jpg" if res == 'PH' else f'{m}_{res}-JPG_{kind}.jpg')
        if not os.path.exists(p):
            return None
        im = Image.open(p).convert(mode)
        return im.resize((size, size * im.height // im.width), Image.LANCZOS)
    col = np.asarray(load('Color')).astype(np.float32) / 255
    ao = load('AmbientOcclusion', 'L')
    if ao is not None:
        col = col * (np.asarray(ao).astype(np.float32)[..., None] / 255) ** 0.6
    Image.fromarray((np.clip(col, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, f'{name}-a.jpg'), quality=88, optimize=True)
    nrm = np.asarray(load('NormalGL')).astype(np.uint8)
    rough = np.asarray(load('Roughness', 'L')).astype(np.uint8)
    n = Image.fromarray(np.stack([nrm[..., 0], nrm[..., 1], rough], -1), 'RGB')
    end = '-n.png' if size <= 1024 else '-n.jpg'
    n.save(os.path.join(out, name + end), **({'optimize': True} if size <= 1024 else {'quality': 90, 'subsampling': 0, 'optimize': True}))
    for x in ('-a.jpg', end):
        print(name + x, f'{os.path.getsize(os.path.join(out, name + x)) / 1e6:.2f} MB')
