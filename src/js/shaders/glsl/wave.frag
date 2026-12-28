#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 frag_color;

uniform vec4 u_time_res;
uniform vec4 u_pointer;
uniform vec4 u_ripple;
uniform vec4 u_mood;
uniform vec4 u_camera;
uniform sampler2D u_prev_tex;

vec4 sample_wave(vec2 uv) {
  vec2 clamped = clamp(uv, vec2(0.004), vec2(0.996));
  return texture(u_prev_tex, clamped);
}

vec2 koi_pos(int index, float t) {
  if (index == 0) {
    float a = t * 0.24;
    return vec2(0.56 + cos(a) * 0.10, 0.36 + sin(a * 2.0) * 0.055);
  }
  float a = t * 0.20 + 2.35;
  return vec2(0.62 + cos(a) * 0.09, 0.34 + sin(a) * 0.065);
}

void main() {
  vec2 uv = v_uv;
  vec2 texel = vec2(1.0 / 256.0);
  float t = u_time_res.z;
  float energy = max(0.35, u_mood.w);

  vec4 c = sample_wave(uv);
  float n = sample_wave(uv + vec2(0.0, texel.y)).r;
  float s = sample_wave(uv - vec2(0.0, texel.y)).r;
  float e = sample_wave(uv + vec2(texel.x, 0.0)).r;
  float w = sample_wave(uv - vec2(texel.x, 0.0)).r;

  float height = c.r;
  float velocity = c.g;

  if (u_camera.w < 0.5) {
    float avg = (n + s + e + w) * 0.25;
    velocity = (velocity + (avg - height) * 1.42) * 0.976;
    height = (height + velocity) * 0.992;

    vec2 wf_uv = vec2(0.812, 0.855);
    float wf_dist = length((uv - wf_uv) * vec2(1.0, 1.65));
    float wf_pulse = sin(t * 7.5 + uv.x * 42.0) * 0.5 + cos(t * 11.3 - uv.y * 36.0) * 0.5;
    float wf_impulse = exp(-wf_dist * wf_dist * 460.0) * (0.042 + 0.028 * wf_pulse) * energy;
    height += wf_impulse;

    for (int k = 0; k < 2; k++) {
      vec2 kp = koi_pos(k, t);
      float kd = length(uv - kp);
      height += exp(-kd * kd * 2800.0) * 0.011 * sin(t * 5.0 + float(k) * 2.1);
    }

    float pointer_strength = u_ripple.z;
    if (pointer_strength > 0.001) {
      float pd = length(uv - u_ripple.xy);
      float radius_scale = (u_ripple.w > 0.5) ? 480.0 : 1350.0;
      float splash = exp(-pd * pd * radius_scale) * pointer_strength * 0.24 * energy;
      height -= splash;
    }

    float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float edge_damp = smoothstep(0.0, 0.06, edge);
    height = clamp(height * edge_damp, -0.65, 0.65);
    velocity = clamp(velocity * edge_damp, -0.45, 0.45);
  }

  float dx = (e - w) * 0.5;
  float dy = (n - s) * 0.5;
  frag_color = vec4(height, velocity, dx, dy);
}
