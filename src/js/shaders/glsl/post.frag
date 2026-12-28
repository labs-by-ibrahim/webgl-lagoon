#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 frag_color;

uniform vec4 u_time_res;
uniform vec4 u_pointer;
uniform vec4 u_ripple;
uniform vec4 u_mood;
uniform vec4 u_camera;
uniform sampler2D u_scene_tex;

vec3 sample_scene(vec2 uv) {
  return texture(u_scene_tex, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
}

vec3 aces_tonemap(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float hash_grain(vec2 p) {
  vec2 q = fract(p * vec2(443.897, 441.423));
  return fract((q.x + q.y) * q.x * 19.19);
}

void main() {
  vec2 uv = v_uv;
  vec2 texel = vec2(1.0) / max(u_time_res.xy, vec2(1.0));

  vec3 base = sample_scene(uv);

  vec3 bloom = vec3(0.0);
  vec2 r1 = texel * 3.5;
  vec2 r2 = texel * 8.5;
  vec2 offsets[8] = vec2[8](
    vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
    vec2(0.7, 0.7), vec2(-0.7, 0.7), vec2(0.7, -0.7), vec2(-0.7, -0.7)
  );
  for (int i = 0; i < 8; i++) {
    vec3 s1 = sample_scene(uv + offsets[i] * r1);
    vec3 s2 = sample_scene(uv + offsets[i] * r2);
    vec3 b1 = max(s1 - vec3(0.72), vec3(0.0));
    vec3 b2 = max(s2 - vec3(0.78), vec3(0.0));
    bloom += b1 * 0.6 + b2 * 0.4;
  }
  bloom /= 8.0;

  vec3 col = base + bloom * 0.38;

  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 warm_lift = vec3(1.04, 1.01, 0.94);
  vec3 cool_shadow = vec3(0.95, 0.97, 1.04);
  col *= mix(cool_shadow, warm_lift, smoothstep(0.18, 0.78, luma));

  col = aces_tonemap(col * 1.08);

  float post_luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(post_luma), col, 1.14);

  vec2 v_uv_c = uv * 2.0 - 1.0;
  float vig = 1.0 - dot(v_uv_c * vec2(0.46, 0.54), v_uv_c * vec2(0.46, 0.54));
  col *= clamp(vig, 0.76, 1.0);

  float grain = (hash_grain(gl_FragCoord.xy + fract(u_time_res.z) * 100.0) - 0.5) * 0.016;
  col = clamp(col + grain, 0.0, 1.0);

  col = pow(max(col, vec3(1e-5)), vec3(1.0 / 2.2));
  frag_color = vec4(col, 1.0);
}
