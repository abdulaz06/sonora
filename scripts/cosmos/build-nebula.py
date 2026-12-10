"""Cosmos Nebula (1.3, D116): split a real Webb / Hubble image into layers the style flies through.

  python scripts/cosmos/build-nebula.py <scene> <source.jpg> [--width 6144] [--spikes 90,30,150] [--warm 1.0] [--halos]

Writes to src/assets/cosmos/:
  neb-<scene>-a.jpg, -b.jpg   the gas with the stars taken out (left and right halves, each under ~5 MB)
  neb-<scene>-depth.png       a smooth depth map (0 = near, 255 = far), 512 wide
  neb-<scene>-stars.bin       the stars: float32 x, y (0..1, y down), flux, r, g, b; brightest first
and a preview sheet to verify/cosmos/.

Stars: a top-hat (the image minus a grey opening) finds everything smaller than a star's size; each blob's flux,
centre and colour are measured, then it's masked (bigger for bright stars, with their diffraction spikes along the
telescope's spike angles) and filled by push-pull (a pyramid of weighted averages), with a little grain matched to
the surroundings. Depth: dense warm dust is near, diffuse blue gas and the cavity far, smoothed at a large scale;
the style adds fine relief from the gas's own brightness on the GPU.
"""
import argparse, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None
ap = argparse.ArgumentParser()
ap.add_argument('scene'); ap.add_argument('src')
ap.add_argument('--width', type=int, default=8192)
ap.add_argument('--spikes', default='90,30,150', help='diffraction spike angles (deg, from +x, counter-clockwise)')
ap.add_argument('--warm', type=float, default=1.0, help='how much warmth (dust) means near')
ap.add_argument('--stars', type=int, default=5000)
ap.add_argument('--out', default='src/assets/cosmos')
ap.add_argument('--halos', action='store_true', help='mask the brightest stars out to their halos (Hubble images)')
a = ap.parse_args()

im = Image.open(a.src).convert('RGB')
W = a.width
H = round(im.height * W / im.width)
im = im.resize((W, H), Image.LANCZOS)
rgb = np.asarray(im, dtype=np.float32) / 255.0
L = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
print(f'{a.scene}: {W}x{H}', file=sys.stderr)

# ── Stars ──
op = ndi.grey_opening(L, size=(11, 11))
top = L - op
thr = max(0.06, float(np.percentile(top, 99.0)))
core = top > thr
lab, n = ndi.label(core)
idx = np.arange(1, n + 1)
flux = ndi.sum(top, lab, idx)
cy, cx = np.array(ndi.center_of_mass(top, lab, idx)).T
area = ndi.sum(np.ones_like(top), lab, idx)
cols = np.stack([ndi.mean(rgb[..., c], lab, idx) for c in range(3)], 1)
# Real stars are compact and round-ish: drop long filaments the top-hat also catches.
keep = (area < 400) & (flux > 0.15)
# Big bright stars: saturated cores wider than the opening (the top-hat misses their middles).
sm = ndi.gaussian_filter(L, 1.0)
disk = np.hypot(*np.mgrid[-3:4, -3:4]) <= 3.2
blab, bn = ndi.label(ndi.binary_opening(sm > 0.82, structure=disk))  # opening: spikes off, the core stays
bidx = np.arange(1, bn + 1)
barea = ndi.sum(np.ones_like(L), blab, bidx)
bcy, bcx = np.array(ndi.center_of_mass(sm, blab, bidx)).T if bn else (np.zeros(0), np.zeros(0))
# Round and compact (not a bright ridge of gas): fills its bounding box, not too long.
sl = ndi.find_objects(blab)
fill = np.array([barea[i] / max(1, (o[0].stop - o[0].start) * (o[1].stop - o[1].start)) for i, o in enumerate(sl)]) if bn else np.zeros(0)
asp = np.array([max(o[0].stop - o[0].start, o[1].stop - o[1].start) / max(1, min(o[0].stop - o[0].start, o[1].stop - o[1].start)) for o in sl]) if bn else np.zeros(0)
bsel = (barea >= 12) & (barea < 40000) & (fill > 0.3) & (asp < 2.2)
bflux = barea[bsel] * 1.5
bcols = np.stack([ndi.mean(rgb[..., c], blab, bidx) for c in range(3)], 1)[bsel] if bn else np.zeros((0, 3))
ax, ay, af, ac, aa = cx[keep], cy[keep], flux[keep], cols[keep], area[keep]
# A big star's own top-hat blobs (its spikes, its ring) merge into it.
if bsel.any():
    from scipy.spatial import cKDTree
    t = cKDTree(np.stack([bcx[bsel], bcy[bsel]], 1))
    dd, ii = t.query(np.stack([ax, ay], 1))
    lone = dd > 2.2 * np.sqrt(barea[bsel][ii] / np.pi) + 3
    ax, ay, af, ac, aa = ax[lone], ay[lone], af[lone], ac[lone], aa[lone]
