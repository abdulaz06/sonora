#version 300 es
precision highp float;
// Glass: raymarched forms in a void. SCENE 0 bubbles (big glass bubbles among
// glass beads), 1 fins (an endless twisting ribbon of tinted slats; waves of
// giant slats rise far ahead and settle as they reach the chase camera), 3
// slats (the same ribbon, endless, seen from a choreographed camera). Glass:
// Fresnel, refraction through the body (the green path is marched; each
// channel refracts out with its own index, so edges fringe like a prism),
// absorption, up to BOUNCES internal reflections. The light is a palette-tinted
// void (a nebula with dust lanes and stars) with softboxes in it (the glints).
// Bubbles' drop: a soap film swirls over the glass (thin-film interference in
// the palette's colours) while time nearly stops (glass.ts).

uniform vec2 u_res;
uniform float u_time;
uniform float u_flow_t;      // flow time (slows in quiet passages, nearly stops in bullet time)
uniform vec3 u_cam_pos;
uniform vec3 u_cam_fwd;
uniform vec3 u_cam_right;
uniform vec3 u_cam_up;
uniform float u_tan_half;
// Loop bounds come from uniforms: D3D's compiler unrolls constant-bound loops and inlines every call, so a
// noise octave or a light lookup written once compiled dozens of times (seconds of compiling, D89, D104).
uniform int u_steps;
uniform int u_bounces;
uniform int u_octaves;       // 5: fbm octaves
uniform int u_layers;        // 2: dust layers
uniform int u_three;         // 3: colour channels (dispersion), normal axes, a slat and its neighbours
// light
uniform vec3 u_env_lo;
uniform vec3 u_env_mid;
uniform vec3 u_env_hi;
uniform vec3 u_key;          // softbox colour × intensity
uniform vec3 u_rim;          // rim light colour × intensity
uniform float u_sparkle;     // highs: glints flare
uniform float u_studio;      // kick lift of the light seen in the glass (never the void itself)
uniform float u_dust;        // tiny glass beads around (0 = none)
uniform float u_dust_kick;   // their glint on the kick
uniform float u_dust_t;      // their slow drift
// forms
uniform vec4 u_balls[10];
uniform int u_ball_count;
uniform float u_blend_k;
uniform vec4 u_ripple;       // centre xyz, amount
uniform float u_ripple_t;    // seconds since the kick
uniform float u_spin;
uniform float u_twist;
uniform vec3 u_tint;         // glass tint
uniform float u_reform;      // drop: 1 → 0 as the arrangement reforms
uniform vec2 u_swell;        // ribbon: slat scale range (rest, crest)
uniform vec4 u_crest;        // ribbon waves: camera x, spacing (m), phase (0..1, one crest per bar), reach (m)
uniform vec4 u_flip;         // kick domino: origin x, age (s), strength (rad), speed (m/s)
uniform float u_beat;        // beat pulse (the slat edges light)
uniform float u_film;        // bubbles: soap film amount (drop)
uniform float u_film_t;      // its swirl (real time: it moves while time stands still)
uniform float u_inner;       // bubbles: light swelling inside (drop)
uniform vec3 u_c0;           // palette primary, secondary, accent, background
uniform vec3 u_c1;
uniform vec3 u_c1g;          // the glass's second colour (the secondary, or nearer the primary for wide palettes: glass.ts)
uniform vec3 u_c2;
uniform vec3 u_bg;
out vec4 frag;

const float PI = 3.14159265;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < u_octaves; i++) { s += a * vnoise(p); p = p * 2.02 + 11.7; a *= 0.5; } return s; }

// Ribbon: how big the slat at x is. Waves of giant slats, one crest arriving each bar, big far ahead and small
// as they reach the camera (a stadium wave seen coming); slats behind the camera rest. Same curve as glass.ts.
float crestOf(float x) {
  float d = x - u_crest.x;
  float ph = d / u_crest.y + u_crest.z;
  float c = pow(0.5 + 0.5 * cos(2.0 * PI * ph), 4.0);
  return c * smoothstep(0.6, 4.5, d) * (1.0 - smoothstep(u_crest.w * 0.55, u_crest.w, d));
}
float slatScale(float x) {
#if SCENE == 1
  return u_swell.x + (u_swell.y - u_swell.x) * crestOf(x) + 0.12 * sin(x * 0.7 - u_time * 0.6);
#else
  // Slats: a gentler wave running along the endless ribbon (one per bar).
  float ph = x / u_crest.y + u_crest.z;
  return 1.0 + (u_swell.y - 1.0) * pow(0.5 + 0.5 * cos(2.0 * PI * ph), 6.0);
#endif
}
// The kick's domino: a turn running along the slats from the origin (both ways for Slats).
float flipOf(float x) {
  if (u_flip.z <= 0.0) return 0.0;
  float front = u_flip.w * u_flip.y;
  float d = abs(x - u_flip.x);
  return u_flip.z * exp(-pow((d - front) / 0.45, 2.0)) * exp(-u_flip.y / 1.4);
}

