"""Meadow (1.3): builds each place's assets from its source photo (D119, D120).

    python -I scripts/build-meadow.py <id> <source.jpg> --field "x0,y0,x1,y1,..." [--width 4096] [--quality 85]

--field is the top edge of the meadow (image uv, 0,0 top left), left to right: everything above it (sky, trees, houses)
never moves and never blooms. Writes into src/assets/meadow/:

  <id>.jpg     the photo, at most --width wide.
  <id>-g.jpg   the grass plate: the same photo with its flowers gone. Big flowers are filled from grass nearby at the
               same height in the frame (the same distance away); small ones and the haze of flowers too far off to
               resolve are recoloured to the grass round them, keeping their texture a little darker.
  <id>-f.png   which flower each pixel belongs to (RGB, full size; R, G = id high and low byte, 0 = grass), over each
               flower and the ring round it that the plate changed. Flowers that touch are split at the narrow parts
               (each pixel goes to the nearest peak of its patch's distance map).
  <id>-f.bin   per flower (id - 1), four uint16: centre x and y in texels x 8, radius in texels x 64, a random value.
  <id>-h.png   half size, RGB: R height (flower heads and blade tips high: the warp moves them most), G the field.

The shader blooms and shrinks every flower about its own base over the plate; where a pixel has no flower id, it
blends from the photo to the plate (the unresolved far flowers fade instead). Sources live in local-media/meadow-src
(git-ignored); credits in ASSETS.md.
"""
import argparse
import os
import time

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('id')
ap.add_argument('src')
ap.add_argument('--field', required=True)
ap.add_argument('--width', type=int, default=4096)
ap.add_argument('--quality', type=int, default=85)
ap.add_argument('--preview', default='')
a = ap.parse_args()
t0 = time.time()
rng = np.random.default_rng(7)
out = os.path.join('src', 'assets', 'meadow')
os.makedirs(out, exist_ok=True)
im = ImageOps.exif_transpose(Image.open(a.src)).convert('RGB')
if im.width > a.width:
    im = im.resize((a.width, round(im.height * a.width / im.width)), Image.LANCZOS)
im.save(os.path.join(out, f'{a.id}.jpg'), quality=a.quality, optimize=True, progressive=True)
px = np.asarray(im).astype(np.float32) / 255.0
H, W = px.shape[:2]
r, g, b = px[..., 0], px[..., 1], px[..., 2]
mx, mn = px.max(2), px.min(2)
sat = (mx - mn) / np.maximum(mx, 1e-3)
dd = np.maximum(mx - mn, 1e-5)
hue = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) * 60
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

