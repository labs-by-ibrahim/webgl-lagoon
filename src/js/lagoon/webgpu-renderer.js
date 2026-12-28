import fullscreenWgsl from "@/js/shaders/wgsl/fullscreen.wgsl?raw";
import waveWgsl from "@/js/shaders/wgsl/wave.wgsl?raw";
import lagoonWgsl from "@/js/shaders/wgsl/lagoon.wgsl?raw";
import postWgsl from "@/js/shaders/wgsl/post.wgsl?raw";
import { BACKEND_KEYS, WAVE_GRID_SIZE } from "@/js/config/lagoon-config.js";
import { UNIFORM_BYTE_LENGTH } from "@/js/lagoon/lagoon-uniforms.js";

async function compileShaderModule(device, label, code) {
  const module = device.createShaderModule({ label, code });
  const info = await module.getCompilationInfo();
  const errors = info.messages.filter((msg) => msg.type === "error");
  if (errors.length > 0) {
    const details = errors
      .map((err) => `${label}:${err.lineNum}:${err.linePos} ${err.message}`)
      .join("\n");
    throw new Error(`WGSL compilation failed:\n${details}`);
  }
  return module;
}

function createRenderTexture(device, width, height, label) {
  return device.createTexture({
    label,
    size: [Math.max(1, width), Math.max(1, height)],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
}

function createFullscreenPipeline(device, options) {
  return device.createRenderPipeline({
    label: options.label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [options.bindGroupLayout] }),
    vertex: {
      module: options.vertexModule,
      entryPoint: "vs_main",
    },
    fragment: {
      module: options.fragmentModule,
      entryPoint: "fs_main",
      targets: [{ format: options.format }],
    },
    primitive: {
      topology: "triangle-list",
    },
  });
}

async function createAllPipelines(device, bindGroupLayout, canvasFormat) {
  const [vsModule, waveModule, lagoonModule, postModule] = await Promise.all([
    compileShaderModule(device, "fullscreen.wgsl", fullscreenWgsl),
    compileShaderModule(device, "wave.wgsl", waveWgsl),
    compileShaderModule(device, "lagoon.wgsl", lagoonWgsl),
    compileShaderModule(device, "post.wgsl", postWgsl),
  ]);

  return {
    wave: createFullscreenPipeline(device, {
      label: "wave-pipeline",
      bindGroupLayout,
      vertexModule: vsModule,
      fragmentModule: waveModule,
      format: "rgba16float",
    }),
    lagoon: createFullscreenPipeline(device, {
      label: "lagoon-pipeline",
      bindGroupLayout,
      vertexModule: vsModule,
      fragmentModule: lagoonModule,
      format: "rgba16float",
    }),
    post: createFullscreenPipeline(device, {
      label: "post-pipeline",
      bindGroupLayout,
      vertexModule: vsModule,
      fragmentModule: postModule,
      format: canvasFormat,
    }),
  };
}

export class WebGPURenderer {
  constructor(resources) {
    this.backend = BACKEND_KEYS.WEBGPU;
    this.device = resources.device;
    this.context = resources.context;
    this.bindGroupLayout = resources.bindGroupLayout;
    this.pipelines = resources.pipelines;
    this.uniformBuffer = resources.uniformBuffer;
    this.sampler = resources.sampler;
    this.waveTextures = resources.waveTextures;
    this.waveIndex = 0;
    this.sceneTexture = null;
    this.waveBindGroups = [
      this.createTextureBindGroup(this.waveTextures[0], "wave-bg-0"),
      this.createTextureBindGroup(this.waveTextures[1], "wave-bg-1"),
    ];
    this.sceneBindGroup = null;
    this.isDestroyed = false;
  }

  static async create(canvas) {
    if (!navigator.gpu) {
      throw new Error("WebGPU is not supported in this browser.");
    }
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) {
      throw new Error("No compatible WebGPU adapter found.");
    }
    const device = await adapter.requestDevice();
    const context = canvas.getContext("webgpu");
    if (!context) {
      device.destroy();
      throw new Error("Failed to acquire WebGPU canvas context.");
    }

    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });

    const bindGroupLayout = device.createBindGroupLayout({
      label: "lagoon-pass-layout",
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      ],
    });

    const pipelines = await createAllPipelines(device, bindGroupLayout, format);
    const uniformBuffer = device.createBuffer({
      label: "lagoon-uniforms",
      size: UNIFORM_BYTE_LENGTH,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const sampler = device.createSampler({
      label: "lagoon-linear-sampler",
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
    });
    const waveTextures = [
      createRenderTexture(device, WAVE_GRID_SIZE, WAVE_GRID_SIZE, "wave-tex-0"),
      createRenderTexture(device, WAVE_GRID_SIZE, WAVE_GRID_SIZE, "wave-tex-1"),
    ];

    const renderer = new WebGPURenderer({
      device,
      context,
      bindGroupLayout,
      pipelines,
      uniformBuffer,
      sampler,
      waveTextures,
    });

    renderer.clearWaveTargets();
    renderer.resize(canvas.width || 1, canvas.height || 1);
    return renderer;
  }

  createTextureBindGroup(texture, label) {
    return this.device.createBindGroup({
      label,
      layout: this.bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer } },
        { binding: 1, resource: texture.createView() },
        { binding: 2, resource: this.sampler },
      ],
    });
  }

  clearWaveTargets() {
    const encoder = this.device.createCommandEncoder({ label: "clear-waves" });
    for (const tex of this.waveTextures) {
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: tex.createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: "clear",
            storeOp: "store",
          },
        ],
      });
      pass.end();
    }
    this.device.queue.submit([encoder.finish()]);
  }

  resize(width, height) {
    if (this.isDestroyed) {
      return;
    }
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    if (this.sceneTexture) {
      this.sceneTexture.destroy();
    }
    this.sceneTexture = createRenderTexture(this.device, safeW, safeH, "scene-hdr-tex");
    this.sceneBindGroup = this.createTextureBindGroup(this.sceneTexture, "scene-bg");
  }

  encodePass(encoder, { pipeline, bindGroup, targetView }) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: targetView,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3, 1, 0, 0);
    pass.end();
  }

  render(uniformData) {
    if (this.isDestroyed || !this.sceneTexture) {
      return;
    }
    this.device.queue.writeBuffer(this.uniformBuffer, 0, uniformData);

    const readIdx = this.waveIndex;
    const writeIdx = 1 - readIdx;
    const encoder = this.device.createCommandEncoder({ label: "lagoon-frame" });

    this.encodePass(encoder, {
      pipeline: this.pipelines.wave,
      bindGroup: this.waveBindGroups[readIdx],
      targetView: this.waveTextures[writeIdx].createView(),
    });

    this.encodePass(encoder, {
      pipeline: this.pipelines.lagoon,
      bindGroup: this.waveBindGroups[writeIdx],
      targetView: this.sceneTexture.createView(),
    });

    this.encodePass(encoder, {
      pipeline: this.pipelines.post,
      bindGroup: this.sceneBindGroup,
      targetView: this.context.getCurrentTexture().createView(),
    });

    this.device.queue.submit([encoder.finish()]);
    this.waveIndex = writeIdx;
  }

  destroy() {
    if (this.isDestroyed) {
      return;
    }
    this.isDestroyed = true;
    if (this.sceneTexture) {
      this.sceneTexture.destroy();
      this.sceneTexture = null;
    }
    for (const tex of this.waveTextures) {
      tex.destroy();
    }
    this.uniformBuffer.destroy();
    this.context.unconfigure();
    this.device.destroy();
  }
}
