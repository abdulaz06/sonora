#version 300 es
precision highp float;
precision highp sampler2DShadow;
// Echo android: the suited figure in its helmet (android.ts). Materials:
// wool for the suit (a soft sheen at grazing angles, a fine twill, a pressed
// crease down the trousers, seams), cotton for the shirt, silk for the tie,
// polished leather shoes, glossy lacquer (the Mask helmet's shell), chrome
// tinted by the palette (helmets, frames, gloves), and the visors: dark
// mirrors with an LED matrix behind them that glows on hits (the Glow option
// scales it). Detail lives in each piece's own space (metres; x across, y
// along, z out of the surface).
// Light: a camera-relative studio (a key softbox with a soft shadow map, a fill,
// two rim strips tinted by the palette, a top panel, a soft overhead dome) in
// GGX, the same panels in the reflections, contact occlusion from capsules
// round the limbs and the floor.
in vec3 v_wpos;
in vec3 v_wnrm;
in vec3 v_tex;
in vec4 v_half;
in vec3 v_bend;                   // bend at the bone's start joint, at its end joint, share along the bone
flat in vec3 v_info;
in float v_ao;
uniform vec3 u_eye;
uniform mat4 u_view;
uniform float u_mirror;
uniform float u_alpha;
uniform float u_emit;
uniform float u_time;
uniform float u_kick;
uniform vec4 u_caps[22];          // 11 capsules: (a, radius), (b, 0)
uniform vec3 u_c_primary;
uniform vec3 u_c_secondary;
uniform vec3 u_c_accent;
uniform vec3 u_c_highlight;
uniform vec3 u_c_bg;
uniform float u_ghost;            // > 0: an echo of the body, light only
uniform vec3 u_ghost_col;
uniform sampler2DShadow u_shadow;
uniform mat4 u_light_vp;
uniform vec3 u_key_dir;
uniform float u_shadow_on;
out vec4 frag;

const float PI = 3.14159265;
const int P_HEM = 0, P_JACKET = 1, P_CHEST = 2, P_NECK = 3, P_HELMET = 4, P_SHIRT = 5, P_SLEEVE = 6, P_LAPEL = 7, P_GLOVE = 8,
  P_THIGH = 9, P_SHIN = 10, P_SHOE = 11, P_POD = 12, P_VISOR = 13, P_FACE = 14, P_FINGER = 15, P_TIE = 16, P_BUTTON = 17, P_COLLAR = 18;
const int M_CHROME = 0, M_METAL = 1, M_TRIM = 2, M_VISOR = 3, M_CLOTH = 4, M_SHIRT = 5, M_SILK = 6, M_LEATHER = 7, M_LACQUER = 8;

float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
// 1 inside a groove of width w at distance d (anti-aliased over one footprint).
float groove(float d, float w, float fw) { return 1.0 - smoothstep(w * 0.5, w * 0.5 + fw, d); }

