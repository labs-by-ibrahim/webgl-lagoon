struct Uniforms {
  u_time_res: vec4f,
  u_pointer: vec4f,
  u_ripple: vec4f,
  u_mood: vec4f,
  u_camera: vec4f,
};

struct VertexOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var scene_tex: texture_2d<f32>;
@group(0) @binding(2) var scene_sampler: sampler;

fn sample_scene(uv: vec2f) -> vec3f {
  let c = clamp(uv, vec2f(0.001), vec2f(0.999));
  return textureSampleLevel(scene_tex, scene_sampler, vec2f(c.x, 1.0 - c.y), 0.0).rgb;
}

fn aces_tonemap(x: vec3f) -> vec3f {
  let a = 2.51;
  let b = 0.03;
  let c = 2.43;
  let d = 0.59;
  let e = 0.14;
  return clamp((x * (a * x + vec3f(b))) / (x * (c * x + vec3f(d)) + vec3f(e)), vec3f(0.0), vec3f(1.0));
}

fn hash_grain(p: vec2f) -> f32 {
  let q = fract(p * vec2f(443.897, 441.423));
  return fract((q.x + q.y) * q.x * 19.19);
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4f {
  let uv = in.uv;
  let texel = vec2f(1.0) / max(u.u_time_res.xy, vec2f(1.0));

  let base = sample_scene(uv);

  // Soft 8-tap painterly sunlit bloom / halation
  var bloom = vec3f(0.0);
  let r1 = texel * 3.5;
  let r2 = texel * 8.5;
  var offsets = array<vec2f, 8>(
    vec2f(1.0, 0.0), vec2f(-1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, -1.0),
    vec2f(0.7, 0.7), vec2f(-0.7, 0.7), vec2f(0.7, -0.7), vec2f(-0.7, -0.7)
  );
  for (var i: i32 = 0; i < 8; i = i + 1) {
    let s1 = sample_scene(uv + offsets[i] * r1);
    let s2 = sample_scene(uv + offsets[i] * r2);
    let b1 = max(s1 - vec3f(0.72), vec3f(0.0));
    let b2 = max(s2 - vec3f(0.78), vec3f(0.0));
    bloom = bloom + (b1 * 0.6 + b2 * 0.4);
  }
  bloom = bloom / 8.0;

  var col = base + bloom * 0.38;

  // Painterly warm-sunlight / cool-shadow split tone before filmic tone mapping
  let luma = dot(col, vec3f(0.299, 0.587, 0.114));
  let warm_lift = vec3f(1.04, 1.01, 0.94);
  let cool_shadow = vec3f(0.95, 0.97, 1.04);
  col = col * mix(cool_shadow, warm_lift, smoothstep(0.18, 0.78, luma));

  col = aces_tonemap(col * 1.08);

  // Subtle saturation boost for lush Ghibli vibrancy
  let post_luma = dot(col, vec3f(0.299, 0.587, 0.114));
  col = mix(vec3f(post_luma), col, 1.14);

  // Gentle organic cave-frame vignette
  let v_uv = uv * 2.0 - vec2f(1.0);
  let vig = 1.0 - dot(v_uv * vec2f(0.46, 0.54), v_uv * vec2f(0.46, 0.54));
  col = col * clamp(vig, 0.76, 1.0);

  // Subtle watercolor paper micro-grain
  let grain = (hash_grain(in.position.xy + vec2f(fract(u.u_time_res.z) * 100.0)) - 0.5) * 0.016;
  col = clamp(col + vec3f(grain), vec3f(0.0), vec3f(1.0));

  // Output linear->sRGB gamma encoding for standard presentation surfaces
  col = pow(max(col, vec3f(1e-5)), vec3f(1.0 / 2.2));
  return vec4f(col, 1.0);
}