sx = np.concatenate([bcx[bsel], ax]); sy = np.concatenate([bcy[bsel], ay])
sf = np.concatenate([bflux, af]); sc = np.concatenate([bcols, ac]); sa = np.concatenate([barea[bsel], aa])
order = np.argsort(-sf)
sx, sy, sf, sc, sa = sx[order], sy[order], sf[order], sc[order], sa[order]
print(f'  big stars: {int(bsel.sum())}', file=sys.stderr)
print(f'  stars: {n} blobs, {keep.sum()} kept', file=sys.stderr)

# Mask: each star's disc (radius from flux) and the spikes of the bright ones.
mask = ndi.binary_dilation(core, iterations=2)
yy, xx = np.mgrid[0:H, 0:W]
angles = [np.deg2rad(float(s)) for s in a.spikes.split(',') if s]
fmax = sf[0] if len(sf) else 1

def halo_radius(i):
    """How far a bright star's halo (and its ghost rings) reaches: the outermost ring, out to 5% of the frame for the 12 brightest (3% for the rest), that is
    brighter than a background ring by 0.02 and roughly as bright all the way round (a halo is round; the glow round a
    pillar tip is one-sided, so it never counts). Per ring: the 8 sectors' means; 25th percentile over the background,
    and the dimmest sector at least 28% of the brightest."""
    Rm = int((0.06 if i < 12 else 0.035) * W)
    x0, y0 = sx[i], sy[i]
    ys, xs = slice(max(0, int(y0) - Rm - 4), min(H, int(y0) + Rm + 4)), slice(max(0, int(x0) - Rm - 4), min(W, int(x0) + Rm + 4))
    dx, dy = xx[ys, xs] - x0, yy[ys, xs] - y0
    d = np.hypot(dx, dy); sec = ((np.arctan2(dy, dx) + np.pi) / (2 * np.pi) * 8).astype(int) % 8
    patch = L[ys, xs]
    def ring(r0, r1):
        m = (d >= r0) & (d < r1)
        return np.array([patch[m & (sec == k)].mean() for k in range(8) if (m & (sec == k)).sum() > 3])
    bgv = ring(Rm * 0.85, Rm)
    if len(bgv) < 6: return 0.0
    bg = np.percentile(bgv, 25)
    step = max(2, W // 1500)
    last = 0.0
    for rr in range(4, int(Rm * 0.85), step):
        v = ring(rr, rr + step)
        if len(v) < 6: continue
        e = v - bg
        if np.percentile(e, 25) >= 0.02 and e.min() > 0.28 * e.max(): last = rr + step
    return last

for i in range(len(sf)):
    # Disc: well past the core (halo included); spikes for the bright ones.
    r = min(2.0 + 3.2 * np.sqrt(sa[i] / np.pi) + 18 * np.sqrt(sf[i] / fmax) * (W / 6144), 0.008 * W)
    # --halos (Hubble: its bright stars wear wide halos and ghost rings; Webb's don't, and there bright even gas would
    # pass for halo): the brightest stars are masked as far as their halo reaches.
    if a.halos and i < 80: r = max(r, 1.15 * halo_radius(i))
    if r < 4.5 and i > 1500: continue
    x0, y0 = int(sx[i]), int(sy[i])
    R = int(r * (14 if i < 25 else 7))
    ys, xs = slice(max(0, y0 - R), min(H, y0 + R)), slice(max(0, x0 - R), min(W, x0 + R))
    dx, dy = xx[ys, xs] - sx[i], yy[ys, xs] - sy[i]
    m = dx * dx + dy * dy < r * r
    for t in angles:
        ux, uy = np.cos(t), -np.sin(t)
        along = dx * ux + dy * uy
        across = np.abs(-dx * uy + dy * ux)
        if i < 150: m |= (np.abs(along) < R) & (across < 1.5 + r * 0.1)
    mask[ys, xs] |= m

def push_pull(img, w):
    """Fill where w == 0 from a pyramid of weighted averages."""
    levels = [(img * w[..., None], w)]
    while min(levels[-1][1].shape) > 4:
        ci, cw = levels[-1]
        h2, w2 = ci.shape[0] // 2 * 2, ci.shape[1] // 2 * 2
        ci, cw = ci[:h2, :w2], cw[:h2, :w2]
        ci = ci.reshape(h2 // 2, 2, w2 // 2, 2, 3).sum((1, 3))
        cw = cw.reshape(h2 // 2, 2, w2 // 2, 2).sum((1, 3))
        levels.append((ci, cw))
    est = levels[-1][0] / np.maximum(levels[-1][1], 1e-6)[..., None]
    for ci, cw in reversed(levels[:-1]):
        up = np.repeat(np.repeat(est, 2, 0), 2, 1)
        up = ndi.uniform_filter(up, size=(3, 3, 1))
        ph, pw = ci.shape[:2]
        up = np.pad(up, ((0, max(0, ph - up.shape[0])), (0, max(0, pw - up.shape[1])), (0, 0)), mode='edge')[:ph, :pw]
        k = np.clip(cw, 0, 1)[..., None]
        est = ci / np.maximum(cw, 1e-6)[..., None] * k + up * (1 - k)
    return est

w = (~mask).astype(np.float32)
filled = push_pull(rgb, w)
# Grain: the fill is smooth; give it the surroundings' fine texture (a shifted copy of the high frequencies).
hi = rgb - ndi.gaussian_filter(rgb, (2, 2, 0))
shift = np.roll(np.roll(hi, 37, 0), 53, 1) * (1 - np.roll(np.roll(mask, 37, 0), 53, 1))[..., None]
soft = ndi.gaussian_filter(mask.astype(np.float32), 1.5)[..., None]
gas = rgb * (1 - soft) + (filled + shift * 0.35) * soft
gas = np.clip(gas, 0, 1)

# ── Depth ──
Lg = gas @ np.array([0.2126, 0.7152, 0.0722], np.float32)
warm = (gas[..., 0] - gas[..., 2])
small = Image.fromarray((np.clip(gas, 0, 1) * 255).astype(np.uint8)).resize((512, round(512 * H / W)), Image.LANCZOS)
gs = np.asarray(small, np.float32) / 255
ws = gs[..., 0] - gs[..., 2]
ls = gs @ np.array([0.2126, 0.7152, 0.0722], np.float32)
near = a.warm * (ws - ws.mean()) / (ws.std() + 1e-6) + 0.6 * (ls - ls.mean()) / (ls.std() + 1e-6)
# Leftover star specks would poke spikes into the surface: a median and an opening take small bright dots out.
near = ndi.grey_opening(ndi.median_filter(near, 9), size=(7, 7))
near = ndi.gaussian_filter(near, 512 / 60) * 0.7 + ndi.gaussian_filter(near, 512 / 160) * 0.3
d = 1 - (near - near.min()) / (np.ptp(near) + 1e-6)
d = np.clip((d - 0.05) / 0.9, 0, 1)

# ── Write ──
os.makedirs(a.out, exist_ok=True)
gas8 = Image.fromarray((gas * 255 + 0.5).astype(np.uint8))
half = W // 2
for tag, box in (('a', (0, 0, half, H)), ('b', (half, 0, W, H))):
    part = gas8.crop(box)
    for q in (90, 87, 84, 81, 78):
        f = f'{a.out}/neb-{a.scene}-{tag}.jpg'
        part.save(f, quality=q, optimize=True, progressive=True, subsampling=0 if q >= 87 else 2)
        if os.path.getsize(f) < 4.8e6: break
    print(f'  {f}: q{q} {os.path.getsize(f) / 1e6:.2f} MB', file=sys.stderr)
Image.fromarray((d * 255 + 0.5).astype(np.uint8)).save(f'{a.out}/neb-{a.scene}-depth.png', optimize=True)
N = min(a.stars, len(sf))
stars = np.zeros((N, 6), np.float32)
stars[:, 0] = sx[:N] / W; stars[:, 1] = sy[:N] / H
# Flux on a log scale (0..1): the brightest star is 1, the median faint one ~0.1 (a linear scale leaves all but a few invisible).
med = float(np.median(sf[:N]))
stars[:, 2] = np.log1p(sf[:N] / med) / np.log1p(fmax / med)
stars[:, 3:6] = np.clip(sc[:N] / np.maximum(sc[:N].max(1, keepdims=True), 1e-3), 0, 1)
stars.tofile(f'{a.out}/neb-{a.scene}-stars.bin')
print(f'  {N} stars, depth {d.shape}', file=sys.stderr)

# Preview: original | starless | depth | star mask.
os.makedirs('verify/cosmos', exist_ok=True)
pw = 900
ph = round(pw * H / W)
tiles = [Image.fromarray((rgb * 255).astype(np.uint8)), gas8, Image.fromarray((d * 255).astype(np.uint8)).convert('RGB'),
         Image.fromarray((mask * 255).astype(np.uint8)).convert('RGB')]
sheet = Image.new('RGB', (pw * 2, ph * 2))
for i, t in enumerate(tiles): sheet.paste(t.resize((pw, ph)), ((i % 2) * pw, (i // 2) * ph))
sheet.save(f'verify/cosmos/neb-{a.scene}-sheet.jpg', quality=88)
# A 1:1 crop of the busiest part, before and after.
cx0, cy0 = int(sx[min(5, len(sx) - 1)]), int(sy[min(5, len(sy) - 1)])
box = (max(0, cx0 - 450), max(0, cy0 - 250), max(0, cx0 - 450) + 900, max(0, cy0 - 250) + 500)
crop = Image.new('RGB', (900, 1000))
crop.paste(Image.fromarray((rgb * 255).astype(np.uint8)).crop(box), (0, 0)); crop.paste(gas8.crop(box), (0, 500))
crop.save(f'verify/cosmos/neb-{a.scene}-crop.jpg', quality=90)
