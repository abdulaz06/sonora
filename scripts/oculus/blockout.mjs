#!/usr/bin/env node
/**
 * Oculus plan (1.3): blockout stills of the rooms in scripts/oculus/geometry.mjs: grey concrete, real light.
 *   node scripts/oculus/blockout.mjs [room …] [--cam wide|tall] [--spp 256] [--size 1920x1080] [--out verify/oculus-plan/raw]
 * A small path tracer on the GPU (headless Edge): the sun through the openings, sky light, bounces, a mirror of water,
 * and dust lit by the sun only, so haze can exist nowhere but inside a beam. Writes <room>-<cam>.f32 (linear RGB) for
 * scripts/oculus/develop.py to grade.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOMS, bvh } from './geometry.mjs';
import { TRACE } from './tracer.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const names = argv.filter((a, i) => !a.startsWith('--') && !(i && argv[i - 1].startsWith('--')));
const camName = opt('--cam', 'wide'), spp = Number(opt('--spp', '256')), out = opt('--out', 'verify/oculus-plan/raw');
const [W, H] = opt('--size', camName === 'tall' ? '1080x1920' : '1920x1080').split('x').map(Number);
mkdirSync(out, { recursive: true });

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`;
const nz = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pad = (a) => { const h = Math.ceil(a.length / 4 / 1024), o = new Float32Array(h * 1024 * 4); o.set(a); return { h, b64: Buffer.from(o.buffer).toString('base64') }; };

const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 200, height: 200 } });
pg.on('console', (m) => console.log('  [page]', m.text().slice(0, 1500)));
await pg.setContent('<canvas id=c></canvas>');
await pg.evaluate(([W, H, V, F]) => {
  const c = document.getElementById('c'); c.width = 4; c.height = 4;
  const gl = c.getContext('webgl2', { powerPreference: 'high-performance' });
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, V)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, F)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.log('link', gl.getProgramInfoLog(p));
  gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const tx = (w, h, d) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; };
  const acc = tx(W, H, null), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, acc, 0);
  window.P = { gl, p, tx, fb, W, H, u: (n) => gl.getUniformLocation(p, n) };
}, [W, H, VERT, TRACE]);
for (const name of names.length ? names : Object.keys(ROOMS)) {
  const r = ROOMS[name](), t = bvh(r.tris, r.mats), c = r.cams[camName], t0 = Date.now();
  const fwd = nz(c.target.map((x, i) => x - c.eye[i])), right = nz(cross3(fwd, [0, 1, 0])), up = cross3(right, fwd);
  const ty = Math.tan((c.fov * Math.PI) / 360), aspect = W / H;
  const tan = [ty * aspect, ty];
  const cfg = { n: pad(t.nodes), t: pad(t.tris), count: t.count, eye: c.eye, fwd, right, up, tan, shift: c.shift ?? 0, sun: r.sun.dir, E: r.sun.E, sky: r.sky, haze: r.haze, bottom: r.bottom ?? 0.05, caus: r.caustics ?? 1, water: r.water ? 1 : 0, portals: r.portals, spp };
  await pg.evaluate((g) => {
    const { gl, tx, u, fb, W, H } = window.P;
    const dec = (s) => { const x = atob(s), a = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) a[i] = x.charCodeAt(i); return new Float32Array(a.buffer); };
    gl.activeTexture(gl.TEXTURE0); window.P.a = tx(1024, g.n.h, dec(g.n.b64)); gl.activeTexture(gl.TEXTURE1); window.P.b = tx(1024, g.t.h, dec(g.t.b64));
    gl.uniform1i(u('u_nodes'), 0); gl.uniform1i(u('u_tris'), 1); gl.uniform2i(u('u_res'), W, H); gl.uniform1i(u('u_count'), g.count); gl.uniform1i(u('u_zero'), 0); gl.uniform1i(u('u_np'), g.portals.length); gl.uniform1i(u('u_water'), g.water);
    for (const [k, v] of [['u_eye', g.eye], ['u_sun', g.sun], ['u_right', g.right], ['u_up', g.up], ['u_fwd', g.fwd]]) gl.uniform3fv(u(k), v);
    gl.uniform2fv(u('u_tan'), g.tan);
    for (const [k, v] of [['u_shift', g.shift], ['u_E', g.E], ['u_sky', g.sky], ['u_haze', g.haze], ['u_bottom', g.bottom], ['u_caus', g.caus]]) gl.uniform1f(u(k), v);
    const f4 = (k, d) => { const a = new Float32Array(64); g.portals.forEach((p, i) => a.set([...p[k], d(p)], i * 4)); return a; };
    gl.uniform4fv(u('u_pc'), f4('c', () => 0)); gl.uniform4fv(u('u_pu'), f4('u', (p) => (p.disc ? 1 : 0))); gl.uniform4fv(u('u_pv'), f4('v', () => 0));
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  }, cfg);
  for (let s = 0; s < spp; s += 4) {
    const ok = await pg.evaluate(([a, n]) => {
      const { gl, u, W, H } = window.P;
      gl.enable(gl.SCISSOR_TEST);
      for (let k = 0; k < n; k++) for (let y = 0; y < 4; y++) { gl.scissor(0, Math.floor((H * y) / 4), W, Math.ceil(H / 4)); gl.uniform1i(u('u_seed'), a + k + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
      gl.disable(gl.SCISSOR_TEST);
      const px = new Float32Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); return !gl.isContextLost();
    }, [s, 4]);
    if (!ok) throw new Error('context lost');
  }
  const d = await pg.evaluate(() => {
    const { gl, W, H } = window.P; const a = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, a);
    gl.deleteTexture(window.P.a); gl.deleteTexture(window.P.b);
    const o = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode.apply(null, o.subarray(i, i + 32768)); return btoa(s);
  });
  const buf = Buffer.from(d, 'base64');
  writeFileSync(join(out, `${name}-${camName}-${W}x${H}.f32`), buf);
  writeFileSync(join(out, `${name}-${camName}.json`), JSON.stringify({ ev: r.ev ?? 0 }));
  console.log(`${name} ${camName}: ${r.tris.length / 9} triangles, ${spp} samples, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
await b.close();
