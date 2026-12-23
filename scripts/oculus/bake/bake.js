/**
 * Oculus (1.3): the light bake (run by scripts/oculus/bake.mjs in headless Edge). For each room:
 *   1. walk the room with a few million rays to find which side of which patches can be seen at all, and how much of them
 *   2. give every seen patch a chart (a small rectangle of texels) in one square map, at the finest scale that fits
 *   3. path trace what each light brings to every texel: the sky, the second light, the sun at four points of its sweep
 *   4. fill the texels that fall inside other solids from their neighbours, smooth the last noise, pack
 * window.bake(room, opts) → { a, b (PNG data URLs), bin (base64), info }.
 */
import { ROOMS, patchAt, patchSize, roomHash, triangles } from '/src/styles/proto13/oculus-rooms.ts';
import { BAKE, bvh } from '../tracer.mjs';

const gl = document.getElementById('c').getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend');
const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`;
let P = null;
function program() {
  if (P) return P;
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, BAKE]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.log('shader', gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.log('link', gl.getProgramInfoLog(p));
  return (P = { p, u: (n) => gl.getUniformLocation(p, n) });
}
const tex = (w, h, d = null) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; };
const pad = (a) => { const h = Math.ceil(a.length / 4096), o = new Float32Array(h * 4096); o.set(a); return tex(1024, h, o); };

/** Nearest hit in the flattened tree (CPU): [t, stored triangle] or null. */
function hit(B, o, d) {
  const N = B.nodes, T = B.tris, ix = 1 / (d[0] || 1e-9), iy = 1 / (d[1] || 1e-9), iz = 1 / (d[2] || 1e-9);
  let i = 0, best = 1e9, at = -1;
  while (i < B.count) {
    const q = i * 8;
    let a = (N[q] - o[0]) * ix, b = (N[q + 4] - o[0]) * ix, lo = Math.min(a, b), hi = Math.max(a, b);
    a = (N[q + 1] - o[1]) * iy; b = (N[q + 5] - o[1]) * iy; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    a = (N[q + 2] - o[2]) * iz; b = (N[q + 6] - o[2]) * iz; lo = Math.max(lo, Math.min(a, b), 0); hi = Math.min(hi, Math.max(a, b), best);
    if (lo > hi) { i = N[q + 3]; continue; }
    const lf = N[q + 7], c = lf & 15, f = lf >> 4;
    for (let k = f; k < f + c; k++) {
      const v = k * 12, e1x = T[v + 4], e1y = T[v + 5], e1z = T[v + 6], e2x = T[v + 8], e2y = T[v + 9], e2z = T[v + 10];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-9) continue;
      const sx = o[0] - T[v], sy = o[1] - T[v + 1], sz = o[2] - T[v + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (w < 0 || u + w > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) / det; if (t > 1e-4 && t < best) { best = t; at = k; }
    }
    i++;
  }
  return at < 0 ? null : [best, at];
}
/** Which patches can be seen, from which side, and where on them. */
function walk(r, geo, B, rays) {
  const seen = r.patches.map(() => ({ n: 0, side: 0, u0: 1, u1: 0, v0: 1, v1: 0 }));
  let s = 12345; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  // Out through an opening and that's the end of a ray: it may see what's there (a slab slid aside), nothing past it.
  const doors = B.ports.map((q) => ({ ...q, n: [q.u[1] * q.v[2] - q.u[2] * q.v[1], q.u[2] * q.v[0] - q.u[0] * q.v[2], q.u[0] * q.v[1] - q.u[1] * q.v[0]] }));
  const out = (o, d, t) => doors.some((q) => { const dn = d[0] * q.n[0] + d[1] * q.n[1] + d[2] * q.n[2], s = ((q.c[0] - o[0]) * q.n[0] + (q.c[1] - o[1]) * q.n[1] + (q.c[2] - o[2]) * q.n[2]) / (dn || 1e-9); if (s <= 0 || s > t) return false; const h = [0, 1, 2].map((k) => o[k] + d[k] * s - q.c[k]), f = (a) => Math.abs((h[0] * a[0] + h[1] * a[1] + h[2] * a[2]) / (a[0] ** 2 + a[1] ** 2 + a[2] ** 2)); return f(q.u) <= 1 && f(q.v) <= 1; });
  const starts = r.shots.flatMap((c) => [c.a, c.b]);
  // A triangle's place in its strip: stored second and third corners tell which half of which column it is.
  const col = new Uint16Array(geo.patch.length); { let last = -1, c = 0; geo.patch.forEach((p, i) => { if (p !== last) { last = p; c = 0; } col[i] = c++; }); }
  for (let i = 0; i < rays; i++) {
    let o = [...starts[i % starts.length]], z = rnd() * 2 - 1, a = rnd() * 6.28318, q = Math.sqrt(1 - z * z), d = [q * Math.cos(a), z, q * Math.sin(a)];
    for (let b = 0; b < 9; b++) {
      const h = hit(B, o, d), t = h ? h[0] : 1e9;
      if (d[1] < 0 && o[1] > 0 && -o[1] / d[1] < t) { const w = -o[1] / d[1]; o = [o[0] + d[0] * w, 0.001, o[2] + d[2] * w]; d = [d[0], -d[1], d[2]]; continue; }
      if (!h) break;
      const tri = B.order[h[1]], k = geo.patch[tri], pt = r.patches[k], p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], e = seen[k];
      // (u, v) by projecting on the strip's column.
      const m = pt.a.length - 1, c = col[tri] >> 1, mv = B.moves[pt.group], A = pt.a[c].map((x, j) => x + mv[j]), Bb = pt.a[c + 1].map((x, j) => x + mv[j]), D = pt.b[c].map((x, j) => x + mv[j]), C = pt.b[c + 1].map((x, j) => x + mv[j]);
      const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], su = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
      let u = 0.5, v = 0.5;
      for (let it = 0; it < 6; it++) {
        const P0 = A.map((x, j) => (x * (1 - u) + Bb[j] * u) * (1 - v) + (D[j] * (1 - u) + C[j] * u) * v), du = A.map((_, j) => (Bb[j] - A[j]) * (1 - v) + (C[j] - D[j]) * v), dv = A.map((_, j) => (D[j] - A[j]) * (1 - u) + (C[j] - Bb[j]) * u), er = su(p, P0);
        const uu = dot(du, du), vv = dot(dv, dv), uv = dot(du, dv), x = dot(du, er), y = dot(dv, er), det = uu * vv - uv * uv; if (Math.abs(det) < 1e-12) break;
        u += (x * vv - y * uv) / det; v += (y * uu - x * uv) / det;
      }
      u = (c + Math.min(1, Math.max(0, u))) / m; v = Math.min(1, Math.max(0, v));
      const n = patchAt(pt, u, v).n, f = dot(d, n) < 0 ? 1 : -1;
      const gone = out(o, d, t);
      e.n++; e.side += f; e.u0 = Math.min(e.u0, u); e.u1 = Math.max(e.u1, u); e.v0 = Math.min(e.v0, v); e.v1 = Math.max(e.v1, v);
      if (gone) break;
      const nn = n.map((x) => x * f); z = rnd() * 2 - 1; a = rnd() * 6.28318; q = Math.sqrt(1 - z * z);
      d = [nn[0] + q * Math.cos(a), nn[1] + z, nn[2] + q * Math.sin(a)]; const l = Math.hypot(...d) || 1; d = d.map((x) => x / l); o = p.map((x, j) => x + nn[j] * 0.003);
    }
  }
  return seen;
}
/** Shelf packing: the finest scale (texels a metre) at which every chart fits. */
function pack(charts, S, max) {
  const fit = (d) => {
    for (const c of charts) { c.w = Math.min(S - 2, Math.max(2, Math.ceil(c.W * d) + 1)); c.h = Math.min(S - 2, Math.max(2, Math.ceil(c.H * d) + 1)); c.r = c.h > c.w; }
    const o = [...charts].sort((a, b) => b.h - a.h || b.w - a.w); let x = 1, y = 1, row = 0;
    for (const c of o) { if (x + c.w + 1 > S) { x = 1; y += row + 1; row = 0; } c.x = x; c.y = y; x += c.w + 1; row = Math.max(row, c.h); }
    return y + row + 1 <= S ? y + row + 1 : 0;
  };
  let lo = 0.5, hi = max; if (fit(hi)) return [hi, fit(hi)];
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fit(m)) lo = m; else hi = m; }
  return [lo, fit(lo)];
}

window.bake = async (name, { spp = 1000, size = 1024, rays = 500000, max = 9 } = {}) => {
  const t0 = performance.now(), r = ROOMS[name](), geo = triangles(r), B = bvh(geo.tris, geo.mats); B.moves = r.at(1).moves; B.ports = r.at(1).portals;
  const seen = walk(r, geo, B, rays), t1 = performance.now(), charts = [];
  r.patches.forEach((p, i) => {
    const e = seen[i]; if (p.mat === 2 || p.mat === 4 || (e.n < 3 && !p.group)) return;
    const [W, H] = patchSize(p); let b = [e.u0, e.u1, e.v0, e.v1];
    // A little room round what the rays touched; moving slabs whole (they show other parts as they slide).
    const mu = 0.35 / W, mv = 0.35 / H; b = p.group ? [0, 1, 0, 1] : [Math.max(0, b[0] - mu), Math.min(1, b[1] + mu), Math.max(0, b[2] - mv), Math.min(1, b[3] + mv)];
    charts.push({ i, p, side: e.side < 0 ? -1 : 1, b, W: W * (b[1] - b[0]), H: H * (b[3] - b[2]), pw: W, ph: H });
  });
  const [den, used] = pack(charts, size, max);
  const pp = new Float32Array(size * size * 4), pn = new Float32Array(size * size * 4), own = new Int32Array(size * size).fill(-1);
  charts.forEach((c, ci) => {
    const o = B.moves[c.p.group];
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      // Texel centres lie on the patch's own edges, so neighbours agree there; measured just inside them.
      const iu = 0.02 / c.pw, iv = 0.02 / c.ph, u = Math.min(1 - Math.min(iu, 0.5), Math.max(Math.min(iu, 0.5), c.b[0] + ((c.b[1] - c.b[0]) * x) / (c.w - 1))), v = Math.min(1 - Math.min(iv, 0.5), Math.max(Math.min(iv, 0.5), c.b[2] + ((c.b[3] - c.b[2]) * y) / (c.h - 1)));
      const { p, n } = patchAt(c.p, u, v), k = (c.y + y) * size + c.x + x;
      for (let j = 0; j < 3; j++) { pp[k * 4 + j] = p[j] + o[j]; pn[k * 4 + j] = n[j] * c.side; } own[k] = ci;
    }
  });
  const { p, u } = program(), tn = pad(B.nodes), tt = pad(B.tris), tp = tex(size, size, pp), tq = tex(size, size, pn), acc = [tex(size, size), tex(size, size)];
  const fb = acc.map((t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return f; });
  gl.viewport(0, 0, size, size); gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray()); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.SCISSOR_TEST);
  [['u_nodes', tn], ['u_tris', tt], ['u_bp', tp], ['u_bn', tq]].forEach(([k, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(k), i); });
  gl.uniform1i(u('u_count'), B.count); gl.uniform1i(u('u_zero'), 0); gl.uniform1i(u('u_water'), 1); gl.uniform1f(u('u_bottom'), r.bottom);
  const ports = r.at(1).portals, cutP = [{ c: r.cut.c, u: r.cut.u, v: r.cut.v }], f4 = (l, k, w) => { const a = new Float32Array(64); l.forEach((q, i) => a.set([...q[k], w(q)], i * 4)); return a; };
  // Channels: sky, cut, sun 0 | sun 1, sun 2, sun 3.
  const L = [{ l: 0, f: 0, c: 0, sun: [0, 1, 0], P: ports, n: Math.round(spp * 0.7) }, { l: 2, f: 0, c: 1, sun: r.cut.d.map((x) => -x), P: cutP, n: spp }, ...r.path.map((s, i) => ({ l: 1, f: i ? 1 : 0, c: i ? i - 1 : 2, sun: s, P: ports, n: spp }))];
  const px = new Float32Array(4), bands = 4;
  for (const q of L) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb[q.f]); gl.uniform1i(u('u_light'), q.l); gl.uniform3fv(u('u_sun'), q.sun); gl.uniform4fv(u('u_ch'), [0, 1, 2, 3].map((k) => (k === q.c ? 1 : 0)));
    gl.uniform1i(u('u_np'), q.P.length); gl.uniform4fv(u('u_pc'), f4(q.P, 'c', () => 0)); gl.uniform4fv(u('u_pu'), f4(q.P, 'u', (x) => (x.disc ? 1 : 0))); gl.uniform4fv(u('u_pv'), f4(q.P, 'v', () => 0));
    for (let s = 0; s < q.n; s++) {
      gl.uniform1i(u('u_seed'), s + 1 + q.c * 7001 + q.f * 13007);
      for (let y = 0; y < bands; y++) { gl.scissor(0, Math.floor((used * y) / bands), size, Math.ceil(used / bands)); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      if (s % 4 === 3) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); if (s % 64 === 63) await new Promise((z) => setTimeout(z)); }
    }
  }
  gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  const raw = fb.map((f) => { const a = new Float32Array(size * size * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, a); return a; });
  if (gl.isContextLost()) throw new Error('context lost');
  for (const t of [tn, tt, tp, tq, ...acc]) gl.deleteTexture(t); for (const f of fb) gl.deleteFramebuffer(f);
  const t2 = performance.now(), ch = [];
  for (const q of L) { const a = new Float32Array(size * size); for (let i = 0; i < a.length; i++) a[i] = raw[q.f][i * 4 + q.c] / q.n; ch.push(a); }
  // A texel buried in another block (or that no light at all reaches): fill it from its chart's good neighbours.
  const blocks = r.blocks.map((b) => b.map((x, i) => (i < 6 ? x + B.moves[b[6]][i % 3] : x)));
  const buriedAt = (i) => { const q = [0, 1, 2].map((k) => pp[i * 4 + k] + pn[i * 4 + k] * 0.012); return blocks.some((b) => q[0] > b[0] + 0.002 && q[0] < b[3] - 0.002 && q[1] > b[1] + 0.002 && q[1] < b[4] - 0.002 && q[2] > b[2] + 0.002 && q[2] < b[5] - 0.002); };
  const ok = new Uint8Array(size * size); let buried = 0, tot = 0;
  for (let i = 0; i < ok.length; i++) if (own[i] >= 0) { tot++; if (ch.some((c) => c[i] > 0) && !buriedAt(i)) ok[i] = 1; else buried++; }
  for (let pass = 0; pass < 400; pass++) {
    const add = [];
    for (const c of charts) { if (c.full) continue; let left = 0;
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const k = (c.y + y) * size + c.x + x; if (ok[k]) continue; left++; const nb = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= c.w || Y >= c.h) continue; const m = (c.y + Y) * size + c.x + X; if (ok[m]) nb.push(m); } if (nb.length) add.push([k, nb]); }
      if (!left) c.full = true; }
    if (!add.length) break;
    for (const [k, nb] of add) for (const c of ch) c[k] = nb.reduce((a, m) => a + c[m], 0) / nb.length;
    for (const [k] of add) ok[k] = 1;
  }
  // Fireflies: a texel far off the middle of its neighbours is noise (this light is soft everywhere), so it is reined in.
  for (let pass = 0; pass < 2; pass++) for (let q = 0; q < ch.length; q++) {
    const a = ch[q], o = a.slice(), nb = [];
    for (const c of charts) for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      nb.length = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < c.w && Y < c.h) nb.push(a[(c.y + Y) * size + c.x + X]); }
      nb.sort((s, t) => s - t); const m = nb[nb.length >> 1], k = (c.y + y) * size + c.x + x; o[k] = Math.min(m * 1.3, Math.max(m * 0.77, a[k]));
    }
    ch[q] = o;
  }
  // Smooth what noise is left: a small blur that keeps real edges (weights by how alike two texels are, relatively).
  for (const step of [1, 2, 3]) for (let q = 0; q < ch.length; q++) {
    const a = ch[q], o = a.slice();
    for (const c of charts) for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      const k = (c.y + y) * size + c.x + x, v0 = a[k]; let s = 0, w = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx * step, Y = y + dy * step; if (X < 0 || Y < 0 || X >= c.w || Y >= c.h) continue; const v = a[(c.y + Y) * size + c.x + X], e = (v - v0) / (0.18 * (v + v0) + 1e-5), g = (dx ? 0.6 : 1) * (dy ? 0.6 : 1) * Math.exp(-e * e); s += v * g; w += g; }
      o[k] = s / w;
    }
    ch[q] = o;
  }
  // Fourth root, 8 bits: even steps from ink to daylight.
  const top = ch.map((a) => { const v = []; for (let i = 0; i < a.length; i += 3) if (own[i] >= 0) v.push(a[i]); v.sort((x, y) => x - y); return Math.max(1e-6, v[Math.floor(v.length * 0.9995)]); });
  const png = async (k) => { const c = document.createElement('canvas'); c.width = size; c.height = used; const x = c.getContext('2d'), im = x.createImageData(size, used); for (let i = 0; i < size * used; i++) { for (let j = 0; j < 3; j++) im.data[i * 4 + j] = Math.round(255 * Math.min(1, ch[k + j][i] / top[k + j]) ** 0.25); im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c.toDataURL('image/png'); };
  // bin: hash, patch count, map size, 6 scales; then per patch side (0 = never seen) and its chart: x, y, w, h, u0, u1, v0, v1.
  const n = r.patches.length, buf = new ArrayBuffer(40 + n * 18), dv = new DataView(buf); dv.setUint32(0, roomHash(r), true); dv.setUint32(4, n, true); dv.setUint16(8, size, true); dv.setUint16(10, used, true); top.forEach((x, i) => dv.setFloat32(16 + i * 4, x, true));
  for (const c of charts) [c.side > 0 ? 1 : 2, c.x, c.y, c.w, c.h, ...c.b.map((x) => Math.round(x * 65535))].forEach((x, j) => dv.setUint16(40 + c.i * 18 + j * 2, x, true));
  const by = new Uint8Array(buf); let s = ''; for (let i = 0; i < by.length; i += 32768) s += String.fromCharCode.apply(null, by.subarray(i, i + 32768));
  return { a: await png(0), b: await png(3), bin: btoa(s), info: { patches: n, tris: geo.patch.length, charts: charts.length, perM: +den.toFixed(2), used, texels: tot, buried, walk: +((t1 - t0) / 1000).toFixed(1), trace: +((t2 - t1) / 1000).toFixed(1), post: +((performance.now() - t2) / 1000).toFixed(1), top: top.map((x) => +x.toPrecision(3)) } };
};
window.bakeReady = true;
