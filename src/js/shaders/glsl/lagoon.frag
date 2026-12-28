#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 frag_color;

uniform vec4 u_time_res;
uniform vec4 u_pointer;
uniform vec4 u_ripple;
uniform vec4 u_mood;
uniform vec4 u_camera;
uniform sampler2D u_wave_tex;

const float PI = 3.14159265;
const float TAU = 6.28318530;

// ---------------------------------------------------------------------------
// Noise & Procedural Primitives
// ---------------------------------------------------------------------------

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec2 k = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(k) * 43758.5453);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 s = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 s = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, s.x);
  float nx10 = mix(n010, n110, s.x);
  float nx01 = mix(n001, n101, s.x);
  float nx11 = mix(n011, n111, s.x);
  return mix(mix(nx00, nx10, s.y), mix(nx01, nx11, s.y), s.z);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.02 + vec3(11.3, 7.1, 19.7);
    a *= 0.5;
  }
  return v;
}

float voronoi_edge(vec2 p, float t) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float md1 = 8.0;
  float md2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(n + g);
      vec2 anim = 0.5 + 0.42 * sin(t + TAU * o);
      vec2 r = g + anim - f;
      float d = dot(r, r);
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

float water_caustics(vec2 p, float t) {
  float e1 = voronoi_edge(p * 1.15 + vec2(t * 0.14, -t * 0.09), t * 0.9);
  float e2 = voronoi_edge(p * 1.75 + vec2(-t * 0.11, t * 0.13) + vec2(3.7, 1.9), t * 1.15);
  float c1 = 1.0 - smoothstep(0.0, 0.24, e1);
  float c2 = 1.0 - smoothstep(0.0, 0.22, e2);
  return clamp((c1 * 0.72 + c2 * 0.58) * 1.18, 0.0, 1.35);
}

