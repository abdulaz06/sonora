#version 300 es
precision highp float;
// Kaleidoscope filter (1.3 prototype): the frame folded into N mirrored wedges about a centre that drifts slowly
// round the middle; the wedges turn slowly. Two texture reads per pixel (mirrored-repeat lookups, no seams).
uniform sampler2D u_src;
uniform vec2 u_res;
uniform float u_ways;        // 2, 4, 6 or 8
uniform vec2 u_centre;       // in pixels
uniform float u_turn;        // radians
out vec4 frag;
void main() {
  vec2 p = gl_FragCoord.xy - u_centre;
  float r = length(p);
  float seg = 6.2831853 / u_ways;
  float a = atan(p.y, p.x) + u_turn;
  a = mod(a, seg);
  a = min(a, seg - a);
  vec2 q = u_centre + r * vec2(cos(a - u_turn), sin(a - u_turn));
  // Folding repeats one wedge of the frame many times, so a bright patch there fills the screen. Two wedges
  // (this one and the opposite one) are blended, and a soft shoulder above 0.55 luminance keeps a flash in
  // one of them from blowing out or jumping (the flicker gate).
  vec2 uv = q / u_res, uv2 = (2.0 * u_centre - q) / u_res;
  uv = 1.0 - abs(1.0 - mod(uv, 2.0));   // mirrored repeat
  uv2 = 1.0 - abs(1.0 - mod(uv2, 2.0));
  vec3 s0 = texture(u_src, uv).rgb, s1 = texture(u_src, uv2).rgb;
  vec3 c = max(s0, s1) * 0.6 + min(s0, s1) * 0.4;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (l > 0.55) c *= (0.55 + (l - 0.55) * 0.3) / l;
  frag = vec4(c, 1.0);
}
