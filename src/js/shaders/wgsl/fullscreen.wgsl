struct VertexOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VertexOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0)
  );
  let pos = positions[vid];
  var out: VertexOut;
  out.position = vec4f(pos, 0.0, 1.0);
  // Screen-space UV with (0, 0) at bottom-left, (1, 1) at top-right.
  out.uv = pos * 0.5 + vec2f(0.5, 0.5);
  return out;
}
