#version 300 es
precision highp float;
// Voyage raymarch (Mandelbox). Renders at a reduced resolution with a
// sub-pixel jitter; resolve.frag accumulates the frames to full resolution.
// Output: rgb = shaded colour (HDR), a = hit distance (large for sky).
//
// Space is bent before the fractal is sampled (corkscrew on beats + a slow
// melting warp, the warp mirrored on the CPU for the flight planner). Rays
// that leave the fractal meet the chosen backdrop (backdrop.glsl): Void
// (stars), City (a curved world of land and cities on the inside of a
// cylinder) or Ocean (the same cylinder covered by rolling swells).
uniform vec2 u_res;
uniform vec2 u_jitter;
uniform vec3 u_cam_pos;
uniform vec3 u_cam_right;
uniform vec3 u_cam_up;
uniform vec3 u_cam_fwd;
uniform float u_tan_half;
uniform float u_aspect;
// Fractal
uniform float u_scale;
uniform float u_min_r2;
uniform float u_fold;
uniform int u_iters;
// Space bending
uniform float u_warp_amp;    // melt amplitude (world units)
uniform float u_warp_freq;
uniform float u_twist;       // fractal corkscrew (rad per world unit ahead of the camera)
uniform float u_lip;         // distance-bound correction for the bending
uniform vec4 u_frac_xf;      // the fractal's place in the world: offset xyz, scale w (it swells in wide shots, D101)
// Backdrop
uniform int u_backdrop;      // 0 Void, 1 City, 2 Ocean
uniform float u_land_r;      // cylinder radius
uniform float u_land_cy;     // axis height (axis along z through (0, cy))
uniform int u_land_steps;    // backdrop march budget (quality)
uniform float u_land_fog;    // aerial perspective density
uniform sampler2D u_land_tex; // baked City layout (landbake.frag)
uniform float u_zspan;       // z range the layout texture covers
uniform highp sampler2DArray u_tex_detail;  // City materials (textures.ts)
uniform highp sampler2DArray u_tex_aerial;  // City aerial imagery, A = vegetation height
uniform float u_tex;         // 0 until the City textures are loaded, then 1 (fades in)
uniform int u_q;             // quality: 0 low, 1 medium, 2 high
uniform sampler2D u_height_tex; // baked City heights (heightbake.frag)
uniform float u_hbaked;      // 1 once the height field is baked
uniform vec4 u_waves[8];     // wave bands (angle, wavelength, amplitude, steepness)
uniform int u_wave_n;        // bands for shading (quality)
uniform int u_wave_march;    // bands for the sea's march
uniform int u_shadow_n;      // soft-shadow taps (quality)
uniform int u_ao_n;          // horizon AO taps (quality)
// March budget
uniform int u_steps;
uniform float u_detail;      // surface epsilon in pixels
uniform float u_far;
uniform float u_ao_on;
// Look
uniform vec3 u_sun;
uniform vec3 u_bg;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform float u_time;
uniform float u_pulse;       // bass hit envelope: emissive veins
uniform float u_glow;        // energy glow (intensity / build)
uniform float u_shimmer;     // highs: iridescent sheen
uniform float u_fog;
uniform float u_light;       // overall light (fade in/out)
out vec4 frag;
//#include noise

float deIt(vec3 pos, int iters) {
  vec4 p = vec4(pos, 1.0);
  vec4 p0 = p;
  float maxK = 1.0 / u_min_r2;
  vec4 s = vec4(vec3(u_scale), abs(u_scale));
  for (int i = 0; i < 16; i++) {
    if (i >= iters) break;
    p.xyz = clamp(p.xyz, -u_fold, u_fold) * 2.0 - p.xyz;
    float r2 = dot(p.xyz, p.xyz);
    p *= clamp(1.0 / max(r2, 1e-6), 1.0, maxK);
    p = p * s + p0;
  }
  return length(p.xyz) / abs(p.w);
}

