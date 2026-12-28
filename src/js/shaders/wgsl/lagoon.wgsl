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
@group(0) @binding(1) var wave_tex: texture_2d<f32>;
@group(0) @binding(2) var wave_sampler: sampler;

const PI: f32 = 3.14159265;
const TAU: f32 = 6.28318530;

// ---------------------------------------------------------------------------
// Noise & Procedural Primitives
// ---------------------------------------------------------------------------

fn hash21(p_in: vec2f) -> f32 {
  var p = fract(p_in * vec2f(123.34, 456.21));
  p = p + vec2f(dot(p, p + vec2f(45.32)));
  return fract(p.x * p.y);
}

fn hash22(p: vec2f) -> vec2f {
  let k = vec2f(dot(p, vec2f(127.1, 311.7)), dot(p, vec2f(269.5, 183.3)));
  return fract(sin(k) * 43758.5453);
}

fn hash31(p_in: vec3f) -> f32 {
  var p = fract(p_in * 0.1031);
  p = p + vec3f(dot(p, p.yzx + vec3f(33.33)));
  return fract((p.x + p.y) * p.z);
}

fn noise2(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (vec2f(3.0) - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn noise3(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (vec3f(3.0) - 2.0 * f);
  let n000 = hash31(i + vec3f(0.0, 0.0, 0.0));
  let n100 = hash31(i + vec3f(1.0, 0.0, 0.0));
  let n010 = hash31(i + vec3f(0.0, 1.0, 0.0));
  let n110 = hash31(i + vec3f(1.0, 1.0, 0.0));
  let n001 = hash31(i + vec3f(0.0, 0.0, 1.0));
  let n101 = hash31(i + vec3f(1.0, 0.0, 1.0));
  let n011 = hash31(i + vec3f(0.0, 1.0, 1.0));
  let n111 = hash31(i + vec3f(1.0, 1.0, 1.0));
  let nx00 = mix(n000, n100, s.x);
  let nx10 = mix(n010, n110, s.x);
  let nx01 = mix(n001, n101, s.x);
  let nx11 = mix(n011, n111, s.x);
  return mix(mix(nx00, nx10, s.y), mix(nx01, nx11, s.y), s.z);
}

fn fbm2(p_in: vec2f) -> f32 {
  var p = p_in;
  var v = 0.0;
  var a = 0.5;
  let rot = mat2x2f(0.8, 0.6, -0.6, 0.8);
  for (var i: i32 = 0; i < 4; i = i + 1) {
    v = v + a * noise2(p);
    p = rot * p * 2.03 + vec2f(17.1, 31.7);
    a = a * 0.5;
  }
  return v;
}

fn fbm3(p_in: vec3f) -> f32 {
  var p = p_in;
  var v = 0.0;
  var a = 0.5;
  for (var i: i32 = 0; i < 4; i = i + 1) {
    v = v + a * noise3(p);
    p = p * 2.02 + vec3f(11.3, 7.1, 19.7);
    a = a * 0.5;
  }
  return v;
}

fn voronoi_edge(p: vec2f, t: f32) -> f32 {
  let n = floor(p);
  let f = fract(p);
  var md1 = 8.0;
  var md2 = 8.0;
  for (var y: i32 = -1; y <= 1; y = y + 1) {
    for (var x: i32 = -1; x <= 1; x = x + 1) {
      let g = vec2f(f32(x), f32(y));
      let o = hash22(n + g);
      let anim = vec2f(0.5) + 0.42 * sin(vec2f(t) + TAU * o);
      let r = g + anim - f;
      let d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  return sqrt(md2) - sqrt(md1);
}

fn water_caustics(p: vec2f, t: f32) -> f32 {
  let e1 = voronoi_edge(p * 1.15 + vec2f(t * 0.14, -t * 0.09), t * 0.9);
  let e2 = voronoi_edge(p * 1.75 + vec2f(-t * 0.11, t * 0.13) + vec2f(3.7, 1.9), t * 1.15);
  let c1 = 1.0 - smoothstep(0.0, 0.24, e1);
  let c2 = 1.0 - smoothstep(0.0, 0.22, e2);
  return clamp((c1 * 0.72 + c2 * 0.58) * 1.18, 0.0, 1.35);
}

fn rock_facets(p: vec2f) -> f32 {
  let n = floor(p);
  let f = fract(p);
  var md = 8.0;
  var id = 0.0;
  for (var y: i32 = -1; y <= 1; y = y + 1) {
    for (var x: i32 = -1; x <= 1; x = x + 1) {
      let g = vec2f(f32(x), f32(y));
      let o = hash22(n + g);
      let d = length(g + o - f);
      if (d < md) {
        md = d;
        id = o.x;
      }
    }
  }
  return id;
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn sd_box(p: vec3f, b: vec3f) -> f32 {
  let q = abs(p) - b;
  return length(max(q, vec3f(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
}

fn sd_capsule(p: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

fn rot2(a: f32) -> mat2x2f {
  let c = cos(a);
  let s = sin(a);
  return mat2x2f(c, -s, s, c);
}

// ---------------------------------------------------------------------------
// Mood Lighting Palette
// ---------------------------------------------------------------------------

struct Palette {
  sun_dir: vec3f,
  sun_col: vec3f,
  sky_zenith: vec3f,
  sky_horizon: vec3f,
  ambient: vec3f,
  water_shallow: vec3f,
  water_deep: vec3f,
  fog_col: vec3f,
  cave_lit: vec3f,
  cave_shadow: vec3f,
};

fn get_palette() -> Palette {
  let sunset = clamp(u.u_mood.x, 0.0, 1.0);
  let night = clamp(u.u_mood.y, 0.0, 1.0);

  var p: Palette;
  let sun_day = normalize(vec3f(-0.56, 0.72, 0.41));
  let sun_gold = normalize(vec3f(-0.72, 0.34, 0.60));
  let sun_moon = normalize(vec3f(0.32, 0.78, 0.54));
  p.sun_dir = normalize(mix(mix(sun_day, sun_gold, sunset), sun_moon, night));

  p.sun_col = mix(
    mix(vec3f(1.06, 0.98, 0.82), vec3f(1.18, 0.68, 0.38), sunset),
    vec3f(0.55, 0.76, 1.05),
    night
  );
  p.sky_zenith = mix(
    mix(vec3f(0.24, 0.56, 0.95), vec3f(0.26, 0.34, 0.68), sunset),
    vec3f(0.04, 0.09, 0.22),
    night
  );
  p.sky_horizon = mix(
    mix(vec3f(0.64, 0.85, 0.99), vec3f(0.98, 0.64, 0.44), sunset),
    vec3f(0.12, 0.24, 0.42),
    night
  );
  p.ambient = mix(
    mix(vec3f(0.36, 0.44, 0.56), vec3f(0.42, 0.32, 0.44), sunset),
    vec3f(0.11, 0.18, 0.30),
    night
  );
  p.water_shallow = mix(
    mix(vec3f(0.38, 0.84, 0.72), vec3f(0.48, 0.72, 0.62), sunset),
    vec3f(0.14, 0.44, 0.50),
    night
  );
  p.water_deep = mix(
    mix(vec3f(0.07, 0.48, 0.46), vec3f(0.10, 0.34, 0.42), sunset),
    vec3f(0.03, 0.15, 0.25),
    night
  );
  p.fog_col = mix(
    mix(vec3f(0.62, 0.83, 0.92), vec3f(0.90, 0.63, 0.48), sunset),
    vec3f(0.09, 0.19, 0.31),
    night
  );
  p.cave_lit = mix(
    mix(vec3f(0.76, 0.63, 0.49), vec3f(0.84, 0.54, 0.38), sunset),
    vec3f(0.28, 0.33, 0.44),
    night
  );
  p.cave_shadow = mix(
    mix(vec3f(0.27, 0.22, 0.24), vec3f(0.26, 0.17, 0.24), sunset),
    vec3f(0.07, 0.09, 0.16),
    night
  );
  return p;
}

// ---------------------------------------------------------------------------
// Water Simulation Sampling
// ---------------------------------------------------------------------------

fn world_to_wave_uv(xz: vec2f) -> vec2f {
  // Maps lagoon surface x in [-6.0, 6.5], z in [1.4, 15.5] -> [0, 1]
  let ux = (xz.x + 6.0) / 12.5;
  let uz = (xz.y - 1.4) / 14.1;
  return vec2f(ux, uz);
}

fn sample_wave_field(xz: vec2f) -> vec4f {
  let wuv = world_to_wave_uv(xz);
  if (wuv.x < 0.0 || wuv.x > 1.0 || wuv.y < 0.0 || wuv.y > 1.0) {
    return vec4f(0.0);
  }
  return textureSampleLevel(wave_tex, wave_sampler, vec2f(wuv.x, 1.0 - wuv.y), 0.0);
}

// ---------------------------------------------------------------------------
// Sky & Painterly Cumulus Clouds
// ---------------------------------------------------------------------------

fn cloud_puff(p: vec2f, center: vec2f, rad: vec2f) -> f32 {
  let q = (p - center) / rad;
  let d = length(q);
  return clamp(1.0 - d, 0.0, 1.0);
}

fn render_sky(rd: vec3f, pal: Palette, t: f32) -> vec3f {
  let y = clamp(rd.y, 0.0, 1.0);
  var col = mix(pal.sky_horizon, pal.sky_zenith, pow(max(y, 1e-4), 0.62));

  // Soft sun halo
  let sun_dot = max(dot(rd, pal.sun_dir), 1e-4);
  col = col + pal.sun_col * pow(sun_dot, 9.0) * 0.24;
  col = col + pal.sun_col * pow(sun_dot, 48.0) * 0.35;

  // Starfield during moonlit mood
  let night = u.u_mood.y;
  if (night > 0.05 && rd.y > 0.08) {
    let sp = floor(rd.xy / max(rd.z, 0.2) * 140.0);
    let st = hash21(sp);
    if (st > 0.992) {
      let twinkle = 0.6 + 0.4 * sin(t * 2.6 + st * 90.0);
      col = col + vec3f(0.85, 0.92, 1.0) * night * twinkle * smoothstep(0.08, 0.32, rd.y);
    }
  }

  // Two signature Ghibli cumulus clouds drifting across the lagoon opening
  if (rd.z > 0.05 && rd.y > 0.05) {
    let sky_p = rd.xy / max(rd.z, 0.2);
    let drift = sin(t * 0.05) * 0.055;
    let warp = (fbm2(sky_p * 5.2 + vec2f(t * 0.04, 0.0)) - 0.5) * 0.055;

    let warp_v = vec2f(warp);
    // Hero upper-left cumulus cloud
    let c1_base = vec2f(-0.085 + drift, 0.285);
    var c1 = 0.0;
    c1 = max(c1, cloud_puff(sky_p + warp_v, c1_base + vec2f(-0.065, -0.014), vec2f(0.058, 0.036)));
    c1 = max(c1, cloud_puff(sky_p + warp_v, c1_base + vec2f(-0.012, 0.018), vec2f(0.056, 0.056)));
    c1 = max(c1, cloud_puff(sky_p + warp_v, c1_base + vec2f(0.046, 0.002), vec2f(0.052, 0.040)));
    c1 = max(c1, cloud_puff(sky_p + warp_v, c1_base + vec2f(0.088, -0.016), vec2f(0.045, 0.026)));
    // Flat cumulus base clip
    let c1_flat = smoothstep(-0.042, -0.005, sky_p.y - c1_base.y + warp * 0.5);
    let c1_alpha = smoothstep(0.14, 0.36, c1 * c1_flat);

    // Smaller lower-right puff
    let warp_v2 = vec2f(warp * 0.7);
    let c2_base = vec2f(0.068 + drift * 0.7, 0.165);
    var c2 = 0.0;
    c2 = max(c2, cloud_puff(sky_p + warp_v2, c2_base + vec2f(-0.024, -0.004), vec2f(0.034, 0.022)));
    c2 = max(c2, cloud_puff(sky_p + warp_v2, c2_base + vec2f(0.006, 0.009), vec2f(0.032, 0.028)));
    c2 = max(c2, cloud_puff(sky_p + warp_v2, c2_base + vec2f(0.032, -0.005), vec2f(0.026, 0.019)));
    let c2_alpha = smoothstep(0.16, 0.38, c2);

    let cloud_mask = max(c1_alpha, c2_alpha);
    if (cloud_mask > 0.001) {
      let local_y = select(
        clamp((sky_p.y - c2_base.y + 0.02) / 0.055, 0.0, 1.0),
        clamp((sky_p.y - c1_base.y + 0.035) / 0.095, 0.0, 1.0),
        c1_alpha >= c2_alpha
      );
      let top_lit = clamp(local_y * 0.85 + 0.25 + (fbm2(sky_p * 11.0) - 0.5) * 0.22, 0.0, 1.0);
      let cloud_warm = mix(vec3f(1.03, 0.99, 0.89), vec3f(1.08, 0.82, 0.65), u.u_mood.x);
      let cloud_cool = mix(vec3f(0.74, 0.81, 0.92), vec3f(0.62, 0.48, 0.56), u.u_mood.x);
      var cloud_col = mix(cloud_cool, cloud_warm, smoothstep(0.18, 0.82, top_lit));
      cloud_col = mix(cloud_col, vec3f(0.24, 0.34, 0.48) * (0.65 + 0.55 * top_lit), night);
      col = mix(col, cloud_col, cloud_mask * 0.96);
    }
  }

  return col;
}

// ---------------------------------------------------------------------------
// Background Canyon Cliffs, Terraces, Palms & Waterfall
// ---------------------------------------------------------------------------

fn cliff_height(xz: vec2f) -> f32 {
  let x = xz.x;
  let z = xz.y;

  // Canyon walls rise on left and right, leaving an open sunny sky channel
  let left_mask = 1.0 - smoothstep(-6.5, -0.2, x + sin(z * 0.18) * 0.8);
  let right_mask = smoothstep(0.6, 5.8, x + cos(z * 0.16) * 0.6);
  let back_rim = smoothstep(13.5, 22.0, z);

  // Far central sunlit ridge
  let cx = (x + 0.45) * 0.28;
  let center_hill = exp(-(cx * cx)) * smoothstep(15.5, 23.0, z) * 4.2;

  let left_h = left_mask * (5.6 + 2.6 * smoothstep(8.0, 19.0, z)) * smoothstep(4.5, 11.0, z);
  let right_h = right_mask * (4.9 + 2.4 * smoothstep(9.0, 19.5, z)) * smoothstep(6.0, 12.5, z);

  // Carve a crisp flat shelf for the waterfall lip at x ~ 3.6..5.2, z ~ 13.8
  let wfx = (x - 4.15) * 0.72;
  let wf_cut = exp(-(wfx * wfx)) * smoothstep(11.8, 13.6, z) * (1.0 - smoothstep(15.8, 18.5, z));

  var h = max(max(left_h, right_h), center_hill + back_rim * 1.9);
  let strata = fbm2(xz * 0.24) * 1.85 + fbm2(xz * 0.62) * 0.55;
  h = h + strata * smoothstep(0.2, 2.2, h);

  // Quantize subtly into sandstone rock terraces
  let terraced = floor(h * 0.85) / 0.85 + smoothstep(0.15, 0.85, fract(h * 0.85)) / 0.85;
  h = mix(h, terraced, 0.42);

  // Enforce clean cliff wall for waterfall plunge around z = 14.0
  let wf_ledge = mix(h, 4.75, wf_cut * 0.88);
  let pcx = (x - 4.15) * 0.65;
  let plunge_carve = exp(-(pcx * pcx)) * (1.0 - smoothstep(13.2, 14.3, z));
  return max(wf_ledge - plunge_carve * 5.2, -0.4);
}

fn map_canyon(p: vec3f) -> vec2f {
  let ch = cliff_height(p.xz);
  // Steep rock walls need a conservative step factor (0.58)
  var d_rock = (p.y - ch) * 0.56;

  // Sculpted shoreline boulders ringing the far edge of the lagoon
  let b1 = length((p - vec3f(5.15, 0.35, 11.4)) / vec3f(1.05, 0.78, 0.88)) - 0.78;
  let b2 = length((p - vec3f(-3.6, 0.35, 9.6)) / vec3f(1.25, 0.65, 0.95)) - 0.72;
  let b3 = length((p - vec3f(-1.2, 0.18, 12.6)) / vec3f(0.95, 0.42, 0.75)) - 0.58;
  let b4 = length((p - vec3f(1.3, 0.16, 13.0)) / vec3f(1.05, 0.40, 0.75)) - 0.56;
  let boulders = min(min(b1, b2), min(b3, b4)) + (fbm3(p * 1.4) - 0.5) * 0.16;

  d_rock = smin(d_rock, boulders, 0.35);

  // Lush cliffside tree crowns hugging terraces
  let crown_n = fbm2(p.xz * 0.55 + vec2f(4.2, 1.7));
  let is_terrace = smoothstep(1.2, 4.8, ch) * smoothstep(0.32, 0.62, crown_n);
  let d_foliage = (p.y - (ch + 0.55 + 0.85 * is_terrace)) * 0.68;

  if (d_foliage < d_rock && is_terrace > 0.25 && p.y > 0.65 && abs(p.x - 4.15) > 1.25) {
    return vec2f(d_foliage, 2.0);
  }
  return vec2f(d_rock, 1.0);
}

fn calc_canyon_normal(p: vec3f) -> vec3f {
  let e = vec2f(0.06, 0.0);
  let n = vec3f(
    map_canyon(p + e.xyy).x - map_canyon(p - e.xyy).x,
    map_canyon(p + e.yxy).x - map_canyon(p - e.yxy).x,
    map_canyon(p + e.yyx).x - map_canyon(p - e.yyx).x
  );
  return normalize(n);
}

fn shade_canyon(p: vec3f, mat: f32, rd: vec3f, pal: Palette, t: f32) -> vec3f {
  let n = calc_canyon_normal(p);
  let sun_l = max(dot(n, pal.sun_dir), 0.0);
  // Stylized painterly cel-soft wrap lighting
  let lit = smoothstep(0.05, 0.68, sun_l * 0.85 + 0.12);
  let sky_fill = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);

  var base_col = vec3f(0.0);
  if (mat > 1.5) {
    // Lush tropical cliff foliage (warm yellow-green highlights, rich emerald midtones)
    let leaf_var = fbm2(p.xz * 1.45 + vec2f(p.y * 0.6, 0.0));
    let sunlit_green = vec3f(0.56, 0.78, 0.27);
    let mid_green = vec3f(0.24, 0.52, 0.24);
    let deep_green = vec3f(0.11, 0.27, 0.21);
    base_col = mix(deep_green, mix(mid_green, sunlit_green, smoothstep(0.32, 0.76, leaf_var + lit * 0.35)), 0.35 + 0.65 * lit);
    // Warm translucency rim
    let rim = pow(clamp(1.0 - max(dot(n, -rd), 0.0), 1e-4, 1.0), 2.2) * lit;
    base_col = base_col + vec3f(0.28, 0.42, 0.08) * rim;
  } else {
    // Faceted warm sandstone / limestone cliffs
    let facet = rock_facets(p.xy * 0.85 + vec2f(p.z * 0.45, 0.0));
    let strata = sin(p.y * 3.8 + fbm2(p.xz * 0.7) * 2.2) * 0.5 + 0.5;
    let stone_warm = vec3f(0.67, 0.58, 0.49);
    let stone_mid = vec3f(0.49, 0.44, 0.40);
    let stone_cool = vec3f(0.31, 0.33, 0.41);
    base_col = mix(stone_cool, mix(stone_mid, stone_warm, facet * 0.55 + strata * 0.35), 0.28 + 0.72 * lit);

    // Moss & lush grass growth on upward-facing cliff ledges
    let moss_mask = smoothstep(0.52, 0.82, n.y) * smoothstep(0.22, 0.62, fbm2(p.xz * 0.65));
    let moss_col = mix(vec3f(0.22, 0.47, 0.22), vec3f(0.58, 0.79, 0.28), lit);
    base_col = mix(base_col, moss_col, moss_mask * 0.88);

    // Wet darkened rock around waterfall splash zone
    let wwx = (p.x - 4.15) * 0.52;
    let wf_wet = exp(-(wwx * wwx)) * smoothstep(10.5, 13.5, p.z) * (1.0 - smoothstep(15.5, 18.0, p.z));
    base_col = mix(base_col, base_col * vec3f(0.62, 0.70, 0.74), wf_wet * 0.55);
  }

  let direct = pal.sun_col * lit * 0.92;
  let hemi = mix(pal.ambient * 0.55, pal.sky_horizon * 0.42, sky_fill);
  var col = base_col * (direct + hemi);

  // Subtle sunlit atmospheric haze blending cliffs into the sky
  let dist = length(p);
  let fog = smoothstep(9.0, 32.0, dist) * 0.44;
  col = mix(col, pal.fog_col, fog);
  return col;
}

// Palm tree silhouettes along canyon cliff tops
fn render_palm_silhouettes(rd: vec3f, base_col: vec3f, hit_t: f32, pal: Palette, t: f32) -> vec3f {
  if (rd.z < 0.2 || rd.y < 0.04) {
    return base_col;
  }
  let p = rd.xy / rd.z;
  var col = base_col;

  // 5 curated palm crowns along the left & right cliff skyline
  var centers = array<vec2f, 5>(
    vec2f(-0.20, 0.205),
    vec2f(-0.155, 0.145),
    vec2f(-0.075, 0.095),
    vec2f(0.185, 0.225),
    vec2f(0.245, 0.265)
  );
  var scales = array<f32, 5>(0.036, 0.030, 0.024, 0.032, 0.036);

  for (var i: i32 = 0; i < 5; i = i + 1) {
    let sway = sin(t * 1.15 + f32(i) * 1.7) * 0.003;
    let c = centers[i] + vec2f(sway, 0.0);
    let q = (p - c) / scales[i];
    let r = length(q);
    if (r < 1.35) {
      let ang = atan2(q.y, q.x);
      let fronds = cos(ang * 7.0 + sin(r * 4.0) * 0.6) * 0.5 + 0.5;
      let star = smoothstep(0.22, 0.72, fronds) * (1.0 - smoothstep(0.35, 1.18, r));
      // Slender curved trunk below crown
      let trunk_x = q.x - sin(q.y * 1.2) * 0.08;
      let trunk = (1.0 - smoothstep(0.05, 0.11, abs(trunk_x))) * step(q.y, 0.0) * step(-1.8, q.y);
      let mask = clamp(max(star, trunk), 0.0, 1.0);
      if (mask > 0.02 && hit_t > 14.0) {
        let palm_lit = mix(vec3f(0.19, 0.42, 0.21), vec3f(0.50, 0.72, 0.26), clamp(q.y * 0.5 + 0.55, 0.0, 1.0));
        let shaded = palm_lit * (pal.sun_col * 0.62 + pal.ambient * 0.55);
        col = mix(col, mix(shaded, pal.fog_col, 0.26), mask * 0.92);
      }
    }
  }
  return col;
}

// ---------------------------------------------------------------------------
// Cascading Waterfall & Volumetric Plunge Mist
// ---------------------------------------------------------------------------

fn render_waterfall(ro: vec3f, rd: vec3f, hit_t: f32, base_col: vec3f, pal: Palette, t: f32) -> vec3f {
  // Intersect vertical waterfall ribbon plane at z = 13.75
  if (rd.z <= 0.05) {
    return base_col;
  }
  let wf_z = 13.75;
  let tw = (wf_z - ro.z) / rd.z;
  if (tw <= 0.0 || tw > hit_t + 0.6) {
    return base_col;
  }
  let wp = ro + rd * tw;
  var col = base_col;

  // Waterfall curtain spans x in [3.25, 5.05], y in [0.0, 4.78]
  let lx = (wp.x - 4.15) / 0.92;
  let ly = wp.y / 4.78;

  if (abs(lx) < 1.15 && ly > -0.02 && ly < 1.04) {
    // Organic tapered edges + slight curved top crest
    let top_curve = 1.0 - 0.06 * lx * lx + 0.025 * sin(lx * 7.0);
    let edge_wobble = (fbm2(vec2f(lx * 3.5, ly * 4.5 - t * 1.4)) - 0.5) * 0.14;
    let side_mask = 1.0 - smoothstep(0.76, 1.02, abs(lx) + edge_wobble);
    let top_mask = 1.0 - smoothstep(top_curve - 0.06, top_curve + 0.01, ly);
    let bot_mask = smoothstep(-0.02, 0.06, ly);
    let mask = side_mask * top_mask * bot_mask;

    if (mask > 0.005) {
      // Multi-speed animated falling foam ribbons
      let s1 = fbm2(vec2f(lx * 9.5, ly * 2.4 + t * 2.15));
      let s2 = fbm2(vec2f(lx * 19.0 + 3.1, ly * 3.8 + t * 3.35));
      let s3 = noise2(vec2f(lx * 32.0, ly * 6.0 + t * 4.8));
      let streaks = clamp(s1 * 0.55 + s2 * 0.42 + s3 * 0.25, 0.0, 1.0);

      let aqua_core = mix(vec3f(0.58, 0.85, 0.94), vec3f(0.84, 0.95, 0.99), smoothstep(0.30, 0.78, streaks));
      let bright_foam = vec3f(0.99, 0.99, 0.98) * pal.sun_col * 0.98;
      // Crest & plunge foam are brighter white
      let crest = smoothstep(0.84, 0.99, ly) * 0.55;
      let plunge = (1.0 - smoothstep(0.0, 0.24, ly)) * 0.65;
      let foam_amt = clamp(smoothstep(0.46, 0.80, streaks) + crest + plunge, 0.0, 1.0);

      var wf_col = mix(aqua_core * (pal.ambient * 0.65 + pal.sun_col * 0.55), bright_foam, foam_amt);
      // Slight side shadow from right cliff overhang
      let right_shade = mix(1.0, 0.78, smoothstep(0.25, 0.95, lx));
      wf_col = wf_col * right_shade;
      wf_col = mix(wf_col, pal.fog_col, 0.12);

      col = mix(col, wf_col, mask * (0.82 + 0.18 * foam_amt));
    }
  }

  // Billowing sunlit mist plume at the base of the waterfall
  let mp = (wp.xy - vec2f(4.12, 0.36)) / vec2f(1.65, 0.72);
  let mr = length(mp);
  if (mr < 1.35) {
    let mn1 = fbm2(mp * 2.6 + vec2f(-t * 0.18, -t * 0.42));
    let mn2 = fbm2(mp * 4.8 + vec2f(t * 0.15, -t * 0.65) + vec2f(5.1, 2.3));
    let mist_shape = (1.0 - smoothstep(0.15, 1.25, mr + (mn1 - 0.5) * 0.45));
    let mist_alpha = clamp(mist_shape * (0.58 + 0.52 * mn2), 0.0, 0.88);
    let mist_col = mix(pal.sky_horizon, vec3f(0.98, 0.99, 1.0) * pal.sun_col, 0.55);
    col = mix(col, mist_col, mist_alpha);
  }

  return col;
}

// ---------------------------------------------------------------------------
// Underwater Lagoon Bed, Koi Fish, Lily Pads & Lotus Blossoms
// ---------------------------------------------------------------------------

fn lagoon_bed_depth(xz: vec2f) -> f32 {
  // Shallow near foreground shore (z ~ 2.0), dock (left), and edges; deeper center
  let shore = smoothstep(1.9, 5.2, xz.y);
  let sides = 1.0 - smoothstep(2.4, 5.8, abs(xz.x - 0.3));
  let far_shallow = 1.0 - smoothstep(11.5, 14.5, xz.y) * 0.45;
  let ripples = fbm2(xz * 0.45) * 0.22;
  return clamp((0.10 + 1.45 * shore * (0.35 + 0.65 * sides) * far_shallow) + ripples, 0.08, 1.85);
}

fn eval_koi(xz: vec2f, t: f32, index: i32) -> vec4f {
  // Smooth parametric swim paths in the right-center lagoon
  var phase = t * 0.24;
  var center = vec2f(1.05, 5.7);
  var rx = 1.15;
  var rz = 0.72;
  var scale = 0.34;
  var is_gold = 0.0;

  if (index == 1) {
    phase = t * 0.20 + 2.35;
    center = vec2f(1.65, 5.35);
    rx = 1.05;
    rz = 0.62;
    scale = 0.30;
    is_gold = 1.0;
  } else if (index == 2) {
    phase = -t * 0.18 + 1.1;
    center = vec2f(2.75, 5.85);
    rx = 0.75;
    rz = 0.52;
    scale = 0.27;
    is_gold = 0.5;
  }

  let pos = center + vec2f(cos(phase) * rx, sin(phase * 1.0) * rz);
  let vel = normalize(vec2f(-sin(phase) * rx, cos(phase * 1.0) * rz));
  let perp = vec2f(-vel.y, vel.x);

  let rel = xz - pos;
  let along = dot(rel, vel) / scale;
  var across = dot(rel, perp) / scale;

  // Tail-to-head swimming undulation
  let swim_wave = sin(t * 5.8 - along * 3.6 + f32(index) * 2.0) * 0.14 * (1.0 - smoothstep(-1.0, 0.45, along));
  across = across - swim_wave;

  // Fusiform koi body + flaring tail fin
  let body_w = mix(0.24, 0.04, clamp((0.45 - along) / 1.45, 0.0, 1.0)) * (1.0 - smoothstep(0.42, 0.95, along)) * smoothstep(-1.15, -0.75, along);
  let tail_w = (1.0 - smoothstep(-1.18, -0.62, along)) * smoothstep(-1.42, -1.18, along) * 0.24;
  let half_w = max(body_w, tail_w);
  let body_mask = (1.0 - smoothstep(half_w * 0.72, half_w + 0.03, abs(across))) * step(-1.42, along) * step(along, 0.95);

  // Pectoral side fins
  let fin_d = length(vec2f((along - 0.15) * 1.8, abs(across) - 0.26));
  let fin_mask = 1.0 - smoothstep(0.12, 0.20, fin_d);

  let alpha = clamp(max(body_mask, fin_mask * 0.65), 0.0, 1.0);
  if (alpha < 0.01) {
    return vec4f(0.0);
  }

  // Kohaku calico markings vs glowing golden koi
  let spot = smoothstep(0.44, 0.56, noise2(vec2f(along * 2.6 + f32(index) * 4.0, across * 3.2)));
  let calico = mix(vec3f(0.98, 0.96, 0.92), vec3f(0.96, 0.34, 0.12), spot);
  let gold = vec3f(0.98, 0.64, 0.16);
  let koi_col = mix(calico, gold, is_gold);
  return vec4f(koi_col, alpha);
}

fn eval_lily_pads(xz: vec2f, pal: Palette, t: f32) -> vec4f {
  // Curated cluster of lily pads + pink lotus blossoms in bottom-right lagoon
  var pads = array<vec3f, 9>(
    vec3f(1.95, 4.15, 0.28),
    vec3f(2.42, 4.35, 0.25),
    vec3f(2.86, 4.05, 0.30),
    vec3f(2.38, 3.72, 0.23),
    vec3f(1.62, 4.65, 0.22),
    vec3f(2.15, 4.88, 0.26),
    vec3f(2.74, 4.78, 0.24),
    vec3f(3.22, 4.55, 0.26),
    vec3f(3.05, 5.22, 0.22)
  );
  // Which pads carry blooming pink lotus flowers
  var has_lotus = array<f32, 9>(1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.8);

  var out_col = vec3f(0.0);
  var out_alpha = 0.0;

  for (var i: i32 = 0; i < 9; i = i + 1) {
    let pinfo = pads[i];
    let bob = vec2f(sin(t * 0.75 + f32(i) * 1.4), cos(t * 0.68 + f32(i) * 1.9)) * 0.018;
    let q = xz - (pinfo.xy + bob);
    let r = length(q);
    let rad = pinfo.z;

    if (r < rad * 1.25) {
      let ang = atan2(q.y, q.x) + f32(i) * 1.15;
      // Classic lily-pad V-notch
      let notch_ang = abs(atan2(sin(ang), cos(ang)));
      let notch = smoothstep(0.12, 0.26, notch_ang);
      let edge = 1.0 - smoothstep(rad * 0.88, rad, r);
      let pad_mask = edge * mix(0.0, 1.0, notch);

      if (pad_mask > 0.01) {
        let veins = sin(ang * 12.0) * 0.5 + 0.5;
        let pad_base = mix(vec3f(0.24, 0.52, 0.25), vec3f(0.46, 0.74, 0.31), clamp(r / rad * 0.65 + veins * 0.2, 0.0, 1.0));
        var col = pad_base * (pal.sun_col * 0.76 + pal.ambient * 0.45);

        // Pink multi-petal lotus blossom on selected pads
        if (has_lotus[i] > 0.5 && r < rad * 0.65) {
          let lq = q / (rad * 0.48);
          let lr = length(lq);
          let lang = atan2(lq.y, lq.x);
          let outer_p = abs(cos(lang * 4.0)) * 0.45 + 0.55;
          let inner_p = abs(sin(lang * 4.0 + 0.4)) * 0.35 + 0.42;
          let p_outer = 1.0 - smoothstep(outer_p * 0.78, outer_p, lr);
          let p_inner = 1.0 - smoothstep(inner_p * 0.62, inner_p * 0.85, lr);
          let center_gold = 1.0 - smoothstep(0.16, 0.28, lr);

          let pink_outer = vec3f(0.95, 0.56, 0.73) * (pal.sun_col * 0.85 + pal.ambient * 0.35);
          let pink_inner = vec3f(1.00, 0.78, 0.88) * (pal.sun_col * 0.92 + pal.ambient * 0.30);
          let gold_col = vec3f(1.00, 0.84, 0.34) * pal.sun_col;

          col = mix(col, pink_outer, p_outer);
          col = mix(col, pink_inner, p_inner);
          col = mix(col, gold_col, center_gold);
        }

        out_col = col;
        out_alpha = max(out_alpha, pad_mask);
      }
    }
  }

  return vec4f(out_col, out_alpha);
}

// ---------------------------------------------------------------------------
// Rustic Wooden Dock & Perched Kingfisher (Left Foreground)
// ---------------------------------------------------------------------------

fn map_dock(p: vec3f) -> vec2f {
  // Dock extends from left bank (-3.45) out to (-1.38), z in [3.15, 4.35]
  // Slight perspective angle matching screenshot
  let pivot = vec3f(-2.35, 0.22, 3.85);
  var q = p - pivot;
  let r_xz = rot2(-0.14) * q.xz;
  q = vec3f(r_xz.x, q.y, r_xz.y);

  var d = 1e5;
  var mat = 3.0;

  // 7 transverse wooden planks
  let plank_step = 0.28;
  let idx = clamp(round(q.x / plank_step), -3.0, 3.0);
  let px = q.x - idx * plank_step;
  let tilt = sin(idx * 2.1) * 0.008;
  let plank = sd_box(vec3f(px, q.y - 0.14 - tilt, q.z), vec3f(0.118, 0.028, 0.54)) - 0.006;
  d = min(d, plank);

  // Twin longitudinal stringers underneath planks
  let beam1 = sd_box(q - vec3f(0.0, 0.06, -0.36), vec3f(1.06, 0.052, 0.055)) - 0.005;
  let beam2 = sd_box(q - vec3f(0.0, 0.06, 0.36), vec3f(1.06, 0.052, 0.055)) - 0.005;
  d = min(d, min(beam1, beam2));

  // Corner wooden pilings driven into the lagoon bed
  let post_fr = sd_capsule(q, vec3f(0.86, -0.65, -0.42), vec3f(0.86, 0.42, -0.42), 0.058);
  let post_br = sd_capsule(q, vec3f(0.86, -0.65, 0.42), vec3f(0.86, 0.38, 0.42), 0.056);
  let post_fl = sd_capsule(q, vec3f(-0.48, -0.65, -0.42), vec3f(-0.48, 0.36, -0.42), 0.056);
  let post_bl = sd_capsule(q, vec3f(-0.48, -0.65, 0.42), vec3f(-0.48, 0.34, 0.42), 0.056);
  d = min(d, min(min(post_fr, post_br), min(post_fl, post_bl)));

  // Kingfisher perched on the front-right piling (q = (0.86, 0.42, -0.42))
  let kp = q - vec3f(0.86, 0.51, -0.42);
  let k_body = length((kp - vec3f(0.0, 0.0, 0.0)) / vec3f(0.062, 0.088, 0.058)) - 1.0;
  let k_head = length((kp - vec3f(0.025, 0.095, 0.0)) / vec3f(0.048, 0.046, 0.045)) - 1.0;
  let k_tail = sd_capsule(kp, vec3f(-0.025, -0.04, 0.0), vec3f(-0.082, -0.105, 0.0), 0.014);
  let k_beak = sd_capsule(kp, vec3f(0.058, 0.096, 0.0), vec3f(0.128, 0.092, 0.0), 0.008);
  let k_bird = min(smin(k_body * 0.058, k_head * 0.045, 0.015), min(k_tail, k_beak));

  if (k_bird < d) {
    d = k_bird;
    mat = select(4.0, 5.0, k_beak < k_body * 0.058 && k_beak < k_head * 0.045);
  }

  return vec2f(d, mat);
}

fn calc_dock_normal(p: vec3f) -> vec3f {
  let e = vec2f(0.006, 0.0);
  return normalize(vec3f(
    map_dock(p + e.xyy).x - map_dock(p - e.xyy).x,
    map_dock(p + e.yxy).x - map_dock(p - e.yxy).x,
    map_dock(p + e.yyx).x - map_dock(p - e.yyx).x
  ));
}

fn shade_dock(p: vec3f, mat: f32, pal: Palette, t: f32) -> vec3f {
  let n = calc_dock_normal(p);
  let lit = smoothstep(0.0, 0.72, max(dot(n, pal.sun_dir), 0.0) * 0.9 + 0.14);

  if (mat > 4.5) {
    // Kingfisher slender dark beak
    return vec3f(0.12, 0.14, 0.18) * (pal.sun_col * 0.5 + pal.ambient * 0.6);
  }
  if (mat > 3.5) {
    // Kingfisher cobalt-turquoise back & head + vibrant orange breast
    let breast = smoothstep(-0.01, 0.04, n.x) * (1.0 - smoothstep(0.68, 0.76, p.y));
    let bird_col = mix(vec3f(0.10, 0.58, 0.84), vec3f(0.94, 0.44, 0.14), breast);
    return bird_col * (pal.sun_col * (0.45 + 0.65 * lit) + pal.ambient * 0.45);
  }

  // Weathered warm cedar timber planks
  let grain = fbm2(vec2f(p.x * 8.0, p.z * 26.0));
  let wood_top = vec3f(0.63, 0.41, 0.27);
  let wood_dark = vec3f(0.32, 0.20, 0.14);
  var wood = mix(wood_dark, wood_top, 0.35 + 0.65 * grain);

  // Darkened wet wood right at the waterline
  let wet = 1.0 - smoothstep(0.0, 0.16, p.y);
  wood = mix(wood, wood * 0.52, wet * 0.65);

  // Subtle dappled leaf shadows from overhead foliage
  let gobo = smoothstep(0.38, 0.66, fbm2(p.xz * 1.45 + vec2f(sin(t * 0.45) * 0.14, cos(t * 0.38) * 0.10)));
  return wood * (pal.sun_col * lit * (0.55 + 0.45 * gobo) + pal.ambient * 0.55);
}

// ---------------------------------------------------------------------------
// Foreground Sandy Bank, Stepping Stones & Framing Cave Arch
// ---------------------------------------------------------------------------

fn cave_opening_sdf(p: vec3f) -> f32 {
  // Organic arch opening looking out from inside the cave
  let center = vec2f(0.05, 1.48);
  let q = (p.xy - center) / vec2f(2.75, 1.82);
  let arch_warp = sin(p.x * 1.15 + p.z * 0.4) * 0.11 + (fbm3(p * 0.85) - 0.5) * 0.34;
  // Open downward into the foreground sand bank so cave frames left, top, right
  let lower_open = (1.0 - smoothstep(-0.85, -0.15, q.y)) * 0.42;
  return length(q) - (1.02 + arch_warp + lower_open);
}

fn map_foreground(p: vec3f) -> vec2f {
  // Foreground sandy cove floor sloping gently down into the water around z = 2.6
  let cove_curve = 2.48 + sin(p.x * 0.72) * 0.42 - 0.14 * p.x * p.x;
  let sand_slope = 1.0 - smoothstep(cove_curve - 1.35, cove_curve + 0.75, p.z);
  let sand_h = -0.18 + sand_slope * 0.52 + (fbm2(p.xz * 0.9) - 0.5) * 0.10;
  var d_sand = (p.y - sand_h) * 0.72;

  // Sculpted flat stepping stones along the foreground water edge
  let st1 = sd_box(p - vec3f(-0.32, 0.11, 1.45), vec3f(0.46, 0.085, 0.28)) - 0.045;
  let st2 = sd_box(p - vec3f(0.58, 0.02, 1.05), vec3f(0.58, 0.095, 0.34)) - 0.055;
  let st3 = sd_box(p - vec3f(1.55, 0.08, 1.68), vec3f(0.32, 0.075, 0.22)) - 0.04;
  let d_stones = min(min(st1, st2), st3) + (fbm3(p * 2.2) - 0.5) * 0.04;

  // Cave rock walls & arch ceiling (z in [-2.0, 3.1])
  var d_cave = 1e5;
  if (p.z < 3.4) {
    let tunnel = -cave_opening_sdf(p);
    let back_cut = p.z - 2.65 + (fbm2(p.xy * 0.9) - 0.5) * 0.55;
    let rock_bump = (fbm3(p * 1.45) - 0.5) * 0.26;
    d_cave = max(tunnel, back_cut) + rock_bump;
    // Keep cave floor open where sand sits
    let floor_mask = smoothstep(0.15, 0.95, p.y);
    d_cave = mix(max(d_cave, 0.65 - abs(p.x) * 0.22), d_cave, floor_mask);
  }

  var res = vec2f(d_sand, 10.0);
  if (d_stones < res.x) {
    res = vec2f(d_stones, 11.0);
  }
  if (d_cave < res.x) {
    res = vec2f(d_cave, 12.0);
  }
  return res;
}

fn calc_fg_normal(p: vec3f) -> vec3f {
  let e = vec2f(0.025, 0.0);
  return normalize(vec3f(
    map_foreground(p + e.xyy).x - map_foreground(p - e.xyy).x,
    map_foreground(p + e.yxy).x - map_foreground(p - e.yxy).x,
    map_foreground(p + e.yyx).x - map_foreground(p - e.yyx).x
  ));
}

fn shade_foreground(p: vec3f, mat: f32, pal: Palette, t: f32) -> vec3f {
  let n = calc_fg_normal(p);
  let sun_dot = max(dot(n, pal.sun_dir), 0.0);
  let lit = smoothstep(0.02, 0.72, sun_dot * 0.88 + 0.10);

  // Dappled canopy sunlight gobos across foreground sand & stones
  let wind = vec2f(sin(t * 0.65) * 0.14, cos(t * 0.52) * 0.11);
  let gobo_n = fbm2(p.xz * 1.65 + wind) * 0.65 + fbm2(p.xz * 3.4 - wind * 1.3) * 0.35;
  let gobo = smoothstep(0.42, 0.64, gobo_n);

  if (mat < 10.5) {
    // Warm sunlit cove sand with cool dappled shadows & fallen leaves
    let sand_lit = vec3f(0.84, 0.76, 0.56);
    let sand_shd = vec3f(0.32, 0.30, 0.27);
    let grain = fbm2(p.xz * 9.0) * 0.12;
    var col = mix(sand_shd, sand_lit, gobo * (0.45 + 0.55 * lit)) + vec3f(grain * 0.4);
    // Wet darkened sand near waterline
    let wet = 1.0 - smoothstep(-0.02, 0.16, p.y);
    col = mix(col, col * vec3f(0.62, 0.68, 0.64), wet * 0.62);
    // Scattered tiny sunlit fallen leaves
    let cell = floor(p.xz * 2.8);
    let f = fract(p.xz * 2.8) - vec2f(0.5);
    let rnd = hash21(cell);
    if (rnd > 0.78) {
      let lf = rot2(rnd * TAU) * f;
      let ld = length(lf * vec2f(1.2, 2.8));
      let lmask = 1.0 - smoothstep(0.09, 0.13, ld);
      let lcol = mix(vec3f(0.55, 0.66, 0.24), vec3f(0.82, 0.74, 0.34), gobo);
      col = mix(col, lcol, lmask * 0.9);
    }
    return col * (pal.sun_col * (0.42 + 0.62 * gobo) + pal.ambient * 0.44);
  }

  if (mat < 11.5) {
    // Flat stepping stones
    let facet = rock_facets(p.xz * 2.6);
    let stone = mix(vec3f(0.33, 0.32, 0.31), vec3f(0.62, 0.58, 0.51), facet * 0.55 + lit * 0.45);
    return stone * (pal.sun_col * lit * (0.45 + 0.55 * gobo) + pal.ambient * 0.52);
  }

  // Framing Cave Arch Rock with faceted hand-painted sandstone & bounced underwater caustics!
  let facet = rock_facets(p.xy * 1.35 + vec2f(p.z * 0.9, 0.0));
  let strata = fbm3(p * 1.8);
  let rock_albedo = mix(pal.cave_shadow, pal.cave_lit, clamp(facet * 0.42 + strata * 0.35 + lit * 0.48, 0.0, 1.0));

  // Soft depth AO inside cave roof & crevices
  let ao = clamp(0.45 + 0.55 * smoothstep(-1.4, 2.5, p.z), 0.35, 1.0);
  var col = rock_albedo * (pal.sun_col * lit * 0.62 + pal.ambient * 0.78) * ao;

  // Bounced turquoise-gold water caustics shimmering on lower & inner cave walls
  let inner_wall = smoothstep(0.15, 0.9, abs(n.x)) * (1.0 - smoothstep(1.2, 2.8, p.y)) * smoothstep(-0.8, 1.8, p.z);
  let down_facing = (1.0 - smoothstep(-0.65, -0.05, n.y)) * smoothstep(0.2, 2.2, p.z);
  let caust = water_caustics(vec2f(p.z * 0.95 + p.x * 0.35, p.y * 0.95), t * 1.1);
  let bounce_mask = clamp(inner_wall * 0.85 + down_facing * 0.55, 0.0, 1.0);
  let bounce_col = mix(vec3f(0.54, 0.86, 0.78), vec3f(0.95, 0.84, 0.58), 0.35);
  col = col + bounce_col * caust * bounce_mask * 0.24 * (1.0 - u.u_mood.y * 0.55);

  return col;
}

// ---------------------------------------------------------------------------
// Backlit Hanging Vines, Shore Flowers & Tropical Reeds (Crisp Painterly Layer)
// ---------------------------------------------------------------------------

fn eval_hanging_foliage(uv: vec2f, pal: Palette, t: f32) -> vec4f {
  // Screen-space normalized coordinates centered horizontally, top = 1.0
  let aspect = u.u_time_res.x / max(u.u_time_res.y, 1.0);
  let p = vec2f((uv.x - 0.5) * aspect, uv.y);
  let arch_edge = 0.88 - 0.24 * p.x * p.x + sin(p.x * 4.2) * 0.025;

  // Quick reject below hanging vine curtain
  if (p.y < arch_edge - 0.34 && abs(p.x) < 0.58) {
    return vec4f(0.0);
  }

  var col = vec3f(0.0);
  var alpha = 0.0;

  // 2 depth layers of swaying hanging vine strands & sharp pointed backlit leaves
  for (var layer: i32 = 0; layer < 2; layer = layer + 1) {
    let lf = f32(layer);
    let freq = select(17.0, 26.0, layer == 1);
    let sway = sin(t * (1.25 + lf * 0.45) + p.x * 5.2 + lf * 2.1) * (0.011 + 0.014 * clamp(arch_edge - p.y, 0.0, 0.3));
    let sx = p.x + sway;

    let strand_id = floor(sx * freq);
    let rnd = hash21(vec2f(strand_id, 19.3 + lf * 7.1));
    let strand_len = (0.08 + 0.24 * rnd) * (1.0 - smoothstep(0.22, 0.74, abs(p.x) - 0.18));

    // Local coordinates along hanging vine strand
    let local_x = (fract(sx * freq) - 0.5) / freq;
    let drop_y = arch_edge + 0.04 - p.y;

    if (drop_y > -0.02 && drop_y < strand_len) {
      let stem_w = 0.0018;
      let stem = 1.0 - smoothstep(stem_w, stem_w * 2.0, abs(local_x + sin(drop_y * 28.0 + rnd * 6.0) * 0.003));

      // Paired pointed leaves alternating down each strand
      let leaf_step = 0.026 + 0.008 * lf;
      let leaf_idx = floor(drop_y / leaf_step);
      let ly = fract(drop_y / leaf_step) - 0.5;
      let side = select(-1.0, 1.0, (i32(leaf_idx) % 2) == 0);
      let l_off = vec2f(local_x - side * 0.012, ly * leaf_step);
      let l_rot = rot2(side * (0.58 + 0.18 * sin(t * 1.4 + leaf_idx))) * l_off;
      // Sharp willow-leaf almond SDF
      let lx_n = l_rot.x / 0.018;
      let ly_n = l_rot.y / 0.0075;
      let leaf_d = length(vec2f(lx_n, ly_n / max(0.35, 1.0 - abs(lx_n) * 0.72)));
      let leaf_mask = 1.0 - smoothstep(0.75, 0.96, leaf_d);

      let strand_alpha = clamp(max(stem * 0.85, leaf_mask), 0.0, 1.0);
      if (strand_alpha > 0.02) {
        // Backlit translucent sunlit lime-green vs deep foreground canopy silhouette
        let backlit = clamp(1.0 - lf * 0.55 + (1.0 - smoothstep(0.0, 0.55, abs(p.x))) * 0.35, 0.0, 1.0);
        let dark_leaf = vec3f(0.14, 0.31, 0.13);
        let bright_leaf = vec3f(0.64, 0.86, 0.25);
        let leaf_col = mix(dark_leaf, bright_leaf, backlit * (0.55 + 0.45 * rnd)) * (pal.sun_col * 0.82 + pal.ambient * 0.38);
        col = mix(col, leaf_col, strand_alpha);
        alpha = max(alpha, strand_alpha);
      }
    }
  }

  // Left-bank coral hibiscus flower bush + right-bank orange bromeliad accent
  // Left coral bush around uv ~ (0.12, 0.33)
  let lb = (uv - vec2f(0.12, 0.33)) * vec2f(aspect, 1.0);
  if (length(lb) < 0.16) {
    let bush_n = fbm2(lb * 22.0 + vec2f(sin(t * 0.9) * 0.12, 0.0));
    let bush_mask = (1.0 - smoothstep(0.05, 0.13, length(lb) + (bush_n - 0.5) * 0.06));
    let flower_n = noise2(lb * 44.0 + vec2f(2.4, 7.1));
    let flower_mask = bush_mask * smoothstep(0.56, 0.74, flower_n);
    if (bush_mask > 0.05) {
      let foliage = vec3f(0.24, 0.46, 0.20) * (pal.sun_col * 0.75 + pal.ambient * 0.45);
      let coral = mix(vec3f(0.92, 0.42, 0.32), vec3f(0.99, 0.68, 0.54), flower_n) * pal.sun_col * 0.92;
      let bcol = mix(foliage, coral, flower_mask);
      col = mix(col, bcol, bush_mask * 0.86);
      alpha = max(alpha, bush_mask * 0.86);
    }
  }

  // Right-bank reddish-orange bromeliad rosette around uv ~ (0.84, 0.34)
  let rb = (uv - vec2f(0.84, 0.34)) * vec2f(aspect, 1.0);
  let rbr = length(rb);
  if (rbr < 0.14) {
    let ang = atan2(rb.y, rb.x);
    let blades = abs(cos(ang * 5.0 + sin(rbr * 18.0 + t * 0.8) * 0.35));
    let brom_mask = smoothstep(0.42, 0.78, blades) * (1.0 - smoothstep(0.03, 0.11, rbr)) * step(-0.04, rb.y);
    if (brom_mask > 0.04) {
      let brom_col = mix(vec3f(0.76, 0.24, 0.12), vec3f(0.95, 0.52, 0.24), clamp(rbr * 9.0, 0.0, 1.0)) * (pal.sun_col * 0.82 + pal.ambient * 0.35);
      col = mix(col, brom_col, brom_mask * 0.9);
      alpha = max(alpha, brom_mask * 0.9);
    }
  }

  return vec4f(col, alpha);
}

// ---------------------------------------------------------------------------
// Volumetric Sunbeams & Floating Golden Pollen Motes
// ---------------------------------------------------------------------------

fn render_atmosphere(uv: vec2f, pal: Palette, t: f32) -> vec3f {
  // Diagonal sunbeams filtering from upper-left cave arch toward the lagoon
  let beam_coord = uv.x * 1.15 + uv.y * 0.58;
  let b1 = pow(max(sin(beam_coord * 11.0 + sin(t * 0.22) * 0.6) * 0.5 + 0.5, 1e-4), 3.0);
  let b2 = pow(max(sin(beam_coord * 19.0 - 1.4) * 0.5 + 0.5, 1e-4), 4.0);
  let center_open = (1.0 - smoothstep(0.18, 0.52, abs(uv.x - 0.48))) * smoothstep(0.18, 0.86, uv.y);
  let shafts = (b1 * 0.65 + b2 * 0.35) * center_open * 0.095 * (1.0 - u.u_mood.y * 0.65);

  var glow = pal.sun_col * shafts;

  // Floating sunlit pollen motes drifting slowly through the cavern opening
  for (var i: i32 = 0; i < 10; i = i + 1) {
    let fi = f32(i);
    let seed = hash22(vec2f(fi * 3.17, 9.41));
    let mx = fract(seed.x + t * (0.012 + seed.y * 0.010) + sin(t * 0.7 + fi) * 0.018);
    let my = 0.22 + fract(seed.y + sin(t * 0.35 + fi * 1.7) * 0.05) * 0.62;
    let d = length((uv - vec2f(mx, my)) * vec2f(u.u_time_res.x / max(u.u_time_res.y, 1.0), 1.0));
    let pulse = 0.55 + 0.45 * sin(t * 2.2 + fi * 2.5);
    let mote = exp(-d * d * 95000.0) * pulse;
    glow = glow + mix(vec3f(1.0, 0.94, 0.68), vec3f(0.65, 0.95, 1.0), u.u_mood.y) * mote * 0.55;
  }

  return glow;
}

// ---------------------------------------------------------------------------
// Main Lagoon World Render
// ---------------------------------------------------------------------------

fn render_background_ray(ro: vec3f, rd: vec3f, pal: Palette, t: f32) -> vec4f {
  var col = render_sky(rd, pal, t);
  var hit_t = 40.0;

  // March background canyon cliffs & boulders
  var dist = 4.2;
  var mat = 0.0;
  for (var i: i32 = 0; i < 52; i = i + 1) {
    let p = ro + rd * dist;
    if (p.y > 9.5 && rd.y > 0.0) {
      break;
    }
    let res = map_canyon(p);
    if (res.x < 0.025) {
      hit_t = dist;
      mat = res.y;
      col = shade_canyon(p, mat, rd, pal, t);
      break;
    }
    dist = dist + max(res.x, 0.06);
    if (dist > 34.0) {
      break;
    }
  }

  col = render_palm_silhouettes(rd, col, hit_t, pal, t);
  col = render_waterfall(ro, rd, hit_t, col, pal, t);
  return vec4f(col, hit_t);
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4f {
  let uv = in.uv;
  let res = u.u_time_res.xy;
  let t = u.u_time_res.z;
  let pal = get_palette();

  let aspect = res.x / max(res.y, 1.0);
  let p_ndc = (uv * 2.0 - vec2f(1.0)) * vec2f(aspect, 1.0);

  // Camera inside the cave looking out across the sunlit lagoon
  let px = u.u_camera.x;
  let py = u.u_camera.y;
  let breathe = sin(t * 0.55) * 0.025;
  let ro = vec3f(px * 0.52, 1.42 + py * 0.24 + breathe, -1.35 + u.u_camera.z * 0.35);
  let ta = vec3f(0.18 + px * 0.20, 1.24 + py * 0.14, 10.0);

  let fwd = normalize(ta - ro);
  let right = normalize(cross(vec3f(0.0, 1.0, 0.0), fwd));
  let up = cross(fwd, right);
  let rd = normalize(fwd * 1.48 + right * p_ndc.x + up * p_ndc.y);

  // 1. Render sky, cliffs, palms, waterfall
  let bg = render_background_ray(ro, rd, pal, t);
  var col = bg.rgb;
  var best_t = bg.w;

  // 2. Analytic Lagoon Water Plane (y = 0.0)
  if (rd.y < -0.002) {
    let t_water = -ro.y / rd.y;
    if (t_water > 1.2 && t_water < best_t) {
      let wp = ro + rd * t_water;
      let w_sim = sample_wave_field(wp.xz);
      let energy = max(0.35, u.u_mood.w);

      // Combine live ping-pong wave gradients with gentle stylized lagoon wavelets
      let w1 = sin(wp.x * 3.8 + wp.z * 2.6 - t * 1.55) * 0.012;
      let w2 = cos(wp.x * 6.2 - wp.z * 4.1 + t * 2.10) * 0.008;
      let micro = (fbm2(wp.xz * 2.2 + vec2f(t * 0.25, -t * 0.35)) - 0.5) * 0.032;
      let wn = normalize(vec3f(
        -w_sim.z * 2.2 * energy + (w1 + micro) * 0.9,
        1.0,
        -w_sim.w * 2.2 * energy + (w2 - micro) * 0.9
      ));

      // Refracted underwater view: seabed + Voronoi caustics + swimming koi
      let clarity = clamp(u.u_mood.z, 0.25, 1.0);
      let depth = lagoon_bed_depth(wp.xz);
      let refr_xz = wp.xz + wn.xz * depth * 0.42;

      let bed_sand = mix(vec3f(0.68, 0.65, 0.48), vec3f(0.42, 0.52, 0.42), fbm2(refr_xz * 1.4));
      let caust = water_caustics(refr_xz * 1.15, t * 1.05);
      var under_col = bed_sand * (0.62 + 0.58 * caust * clarity) * (pal.sun_col * 0.72 + pal.ambient * 0.35);

      // Composite swimming koi fish beneath the water surface
      for (var k: i32 = 0; k < 3; k = k + 1) {
        let koi = eval_koi(refr_xz, t, k);
        under_col = mix(under_col, koi.rgb * (pal.sun_col * 0.88 + pal.ambient * 0.25), koi.a * 0.94);
      }

      // Beer-Lambert emerald-turquoise water absorption
      let absorb = exp(-depth * mix(1.45, 0.72, clarity));
      let water_tint = mix(pal.water_deep, pal.water_shallow, clamp(absorb * 1.15, 0.0, 1.0));
      let refracted = mix(water_tint, under_col * mix(vec3f(0.55, 0.95, 0.86), vec3f(0.88, 0.98, 0.94), absorb), absorb * 0.78);

      // Stylized painterly reflection of sky, cliffs & waterfall
      let refl_rd = reflect(rd, wn);
      var refl_col = render_sky(vec3f(refl_rd.x, max(refl_rd.y, 0.02), refl_rd.z), pal, t);
      // Add emerald canyon reflection bands along left/right & waterfall reflection ribbon
      let cliff_refl = smoothstep(0.08, 0.55, abs(wp.x - 0.4) * 0.16);
      let green_refl = vec3f(0.24, 0.58, 0.34) * (pal.sun_col * 0.65 + pal.ambient * 0.42);
      refl_col = mix(refl_col, green_refl, cliff_refl * (1.0 - smoothstep(0.22, 0.55, refl_rd.y)) * 0.72);
      let wrx = (wp.x - 4.12 + wn.x * 1.8) * 0.95;
      let wf_refl = exp(-(wrx * wrx)) * smoothstep(3.0, 13.5, wp.z);
      refl_col = mix(refl_col, vec3f(0.92, 0.97, 0.99) * pal.sun_col, wf_refl * 0.58);

      let fresnel = 0.05 + 0.58 * pow(max(1.0 - max(dot(wn, -rd), 0.0), 1e-4), 3.2);
      var water_col = mix(refracted, refl_col, clamp(fresnel, 0.08, 0.62));

      // Crisp animated sun sparkles + waterfall plunge foam ring
      let half_v = normalize(pal.sun_dir - rd);
      let spec = pow(max(dot(wn, half_v), 1e-4), 110.0) * 1.15;
      water_col = water_col + pal.sun_col * spec;

      // Waterfall plunge foam spread on water surface
      let plunge_d = length((wp.xz - vec2f(4.15, 13.45)) * vec2f(0.58, 0.95));
      let plunge_foam = (1.0 - smoothstep(0.35, 1.55, plunge_d + (fbm2(wp.xz * 2.5 - vec2f(0.0, t * 1.6)) - 0.5) * 0.45));
      water_col = mix(water_col, vec3f(0.94, 0.98, 0.99) * pal.sun_col, plunge_foam * 0.72);

      // Subtle ripple highlight rings from wave simulation
      let ring_hl = smoothstep(0.04, 0.22, abs(w_sim.r)) * 0.16;
      water_col = water_col + pal.sky_horizon * ring_hl;

      // Floating lily pads & pink lotus blossoms on top of the water surface
      let lily = eval_lily_pads(wp.xz, pal, t);
      water_col = mix(water_col, lily.rgb, lily.a);

      // Shoreline foam where lagoon meets foreground bank
      let shore_foam = (1.0 - smoothstep(0.08, 0.22, depth)) * (0.45 + 0.55 * sin(t * 2.1 + wp.x * 4.5));
      water_col = mix(water_col, vec3f(0.88, 0.95, 0.92), clamp(shore_foam * 0.28, 0.0, 0.35));

      col = water_col;
      best_t = t_water;
    }
  }

  // 3. Wooden Dock & Perched Kingfisher (tight bounding sphere check)
  let dock_c = vec3f(-2.35, 0.28, 3.85);
  let oc = ro - dock_c;
  let b_dock = dot(oc, rd);
  let c_dock = dot(oc, oc) - 1.95 * 1.95;
  if (b_dock * b_dock - c_dock > 0.0) {
    let t_start = max(0.5, -b_dock - sqrt(max(b_dock * b_dock - c_dock, 0.0)));
    let t_end = min(best_t, -b_dock + sqrt(max(b_dock * b_dock - c_dock, 0.0)));
    var td = t_start;
    for (var i: i32 = 0; i < 44; i = i + 1) {
      if (td > t_end) {
        break;
      }
      let dp = ro + rd * td;
      let res = map_dock(dp);
      if (res.x < 0.004) {
        col = shade_dock(dp, res.y, pal, t);
        best_t = td;
        break;
      }
      td = td + max(res.x, 0.012);
    }
  }

  // 4. Foreground Sunlit Bank, Stepping Stones & Framing Cave Arch
  var tf = 0.22;
  for (var i: i32 = 0; i < 48; i = i + 1) {
    if (tf > min(best_t, 5.2)) {
      break;
    }
    let fp = ro + rd * tf;
    let res = map_foreground(fp);
    if (res.x < 0.012) {
      col = shade_foreground(fp, res.y, pal, t);
      best_t = tf;
      break;
    }
    tf = tf + max(res.x * 0.85, 0.025);
  }

  // 5. Volumetric Sunbeams & Floating Pollen Motes
  col = col + render_atmosphere(uv, pal, t);

  // 6. Crisp Hanging Backlit Vines & Foreground Shore Flora
  let foliage = eval_hanging_foliage(uv, pal, t);
  col = mix(col, foliage.rgb, foliage.a);

  return vec4f(max(col, vec3f(0.0)), 1.0);
}