def sm(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

# The field: below the outline.
pts = np.array(list(map(float, a.field.split(',')))).reshape(-1, 2)
y = (np.arange(H) / H)[:, None]
top = np.interp(np.arange(W) / W, pts[:, 0], pts[:, 1])[None, :]
fieldM = y > top
# Flower-ness, soft: yellow (red close to green, saturated), other colours (away from green), white.
loc = ndimage.uniform_filter(lum, 21)
locS = ndimage.uniform_filter(sat, 21)
rg = r / np.maximum(g, 1e-3)
fy = sm(0.55, 0.7, sat) * sm(0.96, 1.04, rg) * sm(0.42, 0.6, mx) * sm(16, 24, hue) * (1 - sm(66, 74, hue))
hd = np.minimum(np.abs(((hue - 125 + 180) % 360) - 180) - 65, 60)   # degrees outside the green band (60..190)
fc = sm(0, 12, hd) * sm(0.25, 0.42, sat) * sm(0.2, 0.35, mx)
fw = sm(0.4, 0.55, mn) * (1 - sm(0.25, 0.4, sat)) * sm(0.0, 0.05, lum - loc)
f = np.maximum(np.maximum(fy, fc), fw) * fieldM
stand = (lum > loc + 0.04) | (sat > locS + 0.12) | ((fy > 0.8) & (mx > 0.75))
m = (f > 0.5) & stand
m = ndimage.binary_opening(m, iterations=1)
# Small holes (a flower's darker heart) belong to it; big enclosed patches of grass do not.
holes = ndimage.binary_fill_holes(m) & ~m
hl, nh = ndimage.label(holes)
if nh:
    ha = ndimage.sum(np.ones_like(hl), hl, np.arange(1, nh + 1))
    small = np.zeros(nh + 1, bool); small[1:] = ha < 30
    m |= small[hl]
# Dark hearts at a flower's edge (a poppy's black centre) belong to it too.
m |= (lum < 0.16) & ndimage.binary_dilation(m & (fc > 0.5), iterations=3) & fieldM
lab, n = ndimage.label(m)
sz = ndimage.sum(np.ones_like(lab), lab, np.arange(1, n + 1))
keep = np.zeros(n + 1, bool); keep[1:] = sz >= 5
m = keep[lab]
print('mask', round(float(m.mean()), 3), f'{time.time() - t0:.1f}s')
# Split touching flowers.
dist = ndimage.distance_transform_edt(m)
ds = ndimage.gaussian_filter(dist, 1.0)
pk = (ds == ndimage.maximum_filter(ds, size=7)) & (dist >= 1.5) & m
comp, nc = ndimage.label(m)
pl, npk = ndimage.label(pk)
_, (iy, ix) = ndimage.distance_transform_edt(~pk, return_indices=True)
near = pl[iy, ix]
ws = np.where(m & (comp[iy, ix] == comp) & (near > 0), near, 0).astype(np.int64)
rest = m & (ws == 0)
ws[rest] = npk + comp[rest]
ws = np.unique(ws, return_inverse=True)[1].reshape(ws.shape)
nl = int(ws.max())
idx = np.arange(1, nl + 1)
area = ndimage.sum(np.ones_like(ws), ws, idx)
rad = np.sqrt(area / np.pi)
# Flowers too small to shrink (under ~1.3 px) join the soft haze instead.
tiny = np.zeros(nl + 1, bool); tiny[1:] = rad < 1.3
ws[tiny[ws]] = 0
ws = np.unique(ws, return_inverse=True)[1].reshape(ws.shape)
nl = int(ws.max())
idx = np.arange(1, nl + 1)
assert nl < 65535, nl
cy, cx = np.array(ndimage.center_of_mass(np.ones_like(ws), ws, idx)).T
# Radius: to the farthest pixel of the flower (so shrinking about the centre never cuts it off).
yy, xx = np.mgrid[0:H, 0:W]
dc = np.zeros((H, W)); sel = ws > 0
dc[sel] = np.hypot(yy[sel] - cy[ws[sel] - 1], xx[sel] - cx[ws[sel] - 1])
rad = np.asarray(ndimage.maximum(dc, ws, idx)) + 0.75
rmap = np.zeros(nl + 1); rmap[1:] = rad
print('flowers', nl, 'median r', round(float(np.median(rad)), 2), f'{time.time() - t0:.1f}s')
# Each flower also owns the ring round it that the plate will change (its halo), as long as no other flower does.
own = ws.copy()
for _ in range(2):
    gd = ndimage.grey_dilation(own, size=3)
    own = np.where(own == 0, gd, own)
own[~fieldM] = 0
# The plate.
blobFill = own > 0
grass = ~ndimage.binary_dilation(m, iterations=2) & fieldM & (f < 0.3)
wgt = grass.astype(np.float32) * (1 - f) ** 2

def nconv(x, s):
    return ndimage.gaussian_filter(x * wgt, s) / np.maximum(ndimage.gaussian_filter(wgt, s), 1e-4)

chroma = px / np.maximum(lum, 1e-3)[..., None]
gl = nconv(lum, 6)
gch = np.stack([nconv(chroma[..., c], 6) for c in range(3)], -1)
for s2 in (20, 60):  # wider where no grass is close
    farM = ndimage.gaussian_filter(wgt, 6) < 0.02
    if farM.any():
        gl[farM] = nconv(lum, s2)[farM]
        gch[farM] = np.stack([nconv(chroma[..., c], s2) for c in range(3)], -1)[farM]
# Fine grass detail for the recoloured parts, borrowed from real grass at the same depth (a sideways shift).
hp = lum - ndimage.gaussian_filter(lum, 2.5)
detail = np.zeros_like(lum)
need = (ndimage.binary_dilation(m, iterations=2) | (f > 0.25)) & fieldM
dl = need.copy()
sc = W / 4096
for k in range(90):
    if not dl.any():
        break
    dx = int(rng.choice([-1, 1]) * rng.uniform(15, 500) * sc); dy = int(rng.integers(-3, 4))
    ok = dl & np.roll(grass, (dy, dx), (0, 1))
    detail[ok] = np.roll(hp, (dy, dx), (0, 1))[ok]
    dl &= ~ok
# Pull the colour halfway to the photo's surest grass (green, not flower-lit), so bare ground reads as grass.
sure = fieldM & (f < 0.05) & (hue > 75) & (hue < 150) & (sat > 0.25) & (mx > 0.2)
gref = np.median(chroma[sure], axis=0) if sure.sum() > 1000 else gch.reshape(-1, 3).mean(0)
gch = 0.5 * gch + 0.5 * gref
recol = gch * np.clip(1.08 * gl + 1.1 * detail, 0, 1)[..., None]
plate = px.copy()
soft = np.clip((f - 0.25) * 1.6, 0, 1)[..., None] * fieldM[..., None]
plate = np.where(blobFill[..., None], plate, plate * (1 - soft) + recol * soft)
# Every flower is filled from real grass nearby, mostly sideways (the same distance away), in whole shifted patches
# (each offset fills everything it can at once, so the grass keeps its texture); what is left is recoloured.
todo = blobFill.copy()
mr = float(np.clip(np.median(rad), 2, 30))
for k in range(64):
    if not todo.any():
        break
    ang = (rng.uniform(-0.45, 0.45) + (np.pi if k % 2 else 0)) if k < 40 else rng.uniform(0, 2 * np.pi)
    s3 = (2.0 + 0.25 * k) * mr * rng.uniform(0.8, 1.3)
    dx, dy = int(round(np.cos(ang) * s3)), int(round(np.sin(ang) * s3 * 0.4))
    ok = todo & np.roll(grass, (dy, dx), (0, 1))
    plate[ok] = np.roll(px, (dy, dx), (0, 1))[ok]
    todo &= ~ok
plate[todo] = recol[todo]
print('plate', f'{time.time() - t0:.1f}s', 'unfilled', round(float(todo.mean()), 5))
Image.fromarray((np.clip(plate, 0, 1) * 255 + 0.5).astype(np.uint8)).save(
    os.path.join(out, f'{a.id}-g.jpg'), quality=a.quality, optimize=True, progressive=True)
idm = np.stack([own >> 8, own & 255, np.zeros_like(own)], -1).astype(np.uint8)
Image.fromarray(idm, 'RGB').save(os.path.join(out, f'{a.id}-f.png'), optimize=True)
tab = np.stack([np.round(cx * 8), np.round(cy * 8), np.round(np.minimum(rad, 1000) * 64), rng.integers(0, 65536, nl)], -1)
tab.astype('<u2').tofile(os.path.join(out, f'{a.id}-f.bin'))
# Height and field (half size).
hw = W // 2
small = np.asarray(im.resize((hw, round(H * hw / W)), Image.LANCZOS)).astype(np.float32) / 255.0
sl = 0.2126 * small[..., 0] + 0.7152 * small[..., 1] + 0.0722 * small[..., 2]
smx, smn = small.max(2), small.min(2)
ssat = (smx - smn) / np.maximum(smx, 1e-3)
hp = sl - ndimage.gaussian_filter(sl, 4.0)
hp = hp / (np.percentile(np.abs(hp), 98) + 1e-4)
petal = np.clip((smx - 0.45) * 2.5, 0, 1) * np.clip(np.maximum(ssat - 0.35, 0) * 2.5 + np.clip((smn - 0.6) * 3, 0, 1), 0, 1)
h = ndimage.gaussian_filter(np.clip(0.5 + 0.45 * hp + 0.5 * petal, 0, 1), 0.7)
fs = np.asarray(Image.fromarray(fieldM.astype(np.uint8) * 255).resize((hw, h.shape[0]), Image.BILINEAR)).astype(np.float32) / 255
fs = ndimage.gaussian_filter(fs, 2.0)
Image.fromarray(np.stack([h * 255, fs * 255, np.zeros_like(h)], -1).clip(0, 255).astype(np.uint8), 'RGB').save(
    os.path.join(out, f'{a.id}-h.png'), optimize=True)
for x in ('.jpg', '-g.jpg', '-f.png', '-f.bin', '-h.png'):
    print(f'{a.id}{x}', f'{os.path.getsize(os.path.join(out, a.id + x)) / 1e6:.2f} MB')
print('size', W, H, f'{time.time() - t0:.1f}s')
if a.preview:  # flowers over a dimmed photo, and the plate
    pal = rng.random((nl + 1, 3)); pal[0] = 0
    ov = np.where((own > 0)[..., None], pal[own] * 0.6 + px * 0.4, px * 0.35)
    Image.fromarray((ov * 255).astype(np.uint8)).save(a.preview + '-blobs.jpg', quality=88)
    Image.fromarray((np.clip(plate, 0, 1) * 255).astype(np.uint8)).save(a.preview + '-plate.jpg', quality=88)
    im.save(a.preview + '-src.jpg', quality=88)