// The void: deep, palette-tinted, a nebula with dust lanes and three layers of stars (it never pulses).
vec3 stars(vec3 d, float scale, float density, float size, float seed) {
  vec2 g = vec2(atan(d.z, d.x) * scale, asin(clamp(d.y, -1.0, 1.0)) * scale);
  vec2 cell = floor(g);
  float h = hash12(cell + seed);
  if (h < density) return vec3(0.0);
  vec2 o = vec2(hash12(cell + seed + 7.1), hash12(cell + seed + 3.3)) - 0.5;
  vec2 f = fract(g) - 0.5 - o * 0.6;
  float r = size * (0.5 + hash12(cell + 9.9));
  float s = smoothstep(r, 0.0, length(f)) * (0.6 + 0.4 * sin(u_time * (1.0 + 2.0 * h) + h * 40.0));
  vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.88, 0.75), hash12(cell + 1.7));
  return tint * s * (0.4 + 1.6 * pow(hash12(cell + 5.5), 3.0));
}
vec3 voidSky(vec3 d) {
  vec3 q = d * 1.9 + vec3(0.0, 0.0, u_time * 0.004);
  float w = fbm(q * 1.3);
  float n = fbm(q * 2.1 + w * 1.9 + 3.1);
  float lanes = fbm(q * 5.0 + 17.0);
  vec3 col = u_bg * 0.8;
  col += u_c1 * 0.26 * pow(n, 2.4) + u_c0 * 0.2 * pow(max(n - 0.35, 0.0) * 1.7, 2.0) + u_c2 * 0.08 * pow(max(w - 0.45, 0.0) * 2.0, 2.0);
  col *= 0.6 + 0.4 * smoothstep(0.25, 0.7, lanes);
  col += mix(u_env_lo, u_env_hi, smoothstep(-0.3, 0.9, d.y)) * 0.035;
  col += stars(d, 220.0, 0.975, 0.11, 0.0) * 0.55 + stars(d, 90.0, 0.985, 0.08, 13.0) + stars(d, 34.0, 0.993, 0.06, 29.0) * 1.4;
  return col;
}
// A cheap void for the light seen through and in the glass (refraction bends it; no need for the fine detail).
vec3 voidCheap(vec3 d) {
  float n = 0.5 + 0.5 * sin(d.x * 2.3 + sin(d.y * 1.9 + u_time * 0.015) * 1.6) * sin(d.z * 2.1 + d.y * 1.1);
  float n2 = 0.5 + 0.5 * sin(d.y * 4.1 + d.x * 1.7 - d.z * 2.9);
  vec3 col = u_bg * 0.85 + u_c1g * 0.2 * n * n + u_c0 * 0.15 * n2 * n2 * n;
  col += stars(d, 90.0, 0.985, 0.1, 13.0) * 0.8;
  return col;
}

float ripple(vec3 p) {
  if (u_ripple.w < 0.001) return 0.0;
  float r = length(p - u_ripple.xyz);
  float front = u_ripple_t * 2.2;
  return u_ripple.w * (SCENE == 0 ? 0.018 : 0.035) * sin(r * (SCENE == 0 ? 19.0 : 26.0) - u_ripple_t * 30.0) * exp(-pow((r - front) / 0.35, 2.0)) * exp(-u_ripple_t / 0.5);
}

float map(vec3 p) {
#if SCENE == 0
  float d = 1e3;
  int nb = min(u_ball_count, 10);
  for (int i = 0; i < nb; i++) {
    d = smin(d, length(p - u_balls[i].xyz) - u_balls[i].w, u_blend_k);
  }
  return d + ripple(p);
#else
  // An endless ribbon of slats along x, each turned a little more than the last (a twist), the ribbon waving.
  float w = 0.11;
  float id = floor(p.x / w + 0.5);
  float d = 1e3;
  for (int k = 0; k < u_three; k++) {
    float i = id + float(k - 1);
    float x = i * w;
    float sc = slatScale(x);
    vec3 q = p;
    q.x -= x;
    q.y -= sin(i * 0.22 + u_time * 0.4) * 0.22;
    q.z -= cos(i * 0.17 + u_time * 0.3) * 0.15;
    q.yz = rot(u_twist * i + u_spin + flipOf(x)) * q.yz;
    float bend = 1.0 + 0.6 * u_reform * sin(i * 1.7);
    d = min(d, sdBox(q, vec3(0.012, 0.42 * bend * sc, 0.16 * sc)) - 0.006);
  }
  return d + ripple(p) * 0.5;
#endif
}

