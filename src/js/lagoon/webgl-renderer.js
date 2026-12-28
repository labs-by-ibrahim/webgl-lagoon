import fullscreenVert from "@/js/shaders/glsl/fullscreen.vert?raw";
import waveFrag from "@/js/shaders/glsl/wave.frag?raw";
import lagoonFrag from "@/js/shaders/glsl/lagoon.frag?raw";
import postFrag from "@/js/shaders/glsl/post.frag?raw";
import { BACKEND_KEYS, WAVE_GRID_SIZE } from "@/js/config/lagoon-config.js";

function compileShader(gl, type, source, label) {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error(`Failed to allocate WebGL shader: ${label}`);
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || "Unknown shader compilation error";
    gl.deleteShader(shader);
    throw new Error(`GLSL compilation failed (${label}):\n${log}`);
  }
  return shader;
}

function createProgram(gl, { vertSource, fragSource, label, samplerName }) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSource, `${label}.vert`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSource, `${label}.frag`);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || "Unknown program link error";
    gl.deleteProgram(program);
    throw new Error(`GLSL program link failed (${label}):\n${log}`);
  }

  return {
    program,
    uniforms: {
      timeRes: gl.getUniformLocation(program, "u_time_res"),
      pointer: gl.getUniformLocation(program, "u_pointer"),
      ripple: gl.getUniformLocation(program, "u_ripple"),
      mood: gl.getUniformLocation(program, "u_mood"),
      camera: gl.getUniformLocation(program, "u_camera"),
      sampler: gl.getUniformLocation(program, samplerName),
    },
  };
}

function createRenderTarget(gl, width, height, useHalfFloat) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const internalFormat = useHalfFloat ? gl.RGBA16F : gl.RGBA8;
  const dataType = useHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, dataType, null);

  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);

  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(framebuffer);
    gl.deleteTexture(texture);
    throw new Error(`Incomplete WebGL2 framebuffer (status: 0x${status.toString(16)})`);
  }

  return { texture, framebuffer, width, height };
}

function destroyRenderTarget(gl, target) {
  if (!target) {
    return;
  }
  gl.deleteFramebuffer(target.framebuffer);
  gl.deleteTexture(target.texture);
}

export class WebGLRenderer {
  constructor(resources) {
    this.backend = BACKEND_KEYS.WEBGL2;
    this.gl = resources.gl;
    this.vao = resources.vao;
    this.programs = resources.programs;
    this.useHalfFloat = resources.useHalfFloat;
    this.waveTargets = resources.waveTargets;
    this.waveIndex = 0;
    this.sceneTarget = null;
    this.viewportWidth = 1;
    this.viewportHeight = 1;
    this.isDestroyed = false;
  }

  static create(canvas) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error("WebGL2 is not supported in this browser.");
    }

    const useHalfFloat = Boolean(
      gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")
    );
    const vao = gl.createVertexArray();

    const programs = {
      wave: createProgram(gl, {
        vertSource: fullscreenVert,
        fragSource: waveFrag,
        label: "wave",
        samplerName: "u_prev_tex",
      }),
      lagoon: createProgram(gl, {
        vertSource: fullscreenVert,
        fragSource: lagoonFrag,
        label: "lagoon",
        samplerName: "u_wave_tex",
      }),
      post: createProgram(gl, {
        vertSource: fullscreenVert,
        fragSource: postFrag,
        label: "post",
        samplerName: "u_scene_tex",
      }),
    };

    const waveTargets = [
      createRenderTarget(gl, WAVE_GRID_SIZE, WAVE_GRID_SIZE, useHalfFloat),
      createRenderTarget(gl, WAVE_GRID_SIZE, WAVE_GRID_SIZE, useHalfFloat),
    ];

    const renderer = new WebGLRenderer({ gl, vao, programs, useHalfFloat, waveTargets });
    renderer.clearWaveTargets();
    renderer.resize(canvas.width || 1, canvas.height || 1);
    return renderer;
  }

  clearWaveTargets() {
    const { gl } = this;
    gl.clearColor(0, 0, 0, 1);
    for (const target of this.waveTargets) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      gl.viewport(0, 0, target.width, target.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize(width, height) {
    if (this.isDestroyed) {
      return;
    }
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    this.viewportWidth = safeW;
    this.viewportHeight = safeH;

    destroyRenderTarget(this.gl, this.sceneTarget);
    this.sceneTarget = createRenderTarget(this.gl, safeW, safeH, this.useHalfFloat);
  }

  bindUniforms(passProgram, data) {
    const { gl } = this;
    const { uniforms } = passProgram;
    gl.uniform4f(uniforms.timeRes, data[0], data[1], data[2], data[3]);
    gl.uniform4f(uniforms.pointer, data[4], data[5], data[6], data[7]);
    gl.uniform4f(uniforms.ripple, data[8], data[9], data[10], data[11]);
    gl.uniform4f(uniforms.mood, data[12], data[13], data[14], data[15]);
    gl.uniform4f(uniforms.camera, data[16], data[17], data[18], data[19]);
    gl.uniform1i(uniforms.sampler, 0);
  }

  drawPass(passProgram, options) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, options.targetFbo);
    gl.viewport(0, 0, options.width, options.height);
    gl.useProgram(passProgram.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, options.inputTexture);
    this.bindUniforms(passProgram, options.uniformData);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(uniformData) {
    if (this.isDestroyed || !this.sceneTarget) {
      return;
    }
    const readIdx = this.waveIndex;
    const writeIdx = 1 - readIdx;

    this.drawPass(this.programs.wave, {
      inputTexture: this.waveTargets[readIdx].texture,
      targetFbo: this.waveTargets[writeIdx].framebuffer,
      width: WAVE_GRID_SIZE,
      height: WAVE_GRID_SIZE,
      uniformData,
    });

    this.drawPass(this.programs.lagoon, {
      inputTexture: this.waveTargets[writeIdx].texture,
      targetFbo: this.sceneTarget.framebuffer,
      width: this.viewportWidth,
      height: this.viewportHeight,
      uniformData,
    });

    this.drawPass(this.programs.post, {
      inputTexture: this.sceneTarget.texture,
      targetFbo: null,
      width: this.viewportWidth,
      height: this.viewportHeight,
      uniformData,
    });

    this.waveIndex = writeIdx;
  }

  destroy() {
    if (this.isDestroyed) {
      return;
    }
    this.isDestroyed = true;
    const { gl } = this;
    destroyRenderTarget(gl, this.sceneTarget);
    this.sceneTarget = null;
    for (const target of this.waveTargets) {
      destroyRenderTarget(gl, target);
    }
    gl.deleteProgram(this.programs.wave.program);
    gl.deleteProgram(this.programs.lagoon.program);
    gl.deleteProgram(this.programs.post.program);
    gl.deleteVertexArray(this.vao);
  }
}
