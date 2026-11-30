#version 300 es
precision highp float;
// Glass › Chrome: huge planets whose whole surface is a field of chrome tubes
// (the original Chrome's tube field, wrapped round a sphere), in a void. Each
// tube's top rides a wave travelling round its planet; kicks and collisions
// send rings across the surface that lift the tubes. The tubes are raymarched
// in a thin shell over each planet (cells on a latitude grid: rows by latitude,
// as many columns as fit), the rest of the scene is exact (ray–sphere bounds).
// Chrome reflects the palette's light sources hung in the void (a studio in
// space: gradient, key softbox, rim, strip) and, once, the other planets.
uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_cam_pos;
uniform vec3 u_cam_fwd;
uniform vec3 u_cam_right;
uniform vec3 u_cam_up;
uniform float u_tan_half;
uniform int u_steps;
uniform int u_count;
uniform vec4 u_pl[MAX_PL];       // centre xyz, radius (core)
uniform vec4 u_spin[MAX_PL];     // spin angle (rad), tube rows, tilt of the pole (rad), seed
uniform vec4 u_rings[MAX_PL * RINGS];  // each planet's rings: origin (planet space) × strength now, seconds since
uniform float u_vis[MAX_PL];     // how far each planet has faded up out of the void
uniform float u_wave_t;          // phase of the travelling wave
uniform float u_wave_amp;        // its height (share of a tube's length)
uniform vec3 u_env_lo;           // the light sources in the void (palette)
uniform vec3 u_env_mid;
uniform vec3 u_env_hi;
uniform vec3 u_key;
uniform vec3 u_rim;
uniform vec3 u_tint;
uniform vec3 u_c0;               // palette (nebula, glows)
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_bg;
uniform vec2 u_dent;             // the cave-in round the camera: depth, radius (m)
uniform vec2 u_beat;             // beat phase (a band of light sweeps pole to pole), its strength
uniform float u_kick;            // the moonlets flash
uniform float u_studio;          // kick lift of the light seen in the chrome (fixed headroom)
uniform float u_sparkle;         // highs: glints flare
uniform float u_fog;             // distance fog into the void (1/m)
uniform float u_flash;           // collision flash (flash-guarded)
out vec4 frag;

const float PI = 3.14159265;
const float SHELL = 0.62;        // tube length band above the core (m)
const float RING_SPEED = 0.9;    // rad/s across the surface
const float RING_W = 0.16;       // ring width (rad)

// Level of detail: metres per pixel at the point being marched (tubes smaller than a few pixels blend into a smooth shell).
float g_px = 0.0;
// Set by sdPlanet for the cell last evaluated: its ring light and its latitude (0..1 pole to pole).
float g_ring = 0.0;
float g_lat = 0.0;