struct Detail { float h; float rough; float cavity; float led; float zone; float tone; };
float sdRoundRect(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

Detail detail(vec3 t, vec3 hs, float seed, int part, int mat, float fw) {
  Detail o = Detail(0.0, 0.0, 0.0, 0.0, 0.0, 1.0);
  float fineK = 1.0 - smoothstep(0.0006, 0.002, fw);
  vec3 q = t + seed * 17.0;
  bool front = t.z > hs.z * 0.3;
  float W = max(0.0012, fw * 1.1);
  if (mat == M_CLOTH) {
    // Wool: a fine twill (the diagonal ribs catch the light, and tint the cloth a touch), long soft drape folds, and
    // folds that gather where a joint bends (elbows and the waist fold to the front, knees to the back).
    float tw = sin((t.x * 0.7 + t.y) * 2400.0 + sin(t.x * 900.0) * 0.6);
    o.h += tw * 0.000018 * fineK + (fbm(q * 9.0) - 0.5) * 0.0008;
    o.tone = 1.0 + tw * 0.05 * fineK + (vnoise(q * 160.0) - 0.5) * 0.08;
    o.rough += (vnoise(q * 40.0) - 0.5) * 0.08;
    float ang = atan(t.z, t.x);
    bool leg = part == P_THIGH || part == P_SHIN;
    o.h += (vnoise(vec3(ang * 2.2, t.y * 3.0, seed * 5.0)) - 0.5) * (leg || part == P_SLEEVE ? 0.004 : 0.0016);
    float wS = v_bend.x * (1.0 - smoothstep(0.0, 0.35, v_bend.z));
    float wE = v_bend.y * smoothstep(0.62, 1.0, v_bend.z);
    float inner = smoothstep(-0.4, 0.9, (leg ? -1.0 : 1.0) * t.z / max(hs.z, 1e-3));
    float nf = vnoise(vec3(ang * 1.7, t.y * 12.0, seed * 9.0));
    float folds = sin(t.y * 115.0 + nf * 5.0) * 0.6 + sin(t.y * 64.0 + ang * 2.0 + nf * 3.0) * 0.4;
    float fw2 = clamp(wS + wE, 0.0, 1.0) * (0.3 + 0.7 * inner);
    o.h += folds * 0.0028 * fw2;
    o.cavity = max(o.cavity, max(-folds, 0.0) * fw2 * 0.4);
    if (part == P_LAPEL) {
      // Pick stitching along the lapel's edge, the flaps' edges.
      float d = abs(abs(t.x) - (hs.x - 0.0025));
      float st = groove(d, 0.0007, fw) * step(0.5, fract(t.y / 0.004)) * step(hs.z * 0.3, t.z);
      o.h -= st * 0.0002; o.cavity = max(o.cavity, st * 0.6);
    }
    if ((part == P_THIGH || part == P_SHIN) && front) {
      // The pressed crease down the front of each leg.
      float cr = 1.0 - smoothstep(0.0, 0.006, abs(t.x));
      o.h += cr * 0.0012;
    }
    if (part == P_CHEST || part == P_JACKET || part == P_HEM) {
      // The back seam; pocket flaps on the hem; a breast pocket.
      float seam = groove(abs(t.x), W, fw) * step(t.z, -hs.z * 0.3);
      o.h -= seam * 0.0005; o.cavity = max(o.cavity, seam * 0.5);
      if (part == P_HEM && front) {
        float flap = groove(abs(t.y - 0.0), W, fw) * step(0.04, abs(t.x)) * step(abs(t.x), 0.11);
        o.h -= flap * 0.0006; o.cavity = max(o.cavity, flap * 0.6);
      }
      if (part == P_CHEST && front) {
        float pk = groove(abs(t.y - 0.02), W, fw) * step(0.07, t.x) * step(t.x, 0.12);
        o.h -= pk * 0.0005; o.cavity = max(o.cavity, pk * 0.5);
      }
    }
    if (part == P_SLEEVE) {
      // Two buttons at the cuff.
      vec2 bp = vec2(t.y - hs.y * 0.7, abs(t.z) - 0.0);
      float btn = (1.0 - smoothstep(0.003, 0.003 + fw, length(vec2(t.y - hs.y * 0.72, t.x - 0.02)))) * step(hs.x * 0.6, t.z);
      o.h += btn * 0.0008; o.cavity = max(o.cavity, btn * 0.3);
      bp.x += 0.0;
    }
  } else if (mat == M_SHIRT) {
    // Cotton poplin: a fine plain weave.
    o.h += (vnoise(q * 300.0) - 0.5) * 0.00002 * fineK + sin(t.x * 3000.0) * sin(t.y * 3000.0) * 0.000006 * fineK;
    o.tone = 1.0 + (vnoise(q * 90.0) - 0.5) * 0.03;
    if (part == P_SHIRT && front) {
      // The placket down the middle, small buttons on it.
      float pl = groove(abs(abs(t.x) - 0.006), 0.0008, fw);
      o.h -= pl * 0.0003;
      float bt = 1.0 - smoothstep(0.0018, 0.0018 + fw, length(vec2(t.x, mod(t.y + 0.004, 0.028) - 0.014)));
      o.h += bt * 0.0004;
    }
  } else if (mat == M_SILK) {
    // Silk: fine diagonal satin stripes.
    float st = sin((t.x * 0.8 + t.y) * 900.0);
    o.rough += st * 0.06;
    o.h += st * 0.000008 * fineK;
  } else if (mat == M_CHROME) {
    // Chrome: polish marks, the face plate's slit, the pods' rings, the glove's segment lines.
    o.rough += (fbm(q * 60.0) - 0.5) * 0.04;
    if (part == P_FACE && front && hs.y > 0.035) {
      float slit = groove(abs(t.y + 0.012), 0.0025, fw) * step(abs(t.x), 0.022);
      o.h -= slit * 0.002; o.cavity = max(o.cavity, slit);
    }
    if (part == P_POD && front) {
      float rr = length(t.xy / hs.xy);
      float ring = groove(abs(rr - 0.72), 0.06, fw * 8.0);
      o.h -= ring * 0.0006; o.cavity = max(o.cavity, ring * 0.6);
    }
    if (part == P_GLOVE) {
      float seg = groove(abs(fract(t.y / 0.012) - 0.5) * 0.012, 0.0009, fw);
      o.h -= seg * 0.0004; o.cavity = max(o.cavity, seg * 0.5);
    }
  } else if (mat == M_VISOR) {
    o.zone = 1.0;
  } else if (mat == M_LACQUER && part == P_HELMET) {
    // The Mask helmet: one dark visor over the face, in the shell's own curve; a fine seam round it; the LEDs behind.
    float d = sdRoundRect(t.xy - vec2(0.0, -0.012), vec2(0.064, 0.074), 0.032);
    o.zone = (1.0 - smoothstep(-0.002, 0.002, d)) * smoothstep(0.03, 0.06, t.z);
    float seam = groove(abs(d), 0.0016, fw) * smoothstep(0.03, 0.06, t.z);
    o.h -= seam * 0.0008; o.cavity = max(o.cavity, seam * 0.8);
  } else if (mat == M_LEATHER) {
    o.rough += (vnoise(q * 120.0) - 0.5) * 0.06;
    // Toe cap seam.
    float tc = groove(abs(t.y - hs.y * 0.45), W, fw) * step(0.0, t.z);
    o.h -= tc * 0.0004; o.cavity = max(o.cavity, tc * 0.4);
  }
  return o;
}

// Mikkelsen bump: perturb the normal by a height field via screen-space derivatives.
vec3 bump(vec3 p, vec3 n, float h) {
  vec3 dpdx = dFdx(p), dpdy = dFdy(p);
  float dhdx = dFdx(h), dhdy = dFdy(h);
  vec3 r1 = cross(dpdy, n), r2 = cross(n, dpdx);
  float det = dot(dpdx, r1);
  vec3 b = abs(det) * n - sign(det) * (dhdx * r1 + dhdy * r2);
  return dot(b, b) > 1e-20 ? normalize(b) : n;
}

float D_GGX(float NoH, float a) { float a2 = a * a; float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float V_Smith(float NoV, float NoL, float a) { float k = a * 0.5; return 0.25 / max((NoV * (1.0 - k) + k) * (NoL * (1.0 - k) + k), 1e-4); }
float pow5(float x) { float y = clamp(x, 0.0, 1.0); float y2 = y * y; return y2 * y2 * y; }
vec3 F_Schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow5(1.0 - c); }

// The studio, relative to the camera.
vec3 camR, camU, camB, keyD, fillD, rim1D, rim2D;
vec3 keyC, fillC, rim1C, rim2C, topC, horizonC, floorC;

// A rectangular softbox in direction c (gnomonic: half extents `size` along u, v), softened by roughness.
float panel(vec3 r, vec3 c, vec3 u, vec3 v, vec2 size, float ro) {
  float d = dot(r, c);
  if (d <= 0.05) return 0.0;
  vec2 q = vec2(dot(r, u), dot(r, v)) / d;
  vec2 e = abs(q) - size;
  float soft = 0.015 + ro * 0.7;
  return smoothstep(soft, -soft, max(e.x, e.y));
}
vec3 env(vec3 r, float ro) {
  // A dark stage under a soft overhead dome, a faintly lit horizon, and the softboxes.
  vec3 c = mix(floorC, horizonC, smoothstep(-0.3, 0.05, r.y));
  c += vec3(0.16) * exp(-pow((r.y - 0.06) / 0.12, 2.0));
  c = mix(c, topC * 0.42, smoothstep(0.12, 0.85, r.y));
  float k = 1.0 / (1.0 + ro * 6.0);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 ku = normalize(cross(up, keyD)), kv = cross(keyD, ku);
  c += keyC * 1.5 * panel(r, keyD, ku, kv, vec2(0.62, 0.45), ro) * k;
  vec3 r1u = normalize(cross(up, rim1D)), r2u = normalize(cross(up, rim2D));
  c += rim1C * 2.0 * panel(r, rim1D, r1u, cross(rim1D, r1u), vec2(0.07, 0.75), ro) * k;
  c += rim2C * 2.0 * panel(r, rim2D, r2u, cross(rim2D, r2u), vec2(0.07, 0.75), ro) * k;
  c += topC * 1.3 * panel(r, up, camR, camB, vec2(0.85, 0.3), ro) * k;
  return c;
}
vec3 light(vec3 n, vec3 v, vec3 l, vec3 col, vec3 alb, vec3 f0, float a, float metal) {
  float NoL = max(dot(n, l), 0.0);
  if (NoL <= 0.0) return vec3(0.0);
  vec3 hh = normalize(l + v);
  float NoH = max(dot(n, hh), 0.0), NoV = max(dot(n, v), 1e-3), VoH = max(dot(v, hh), 0.0);
  vec3 F = F_Schlick(f0, VoH);
  // Bounded: a grazing highlight on a near-mirror would overflow the half-float buffer.
  vec3 spec = min(D_GGX(NoH, a) * V_Smith(NoV, NoL, a), 120.0) * F;
  vec3 diff = (1.0 - F) * (1.0 - metal) * alb / PI;
  return (diff + spec) * col * NoL;
}
// Cloth sheen (Charlie-like): fibres catch light at grazing angles, both toward and away from the light.
float sheenLobe(vec3 n, vec3 v, vec3 l) {
  float NoL = max(dot(n, l), 0.0);
  vec3 hh = normalize(l + v);
  float sinH = sqrt(max(1.0 - pow(max(dot(n, hh), 0.0), 2.0), 0.0));
  return pow(sinH, 6.0) * NoL;
}

const vec2 POISSON[16] = vec2[](vec2(-0.94201624, -0.39906216), vec2(0.94558609, -0.76890725), vec2(-0.094184101, -0.92938870), vec2(0.34495938, 0.29387760),
  vec2(-0.91588581, 0.45771432), vec2(-0.81544232, -0.87912464), vec2(-0.38277543, 0.27676845), vec2(0.97484398, 0.75648379),
  vec2(0.44323325, -0.97511554), vec2(0.53742981, -0.47373420), vec2(-0.26496911, -0.41893023), vec2(0.79197514, 0.19090188),
  vec2(-0.24188840, 0.99706507), vec2(-0.81409955, 0.91437590), vec2(0.19984126, 0.78641367), vec2(0.14383161, -0.14100790));
// The key light's soft shadow (the body on itself), from the unreflected position.
float shadowAt(vec3 p, vec3 n) {
  if (u_shadow_on < 0.5) return 1.0;
  vec4 lp = u_light_vp * vec4(p + n * 0.006, 1.0);
  vec3 s = lp.xyz / lp.w * 0.5 + 0.5;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  vec2 tx = 1.0 / vec2(textureSize(u_shadow, 0));
  float sum = 0.0;
  for (int i = 0; i < 16; i++) sum += texture(u_shadow, vec3(s.xy + POISSON[i] * tx * 2.0, s.z - 0.0006));
  return sum / 16.0;
}
// Contact occlusion from the other limbs (capsules); a surface never shadows itself here (it faces away from its own).
float capsAO(vec3 p, vec3 n) {
  float ao = 1.0;
  for (int i = 0; i < 11; i++) {
    vec3 a = u_caps[i * 2].xyz, b = u_caps[i * 2 + 1].xyz;
    float r = u_caps[i * 2].w;
    vec3 ba = b - a;
    float h = clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    vec3 D = a + ba * h - p;
    float d = length(D);
    if (d < r * 1.2) continue;
    ao *= 1.0 - 1.1 * clamp(dot(n, D / d), 0.0, 1.0) * (r * r) / (d * d);
  }
  return clamp(ao, 0.15, 1.0);
}

void main() {
  int mat = int(v_info.x + 0.5), part = int(v_info.y + 0.5);
  // The jacket is open below its button: the hem parts down the front (the lining shows inside).
  if (part == P_HEM && v_tex.z > v_half.z * 0.15) {
    float yn = clamp((v_tex.y + v_half.y) / (2.0 * v_half.y), 0.0, 1.0);
    if (abs(v_tex.x) < pow(1.0 - yn, 1.4) * 0.095) discard;
  }
  vec3 p = v_wpos;
  vec3 ng = normalize(v_wnrm);
  vec3 v = normalize(u_eye - p);
  if (dot(ng, v) < -0.2) ng = -ng;
  float fw = length(fwidth(v_tex));
  Detail dt = detail(v_tex, v_half.xyz, v_half.w, part, mat, fw);
  vec3 n = bump(p, ng, dt.h);
  vec3 emitCol = mix(u_c_primary, u_c_highlight, 0.4) * 2.2;
  float flare = 1.0 + 1.4 * u_kick;
  if (u_ghost > 0.0) {
    // An echo: a rim of light (the visor brighter), added (no surface).
    float NoVg = abs(dot(n, v));
    vec3 c = u_ghost_col * (0.01 + 0.6 * pow(max(1.0 - NoVg, 0.0), 3.0)) + (mat == M_VISOR ? u_ghost_col * 0.6 : vec3(0.0));
    frag = vec4(any(isnan(c)) ? vec3(0.0) : min(c * u_ghost, vec3(20.0)), 0.0);
    return;
  }

  camR = vec3(u_view[0][0], u_view[1][0], u_view[2][0]);
  camU = vec3(u_view[0][1], u_view[1][1], u_view[2][1]);
  camB = vec3(u_view[0][2], u_view[1][2], u_view[2][2]);
  keyD = u_key_dir;
  if (u_mirror > 0.5) keyD.y = -keyD.y;
  fillD = normalize(camR * 0.7 + vec3(0.0, -0.05, 0.0) + camB * 0.7);
  rim1D = normalize(camR * 0.85 + vec3(0.0, 0.35, 0.0) - camB * 0.6);
  rim2D = normalize(-camR * 0.85 + vec3(0.0, 0.25, 0.0) - camB * 0.6);
  keyC = vec3(1.0, 0.97, 0.93) * 3.6;
  fillC = vec3(0.62, 0.7, 0.85) * 0.4;
  rim1C = mix(vec3(1.0), mix(u_c_accent, u_c_highlight, 0.3), 0.55) * 2.4;
  rim2C = mix(vec3(1.0), mix(u_c_primary, u_c_secondary, 0.4), 0.55) * 2.0;
  topC = vec3(0.9, 0.93, 1.0);
  horizonC = u_c_bg * 1.2 + mix(u_c_primary, u_c_secondary, 0.5) * 0.04;
  floorC = u_c_bg * 0.5;

  // The unreflected surface (shadow and occlusion are computed there).
  vec3 pu = p, nu = n;
  if (u_mirror > 0.5) { pu.y = -pu.y; nu.y = -nu.y; }
  float sh = shadowAt(pu, nu);
  float ao = v_ao * capsAO(pu, nu) * (1.0 - dt.cavity * 0.6);
  ao *= 0.55 + 0.45 * smoothstep(0.0, 0.25, pu.y);

  // Materials. The chrome takes the palette's colour (every song recolours the helmets and gloves).
  vec3 tintC = normalize(u_c_primary + vec3(0.04)) * 1.55;
  vec3 chrome = clamp(mix(vec3(0.82), tintC * 0.86, 0.5), 0.0, 1.0);
  vec3 alb; float metal = 0.0, rough, clear = 0.0, sheen = 0.0;
  if (mat == M_CHROME) { alb = chrome; metal = 1.0; rough = 0.08; }
  else if (mat == M_METAL) { alb = vec3(0.07, 0.072, 0.078); metal = 1.0; rough = 0.35; }
  else if (mat == M_TRIM) { alb = chrome * 0.8; metal = 1.0; rough = 0.2; }
  else if (mat == M_VISOR) { alb = vec3(0.004); rough = 0.04; clear = 1.0; }
  else if (mat == M_CLOTH) { alb = vec3(0.016, 0.016, 0.018); rough = 0.85; sheen = 1.0; }
  else if (mat == M_SHIRT) { alb = vec3(0.78, 0.77, 0.75); rough = 0.75; sheen = 0.4; }
  else if (mat == M_SILK) { alb = vec3(0.012, 0.012, 0.014); rough = 0.32; sheen = 0.5; }
  else if (mat == M_LEATHER) { alb = vec3(0.016, 0.015, 0.015); rough = 0.26; clear = 0.6; }
  else { alb = vec3(0.008); rough = 0.12; clear = 1.0; }
  rough = clamp(rough + dt.rough, 0.04, 0.95);
  alb *= dt.tone;
  // Inside the parted hem: the lining, a touch lighter and silkier than the wool.
  if (part == P_HEM && dot(normalize(v_wnrm), v) < -0.2) { alb = vec3(0.03, 0.028, 0.03); rough = 0.4; sheen = 0.4; }
  alb *= 1.0 - dt.cavity * 0.7;
  vec3 f0 = mix(vec3(0.04), alb, metal);
  float a = rough * rough;
  float NoV = max(dot(n, v), 1e-3);
  vec3 r = reflect(-v, n);

  vec3 col = light(n, v, keyD, keyC, alb, f0, max(a, 0.012), metal) * sh;
  col += light(n, v, fillD, fillC, alb, f0, max(a, 0.05), metal);
  col += light(n, v, rim1D, rim1C, alb, f0, max(a, 0.03), metal);
  col += light(n, v, rim2D, rim2C, alb, f0, max(a, 0.03), metal);
  col += light(n, v, vec3(0.0, 1.0, 0.0), topC * 0.7, alb, f0, max(a, 0.05), metal) * (0.6 + 0.4 * sh);
  vec3 amb = mix(floorC * 2.0, topC * 0.05 + horizonC * 0.4, n.y * 0.5 + 0.5);
  if (mat == M_SHIRT) {
    // Cotton scatters light a little round its form (a soft wrap, never a hard terminator).
    col += alb * keyC * 0.05 * max(0.0, (dot(n, keyD) + 0.5) / 1.5) * mix(0.5, 1.0, sh);
  }
  vec3 Fe = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow5(1.0 - NoV);
  col += amb * alb * (1.0 - metal) * ao;
  // (Chrome reflects the studio at 0.6: a real helmet shows its highlights, it doesn't glow like a lamp in the dark.)
  col += env(r, rough) * Fe * mix(1.0, ao, 0.7) * mix(1.0, sh, 0.35) * (mat == M_CHROME ? 0.6 : 1.0);
  if (sheen > 0.0) {
    // The fibres' sheen from every light (a soft edge round the suit's silhouette, never a shine).
    vec3 sc = vec3(0.09) * sheen;
    col += sc * (keyC * sheenLobe(n, v, keyD) * sh + rim1C * sheenLobe(n, v, rim1D) + rim2C * sheenLobe(n, v, rim2D) + topC * 0.6 * sheenLobe(n, v, vec3(0.0, 1.0, 0.0))) * ao;
  }
  if (clear > 0.0) {
    // A clear coat: a crisp second reflection of the softboxes (leather, lacquer, the visor glass).
    float Fc = 0.04 + 0.96 * pow5(1.0 - max(dot(ng, v), 0.0));
    vec3 rc = reflect(-v, normalize(mix(ng, n, 0.3)));
    col = col * (1.0 - Fc * clear) + (env(rc, 0.03) * mix(1.0, sh, 0.4) + light(n, v, keyD, keyC, vec3(0.0), vec3(1.0), 0.003, 0.0) * sh * 0.05) * Fc * clear * mix(1.0, ao, 0.6);
  }
  col *= mix(1.0, ao, 0.4);

  if (dt.zone > 0.0) {
    // LEDs set 5 mm behind the dark glass (they shift against it as the head turns): a fine dot matrix, faint, glowing
    // on hits (kicks flare it; the Glow option scales it), a slow sweep across, a soft bloom of light in the glass.
    vec3 dp1 = dFdx(p), dp2 = dFdy(p);
    vec2 du1 = dFdx(v_tex.xy), du2 = dFdy(v_tex.xy);
    vec3 d2p = cross(dp2, ng), d1p = cross(ng, dp1);
    vec3 T = d2p * du1.x + d1p * du2.x, Bt = d2p * du1.y + d1p * du2.y;
    float im = inversesqrt(max(max(dot(T, T), dot(Bt, Bt)), 1e-20));
    vec2 par = vec2(dot(v, T * im), dot(v, Bt * im)) / max(dot(v, ng), 0.25) * 0.005;
    vec2 g = (v_tex.xy - par) / 0.0034;
    float fineK = 1.0 - smoothstep(0.0006, 0.002, fw);
    float led = (1.0 - smoothstep(0.2, 0.42, length(fract(g) - 0.5))) * fineK + 0.25 * (1.0 - fineK);
    float sweep = 0.75 + 0.25 * sin(v_tex.x * 55.0 - u_time * 2.5);
    float lit = (0.06 + 1.2 * u_kick) * sweep;
    col += (emitCol * led * lit * 1.6 + emitCol * u_kick * 0.14) * u_emit * dt.zone;
  }
  if (u_mirror > 0.5) {
    // The floor's reflection: faint, fading with depth below the floor.
    float k = 0.3 * exp(-abs(p.y) * 2.6);
    col *= k;
    frag = vec4(clamp(col, 0.0, 40.0) * u_alpha, u_alpha * k);
    return;
  }
  col = clamp(col, 0.0, 40.0);
  if (any(isnan(col))) col = vec3(0.0);
  frag = vec4(col * u_alpha, u_alpha);
}
