/**
 * Echo Silk's particle body (1.3, behind SHOW_13).
 *
 * Every particle belongs to a bone (a point along it, a little off its axis) and chases it on a spring of its own
 * stiffness, so the slow ones trail behind the moving limbs; drawn into Echo's smear buffer they leave flowing ribbons
 * along the bones. Kicks loosen the springs (the ribbons stretch); a drop flings them outward before they settle back.
 * Drift (from Smoke, Batch 1 review): on each beat a small share lets go and floats round the dancer on swirling noise,
 * pulled back toward its place as it goes, then rejoins its spring; a drop lets a third go.
 * A small CPU simulation (a few thousand points), uploaded once per frame.
 */
import { simplex3 } from '../../engine/noise';
import { makeProgram, setUniforms } from '../shared/gl';

const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_p;   // world xyz, alpha
uniform mat4 u_vp;
uniform vec4 u_xf;                  // dx, dz, turn, root x
uniform float u_rootZ, u_px, u_size;
out float v_a;
void main() {
  vec3 p = a_p.xyz;
  float c = cos(u_xf.z), s = sin(u_xf.z);
  vec2 q = p.xz - vec2(u_xf.w, u_rootZ);
  p.xz = vec2(q.x * c - q.y * s, q.x * s + q.y * c) + vec2(u_xf.w, u_rootZ) + u_xf.xy;
  gl_Position = u_vp * vec4(p, 1.0);
  gl_PointSize = max(1.0, u_px * u_size / max(gl_Position.w, 0.3));
  v_a = a_p.w;
}`;
const FRAG = `#version 300 es
precision highp float;
in float v_a;
uniform vec3 u_col;
uniform float u_soft;
out vec4 frag;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d = dot(c, c);
  if (d > 1.0) discard;
  float a = mix(1.0 - smoothstep(0.3, 1.0, d), exp(-d * 2.5), u_soft) * v_a;
  frag = vec4(u_col * a, a);
}`;

export interface ParticleDrive { kick: number; drop: number; beats: number; level: number; fade: number }

export class EchoParticles {
  private readonly gl: WebGL2RenderingContext;
  private readonly prog;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buf: WebGLBuffer;
  private n = 0;
  private bone = new Uint8Array(0);
  private t = new Float32Array(0);
  private off = new Float32Array(0);
  private k = new Float32Array(0);
  private pos = new Float32Array(0);
  private vel = new Float32Array(0);
  private free = new Float32Array(0);   // seconds left drifting (0 = on its spring)
  private freeLen = new Float32Array(0);
  private out = new Float32Array(0);
  private time = 0;
  private lastBeat = -1;
  private started = false;
  private dropped = false;

  constructor(gl: WebGL2RenderingContext, private readonly bones: [number, number][], private readonly radius: (b: number) => number) {
    this.gl = gl;
    this.prog = makeProgram(gl, VERT, FRAG);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /** (Re)build for a particle count. */
  setup(count: number, rand: () => number): void {
    if (this.n === count) return;
    this.n = count; this.started = false;
    this.bone = new Uint8Array(count); this.t = new Float32Array(count); this.off = new Float32Array(count * 3);
    this.k = new Float32Array(count); this.pos = new Float32Array(count * 3); this.vel = new Float32Array(count * 3);
    this.free = new Float32Array(count); this.freeLen = new Float32Array(count); this.out = new Float32Array(count * 4);
    // Bones weighted by length-ish (limbs get more), skipping the tiny neck links.
    for (let i = 0; i < count; i++) {
      this.bone[i] = Math.floor(rand() * this.bones.length);
      this.t[i] = rand();
      const r = this.radius(this.bones[this.bone[i]][1]) * 0.9 * Math.sqrt(rand());
      const a = rand() * Math.PI * 2, z = rand() * 2 - 1, s = Math.sqrt(1 - z * z);
      this.off[i * 3] = Math.cos(a) * s * r; this.off[i * 3 + 1] = z * r; this.off[i * 3 + 2] = Math.sin(a) * s * r;
      // Silk: a spread of stiffness (stiff points hug the bone, loose ones trail as ribbons).
      this.k[i] = 4 + 40 * Math.pow(rand(), 2);
    }
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buf);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, this.out.byteLength, this.gl.DYNAMIC_DRAW);
  }

  update(pose: Float32Array, dt: number, d: ParticleDrive, rand: () => number): void {
    if (!this.n) return;
    this.time += dt;
    const h = Math.min(dt, 1 / 30);
    // Drift: on each beat a small share lets go (more with the kick); a drop lets a third go, once.
    const beat = Math.floor(d.beats);
    let blow = 0;
    if (beat !== this.lastBeat && this.lastBeat >= 0) blow = 0.012 + 0.05 * d.kick * (0.5 + d.level);
    if (d.drop > 0.95 && !this.dropped) { blow = 0.33; this.dropped = true; }
    if (d.drop < 0.5) this.dropped = false;
    this.lastBeat = beat;
    const fling = d.drop * 2.2;
    const cx = pose[0], cy = pose[1], cz = pose[2];
    for (let i = 0; i < this.n; i++) {
      const [a, b] = this.bones[this.bone[i]], t = this.t[i], o = i * 3;
      const tx = pose[a * 3] + (pose[b * 3] - pose[a * 3]) * t + this.off[o];
      const ty = pose[a * 3 + 1] + (pose[b * 3 + 1] - pose[a * 3 + 1]) * t + this.off[o + 1];
      const tz = pose[a * 3 + 2] + (pose[b * 3 + 2] - pose[a * 3 + 2]) * t + this.off[o + 2];
      if (!this.started) { this.pos[o] = tx; this.pos[o + 1] = ty; this.pos[o + 2] = tz; }
      if (blow > 0 && this.free[i] <= 0 && rand() < blow) {
        const len = 1.0 + rand() * (blow > 0.2 ? 2.2 : 1.5);
        this.free[i] = len; this.freeLen[i] = len;
        // Out from the body's centre line, a little up.
        const rx = this.pos[o] - cx, rz = this.pos[o + 2] - cz, rl = Math.hypot(rx, rz) + 0.05;
        this.vel[o] += rx / rl * (0.4 + rand() * 0.5); this.vel[o + 1] += 0.1 + rand() * 0.3; this.vel[o + 2] += rz / rl * (0.4 + rand() * 0.5);
      }
      let ax: number, ay: number, az: number;
      if (this.free[i] > 0) {
        // Floating: swirling noise (three offset fields), pulled back toward its place harder as its time runs out,
        // and loosely toward the body's centre, so it circles the dancer rather than leaving.
        this.free[i] -= h;
        const back = 1 - this.free[i] / this.freeLen[i];
        const sN = 1.4, x = this.pos[o] * sN, y = this.pos[o + 1] * sN, z = this.pos[o + 2] * sN, tt = this.time * 0.35;
        ax = simplex3(y + tt, z, 3.1) * 1.8 + (tx - this.pos[o]) * (0.6 + 6 * back * back) + (cx - this.pos[o]) * 0.5;
        ay = simplex3(z + tt, x, 11.3) * 1.2 + (ty - this.pos[o + 1]) * (0.6 + 6 * back * back) + (cy + 0.2 - this.pos[o + 1]) * 0.3;
        az = simplex3(x, y + tt, 5.5) * 1.8 + (tz - this.pos[o + 2]) * (0.6 + 6 * back * back) + (cz - this.pos[o + 2]) * 0.5;
        const damp = Math.exp(-h * 1.8);
        this.vel[o] = (this.vel[o] + ax * h) * damp; this.vel[o + 1] = (this.vel[o + 1] + ay * h) * damp; this.vel[o + 2] = (this.vel[o + 2] + az * h) * damp;
      } else {
        // Spring to the bone point (critically damped; loose when kicked, flung outward on a drop).
        const k = this.k[i] * (1 - 0.6 * d.kick) * (1 - 0.5 * d.drop);
        const c = 2 * Math.sqrt(k);
        ax = (tx - this.pos[o]) * k - this.vel[o] * c;
        ay = (ty - this.pos[o + 1]) * k - this.vel[o + 1] * c;
        az = (tz - this.pos[o + 2]) * k - this.vel[o + 2] * c;
        if (fling > 0) {
          const rx = this.pos[o] - cx, rz = this.pos[o + 2] - cz, rl = Math.hypot(rx, rz) + 0.1;
          ax += rx / rl * fling; az += rz / rl * fling; ay += fling * 0.3;
        }
        this.vel[o] += ax * h; this.vel[o + 1] += ay * h; this.vel[o + 2] += az * h;
      }
      this.pos[o] += this.vel[o] * h; this.pos[o + 1] = Math.max(0, this.pos[o + 1] + this.vel[o + 1] * h); this.pos[o + 2] += this.vel[o + 2] * h;
      const q = i * 4;
      this.out[q] = this.pos[o]; this.out[q + 1] = this.pos[o + 1]; this.out[q + 2] = this.pos[o + 2];
      const base = 0.5 + 0.5 * Math.min(1, 10 / this.k[i]);
      this.out[q + 3] = this.free[i] > 0 ? Math.max(base, 0.85) : base;
    }
    this.started = true;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buf);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, this.out);
  }

  /** Draw the cloud for each dancer transform (dx, dz, turn, weight); blending set by the caller. */
  draw(vp: Float32Array, root: [number, number], H: number, col: [number, number, number], xf: [number, number, number, number][], size: number, soft: number): void {
    const gl = this.gl;
    if (!this.n) return;
    gl.useProgram(this.prog.prog);
    gl.bindVertexArray(this.vao);
    for (const [dx, dz, turn, w] of xf) {
      setUniforms(gl, this.prog, { u_vp: vp, u_xf: [dx, dz, turn, root[0]], u_rootZ: root[1], u_px: H / 540, u_size: size, u_col: [col[0] * w, col[1] * w, col[2] * w], u_soft: soft });
      gl.drawArrays(gl.POINTS, 0, this.n);
    }
    gl.bindVertexArray(null);
  }

  dispose(): void { this.gl.deleteProgram(this.prog.prog); this.gl.deleteBuffer(this.buf); this.gl.deleteVertexArray(this.vao); }
}