float rock_facets(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float md = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(n + g);
      float d = length(g + o - f);
      if (d < md) {
        md = d;
        id = o.x;
      }
    }
  }
  return id;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float sd_box(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, vec3(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sd_capsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a;
  vec3 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// ---------------------------------------------------------------------------
// Mood Lighting Palette
// ---------------------------------------------------------------------------

struct Palette {
  vec3 sun_dir;
  vec3 sun_col;
  vec3 sky_zenith;
  vec3 sky_horizon;
  vec3 ambient;
  vec3 water_shallow;
  vec3 water_deep;
  vec3 fog_col;
  vec3 cave_lit;
  vec3 cave_shadow;
};

Palette get_palette() {
  float sunset = clamp(u_mood.x, 0.0, 1.0);
  float night = clamp(u_mood.y, 0.0, 1.0);

  Palette p;
  vec3 sun_day = normalize(vec3(-0.56, 0.72, 0.41));
  vec3 sun_gold = normalize(vec3(-0.72, 0.34, 0.60));
  vec3 sun_moon = normalize(vec3(0.32, 0.78, 0.54));
  p.sun_dir = normalize(mix(mix(sun_day, sun_gold, sunset), sun_moon, night));

  p.sun_col = mix(
    mix(vec3(1.06, 0.98, 0.82), vec3(1.18, 0.68, 0.38), sunset),
    vec3(0.55, 0.76, 1.05),
    night
  );
  p.sky_zenith = mix(
    mix(vec3(0.24, 0.56, 0.95), vec3(0.26, 0.34, 0.68), sunset),
    vec3(0.04, 0.09, 0.22),
    night
  );
  p.sky_horizon = mix(
    mix(vec3(0.64, 0.85, 0.99), vec3(0.98, 0.64, 0.44), sunset),
    vec3(0.12, 0.24, 0.42),
    night
  );
  p.ambient = mix(
    mix(vec3(0.36, 0.44, 0.56), vec3(0.42, 0.32, 0.44), sunset),
    vec3(0.11, 0.18, 0.30),
    night
  );
  p.water_shallow = mix(
    mix(vec3(0.38, 0.84, 0.72), vec3(0.48, 0.72, 0.62), sunset),
    vec3(0.14, 0.44, 0.50),
    night
  );
  p.water_deep = mix(
    mix(vec3(0.07, 0.48, 0.46), vec3(0.10, 0.34, 0.42), sunset),
    vec3(0.03, 0.15, 0.25),
    night
  );
  p.fog_col = mix(
    mix(vec3(0.62, 0.83, 0.92), vec3(0.90, 0.63, 0.48), sunset),
    vec3(0.09, 0.19, 0.31),
    night
  );
  p.cave_lit = mix(
    mix(vec3(0.76, 0.63, 0.49), vec3(0.84, 0.54, 0.38), sunset),
    vec3(0.28, 0.33, 0.44),
    night
  );
  p.cave_shadow = mix(
    mix(vec3(0.27, 0.22, 0.24), vec3(0.26, 0.17, 0.24), sunset),
    vec3(0.07, 0.09, 0.16),
    night
  );
  return p;
}

// ---------------------------------------------------------------------------
// Water Simulation Sampling
// ---------------------------------------------------------------------------

vec2 world_to_wave_uv(vec2 xz) {
  float ux = (xz.x + 6.0) / 12.5;
  float uz = (xz.y - 1.4) / 14.1;
  return vec2(ux, uz);
}

vec4 sample_wave_field(vec2 xz) {
  vec2 wuv = world_to_wave_uv(xz);
  if (wuv.x < 0.0 || wuv.x > 1.0 || wuv.y < 0.0 || wuv.y > 1.0) {
    return vec4(0.0);
  }
  return texture(u_wave_tex, wuv);
}

// ---------------------------------------------------------------------------
// Sky & Painterly Cumulus Clouds
// ---------------------------------------------------------------------------

float cloud_puff(vec2 p, vec2 center, vec2 rad) {
  vec2 q = (p - center) / rad;
  return clamp(1.0 - length(q), 0.0, 1.0);
}

vec3 render_sky(vec3 rd, Palette pal, float t) {
  float y = clamp(rd.y, 0.0, 1.0);
  vec3 col = mix(pal.sky_horizon, pal.sky_zenith, pow(max(y, 1e-4), 0.62));

  float sun_dot = max(dot(rd, pal.sun_dir), 1e-4);
  col += pal.sun_col * pow(sun_dot, 9.0) * 0.24;
  col += pal.sun_col * pow(sun_dot, 48.0) * 0.35;

  float night = u_mood.y;
  if (night > 0.05 && rd.y > 0.08) {
    vec2 sp = floor(rd.xy / max(rd.z, 0.2) * 140.0);
    float st = hash21(sp);
    if (st > 0.992) {
      float twinkle = 0.6 + 0.4 * sin(t * 2.6 + st * 90.0);
      col += vec3(0.85, 0.92, 1.0) * night * twinkle * smoothstep(0.08, 0.32, rd.y);
    }
  }

  if (rd.z > 0.05 && rd.y > 0.05) {
    vec2 sky_p = rd.xy / max(rd.z, 0.2);
    float drift = sin(t * 0.05) * 0.055;
    float warp = (fbm2(sky_p * 5.2 + vec2(t * 0.04, 0.0)) - 0.5) * 0.055;

    vec2 c1_base = vec2(-0.085 + drift, 0.285);
    float c1 = 0.0;
    c1 = max(c1, cloud_puff(sky_p + warp, c1_base + vec2(-0.065, -0.014), vec2(0.058, 0.036)));
    c1 = max(c1, cloud_puff(sky_p + warp, c1_base + vec2(-0.012, 0.018), vec2(0.056, 0.056)));
    c1 = max(c1, cloud_puff(sky_p + warp, c1_base + vec2(0.046, 0.002), vec2(0.052, 0.040)));
    c1 = max(c1, cloud_puff(sky_p + warp, c1_base + vec2(0.088, -0.016), vec2(0.045, 0.026)));
    float c1_flat = smoothstep(-0.042, -0.005, sky_p.y - c1_base.y + warp * 0.5);
    float c1_alpha = smoothstep(0.14, 0.36, c1 * c1_flat);

    vec2 c2_base = vec2(0.068 + drift * 0.7, 0.165);
    float c2 = 0.0;
    c2 = max(c2, cloud_puff(sky_p + warp * 0.7, c2_base + vec2(-0.024, -0.004), vec2(0.034, 0.022)));
    c2 = max(c2, cloud_puff(sky_p + warp * 0.7, c2_base + vec2(0.006, 0.009), vec2(0.032, 0.028)));
    c2 = max(c2, cloud_puff(sky_p + warp * 0.7, c2_base + vec2(0.032, -0.005), vec2(0.026, 0.019)));
    float c2_alpha = smoothstep(0.16, 0.38, c2);

    float cloud_mask = max(c1_alpha, c2_alpha);
    if (cloud_mask > 0.001) {
      float local_y = (c1_alpha >= c2_alpha)
        ? clamp((sky_p.y - c1_base.y + 0.035) / 0.095, 0.0, 1.0)
        : clamp((sky_p.y - c2_base.y + 0.02) / 0.055, 0.0, 1.0);
      float top_lit = clamp(local_y * 0.85 + 0.25 + (fbm2(sky_p * 11.0) - 0.5) * 0.22, 0.0, 1.0);
      vec3 cloud_warm = mix(vec3(1.03, 0.99, 0.89), vec3(1.08, 0.82, 0.65), u_mood.x);
      vec3 cloud_cool = mix(vec3(0.74, 0.81, 0.92), vec3(0.62, 0.48, 0.56), u_mood.x);
      vec3 cloud_col = mix(cloud_cool, cloud_warm, smoothstep(0.18, 0.82, top_lit));
      cloud_col = mix(cloud_col, vec3(0.24, 0.34, 0.48) * (0.65 + 0.55 * top_lit), night);
      col = mix(col, cloud_col, cloud_mask * 0.96);
    }
  }

  return col;
}

// ---------------------------------------------------------------------------
// Background Canyon Cliffs, Terraces, Palms & Waterfall
// ---------------------------------------------------------------------------

float cliff_height(vec2 xz) {
  float x = xz.x;
  float z = xz.y;

  float left_mask = 1.0 - smoothstep(-6.5, -0.2, x + sin(z * 0.18) * 0.8);
  float right_mask = smoothstep(0.6, 5.8, x + cos(z * 0.16) * 0.6);
  float back_rim = smoothstep(13.5, 22.0, z);

  float cx = (x + 0.45) * 0.28;
  float center_hill = exp(-(cx * cx)) * smoothstep(15.5, 23.0, z) * 4.2;

  float left_h = left_mask * (5.6 + 2.6 * smoothstep(8.0, 19.0, z)) * smoothstep(4.5, 11.0, z);
  float right_h = right_mask * (4.9 + 2.4 * smoothstep(9.0, 19.5, z)) * smoothstep(6.0, 12.5, z);

  float wfx = (x - 4.15) * 0.72;
  float wf_cut = exp(-(wfx * wfx)) * smoothstep(11.8, 13.6, z) * (1.0 - smoothstep(15.8, 18.5, z));

  float h = max(max(left_h, right_h), center_hill + back_rim * 1.9);
  float strata = fbm2(xz * 0.24) * 1.85 + fbm2(xz * 0.62) * 0.55;
  h += strata * smoothstep(0.2, 2.2, h);

  float terraced = floor(h * 0.85) / 0.85 + smoothstep(0.15, 0.85, fract(h * 0.85)) / 0.85;
  h = mix(h, terraced, 0.42);

  float wf_ledge = mix(h, 4.75, wf_cut * 0.88);
  float pcx = (x - 4.15) * 0.65;
  float plunge_carve = exp(-(pcx * pcx)) * (1.0 - smoothstep(13.2, 14.3, z));
  return max(wf_ledge - plunge_carve * 5.2, -0.4);
}

vec2 map_canyon(vec3 p) {
  float ch = cliff_height(p.xz);
  float d_rock = (p.y - ch) * 0.56;

  float b1 = length((p - vec3(5.15, 0.35, 11.4)) / vec3(1.05, 0.78, 0.88)) - 0.78;
  float b2 = length((p - vec3(-3.6, 0.35, 9.6)) / vec3(1.25, 0.65, 0.95)) - 0.72;
  float b3 = length((p - vec3(-1.2, 0.18, 12.6)) / vec3(0.95, 0.42, 0.75)) - 0.58;
  float b4 = length((p - vec3(1.3, 0.16, 13.0)) / vec3(1.05, 0.40, 0.75)) - 0.56;
  float boulders = min(min(b1, b2), min(b3, b4)) + (fbm3(p * 1.4) - 0.5) * 0.16;

  d_rock = smin(d_rock, boulders, 0.35);

  float crown_n = fbm2(p.xz * 0.55 + vec2(4.2, 1.7));
  float is_terrace = smoothstep(1.2, 4.8, ch) * smoothstep(0.32, 0.62, crown_n);
  float d_foliage = (p.y - (ch + 0.55 + 0.85 * is_terrace)) * 0.68;

  if (d_foliage < d_rock && is_terrace > 0.25 && p.y > 0.65 && abs(p.x - 4.15) > 1.25) {
    return vec2(d_foliage, 2.0);
  }
  return vec2(d_rock, 1.0);
}

vec3 calc_canyon_normal(vec3 p) {
  vec2 e = vec2(0.06, 0.0);
  return normalize(vec3(
    map_canyon(p + e.xyy).x - map_canyon(p - e.xyy).x,
    map_canyon(p + e.yxy).x - map_canyon(p - e.yxy).x,
    map_canyon(p + e.yyx).x - map_canyon(p - e.yyx).x
  ));
}

vec3 shade_canyon(vec3 p, float mat, vec3 rd, Palette pal) {
  vec3 n = calc_canyon_normal(p);
  float sun_l = max(dot(n, pal.sun_dir), 0.0);
  float lit = smoothstep(0.05, 0.68, sun_l * 0.85 + 0.12);
  float sky_fill = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);

  vec3 base_col = vec3(0.0);
  if (mat > 1.5) {
    float leaf_var = fbm2(p.xz * 1.45 + vec2(p.y * 0.6, 0.0));
    vec3 sunlit_green = vec3(0.56, 0.78, 0.27);
    vec3 mid_green = vec3(0.24, 0.52, 0.24);
    vec3 deep_green = vec3(0.11, 0.27, 0.21);
    base_col = mix(deep_green, mix(mid_green, sunlit_green, smoothstep(0.32, 0.76, leaf_var + lit * 0.35)), 0.35 + 0.65 * lit);
    float rim = pow(clamp(1.0 - max(dot(n, -rd), 0.0), 1e-4, 1.0), 2.2) * lit;
    base_col += vec3(0.28, 0.42, 0.08) * rim;
  } else {
    float facet = rock_facets(p.xy * 0.85 + vec2(p.z * 0.45, 0.0));
    float strata = sin(p.y * 3.8 + fbm2(p.xz * 0.7) * 2.2) * 0.5 + 0.5;
    vec3 stone_warm = vec3(0.67, 0.58, 0.49);
    vec3 stone_mid = vec3(0.49, 0.44, 0.40);
    vec3 stone_cool = vec3(0.31, 0.33, 0.41);
    base_col = mix(stone_cool, mix(stone_mid, stone_warm, facet * 0.55 + strata * 0.35), 0.28 + 0.72 * lit);

    float moss_mask = smoothstep(0.52, 0.82, n.y) * smoothstep(0.22, 0.62, fbm2(p.xz * 0.65));
    vec3 moss_col = mix(vec3(0.22, 0.47, 0.22), vec3(0.58, 0.79, 0.28), lit);
    base_col = mix(base_col, moss_col, moss_mask * 0.88);

    float wwx = (p.x - 4.15) * 0.52;
    float wf_wet = exp(-(wwx * wwx)) * smoothstep(10.5, 13.5, p.z) * (1.0 - smoothstep(15.5, 18.0, p.z));
    base_col = mix(base_col, base_col * vec3(0.62, 0.70, 0.74), wf_wet * 0.55);
  }

  vec3 direct = pal.sun_col * lit * 0.92;
  vec3 hemi = mix(pal.ambient * 0.55, pal.sky_horizon * 0.42, sky_fill);
  vec3 col = base_col * (direct + hemi);

  float dist = length(p);
  float fog = smoothstep(9.0, 32.0, dist) * 0.44;
  return mix(col, pal.fog_col, fog);
}

vec3 render_palm_silhouettes(vec3 rd, vec3 base_col, float hit_t, Palette pal, float t) {
  if (rd.z < 0.2 || rd.y < 0.04) {
    return base_col;
  }
  vec2 p = rd.xy / rd.z;
  vec3 col = base_col;

  vec2 centers[5] = vec2[5](
    vec2(-0.20, 0.205),
    vec2(-0.155, 0.145),
    vec2(-0.075, 0.095),
    vec2(0.185, 0.225),
    vec2(0.245, 0.265)
  );
  float scales[5] = float[5](0.036, 0.030, 0.024, 0.032, 0.036);

  for (int i = 0; i < 5; i++) {
    float sway = sin(t * 1.15 + float(i) * 1.7) * 0.003;
    vec2 c = centers[i] + vec2(sway, 0.0);
    vec2 q = (p - c) / scales[i];
    float r = length(q);
    if (r < 1.35) {
      float ang = atan(q.y, q.x);
      float fronds = cos(ang * 7.0 + sin(r * 4.0) * 0.6) * 0.5 + 0.5;
      float star = smoothstep(0.22, 0.72, fronds) * (1.0 - smoothstep(0.35, 1.18, r));
      float trunk_x = q.x - sin(q.y * 1.2) * 0.08;
      float trunk = (1.0 - smoothstep(0.05, 0.11, abs(trunk_x))) * step(q.y, 0.0) * step(-1.8, q.y);
      float mask = clamp(max(star, trunk), 0.0, 1.0);
      if (mask > 0.02 && hit_t > 14.0) {
        vec3 palm_lit = mix(vec3(0.19, 0.42, 0.21), vec3(0.50, 0.72, 0.26), clamp(q.y * 0.5 + 0.55, 0.0, 1.0));
        vec3 shaded = palm_lit * (pal.sun_col * 0.62 + pal.ambient * 0.55);
        col = mix(col, mix(shaded, pal.fog_col, 0.26), mask * 0.92);
      }
    }
  }
  return col;
}

// ---------------------------------------------------------------------------
// Cascading Waterfall & Volumetric Plunge Mist
// ---------------------------------------------------------------------------

vec3 render_waterfall(vec3 ro, vec3 rd, float hit_t, vec3 base_col, Palette pal, float t) {
  if (rd.z <= 0.05) {
    return base_col;
  }
  float wf_z = 13.75;
  float tw = (wf_z - ro.z) / rd.z;
  if (tw <= 0.0 || tw > hit_t + 0.6) {
    return base_col;
  }
  vec3 wp = ro + rd * tw;
  vec3 col = base_col;

  float lx = (wp.x - 4.15) / 0.92;
  float ly = wp.y / 4.78;

  if (abs(lx) < 1.15 && ly > -0.02 && ly < 1.04) {
    float top_curve = 1.0 - 0.06 * lx * lx + 0.025 * sin(lx * 7.0);
    float edge_wobble = (fbm2(vec2(lx * 3.5, ly * 4.5 - t * 1.4)) - 0.5) * 0.14;
    float side_mask = 1.0 - smoothstep(0.76, 1.02, abs(lx) + edge_wobble);
    float top_mask = 1.0 - smoothstep(top_curve - 0.06, top_curve + 0.01, ly);
    float bot_mask = smoothstep(-0.02, 0.06, ly);
    float mask = side_mask * top_mask * bot_mask;

    if (mask > 0.005) {
      float s1 = fbm2(vec2(lx * 9.5, ly * 2.4 + t * 2.15));
      float s2 = fbm2(vec2(lx * 19.0 + 3.1, ly * 3.8 + t * 3.35));
      float s3 = noise2(vec2(lx * 32.0, ly * 6.0 + t * 4.8));
      float streaks = clamp(s1 * 0.55 + s2 * 0.42 + s3 * 0.25, 0.0, 1.0);

      vec3 aqua_core = mix(vec3(0.58, 0.85, 0.94), vec3(0.84, 0.95, 0.99), smoothstep(0.30, 0.78, streaks));
      vec3 bright_foam = vec3(0.99, 0.99, 0.98) * pal.sun_col * 0.98;
      float crest = smoothstep(0.84, 0.99, ly) * 0.55;
      float plunge = (1.0 - smoothstep(0.0, 0.24, ly)) * 0.65;
      float foam_amt = clamp(smoothstep(0.46, 0.80, streaks) + crest + plunge, 0.0, 1.0);

      vec3 wf_col = mix(aqua_core * (pal.ambient * 0.65 + pal.sun_col * 0.55), bright_foam, foam_amt);
      float right_shade = mix(1.0, 0.78, smoothstep(0.25, 0.95, lx));
      wf_col *= right_shade;
      wf_col = mix(wf_col, pal.fog_col, 0.12);

      col = mix(col, wf_col, mask * (0.82 + 0.18 * foam_amt));
    }
  }

  vec2 mp = (wp.xy - vec2(4.12, 0.36)) / vec2(1.65, 0.72);
  float mr = length(mp);
  if (mr < 1.35) {
    float mn1 = fbm2(mp * 2.6 + vec2(-t * 0.18, -t * 0.42));
    float mn2 = fbm2(mp * 4.8 + vec2(t * 0.15, -t * 0.65) + vec2(5.1, 2.3));
    float mist_shape = 1.0 - smoothstep(0.15, 1.25, mr + (mn1 - 0.5) * 0.45);
    float mist_alpha = clamp(mist_shape * (0.58 + 0.52 * mn2), 0.0, 0.88);
    vec3 mist_col = mix(pal.sky_horizon, vec3(0.98, 0.99, 1.0) * pal.sun_col, 0.55);
    col = mix(col, mist_col, mist_alpha);
  }

  return col;
}

// ---------------------------------------------------------------------------
// Underwater Lagoon Bed, Koi Fish, Lily Pads & Lotus Blossoms
// ---------------------------------------------------------------------------

float lagoon_bed_depth(vec2 xz) {
  float shore = smoothstep(1.9, 5.2, xz.y);
  float sides = 1.0 - smoothstep(2.4, 5.8, abs(xz.x - 0.3));
  float far_shallow = 1.0 - smoothstep(11.5, 14.5, xz.y) * 0.45;
  float ripples = fbm2(xz * 0.45) * 0.22;
  return clamp((0.10 + 1.45 * shore * (0.35 + 0.65 * sides) * far_shallow) + ripples, 0.08, 1.85);
}

vec4 eval_koi(vec2 xz, float t, int index) {
  float phase = t * 0.24;
  vec2 center = vec2(1.05, 5.7);
  float rx = 1.15;
  float rz = 0.72;
  float scale = 0.34;
  float is_gold = 0.0;

  if (index == 1) {
    phase = t * 0.20 + 2.35;
    center = vec2(1.65, 5.35);
    rx = 1.05;
    rz = 0.62;
    scale = 0.30;
    is_gold = 1.0;
  } else if (index == 2) {
    phase = -t * 0.18 + 1.1;
    center = vec2(2.75, 5.85);
    rx = 0.75;
    rz = 0.52;
    scale = 0.27;
    is_gold = 0.5;
  }

  vec2 pos = center + vec2(cos(phase) * rx, sin(phase) * rz);
  vec2 vel = normalize(vec2(-sin(phase) * rx, cos(phase) * rz));
  vec2 perp = vec2(-vel.y, vel.x);

  vec2 rel = xz - pos;
  float along = dot(rel, vel) / scale;
  float across = dot(rel, perp) / scale;

  float swim_wave = sin(t * 5.8 - along * 3.6 + float(index) * 2.0) * 0.14 * (1.0 - smoothstep(-1.0, 0.45, along));
  across -= swim_wave;

  float body_w = mix(0.24, 0.04, clamp((0.45 - along) / 1.45, 0.0, 1.0)) * (1.0 - smoothstep(0.42, 0.95, along)) * smoothstep(-1.15, -0.75, along);
  float tail_w = (1.0 - smoothstep(-1.18, -0.62, along)) * smoothstep(-1.42, -1.18, along) * 0.24;
  float half_w = max(body_w, tail_w);
  float body_mask = (1.0 - smoothstep(half_w * 0.72, half_w + 0.03, abs(across))) * step(-1.42, along) * step(along, 0.95);

  float fin_d = length(vec2((along - 0.15) * 1.8, abs(across) - 0.26));
  float fin_mask = 1.0 - smoothstep(0.12, 0.20, fin_d);

  float alpha = clamp(max(body_mask, fin_mask * 0.65), 0.0, 1.0);
  if (alpha < 0.01) {
    return vec4(0.0);
  }

  float spot = smoothstep(0.44, 0.56, noise2(vec2(along * 2.6 + float(index) * 4.0, across * 3.2)));
  vec3 calico = mix(vec3(0.98, 0.96, 0.92), vec3(0.96, 0.34, 0.12), spot);
  vec3 gold = vec3(0.98, 0.64, 0.16);
  vec3 koi_col = mix(calico, gold, is_gold);
  return vec4(koi_col, alpha);
}

vec4 eval_lily_pads(vec2 xz, Palette pal, float t) {
  vec3 pads[9] = vec3[9](
    vec3(1.95, 4.15, 0.28),
    vec3(2.42, 4.35, 0.25),
    vec3(2.86, 4.05, 0.30),
    vec3(2.38, 3.72, 0.23),
    vec3(1.62, 4.65, 0.22),
    vec3(2.15, 4.88, 0.26),
    vec3(2.74, 4.78, 0.24),
    vec3(3.22, 4.55, 0.26),
    vec3(3.05, 5.22, 0.22)
  );
  float has_lotus[9] = float[9](1.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.8);

  vec3 out_col = vec3(0.0);
  float out_alpha = 0.0;

  for (int i = 0; i < 9; i++) {
    vec3 pinfo = pads[i];
    vec2 bob = vec2(sin(t * 0.75 + float(i) * 1.4), cos(t * 0.68 + float(i) * 1.9)) * 0.018;
    vec2 q = xz - (pinfo.xy + bob);
    float r = length(q);
    float rad = pinfo.z;

    if (r < rad * 1.25) {
      float ang = atan(q.y, q.x) + float(i) * 1.15;
      float notch_ang = abs(atan(sin(ang), cos(ang)));
      float notch = smoothstep(0.12, 0.26, notch_ang);
      float edge = 1.0 - smoothstep(rad * 0.88, rad, r);
      float pad_mask = edge * notch;

      if (pad_mask > 0.01) {
        float veins = sin(ang * 12.0) * 0.5 + 0.5;
        vec3 pad_base = mix(vec3(0.24, 0.52, 0.25), vec3(0.46, 0.74, 0.31), clamp(r / rad * 0.65 + veins * 0.2, 0.0, 1.0));
        vec3 col = pad_base * (pal.sun_col * 0.76 + pal.ambient * 0.45);

        if (has_lotus[i] > 0.5 && r < rad * 0.65) {
          vec2 lq = q / (rad * 0.48);
          float lr = length(lq);
          float lang = atan(lq.y, lq.x);
          float outer_p = abs(cos(lang * 4.0)) * 0.45 + 0.55;
          float inner_p = abs(sin(lang * 4.0 + 0.4)) * 0.35 + 0.42;
          float p_outer = 1.0 - smoothstep(outer_p * 0.78, outer_p, lr);
          float p_inner = 1.0 - smoothstep(inner_p * 0.62, inner_p * 0.85, lr);
          float center_gold = 1.0 - smoothstep(0.16, 0.28, lr);

          vec3 pink_outer = vec3(0.95, 0.56, 0.73) * (pal.sun_col * 0.85 + pal.ambient * 0.35);
          vec3 pink_inner = vec3(1.00, 0.78, 0.88) * (pal.sun_col * 0.92 + pal.ambient * 0.30);
          vec3 gold_col = vec3(1.00, 0.84, 0.34) * pal.sun_col;

          col = mix(col, pink_outer, p_outer);
          col = mix(col, pink_inner, p_inner);
          col = mix(col, gold_col, center_gold);
        }

        out_col = col;
        out_alpha = max(out_alpha, pad_mask);
      }
    }
  }

  return vec4(out_col, out_alpha);
}

// ---------------------------------------------------------------------------
// Rustic Wooden Dock & Perched Kingfisher
// ---------------------------------------------------------------------------

vec2 map_dock(vec3 p) {
  vec3 pivot = vec3(-2.35, 0.22, 3.85);
  vec3 q = p - pivot;
  q.xz = rot2(-0.14) * q.xz;

  float d = 1e5;
  float mat = 3.0;

  float plank_step = 0.28;
  float idx = clamp(round(q.x / plank_step), -3.0, 3.0);
  float px = q.x - idx * plank_step;
  float tilt = sin(idx * 2.1) * 0.008;
  float plank = sd_box(vec3(px, q.y - 0.14 - tilt, q.z), vec3(0.118, 0.028, 0.54)) - 0.006;
  d = min(d, plank);

  float beam1 = sd_box(q - vec3(0.0, 0.06, -0.36), vec3(1.06, 0.052, 0.055)) - 0.005;
  float beam2 = sd_box(q - vec3(0.0, 0.06, 0.36), vec3(1.06, 0.052, 0.055)) - 0.005;
  d = min(d, min(beam1, beam2));

  float post_fr = sd_capsule(q, vec3(0.86, -0.65, -0.42), vec3(0.86, 0.42, -0.42), 0.058);
  float post_br = sd_capsule(q, vec3(0.86, -0.65, 0.42), vec3(0.86, 0.38, 0.42), 0.056);
  float post_fl = sd_capsule(q, vec3(-0.48, -0.65, -0.42), vec3(-0.48, 0.36, -0.42), 0.056);
  float post_bl = sd_capsule(q, vec3(-0.48, -0.65, 0.42), vec3(-0.48, 0.34, 0.42), 0.056);
  d = min(d, min(min(post_fr, post_br), min(post_fl, post_bl)));

  vec3 kp = q - vec3(0.86, 0.51, -0.42);
  float k_body = length(kp / vec3(0.062, 0.088, 0.058)) - 1.0;
  float k_head = length((kp - vec3(0.025, 0.095, 0.0)) / vec3(0.048, 0.046, 0.045)) - 1.0;
  float k_tail = sd_capsule(kp, vec3(-0.025, -0.04, 0.0), vec3(-0.082, -0.105, 0.0), 0.014);
  float k_beak = sd_capsule(kp, vec3(0.058, 0.096, 0.0), vec3(0.128, 0.092, 0.0), 0.008);
  float k_bird = min(smin(k_body * 0.058, k_head * 0.045, 0.015), min(k_tail, k_beak));

  if (k_bird < d) {
    d = k_bird;
    mat = (k_beak < k_body * 0.058 && k_beak < k_head * 0.045) ? 5.0 : 4.0;
  }

  return vec2(d, mat);
}

vec3 calc_dock_normal(vec3 p) {
  vec2 e = vec2(0.006, 0.0);
  return normalize(vec3(
    map_dock(p + e.xyy).x - map_dock(p - e.xyy).x,
    map_dock(p + e.yxy).x - map_dock(p - e.yxy).x,
    map_dock(p + e.yyx).x - map_dock(p - e.yyx).x
  ));
}

vec3 shade_dock(vec3 p, float mat, Palette pal, float t) {
  vec3 n = calc_dock_normal(p);
  float lit = smoothstep(0.0, 0.72, max(dot(n, pal.sun_dir), 0.0) * 0.9 + 0.14);

  if (mat > 4.5) {
    return vec3(0.12, 0.14, 0.18) * (pal.sun_col * 0.5 + pal.ambient * 0.6);
  }
  if (mat > 3.5) {
    float breast = smoothstep(-0.01, 0.04, n.x) * (1.0 - smoothstep(0.68, 0.76, p.y));
    vec3 bird_col = mix(vec3(0.10, 0.58, 0.84), vec3(0.94, 0.44, 0.14), breast);
    return bird_col * (pal.sun_col * (0.45 + 0.65 * lit) + pal.ambient * 0.45);
  }

  float grain = fbm2(vec2(p.x * 8.0, p.z * 26.0));
  vec3 wood_top = vec3(0.63, 0.41, 0.27);
  vec3 wood_dark = vec3(0.32, 0.20, 0.14);
  vec3 wood = mix(wood_dark, wood_top, 0.35 + 0.65 * grain);

  float wet = 1.0 - smoothstep(0.0, 0.16, p.y);
  wood = mix(wood, wood * 0.52, wet * 0.65);

  float gobo = smoothstep(0.38, 0.66, fbm2(p.xz * 1.45 + vec2(sin(t * 0.45) * 0.14, cos(t * 0.38) * 0.10)));
  return wood * (pal.sun_col * lit * (0.55 + 0.45 * gobo) + pal.ambient * 0.55);
}

// ---------------------------------------------------------------------------
// Foreground Sandy Bank, Stepping Stones & Framing Cave Arch
// ---------------------------------------------------------------------------

float cave_opening_sdf(vec3 p) {
  vec2 center = vec2(0.05, 1.48);
  vec2 q = (p.xy - center) / vec2(2.75, 1.82);
  float arch_warp = sin(p.x * 1.15 + p.z * 0.4) * 0.11 + (fbm3(p * 0.85) - 0.5) * 0.34;
  float lower_open = (1.0 - smoothstep(-0.85, -0.15, q.y)) * 0.42;
  return length(q) - (1.02 + arch_warp + lower_open);
}

vec2 map_foreground(vec3 p) {
  float cove_curve = 2.48 + sin(p.x * 0.72) * 0.42 - 0.14 * p.x * p.x;
  float sand_slope = 1.0 - smoothstep(cove_curve - 1.35, cove_curve + 0.75, p.z);
  float sand_h = -0.18 + sand_slope * 0.52 + (fbm2(p.xz * 0.9) - 0.5) * 0.10;
  float d_sand = (p.y - sand_h) * 0.72;

  float st1 = sd_box(p - vec3(-0.32, 0.11, 1.45), vec3(0.46, 0.085, 0.28)) - 0.045;
  float st2 = sd_box(p - vec3(0.58, 0.02, 1.05), vec3(0.58, 0.095, 0.34)) - 0.055;
  float st3 = sd_box(p - vec3(1.55, 0.08, 1.68), vec3(0.32, 0.075, 0.22)) - 0.04;
  float d_stones = min(min(st1, st2), st3) + (fbm3(p * 2.2) - 0.5) * 0.04;

  float d_cave = 1e5;
  if (p.z < 3.4) {
    float tunnel = -cave_opening_sdf(p);
    float back_cut = p.z - 2.65 + (fbm2(p.xy * 0.9) - 0.5) * 0.55;
    float rock_bump = (fbm3(p * 1.45) - 0.5) * 0.26;
    d_cave = max(tunnel, back_cut) + rock_bump;
    float floor_mask = smoothstep(0.15, 0.95, p.y);
    d_cave = mix(max(d_cave, 0.65 - abs(p.x) * 0.22), d_cave, floor_mask);
  }

  vec2 res = vec2(d_sand, 10.0);
  if (d_stones < res.x) {
    res = vec2(d_stones, 11.0);
  }
  if (d_cave < res.x) {
    res = vec2(d_cave, 12.0);
  }
  return res;
}

vec3 calc_fg_normal(vec3 p) {
  vec2 e = vec2(0.025, 0.0);
  return normalize(vec3(
    map_foreground(p + e.xyy).x - map_foreground(p - e.xyy).x,
    map_foreground(p + e.yxy).x - map_foreground(p - e.yxy).x,
    map_foreground(p + e.yyx).x - map_foreground(p - e.yyx).x
  ));
}

vec3 shade_foreground(vec3 p, float mat, Palette pal, float t) {
  vec3 n = calc_fg_normal(p);
  float sun_dot = max(dot(n, pal.sun_dir), 0.0);
  float lit = smoothstep(0.02, 0.72, sun_dot * 0.88 + 0.10);

  vec2 wind = vec2(sin(t * 0.65) * 0.14, cos(t * 0.52) * 0.11);
  float gobo_n = fbm2(p.xz * 1.65 + wind) * 0.65 + fbm2(p.xz * 3.4 - wind * 1.3) * 0.35;
  float gobo = smoothstep(0.42, 0.64, gobo_n);

  if (mat < 10.5) {
    vec3 sand_lit = vec3(0.84, 0.76, 0.56);
    vec3 sand_shd = vec3(0.32, 0.30, 0.27);
    float grain = fbm2(p.xz * 9.0) * 0.12;
    vec3 col = mix(sand_shd, sand_lit, gobo * (0.45 + 0.55 * lit)) + vec3(grain * 0.4);
    float wet = 1.0 - smoothstep(-0.02, 0.16, p.y);
    col = mix(col, col * vec3(0.62, 0.68, 0.64), wet * 0.62);
    vec2 cell = floor(p.xz * 2.8);
    vec2 f = fract(p.xz * 2.8) - vec2(0.5);
    float rnd = hash21(cell);
    if (rnd > 0.78) {
      vec2 lf = rot2(rnd * TAU) * f;
      float ld = length(lf * vec2(1.2, 2.8));
      float lmask = 1.0 - smoothstep(0.09, 0.13, ld);
      vec3 lcol = mix(vec3(0.55, 0.66, 0.24), vec3(0.82, 0.74, 0.34), gobo);
      col = mix(col, lcol, lmask * 0.9);
    }
    return col * (pal.sun_col * (0.42 + 0.62 * gobo) + pal.ambient * 0.44);
  }

  if (mat < 11.5) {
    float facet = rock_facets(p.xz * 2.6);
    vec3 stone = mix(vec3(0.33, 0.32, 0.31), vec3(0.62, 0.58, 0.51), facet * 0.55 + lit * 0.45);
    return stone * (pal.sun_col * lit * (0.45 + 0.55 * gobo) + pal.ambient * 0.52);
  }

  float facet = rock_facets(p.xy * 1.35 + vec2(p.z * 0.9, 0.0));
  float strata = fbm3(p * 1.8);
  vec3 rock_albedo = mix(pal.cave_shadow, pal.cave_lit, clamp(facet * 0.42 + strata * 0.35 + lit * 0.48, 0.0, 1.0));

  float ao = clamp(0.45 + 0.55 * smoothstep(-1.4, 2.5, p.z), 0.35, 1.0);
  vec3 col = rock_albedo * (pal.sun_col * lit * 0.62 + pal.ambient * 0.78) * ao;

  float inner_wall = smoothstep(0.15, 0.9, abs(n.x)) * (1.0 - smoothstep(1.2, 2.8, p.y)) * smoothstep(-0.8, 1.8, p.z);
  float down_facing = (1.0 - smoothstep(-0.65, -0.05, n.y)) * smoothstep(0.2, 2.2, p.z);
  float caust = water_caustics(vec2(p.z * 0.95 + p.x * 0.35, p.y * 0.95), t * 1.1);
  float bounce_mask = clamp(inner_wall * 0.85 + down_facing * 0.55, 0.0, 1.0);
  vec3 bounce_col = mix(vec3(0.54, 0.86, 0.78), vec3(0.95, 0.84, 0.58), 0.35);
  col += bounce_col * caust * bounce_mask * 0.24 * (1.0 - u_mood.y * 0.55);

  return col;
}

// ---------------------------------------------------------------------------
// Backlit Hanging Vines, Shore Flowers & Tropical Reeds
// ---------------------------------------------------------------------------

vec4 eval_hanging_foliage(vec2 uv, Palette pal, float t) {
  float aspect = u_time_res.x / max(u_time_res.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  float arch_edge = 0.88 - 0.24 * p.x * p.x + sin(p.x * 4.2) * 0.025;

  if (p.y < arch_edge - 0.34 && abs(p.x) < 0.58) {
    return vec4(0.0);
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  for (int layer = 0; layer < 2; layer++) {
    float lf = float(layer);
    float freq = (layer == 1) ? 26.0 : 17.0;
    float sway = sin(t * (1.25 + lf * 0.45) + p.x * 5.2 + lf * 2.1) * (0.011 + 0.014 * clamp(arch_edge - p.y, 0.0, 0.3));
    float sx = p.x + sway;

    float strand_id = floor(sx * freq);
    float rnd = hash21(vec2(strand_id, 19.3 + lf * 7.1));
    float strand_len = (0.08 + 0.24 * rnd) * (1.0 - smoothstep(0.22, 0.74, abs(p.x) - 0.18));

    float local_x = (fract(sx * freq) - 0.5) / freq;
    float drop_y = arch_edge + 0.04 - p.y;

    if (drop_y > -0.02 && drop_y < strand_len) {
      float stem_w = 0.0018;
      float stem = 1.0 - smoothstep(stem_w, stem_w * 2.0, abs(local_x + sin(drop_y * 28.0 + rnd * 6.0) * 0.003));

      float leaf_step = 0.026 + 0.008 * lf;
      float leaf_idx = floor(drop_y / leaf_step);
      float ly = fract(drop_y / leaf_step) - 0.5;
      float side = (mod(leaf_idx, 2.0) < 0.5) ? 1.0 : -1.0;
      vec2 l_off = vec2(local_x - side * 0.012, ly * leaf_step);
      vec2 l_rot = rot2(side * (0.58 + 0.18 * sin(t * 1.4 + leaf_idx))) * l_off;
      float lx_n = l_rot.x / 0.018;
      float ly_n = l_rot.y / 0.0075;
      float leaf_d = length(vec2(lx_n, ly_n / max(0.35, 1.0 - abs(lx_n) * 0.72)));
      float leaf_mask = 1.0 - smoothstep(0.75, 0.96, leaf_d);

      float strand_alpha = clamp(max(stem * 0.85, leaf_mask), 0.0, 1.0);
      if (strand_alpha > 0.02) {
        float backlit = clamp(1.0 - lf * 0.55 + (1.0 - smoothstep(0.0, 0.55, abs(p.x))) * 0.35, 0.0, 1.0);
        vec3 dark_leaf = vec3(0.14, 0.31, 0.13);
        vec3 bright_leaf = vec3(0.64, 0.86, 0.25);
        vec3 leaf_col = mix(dark_leaf, bright_leaf, backlit * (0.55 + 0.45 * rnd)) * (pal.sun_col * 0.82 + pal.ambient * 0.38);
        col = mix(col, leaf_col, strand_alpha);
        alpha = max(alpha, strand_alpha);
      }
    }
  }

  vec2 lb = (uv - vec2(0.12, 0.33)) * vec2(aspect, 1.0);
  if (length(lb) < 0.16) {
    float bush_n = fbm2(lb * 22.0 + vec2(sin(t * 0.9) * 0.12, 0.0));
    float bush_mask = 1.0 - smoothstep(0.05, 0.13, length(lb) + (bush_n - 0.5) * 0.06);
    float flower_n = noise2(lb * 44.0 + vec2(2.4, 7.1));
    float flower_mask = bush_mask * smoothstep(0.56, 0.74, flower_n);
    if (bush_mask > 0.05) {
      vec3 foliage = vec3(0.24, 0.46, 0.20) * (pal.sun_col * 0.75 + pal.ambient * 0.45);
      vec3 coral = mix(vec3(0.92, 0.42, 0.32), vec3(0.99, 0.68, 0.54), flower_n) * pal.sun_col * 0.92;
      vec3 bcol = mix(foliage, coral, flower_mask);
      col = mix(col, bcol, bush_mask * 0.86);
      alpha = max(alpha, bush_mask * 0.86);
    }
  }

  vec2 rb = (uv - vec2(0.84, 0.34)) * vec2(aspect, 1.0);
  float rbr = length(rb);
  if (rbr < 0.14) {
    float ang = atan(rb.y, rb.x);
    float blades = abs(cos(ang * 5.0 + sin(rbr * 18.0 + t * 0.8) * 0.35));
    float brom_mask = smoothstep(0.42, 0.78, blades) * (1.0 - smoothstep(0.03, 0.11, rbr)) * step(-0.04, rb.y);
    if (brom_mask > 0.04) {
      vec3 brom_col = mix(vec3(0.76, 0.24, 0.12), vec3(0.95, 0.52, 0.24), clamp(rbr * 9.0, 0.0, 1.0)) * (pal.sun_col * 0.82 + pal.ambient * 0.35);
      col = mix(col, brom_col, brom_mask * 0.9);
      alpha = max(alpha, brom_mask * 0.9);
    }
  }

  return vec4(col, alpha);
}

// ---------------------------------------------------------------------------
// Volumetric Sunbeams & Floating Golden Pollen Motes
// ---------------------------------------------------------------------------

vec3 render_atmosphere(vec2 uv, Palette pal, float t) {
  float beam_coord = uv.x * 1.15 + uv.y * 0.58;
  float b1 = pow(max(sin(beam_coord * 11.0 + sin(t * 0.22) * 0.6) * 0.5 + 0.5, 1e-4), 3.0);
  float b2 = pow(max(sin(beam_coord * 19.0 - 1.4) * 0.5 + 0.5, 1e-4), 4.0);
  float center_open = (1.0 - smoothstep(0.18, 0.52, abs(uv.x - 0.48))) * smoothstep(0.18, 0.86, uv.y);
  float shafts = (b1 * 0.65 + b2 * 0.35) * center_open * 0.095 * (1.0 - u_mood.y * 0.65);

  vec3 glow = pal.sun_col * shafts;
  float aspect = u_time_res.x / max(u_time_res.y, 1.0);

  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    vec2 seed = hash22(vec2(fi * 3.17, 9.41));
    float mx = fract(seed.x + t * (0.012 + seed.y * 0.010) + sin(t * 0.7 + fi) * 0.018);
    float my = 0.22 + fract(seed.y + sin(t * 0.35 + fi * 1.7) * 0.05) * 0.62;
    float d = length((uv - vec2(mx, my)) * vec2(aspect, 1.0));
    float pulse = 0.55 + 0.45 * sin(t * 2.2 + fi * 2.5);
    float mote = exp(-d * d * 95000.0) * pulse;
    glow += mix(vec3(1.0, 0.94, 0.68), vec3(0.65, 0.95, 1.0), u_mood.y) * mote * 0.55;
  }

  return glow;
}

// ---------------------------------------------------------------------------
// Main Lagoon World Render
// ---------------------------------------------------------------------------

vec4 render_background_ray(vec3 ro, vec3 rd, Palette pal, float t) {
  vec3 col = render_sky(rd, pal, t);
  float hit_t = 40.0;

  float dist = 4.2;
  for (int i = 0; i < 52; i++) {
    vec3 p = ro + rd * dist;
    if (p.y > 9.5 && rd.y > 0.0) {
      break;
    }
    vec2 res = map_canyon(p);
    if (res.x < 0.025) {
      hit_t = dist;
      col = shade_canyon(p, res.y, rd, pal);
      break;
    }
    dist += max(res.x, 0.06);
    if (dist > 34.0) {
      break;
    }
  }

  col = render_palm_silhouettes(rd, col, hit_t, pal, t);
  col = render_waterfall(ro, rd, hit_t, col, pal, t);
  return vec4(col, hit_t);
}

void main() {
  vec2 uv = v_uv;
  vec2 res = u_time_res.xy;
  float t = u_time_res.z;
  Palette pal = get_palette();

  float aspect = res.x / max(res.y, 1.0);
  vec2 p_ndc = (uv * 2.0 - 1.0) * vec2(aspect, 1.0);

  float px = u_camera.x;
  float py = u_camera.y;
  float breathe = sin(t * 0.55) * 0.025;
  vec3 ro = vec3(px * 0.52, 1.42 + py * 0.24 + breathe, -1.35 + u_camera.z * 0.35);
  vec3 ta = vec3(0.18 + px * 0.20, 1.24 + py * 0.14, 10.0);

  vec3 fwd = normalize(ta - ro);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  vec3 rd = normalize(fwd * 1.48 + right * p_ndc.x + up * p_ndc.y);

  vec4 bg = render_background_ray(ro, rd, pal, t);
  vec3 col = bg.rgb;
  float best_t = bg.w;

  if (rd.y < -0.002) {
    float t_water = -ro.y / rd.y;
    if (t_water > 1.2 && t_water < best_t) {
      vec3 wp = ro + rd * t_water;
      vec4 w_sim = sample_wave_field(wp.xz);
      float energy = max(0.35, u_mood.w);

      float w1 = sin(wp.x * 3.8 + wp.z * 2.6 - t * 1.55) * 0.012;
      float w2 = cos(wp.x * 6.2 - wp.z * 4.1 + t * 2.10) * 0.008;
      float micro = (fbm2(wp.xz * 2.2 + vec2(t * 0.25, -t * 0.35)) - 0.5) * 0.032;
      vec3 wn = normalize(vec3(
        -w_sim.z * 2.2 * energy + (w1 + micro) * 0.9,
        1.0,
        -w_sim.w * 2.2 * energy + (w2 - micro) * 0.9
      ));

      float clarity = clamp(u_mood.z, 0.25, 1.0);
      float depth = lagoon_bed_depth(wp.xz);
      vec2 refr_xz = wp.xz + wn.xz * depth * 0.42;

      vec3 bed_sand = mix(vec3(0.68, 0.65, 0.48), vec3(0.42, 0.52, 0.42), fbm2(refr_xz * 1.4));
      float caust = water_caustics(refr_xz * 1.15, t * 1.05);
      vec3 under_col = bed_sand * (0.62 + 0.58 * caust * clarity) * (pal.sun_col * 0.72 + pal.ambient * 0.35);

      for (int k = 0; k < 3; k++) {
        vec4 koi = eval_koi(refr_xz, t, k);
        under_col = mix(under_col, koi.rgb * (pal.sun_col * 0.88 + pal.ambient * 0.25), koi.a * 0.94);
      }

      float absorb = exp(-depth * mix(1.45, 0.72, clarity));
      vec3 water_tint = mix(pal.water_deep, pal.water_shallow, clamp(absorb * 1.15, 0.0, 1.0));
      vec3 refracted = mix(water_tint, under_col * mix(vec3(0.55, 0.95, 0.86), vec3(0.88, 0.98, 0.94), absorb), absorb * 0.78);

      vec3 refl_rd = reflect(rd, wn);
      vec3 refl_col = render_sky(vec3(refl_rd.x, max(refl_rd.y, 0.02), refl_rd.z), pal, t);
      float cliff_refl = smoothstep(0.08, 0.55, abs(wp.x - 0.4) * 0.16);
      vec3 green_refl = vec3(0.24, 0.58, 0.34) * (pal.sun_col * 0.65 + pal.ambient * 0.42);
      refl_col = mix(refl_col, green_refl, cliff_refl * (1.0 - smoothstep(0.22, 0.55, refl_rd.y)) * 0.72);
      float wrx = (wp.x - 4.12 + wn.x * 1.8) * 0.95;
      float wf_refl = exp(-(wrx * wrx)) * smoothstep(3.0, 13.5, wp.z);
      refl_col = mix(refl_col, vec3(0.92, 0.97, 0.99) * pal.sun_col, wf_refl * 0.58);

      float fresnel = 0.05 + 0.58 * pow(max(1.0 - max(dot(wn, -rd), 0.0), 1e-4), 3.2);
      vec3 water_col = mix(refracted, refl_col, clamp(fresnel, 0.08, 0.62));

      vec3 half_v = normalize(pal.sun_dir - rd);
      float spec = pow(max(dot(wn, half_v), 1e-4), 110.0) * 1.15;
      water_col += pal.sun_col * spec;

      float plunge_d = length((wp.xz - vec2(4.15, 13.45)) * vec2(0.58, 0.95));
      float plunge_foam = 1.0 - smoothstep(0.35, 1.55, plunge_d + (fbm2(wp.xz * 2.5 - vec2(0.0, t * 1.6)) - 0.5) * 0.45);
      water_col = mix(water_col, vec3(0.94, 0.98, 0.99) * pal.sun_col, plunge_foam * 0.72);

      float ring_hl = smoothstep(0.04, 0.22, abs(w_sim.r)) * 0.16;
      water_col += pal.sky_horizon * ring_hl;

      vec4 lily = eval_lily_pads(wp.xz, pal, t);
      water_col = mix(water_col, lily.rgb, lily.a);

      float shore_foam = (1.0 - smoothstep(0.08, 0.22, depth)) * (0.45 + 0.55 * sin(t * 2.1 + wp.x * 4.5));
      water_col = mix(water_col, vec3(0.88, 0.95, 0.92), clamp(shore_foam * 0.28, 0.0, 0.35));

      col = water_col;
      best_t = t_water;
    }
  }

  vec3 dock_c = vec3(-2.35, 0.28, 3.85);
  vec3 oc = ro - dock_c;
  float b_dock = dot(oc, rd);
  float c_dock = dot(oc, oc) - 1.95 * 1.95;
  if (b_dock * b_dock - c_dock > 0.0) {
    float root = sqrt(max(b_dock * b_dock - c_dock, 0.0));
    float t_start = max(0.5, -b_dock - root);
    float t_end = min(best_t, -b_dock + root);
    float td = t_start;
    for (int i = 0; i < 44; i++) {
      if (td > t_end) {
        break;
      }
      vec3 dp = ro + rd * td;
      vec2 res = map_dock(dp);
      if (res.x < 0.004) {
        col = shade_dock(dp, res.y, pal, t);
        best_t = td;
        break;
      }
      td += max(res.x, 0.012);
    }
  }

  float tf = 0.22;
  for (int i = 0; i < 48; i++) {
    if (tf > min(best_t, 5.2)) {
      break;
    }
    vec3 fp = ro + rd * tf;
    vec2 res = map_foreground(fp);
    if (res.x < 0.012) {
      col = shade_foreground(fp, res.y, pal, t);
      best_t = tf;
      break;
    }
    tf += max(res.x * 0.85, 0.025);
  }

  col += render_atmosphere(uv, pal, t);

  vec4 foliage = eval_hanging_foliage(uv, pal, t);
  col = mix(col, foliage.rgb, foliage.a);

  frag_color = vec4(max(col, vec3(0.0)), 1.0);
}