// Orbit trap: min |x|,|y|,|z| and min r² over the iterations.
vec4 trap(vec3 pos) {
  vec4 p = vec4(pos, 1.0);
  vec4 p0 = p;
  float maxK = 1.0 / u_min_r2;
  vec4 s = vec4(vec3(u_scale), abs(u_scale));
  vec4 t = vec4(1e9);
  for (int i = 0; i < 16; i++) {
    if (i >= u_iters) break;
    p.xyz = clamp(p.xyz, -u_fold, u_fold) * 2.0 - p.xyz;
    float r2 = dot(p.xyz, p.xyz);
    p *= clamp(1.0 / max(r2, 1e-6), 1.0, maxK);
    if (i > 0) t = min(t, vec4(abs(p.xyz), r2));
    p = p * s + p0;
  }
  return t;
}

// Bend the fractal's space (the landscape is never bent): a corkscrew about
// the view axis that kicks on beats (zero at the camera, so the flight never
// clips), then the slow melting warp (mirrored on the CPU for the planner).
vec3 bend(vec3 p) {
  vec3 rel = p - u_cam_pos;
  float along = max(dot(rel, u_cam_fwd), 0.0);
  float ang = u_twist * along;
  float x = dot(rel, u_cam_right), y = dot(rel, u_cam_up);
  float c = cos(ang), s = sin(ang);
  rel += u_cam_right * ((c * x - s * y) - x) + u_cam_up * ((s * x + c * y) - y);
  p = u_cam_pos + rel;
  return p + u_warp_amp * sin(p.yzx * u_warp_freq + vec3(u_time * 0.35, u_time * 0.29, u_time * 0.41));
}

// World → the fractal's own space (scaled about its lifted centre).
vec3 fracSpace(vec3 p) { return (p - u_frac_xf.xyz) / u_frac_xf.w; }
float de(vec3 p) { return deIt(fracSpace(bend(p)), u_iters) * u_lip * u_frac_xf.w; }

// Stone colour (palette overhaul, D67): how much of the albedo is palette
// colour, how far its value is normalised, the value it is normalised to.
#define STONE_TINT 0.78
#define STONE_NORM 0.6
#define STONE_VALUE 0.5
#define STONE_GAIN_MAX 3.0
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

#define SEA_TINT 0.7

/** A colour at a given luminance (gain capped so dark blues stay sane). */
vec3 atValue(vec3 c, float v) {
  return c * clamp(v / max(dot(c, LUMA), 1e-3), 0.0, STONE_GAIN_MAX);
}

/** Mix two colours keeping chroma (distance from grey) at the ends' average. */
vec3 keepChroma(vec3 a, vec3 b, float t) {
  vec3 m = mix(a, b, t);
  float la = dot(a, LUMA), lb = dot(b, LUMA), lm = dot(m, LUMA);
  float want = mix(length(a - la), length(b - lb), t);
  float have = length(m - lm);
  return max(vec3(lm) + (m - lm) * min(want / max(have, 1e-4), 4.0), 0.0);
}

vec3 sky(vec3 rd) {
  float h = rd.y;
  vec3 c = mix(u_bg * 1.4 + u_c0 * 0.08, u_bg + u_c1 * 0.34, smoothstep(-0.6, 0.9, h));
  float n = snoise(rd * 2.2 + vec3(0.0, 0.0, u_time * 0.01)) * 0.5 + 0.5;
  float n2 = snoise(rd * 6.0 - vec3(u_time * 0.015)) * 0.5 + 0.5;
  c += mix(u_c1, u_c0, n2) * pow(n, 3.0) * 0.26;
  float s = max(dot(rd, u_sun), 0.0);
  c += u_c3 * (pow(s, 90.0) * 3.0 + pow(s, 8.0) * 0.35 + pow(s, 2.0) * 0.06);
  return c;
}

//#include backdrop