vec3 normal(vec3 p) {
  vec3 g = vec3(0.0);
  for (int a = 0; a < u_three; a++) { vec3 e = vec3(0.0); e[a] = 0.0015; g[a] = map(p + e) - map(p - e); }
  return normalize(g);
}

// Tiny glass beads and soft bokeh scattered around (directions on a sphere, so the glass refracts and
// reflects them too). Kicks make them glint; they drift slowly (and stand still in bullet time).
vec3 dust(vec3 d) {
  if (u_dust <= 0.0) return vec3(0.0);
  vec3 acc = vec3(0.0);
  for (int layer = 0; layer < u_layers; layer++) {
    float sc = layer == 0 ? 26.0 : 11.0;
    float lon = atan(d.z, d.x) + u_dust_t * (layer == 0 ? 0.02 : 0.035);
    vec2 g = vec2(lon * sc, (d.y + 0.03 * sin(u_dust_t * 0.3 + lon * 3.0)) * sc);
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = fract(sin(dot(cell + float(layer) * 17.0, vec2(127.1, 311.7))) * 43758.5453);
    if (h < (layer == 0 ? 0.7 : 0.86)) continue;
    vec2 o = vec2(fract(h * 13.7), fract(h * 71.3)) - 0.5;
    float r = layer == 0 ? 0.06 + 0.06 * fract(h * 5.1) : 0.16 + 0.14 * fract(h * 3.3);
    float dd = length(f - o * 0.6);
    float bead = layer == 0 ? smoothstep(r, r * 0.4, dd) * (0.35 + 0.65 * smoothstep(r * 0.35, r * 0.85, dd)) : smoothstep(r, r * 0.2, dd) * 0.35;
    vec3 c = fract(h * 29.0) < 0.5 ? u_rim : u_key * 0.35;
    acc += c * bead * (0.5 + 1.6 * u_dust_kick * fract(h * 41.0));
  }
  return acc * u_dust;
}

// The light the glass sees: the void and the softboxes hung in it (key above-left, rim behind, a long strip).
vec3 env(vec3 d) {
  vec3 c = voidCheap(d) * 1.5;
  c += mix(u_env_lo, u_env_mid, smoothstep(-0.6, 0.15, d.y)) * 0.35;
  c = mix(c, c + u_env_hi * 0.3, smoothstep(0.3, 0.95, d.y));
  c *= u_studio;
  vec3 kd = normalize(vec3(-0.55, 0.65, 0.5));
  float key = smoothstep(0.93, 0.975, dot(d, kd));
  vec3 bd = normalize(vec3(0.6, 0.25, -0.75));
  float rim = smoothstep(0.85, 0.95, dot(d, bd));
  float strip = smoothstep(0.035, 0.0, abs(d.y - 0.55)) * smoothstep(0.2, 0.6, d.x + 0.4);
  return c + u_key * key * (1.0 + 2.0 * u_sparkle) + u_rim * rim + u_key * strip * 0.45 + dust(d);
}

float march(vec3 ro, vec3 rd, float tmax, float sgn) {
  float t = 0.0;
  for (int i = 0; i < u_steps; i++) {
    float d = map(ro + rd * t) * sgn;
    if (d < (SCENE == 1 ? 0.0012 * (1.0 + 1.5 * t) : 0.0008 * (1.0 + t))) return t;
    t += max(d, 0.002);
    if (t > tmax) break;
  }
  return -1.0;
}

// Soap film: thin-film interference, its colours from the palette (a phase round primary → secondary → accent),
// with a little of the true spectrum. Thickness swirls over the surface and drains down it.
vec3 filmColour(vec3 p, vec3 n, float cosi) {
  vec3 q = p * 2.4 + vec3(0.0, u_film_t * 0.22, 0.0);
  float th = fbm(q + fbm(q * 1.7 + u_film_t * 0.15) * 1.6) * 1.4 + (0.5 - 0.5 * n.y) * 0.5;
  float ph = th * 6.0 * (0.7 + 0.3 * cosi) * 2.0 * PI;
  vec3 w = 0.5 + 0.5 * cos(vec3(ph, ph - 2.094, ph + 2.094));
  vec3 pal = (w.x * u_c0 + w.y * u_c1g + w.z * u_c2) / max(w.x + w.y + w.z, 1e-3);
  vec3 spec = 0.5 + 0.5 * cos(ph * vec3(1.0, 1.22, 1.45));
  vec3 c = mix(pal / max(max(pal.r, max(pal.g, pal.b)), 0.05), spec, 0.45);
  return c;
}

