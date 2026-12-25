/**
 * Oculus (1.3): shaders. The rooms are grey; every light is a colour times one number, so a palette can only ever touch
 * the light.
 *
 * Here: what every room shares (the light along the openings, the shadow maps' reading, depth, bloom). The surfaces are in
 * oculus-fine-glsl.ts, and what each hall is in oculus-hall-glsl.ts.
 * What the music moves in here: the light's strength along the openings (u_run: a pulse at one place is a pulse of light
 * travelling through the room), and the water's surface (u_wat, oculus-water.ts).
 */
/** Places along the openings the light's strength is set at. */
export const RUN = 64;
export const MAXP = 6;
export const GROUPS = 7;

export const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
uniform sampler2DShadow u_sm, u_csm;
uniform mat4 u_sunVP, u_cutVP;
uniform vec3 u_sun, u_eye, u_sunCol, u_skyCol, u_cutCol, u_cut, u_cutC, u_cutN, u_cutU, u_cutV;
uniform sampler2D u_run, u_wat; uniform vec4 u_runA, u_runC, u_wbox; uniform vec3 u_port, u_portN;
uniform int u_zero;
// The point of the openings the sun's light at p came in by, and how strong it is there now: as it lands (x), as it bounces (y).
// (u_runC.w < 0: by the place itself; on the Stair the sun runs along the flight, so its openings say nothing of which step.)
vec3 toPort(vec3 p) { return u_runC.w < 0.0 ? p : p + u_sun * (dot(u_port - p, u_portN) / dot(u_sun, u_portN)); }
vec2 runAt(vec3 q) { return texture(u_run, vec2(u_runC.w > 0.0 ? length(q - u_runC.xyz) * u_runC.w : dot(q, u_runA.xyz) + u_runA.w, 0.5)).rg; }
// The sun's shadow map is fitted to the openings: outside it no sun can fall.
float sun1(vec3 p) { vec3 s = (u_sunVP * vec4(p, 1.0)).xyz; return max(abs(s.x), abs(s.y)) > 0.999 ? 0.0 : texture(u_sm, s * 0.5 + 0.5); }
float p5(float x) { x = clamp(1.0 - x, 0.0, 1.0); float y = x * x; return y * y * x; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float phase(float c) { float g = 0.45, g2 = g * g; return mix(0.0796, 0.0796 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5), 0.65); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
export const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`;

/** a_p place, a_n normal (to the room), a_t texture tangent + side, a_uv metres, a_lm light map, a_e distance to each free corner, a_m material and mover. */
export const MESH_V = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_p; layout(location = 1) in vec3 a_n; layout(location = 2) in vec4 a_t; layout(location = 3) in vec2 a_uv;
layout(location = 4) in vec2 a_lm; layout(location = 5) in vec4 a_e; layout(location = 6) in vec2 a_m;
uniform mat4 u_vp; uniform float u_flip; uniform vec3 u_move[${GROUPS}];
invariant gl_Position;
centroid out vec3 v_p; out vec3 v_n; out vec4 v_t; centroid out vec2 v_uv; centroid out vec2 v_lm; centroid out vec4 v_e; flat out float v_m;
void main() {
  vec3 p = a_p + u_move[int(a_m.y + 0.5)];
  v_p = p; v_n = a_n; v_t = a_t; v_uv = a_uv; v_lm = a_lm; v_e = a_e; v_m = a_m.x;
  gl_Position = u_vp * vec4(p.x, p.y * u_flip, p.z, 1.0);
}`;
/** Depth only. u_clip: the second light's own panel, so the wall it sits in doesn't shade it. */
/** Depth only, with nothing to cut away: the GPU can throw hidden pixels out early. */
export const SOLID_F = `#version 300 es
precision highp float;
void main() {}`;

export const DEPTH_F = `#version 300 es
precision highp float;
centroid in vec3 v_p; uniform float u_flip; uniform vec4 u_clip;
void main() { if (u_flip < 0.0 && v_p.y < -0.06) discard; if (dot(v_p, u_clip.xyz) < u_clip.w) discard; }`;

export const SKY_V = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 1.0, 1.0); }`;

/** Fine ripples: a tile of surface slopes (0.5 = flat). */
export const RIP_F = `#version 300 es
precision highp float; uniform int u_zero; out vec4 frag;
void main() {
  vec2 p = gl_FragCoord.xy / 512.0 * 6.2831853, s = vec2(0.0); float n = 0.0;
  for (int i = u_zero; i < 26; i++) { float a = float(i) * 2.39996 + 0.7, k = 3.0 * pow(1.115, float(i)); vec2 d = floor(vec2(cos(a), sin(a)) * k + 0.5); float w = pow(k, -0.55); s += d / max(length(d), 1.0) * cos(dot(p, d) + float(i) * 2.1 + 1.1 * sin(dot(p, floor(d.yx * 0.35 + 0.5)))) * w; n += w * w; }
  frag = vec4(s / sqrt(n) * 0.28 + 0.5, 0.0, 1.0);
}`;

export const BRIGHT_F = `#version 300 es
precision highp float; uniform sampler2D u_col, u_sh; uniform vec2 u_res; uniform vec3 u_shA, u_shC; uniform float u_ev, u_thr; out vec4 frag;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, e = 0.5 / u_res; vec3 s = vec3(0.0); float w = 0.0; vec4 sh = texture(u_sh, uv); vec3 b = (sh.r + sh.g) * u_shA + sh.b * u_shC;
  for (int i = 0; i < 4; i++) { vec3 c = (texture(u_col, uv + e * vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0)).rgb + b) * u_ev; float m = max(c.r, max(c.g, c.b)), k = 1.0 / (1.0 + m); s += c * max(0.0, 1.0 - u_thr / max(m, 1e-4)) * k; w += k; }
  s /= w; float m = max(s.r, max(s.g, s.b)); frag = vec4(s * min(1.0, 7.0 / max(m, 1e-4)), 1.0);
}`;
/** The glow's pyramid, down and back up (dual filter). */
export const DOWN_F = `#version 300 es
precision highp float; uniform sampler2D u_t; uniform vec2 u_res, u_px; out vec4 frag;
void main() { vec2 uv = gl_FragCoord.xy / u_res; frag = texture(u_t, uv) * 0.5 + 0.125 * (texture(u_t, uv + u_px) + texture(u_t, uv - u_px) + texture(u_t, uv + vec2(u_px.x, -u_px.y)) + texture(u_t, uv - vec2(u_px.x, -u_px.y))); }`;
export const UP_F = `#version 300 es
precision highp float; uniform sampler2D u_t; uniform vec2 u_res, u_px; uniform float u_k; out vec4 frag;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, a = u_px * 0.5; vec4 s = texture(u_t, uv + vec2(-2.0 * a.x, 0.0)) + texture(u_t, uv + vec2(2.0 * a.x, 0.0)) + texture(u_t, uv + vec2(0.0, 2.0 * a.y)) + texture(u_t, uv - vec2(0.0, 2.0 * a.y));
  s += 2.0 * (texture(u_t, uv + a) + texture(u_t, uv - a) + texture(u_t, uv + vec2(a.x, -a.y)) + texture(u_t, uv - vec2(a.x, -a.y))); frag = s / 12.0 * u_k;
}`;
export const GRADE_F = `#version 300 es
precision highp float; uniform sampler2D u_col, u_sh, u_bl, u_depth; uniform vec2 u_res, u_nf; uniform vec3 u_shA, u_shC; uniform float u_ev, u_bloom, u_toe, u_dim; out vec4 frag;
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
void main() {
  // Beams were drawn small: blend nine of their texels, but never across an edge of the room.
  vec2 uv = gl_FragCoord.xy / u_res, tx = 1.0 / vec2(textureSize(u_sh, 0)); float z = lin(textureLod(u_depth, uv, 0.0).r), w = 0.0; vec3 s = vec3(0.0);
  // (With few steps the haze is drawn in a fine pattern of dots, three by three: exactly that many are averaged.)
#ifdef DOTS
  for (int i = 0; i < 9; i++) { vec4 v = texture(u_sh, uv + (vec2(float(i % 3), float(i / 3)) - 1.0) * tx); float k = 1.0 / (0.03 + abs(v.a / z - 1.0)); s += v.rgb * k; w += k; }
#else
  for (int i = 0; i < 4; i++) { vec4 v = texture(u_sh, uv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * 1.6 * tx); float k = 1.0 / (0.03 + abs(v.a / z - 1.0)); s += v.rgb * k; w += k; }
#endif
  s /= w;
  vec3 c = ((texture(u_col, uv).rgb + (s.r + s.g) * u_shA + s.b * u_shC) * u_ev + texture(u_bl, uv).rgb * u_bloom) * u_dim;
  // Film: colours cross a little as they brighten, a toe that keeps black black, a tight shoulder that never reaches white.
  c = mix(c, vec3(dot(c, vec3(0.3333))), 0.08 + 0.25 * smoothstep(0.8, 5.0, max(c.r, max(c.g, c.b))));
  vec3 t = c * c / (c + u_toe), y = t * (1.0 + t / 14.0) / (1.0 + t * 0.95);
  y = y / (1.0 + max(y - 0.62, 0.0) * 0.55);
  frag = vec4(pow(min(y, vec3(1.0)), vec3(1.0 / 2.2)) * 0.962, 1.0);
}`;

