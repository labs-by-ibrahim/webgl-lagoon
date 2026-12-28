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
@group(0) @binding(1) var prev_tex: texture_2d<f32>;
@group(0) @binding(2) var prev_sampler: sampler;

fn sample_wave(uv: vec2f) -> vec4f {
  let clamped = clamp(uv, vec2f(0.004), vec2f(0.996));
  return textureSampleLevel(prev_tex, prev_sampler, vec2f(clamped.x, 1.0 - clamped.y), 0.0);
}

fn koi_pos(index: i32, t: f32) -> vec2f {
  if (index == 0) {
    let a = t * 0.24;
    return vec2f(0.56 + cos(a) * 0.10, 0.36 + sin(a * 2.0) * 0.055);
  }
  let a = t * 0.20 + 2.35;
  return vec2f(0.62 + cos(a) * 0.09, 0.34 + sin(a) * 0.065);
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4f {
  let uv = in.uv;
  let texel = vec2f(1.0 / 256.0, 1.0 / 256.0);
  let t = u.u_time_res.z;
  let energy = max(0.35, u.u_mood.w);

  let c = sample_wave(uv);
  let n = sample_wave(uv + vec2f(0.0, texel.y)).r;
  let s = sample_wave(uv - vec2f(0.0, texel.y)).r;
  let e = sample_wave(uv + vec2f(texel.x, 0.0)).r;
  let w = sample_wave(uv - vec2f(texel.x, 0.0)).r;

  var height = c.r;
  var velocity = c.g;

  if (u.u_camera.w < 0.5) {
    let avg = (n + s + e + w) * 0.25;
    velocity = (velocity + (avg - height) * 1.42) * 0.976;
    height = (height + velocity) * 0.992;

    // Continuous waterfall plunge turbulence at upper-right lagoon entry
    let wf_uv = vec2f(0.812, 0.855);
    let wf_dist = length((uv - wf_uv) * vec2f(1.0, 1.65));
    let wf_pulse = sin(t * 7.5 + uv.x * 42.0) * 0.5 + cos(t * 11.3 - uv.y * 36.0) * 0.5;
    let wf_impulse = exp(-wf_dist * wf_dist * 460.0) * (0.042 + 0.028 * wf_pulse) * energy;
    height = height + wf_impulse;

    // Gentle wakes behind swimming koi fish
    for (var k: i32 = 0; k < 2; k = k + 1) {
      let kp = koi_pos(k, t);
      let kd = length(uv - kp);
      height = height + exp(-kd * kd * 2800.0) * 0.011 * sin(t * 5.0 + f32(k) * 2.1);
    }

    // Interactive pointer ripples & click splashes
    let pointer_strength = u.u_ripple.z;
    if (pointer_strength > 0.001) {
      let pd = length(uv - u.u_ripple.xy);
      let radius_scale = select(1350.0, 480.0, u.u_ripple.w > 0.5);
      let splash = exp(-pd * pd * radius_scale) * pointer_strength * 0.24 * energy;
      height = height - splash;
    }

    // Soft shoreline damping near edges so waves never ring harshly
    let edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    let edge_damp = smoothstep(0.0, 0.06, edge);
    height = clamp(height * edge_damp, -0.65, 0.65);
    velocity = clamp(velocity * edge_damp, -0.45, 0.45);
  }

  let dx = (e - w) * 0.5;
  let dy = (n - s) * 0.5;
  return vec4f(height, velocity, dx, dy);
}