void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
  float aspect = u_res.x / u_res.y;
  vec3 rd = normalize(u_cam_fwd + (u_cam_right * ndc.x * aspect + u_cam_up * ndc.y) * u_tan_half);
  vec3 ro = u_cam_pos;
  vec3 bg = voidSky(rd) + dust(rd);
  bg += u_rim * 0.04 * exp(-pow(length(ndc * vec2(aspect * 0.5, 1.0)) * 1.2, 2.0));
  float tmax = SCENE == 0 ? 14.0 : 24.0;
  float t = march(ro, rd, tmax, 1.0);
  vec3 col = bg;
  if (t > 0.0) {
    vec3 p = ro + rd * t;
    vec3 n = normal(p);
    float cosi = max(dot(-rd, n), 0.0);
    float F = 0.04 + 0.96 * pow(1.0 - cosi, 5.0);
    vec3 refl = env(reflect(rd, n));
    // Refraction: march the green path through the body, refract out per channel.
    const vec3 IOR = vec3(1.47, 1.5, 1.535);
    vec3 dirIn = refract(rd, n, 1.0 / IOR.g);
    vec3 q = p - n * 0.004;
    vec3 trans = vec3(0.0);
    vec3 throughput = vec3(1.0);
    float path = 0.0;
    float escaped = 0.0;
    for (int b = 0; b <= u_bounces; b++) {
      float tin = march(q, dirIn, 3.0, -1.0);
      if (tin < 0.0) { escaped = 1.0; break; }
      vec3 pe = q + dirIn * tin;
      path += tin;
      vec3 ne = -normal(pe);
      vec3 outG = refract(dirIn, ne, IOR.g);
      // Beer: tinted glass absorbs along the path.
      vec3 absorb = exp(-(1.0 - u_tint) * path * 2.2);
      if (dot(outG, outG) > 0.0) {
        vec3 e = vec3(0.0);
        for (int c = 0; c < u_three; c++) e[c] = env(refract(dirIn, ne, IOR[c]))[c];
        float Fo = 0.04 + 0.96 * pow(1.0 - max(dot(dirIn, -ne), 0.0), 5.0);
        trans += throughput * absorb * e * (1.0 - Fo);
        throughput *= absorb * Fo;
      } else {
        throughput *= absorb;
      }
      dirIn = reflect(dirIn, ne);
      q = pe + ne * 0.004;
    }
    // Light that escaped leaves the way it's heading; light still inside after the last bounce too (no black pockets).
    trans += throughput * env(dirIn) * (0.85 + escaped);
    vec3 fc = vec3(0.0);
#if SCENE == 0
    if (u_film > 0.001) {
      // Soap film: the reflection takes the film's colours and grows (a bubble is mostly reflection), the
      // light through it takes a little of the complement.
      fc = filmColour(p, n, cosi);
      float Ff = mix(F, 0.22 + 0.78 * F, u_film);
      refl *= mix(vec3(1.0), fc * 1.6, u_film);
      trans *= mix(vec3(1.0), vec3(1.0) - fc * 0.35, u_film * 0.6);
      F = Ff;
    }
#endif
    col = mix(trans, refl, F);
#if SCENE == 0
    // The film's sheen: lit by the whole sky, not just what it reflects (the void is dark), strongest at the edges.
    if (u_film > 0.001) col += fc * u_film * (0.1 + 0.6 * F) * (0.7 + 0.3 * u_studio);
#endif
    // a caustic-like inner glow where the body is thin
    col += u_rim * 0.08 * exp(-path * 6.0);
#if SCENE == 0
    // Drop: a light swells inside the bubbles.
    col += mix(u_c0, u_c1g, 0.5 + 0.5 * n.y) * u_inner * 0.5 * (1.0 - F) * (0.4 + 0.6 * exp(-path * 1.5));
#else
    // Ribbon: a wave's crest lights its slats; the beat lights every slat's edge a moment.
    float cr = 0.0;
#if SCENE == 1
    cr = crestOf(p.x);
#else
    cr = pow(0.5 + 0.5 * cos(2.0 * PI * (p.x / u_crest.y + u_crest.z)), 6.0);
#endif
    float edge = pow(1.0 - cosi, 3.0);
    col += mix(u_c0, u_c2, 0.4) * (cr * 0.35 + u_beat * 0.25 * edge);
    // The endless ribbon fades into the void with distance (thin far slats would alias).
    col = mix(col, bg, smoothstep(SCENE == 1 ? 9.0 : 6.0, SCENE == 1 ? 18.0 : 12.0, t));
#endif
  }
  frag = vec4(col, 1.0);
}