// The flight path (planets.ts path): x, y at distance z along it.
vec2 pathXY(float z) { return vec2(14.0 * sin(z * 0.021) + 5.0 * sin(z * 0.0083 + 1.3), 5.0 * sin(z * 0.013 + 0.4)); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

// Planet space: the planet's spin about its (tilted) pole.
vec3 toPlanet(int i, vec3 n) {
  vec4 sp = u_spin[i];
  float ct = cos(sp.z), st = sin(sp.z);
  n = vec3(n.x, ct * n.y - st * n.z, st * n.y + ct * n.z);
  float ca = cos(sp.x), sa = sin(sp.x);
  return vec3(ca * n.x - sa * n.z, n.y, sa * n.x + ca * n.z);
}

// Height of the tube whose cell centre is at direction c (planet space): the travelling wave and the rings.
float tubeHeight(int i, vec3 c) {
  float lat = acos(clamp(c.y, -1.0, 1.0));
  float h = 0.42 + u_wave_amp * 0.32 * sin(lat * 9.0 - u_wave_t) + 0.05 * sin(c.x * 23.0 + c.z * 17.0 + u_time * 0.5);
  g_ring = 0.0;
  g_lat = lat / PI;
  // Every ring runs its course (they overlap; the next kick never cuts the last one short).
  for (int k = 0; k < RINGS; k++) {
    vec4 rp = u_rings[i * RINGS + k];
    float amp = length(rp.xyz);
    if (amp < 1e-4) continue;
    float th = acos(clamp(dot(c, rp.xyz / amp), -1.0, 1.0));
    float front = rp.w * RING_SPEED;
    float ring = amp * exp(-pow((th - front) / RING_W, 2.0));
    h += ring * 0.42;
    g_ring += ring;
  }
  return clamp(h, 0.05, 1.0) * SHELL;
}

// Distance to planet i's tubes and core (a lower bound only roughly: marched with a smaller step).
float sdPlanet(int i, vec3 p, out float ao) {
  vec3 q = p - u_pl[i].xyz;
  float R0 = u_pl[i].w;
  float d = length(q);
  ao = 1.0;
  if (d - R0 > SHELL + 0.05) return d - R0 - SHELL;
  // The cave-in: the surface sinks into a bowl round the camera (it never touches a planet).
  vec3 sp = u_pl[i].xyz + q / d * R0;
  vec3 dc = sp - u_cam_pos;
  float R = R0 - u_dent.x * exp(-dot(dc, dc) / (u_dent.y * u_dent.y));
  vec3 n = toPlanet(i, q / d);
  // A colossus is never near enough for its tubes to show: a smooth chrome shell (its rings still glow).
  if (R0 > 90.0) { tubeHeight(i, n); ao = 0.8; return d - R - 0.42 * SHELL; }
  float rows = u_spin[i].y;
  float lat = acos(clamp(n.y, -1.0, 1.0));
  float row = floor(lat / PI * rows);
  float latC = (row + 0.5) / rows * PI;
  float cols = max(6.0, floor(rows * 2.0 * sin(latC) + 0.5));
  float lon = atan(n.z, n.x) + PI;
  float col = floor(lon / (2.0 * PI) * cols);
  float lonC = (col + 0.5) / cols * 2.0 * PI;
  vec3 c = vec3(sin(latC) * cos(lonC - PI), cos(latC), sin(latC) * sin(lonC - PI));
  float cell = PI * R0 / rows;                      // cell size (m)
  float arc = acos(clamp(dot(n, c), -1.0, 1.0)) * d;
  float tubeR = cell * 0.42;
  float h = tubeHeight(i, c);
  float body = max(arc - tubeR, d - R - h);
  // Hollow tube ends: a shallow bore.
  body = max(body, -max(arc - tubeR * 0.7, d - R - (h - cell * 0.35)));
  float core = d - R;
  ao = clamp((d - R) / max(h, 1e-3), 0.0, 1.0);
  float tubes = min(body, core);
  // Far away a tube is a few pixels: a smooth shell at the tubes' mean height instead (no shimmer).
  float lod = smoothstep(6.0, 12.0, cell / max(g_px, 1e-5));
  if (lod < 1.0) { tubes = mix(d - R - 0.42 * SHELL, tubes, lod); ao = mix(0.72, ao, lod); }
  return tubes;
}

// The light sources in the void, as the chrome sees them.
vec3 env(vec3 d) {
  float y = d.y;
  vec3 c = mix(u_env_lo, u_env_mid, smoothstep(-0.6, 0.15, y));
  c = mix(c, u_env_hi, smoothstep(0.15, 0.95, y));
  vec3 kd = normalize(vec3(-0.55, 0.65, 0.5));
  float kdot = dot(d, kd);
  float key = smoothstep(0.93, 0.975, kdot);
  // The highs flare a tight hot core in the key (a glint), never the whole light: a planet seen up close mirrors
  // the key across much of the view, and a flaring disc would burn all of it white.
  float glint = smoothstep(0.988, 0.996, kdot);
  vec3 bd = normalize(vec3(0.6, 0.25, -0.75));
  float rim = smoothstep(0.85, 0.95, dot(d, bd));
  float strip = smoothstep(0.035, 0.0, abs(d.y - 0.55)) * smoothstep(0.2, 0.6, d.x + 0.4);
  return c * u_studio + u_key * (key + glint * 2.0 * u_sparkle) + u_rim * rim + u_key * strip * 0.35;
}

// The void without its stars (what chrome reflects: on a curved mirror every pixel's direction differs, and the
// stars would alias into grain).
vec3 voidSoft(vec3 d) {
  float n = 0.5 + 0.5 * sin(d.x * 2.3 + sin(d.y * 1.9 + u_time * 0.015) * 1.6) * sin(d.z * 2.1 + d.y * 1.1);
  float n2 = 0.5 + 0.5 * sin(d.y * 4.1 + d.x * 1.7 - d.z * 2.9);
  vec3 col = u_bg * 0.9 + u_c1 * 0.09 * n * n + u_c0 * 0.07 * n2 * n2 * n;
  // Glows of the light sources, far off.
  return col + mix(u_env_lo, u_env_hi, smoothstep(-0.3, 0.9, d.y)) * 0.06;
}
// The void seen directly: deep, palette-tinted, a soft nebula and stars (it never pulses).
vec3 voidSky(vec3 d) {
  vec3 col = voidSoft(d);
  vec2 g = vec2(atan(d.z, d.x) * 140.0, d.y * 140.0);
  vec2 cell = floor(g);
  float h = hash12(cell);
  vec2 f = fract(g) - 0.5;
  col += vec3(0.9, 0.92, 1.0) * step(0.986, h) * smoothstep(0.13, 0.0, length(f)) * (0.55 + 0.45 * sin(u_time * 1.7 + h * 40.0)) * 0.7;
  return col;
}

// Highlight roll-off for the chrome (hue kept): light above 1.6 eases toward 2.6, well under the frame's tonemap clip
// (near 4.5, with bloom on top), so a planet filling the view never burns white; dimmer light is untouched.
vec3 rolloff(vec3 c) {
  float m = max(max(c.r, c.g), c.b);
  return m > 1.6 ? c * ((1.6 + (1.0 - exp(-(m - 1.6)))) / m) : c;
}

// Nearest bounding-shell entry along a ray: planet id, entry and exit distances.
int shellHit(vec3 ro, vec3 rd, int skip, float after, out float tIn, out float tOut) {
  int id = -1; tIn = 1e9; tOut = 0.0;
  for (int i = 0; i < MAX_PL; i++) {
    if (i >= u_count) break;
    if (i == skip) continue;
    vec3 oc = ro - u_pl[i].xyz;
    float Rs = u_pl[i].w + SHELL + 0.05;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - Rs * Rs;
    float disc = b * b - c;
    if (disc < 0.0) continue;
    float s = sqrt(disc);
    float t0 = max(-b - s, after), t1 = -b + s;
    if (t1 > after && t0 < tIn) { tIn = t0; tOut = t1; id = i; }
  }
  return id;
}

// March the tubes of the planets this ray passes over (front to back, at most two shells).
bool marchTubes(vec3 ro, vec3 rd, out float t, out int id, out float ao) {
  float after = 0.0;
  for (int pass = 0; pass < 2; pass++) {
    float t0, t1;
    int i = shellHit(ro, rd, -1, after, t0, t1);
    if (i < 0) return false;
    float tt = max(t0, 0.0);
    float pxAngle = 2.0 * u_tan_half / u_res.y;
    for (int k = 0; k < 160; k++) {
      if (k >= u_steps) break;
      g_px = tt * pxAngle;
      float a;
      float d = sdPlanet(i, ro + rd * tt, a);
      if (d < 0.002 * (1.0 + tt * 0.25)) { t = tt; id = i; ao = a; return true; }
      tt += max(d * 0.55, 0.004);
      if (tt > t1) break;
    }
    after = t1 + 1e-3;
  }
  return false;
}

vec3 normalAt(int i, vec3 p) {
  vec2 e = vec2(0.0025, 0.0);
  float a;
  return normalize(vec3(sdPlanet(i, p + e.xyy, a) - sdPlanet(i, p - e.xyy, a), sdPlanet(i, p + e.yxy, a) - sdPlanet(i, p - e.yxy, a), sdPlanet(i, p + e.yyx, a) - sdPlanet(i, p - e.yyx, a)));
}

// One bounce: the other planets as smooth chrome spheres (exact), else the void's lights.
vec3 reflection(vec3 p, vec3 r, int self) {
  float best = 1e9; int j = -1;
  for (int i = 0; i < MAX_PL; i++) {
    if (i >= u_count) break;
    if (i == self) continue;
    vec3 oc = p - u_pl[i].xyz;
    float R = u_pl[i].w + SHELL * 0.5;
    float b = dot(oc, r);
    float c = dot(oc, oc) - R * R;
    float disc = b * b - c;
    if (disc < 0.0) continue;
    float t = -b - sqrt(disc);
    if (t > 1e-3 && t < best) { best = t; j = i; }
  }
  if (BOUNCE == 0 || j < 0) return env(r);
  vec3 p2 = p + r * best;
  vec3 n2 = normalize(p2 - u_pl[j].xyz);
  vec3 e = env(reflect(r, n2)) * mix(vec3(0.9), u_tint, 0.4) * 0.78;
  // A planet still fading up shows only as much as it has (behind it, the lights).
  return mix(env(r), mix(e, voidSoft(r), 1.0 - exp(-best * u_fog)), u_vis[j]);
}

// Chrome moonlets drifting in the gaps: one sphere in some cells of a grid, found by walking the cells the ray
// crosses (nearest first; each fits inside its cell); the flight path is kept clear of them.
const float MCELL = 11.0;
float moonlets(vec3 ro, vec3 rd, float tmax, out vec3 nrm, out float seed) {
  vec3 cell = floor(ro / MCELL);
  vec3 st = sign(rd);
  vec3 rdi = 1.0 / (abs(rd) + 1e-6);
  vec3 tDelta = MCELL * rdi;
  vec3 tMax = ((cell + max(st, 0.0)) * MCELL - ro) * st * rdi;
  float best = 1e9;
  nrm = vec3(0.0, 1.0, 0.0); seed = 0.0;
  for (int i = 0; i < 16; i++) {
    float h = hash13(cell * 1.17 + 3.1);
    if (h > 0.968) {
      vec3 o = (cell + 0.5 + (vec3(hash13(cell + 1.3), hash13(cell + 2.7), hash13(cell + 5.1)) - 0.5) * 0.4) * MCELL;
      o += 0.5 * vec3(sin(u_time * 0.3 + h * 20.0), cos(u_time * 0.25 + h * 13.0), sin(u_time * 0.2 + h * 7.0));
      float r = 0.5 + 2.1 * pow(hash13(cell + 9.1), 1.5);
      if (length(o.xy - pathXY(-o.z)) > r + 3.2) {
        vec3 oc = ro - o; float b = dot(oc, rd); float c = dot(oc, oc) - r * r; float disc = b * b - c;
        if (disc > 0.0) { float t = -b - sqrt(disc); if (t > 0.0 && t < best) { best = t; nrm = normalize(oc + rd * t); seed = h; } }
      }
    }
    if (best < 1e8) break;
    float tn = min(tMax.x, min(tMax.y, tMax.z));
    if (tn > tmax) break;
    if (tMax.x <= tMax.y && tMax.x <= tMax.z) { cell.x += st.x; tMax.x += tDelta.x; }
    else if (tMax.y <= tMax.z) { cell.y += st.y; tMax.y += tDelta.y; }
    else { cell.z += st.z; tMax.z += tDelta.z; }
  }
  return best;
}

void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
  float aspect = u_res.x / u_res.y;
  vec3 rd = normalize(u_cam_fwd + (u_cam_right * ndc.x * aspect + u_cam_up * ndc.y) * u_tan_half);
  vec3 ro = u_cam_pos;
  vec3 col = voidSky(rd);
  float t, ao;
  int id;
  bool hit = marchTubes(ro, rd, t, id, ao);
  vec3 mn; float mseed;
  float tm = moonlets(ro, rd, hit ? t : 220.0, mn, mseed);
  if (tm < 1e8 && (!hit || tm < t)) {
    // A moonlet: a chrome ball reflecting the planets and the lights; it flashes on the kick.
    vec3 p = ro + rd * tm;
    float cosi = max(dot(-rd, mn), 0.0);
    vec3 r = reflect(rd, mn);
    vec3 c = reflection(p + mn * 0.01, r, -1) * mix(vec3(0.95), u_tint, 0.35) * (0.65 + 0.35 * pow(1.0 - cosi, 5.0));
    c += mix(u_c0, u_c2, fract(mseed * 7.0)) * u_kick * (0.25 + 1.2 * pow(1.0 - cosi, 3.0));
    col = mix(rolloff(c), col, 1.0 - exp(-tm * u_fog));
  } else if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = normalAt(id, p);
    float cosi = max(dot(-rd, n), 0.0);
    // Chrome: a tinted mirror; the bottoms of the gaps between tubes fall dark.
    float fres = 0.65 + 0.35 * pow(1.0 - cosi, 5.0);
    vec3 r = reflect(rd, n);
    vec3 c = reflection(p + n * 0.004, r, id) * mix(vec3(0.95), u_tint, 0.35) * fres;
    c *= 0.2 + 0.8 * smoothstep(0.0, 0.7, ao);
    // Light on the tubes: the rings glow as they run across the planet, a band sweeps pole to pole on each beat.
    float a2;
    sdPlanet(id, p, a2);
    vec3 radial = normalize(p - u_pl[id].xyz);
    float top = 0.35 + 0.65 * pow(clamp(dot(n, radial), 0.0, 1.0), 3.0);
    float band = exp(-pow((g_lat - u_beat.x) / 0.035, 2.0)) * u_beat.y * sin(PI * clamp(u_beat.x, 0.0, 1.0));
    // Up close a ring (a fixed share of the planet's arc) is wider than the view and would light all of it at once
    // (the frame floods white on each kick): its light is dimmed by how far its band overfills the view. A ring seen
    // from a distance, a band crossing the planet, keeps its full glow.
    float bandAng = RING_W * u_pl[id].w / max(t, 1e-3);
    float nearK = clamp(0.45 / bandAng, 0.3, 1.0);
    c += mix(mix(u_c0, u_c1, 0.35), vec3(1.0), 0.15) * (min(g_ring, 2.5) * 1.9 + band * 0.6) * nearK * top * (0.4 + 0.6 * smoothstep(0.0, 0.7, ao));
    // Fogged into the void with distance; a planet joining the drawn set fades up out of it.
    col = mix(col, mix(rolloff(c), col, 1.0 - exp(-t * u_fog)), u_vis[id]);
  }
  col += vec3(1.0) * u_flash * 0.12;
  frag = vec4(col, 1.0);
}