void main() {
  vec2 fc = gl_FragCoord.xy + u_jitter;
  vec2 ndc = fc / u_res * 2.0 - 1.0;
  vec3 rd = normalize(u_cam_fwd + ndc.x * u_tan_half * u_aspect * u_cam_right + ndc.y * u_tan_half * u_cam_up);
  vec3 ro = u_cam_pos;
  float pix = 2.0 * u_tan_half / u_res.y;
  float t = 0.0;
  float d = 1.0;
  float glow = 0.0;
  bool hit = false;
  int i = 0;
  for (; i < 400; i++) {
    if (i >= u_steps) break;
    d = de(ro + rd * t);
    float eps = pix * u_detail * max(t, 0.02);
    // Near misses (rays grazing edges) accumulate a halo.
    glow += exp(-60.0 * d / max(t, 0.02));
    if (d < eps) { hit = true; break; }
    t += d * 0.92;
    if (t > u_far) break;
  }
  // Ran out of steps close to the surface: shade it as a hit.
  if (!hit && t < u_far) hit = true;
  float stepFrac = float(i) / float(u_steps);
  vec3 col;
  float tOut = t;
  if (hit) {
    vec3 p = ro + rd * t;
    float e = max(pix * max(t, 0.02) * 0.5, 1e-5);
    vec2 k = vec2(1.0, -1.0);
    vec3 n = normalize(k.xyy * de(p + k.xyy * e) + k.yyx * de(p + k.yyx * e)
                     + k.yxy * de(p + k.yxy * e) + k.xxx * de(p + k.xxx * e) + vec3(0.0, 1e-6, 0.0));
    // Step-count occlusion, floored: rays that run out of steps on a grazing
    // (warped) surface must not turn into black cracks.
    float ao = max(pow(1.0 - stepFrac, 1.6), 0.3);
    if (u_ao_on > 0.5) {
      float h1 = 0.015 + t * 0.03, h2 = 0.05 + t * 0.1;
      ao *= clamp(0.3 + 0.35 * (de(p + n * h1) / h1 + de(p + n * h2) / h2), 0.0, 1.0);
    }
    vec4 tr = trap(fracSpace(bend(p)));
    float edge = min(tr.x, min(tr.y, tr.z));
    float band = clamp(sqrt(tr.w), 0.0, 1.0);
    // Bands pick between the two core colours with a chroma-keeping blend
    // (an RGB average of two distant hues greys out: Aurora, Neon).
    vec3 tint = keepChroma(u_c1, u_c0, smoothstep(0.45, 0.65, band));
    // Palette-coloured stone: the tint at a fixed value (so every palette
    // lights the same), mixed with a little grey stone; the bands' value
    // variation keeps the forms reading.
    float tl = dot(tint, LUMA);
    vec3 tintV = tint * clamp(STONE_VALUE / max(tl, 1e-3), 0.0, STONE_GAIN_MAX);
    vec3 albedo = mix(vec3(0.66, 0.64, 0.61), mix(tint, tintV, STONE_NORM), STONE_TINT) * (0.9 + 0.2 * band);
    float dif = max(dot(n, u_sun), 0.0);
    float head = max(dot(n, -rd), 0.0);
    vec3 amb = sky(n) * 1.6;
    col = albedo * (dif * 1.5 * mix(vec3(1.0), u_c3, 0.3) + amb * 0.4 + head * 0.18) * ao;
    // Specular glint from the sun.
    vec3 hv = normalize(u_sun - rd);
    col += u_c3 * pow(max(dot(n, hv), 0.0), 40.0) * 0.6 * ao;
    // Iridescent sheen at grazing angles, stronger on the highs.
    float fres = pow(1.0 - head, 3.0);
    vec3 irid = hueRotate(mix(u_c3, u_c1, 0.5), (fres * 1.6 + band * 1.2 + u_time * 0.08) * 70.0 - 35.0);
    col += irid * fres * (0.18 + 0.9 * u_shimmer) * ao;
    // Emissive veins along the fine detail, kicked by bass hits.
    float vein = smoothstep(0.045, 0.0, edge);
    col += u_c2 * vein * (0.04 + 1.4 * u_pulse + 0.5 * u_glow) * ao;
    col *= u_light;
    float fog = 1.0 - exp(-t * u_fog);
    col = mix(col, envColour(rd), fog);
  } else {
    // Out of the fractal: the backdrop.
    col = backdrop(ro, rd, pix, tOut);
  }
  // Edge halo.
  col += mix(u_c2, u_c3, 0.5) * min(glow * 0.006, 0.6) * (0.08 + 0.6 * u_glow + 1.0 * u_pulse) * u_light;
  // Guard: a NaN here would live on in the temporal history.
  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  if (isnan(tOut) || isinf(tOut)) tOut = 1000.0;
  frag = vec4(max(col, vec3(0.0)), tOut);
}
