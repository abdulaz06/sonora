#version 300 es
precision highp float;
// Echo android: every vertex rides one bone (android.ts). A bone is an origin,
// its length, and an orthonormal frame (x outward, y along, z front).
layout(location = 0) in vec4 a_pos;    // offset in the bone frame (m), share of the bone's length
layout(location = 1) in vec3 a_nrm;    // normal in the bone frame
layout(location = 2) in vec4 a_info;   // bone, material, part, baked occlusion
layout(location = 3) in vec3 a_tex;    // the piece's own space (m): x across, y along, z out of the surface
layout(location = 4) in vec4 a_half;   // the piece's half sizes (m), a seed
uniform vec4 u_bones[BONES * 4];       // origin.xyz + length, x, y, z
uniform mat4 u_vp;
uniform float u_mirror;                // 1: the reflection in the floor
out vec3 v_wpos;
out vec3 v_wnrm;
out vec3 v_tex;
out vec4 v_half;
out vec3 v_bend;                       // the bend at the bone's start joint, at its end joint, the share along it
flat out vec3 v_info;
out float v_ao;
void main() {
  int b = int(a_info.x + 0.5) * 4;
  vec4 O = u_bones[b];
  vec3 X = u_bones[b + 1].xyz, Y = u_bones[b + 2].xyz, Z = u_bones[b + 3].xyz;
  vec3 w = O.xyz + X * a_pos.x + Y * (a_pos.w * O.w + a_pos.y) + Z * a_pos.z;
  vec3 n = X * a_nrm.x + Y * a_nrm.y + Z * a_nrm.z;
  if (u_mirror > 0.5) { w.y = -w.y; n.y = -n.y; }
  v_wpos = w;
  v_wnrm = n;
  v_tex = a_tex;
  v_half = a_half;
  v_bend = vec3(u_bones[b + 1].w, u_bones[b + 2].w, clamp((a_pos.w * O.w + a_pos.y) / max(O.w, 1e-3), 0.0, 1.0));
  v_info = a_info.yzw;
  v_ao = a_info.w;
  gl_Position = u_vp * vec4(w, 1.0);
}
