import {dynamics} from './motion.js'
const COMPUTE_WGSL = /* wgsl */ `
struct Params {
  resolution: vec2<f32>,
  scale: f32,
  time: f32,
  progress: f32,
  bass: f32,
  mode: f32,
  optical: f32,
  pointer: vec2<f32>,
  dt: f32,
  frame: f32,
  count: u32,
  sourceCount: u32,
  orbit: vec2<f32>,
  follow: vec4<f32>,
};

struct Particle {
  position: vec4<f32>,
  velocity: vec4<f32>,
};

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> source: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> previous: array<Particle>;
@group(0) @binding(3) var<storage, read_write> next: array<Particle>;

fn hash(value: f32) -> f32 {
  return fract(sin(value * 127.1 + 311.7) * 43758.5453123);
}

@compute @workgroup_size(256)
fn update(@builtin(global_invocation_id) invocation: vec3<u32>) {
  let index = invocation.x;
  if (index >= params.count) {
    return;
  }

  let indexf = f32(index);
  let original = source[index % params.sourceCount];
  let seed = hash(indexf);
  let phase = seed * 6.28318530718;
  let progress = clamp(params.progress, 0.0, 1.0);
  var delay = 0.16 * seed + 0.13 * (original.x + 0.75);
  if (params.mode > 1.5 && params.mode < 2.5) {
    delay = 0.32 * (1.0 - original.y) + 0.05 * sin(original.x * 6.0);
  } else if (params.mode > 3.5) {
    delay = 0.42 * (original.x + 0.75);
  }
  let reveal = smoothstep(delay, 1.0, progress);
  let loose = 1.0 - reveal;
  var goal = original.xyz;

  // Each sample has a stable, seeded departure point, then settles into the source portrait.
  let spread = vec3<f32>(
    cos(phase) * (0.65 + hash(indexf + 19.0) * 1.15),
    sin(phase * 1.37) * (0.65 + hash(indexf + 73.0) * 1.15),
    (hash(indexf + 149.0) - 0.5) * 2.0
  );
  let orbit = sin(params.time*.6)*.09 + params.pointer.x*.14;
  goal.x += orbit*(original.z+.18)*(1.-params.follow.x);
  goal.y += params.pointer.y*.1*(original.z+.18)*(1.-params.follow.x);
  goal *= 1.+.014*params.bass;
  if(params.mode < 2.5) {goal += spread * loose;}
  else if(params.mode < 3.5){goal += spread * loose*.09;}
  else {goal.z += .1*loose;}
  goal += vec3<f32>(vec2<f32>(sin(phase * 2.1), cos(phase * 1.7)) * 0.008, 0.0);

  if (params.mode > 1.5 && params.mode < 2.5) {
    let wave = sin(original.x * 8.5 - params.time * 1.7 + original.y*3.) * 0.075 * (0.1 + loose);
    goal.y += wave;
    goal.z += cos(original.x * 5.0 - params.time * 1.15 + phase) * 0.08;
  }

  let old = previous[index];
  if (params.frame < 0.5) {
    next[index].position = vec4<f32>(goal, original.w);
    next[index].velocity = vec4<f32>(0.0);
    return;
  }

  let step = clamp(params.dt, 0.001, 0.034);
  let current = old.position.xyz;
  let velocity = old.velocity.xyz;
  let turbulence = vec3<f32>(
    sin(current.y * 3.1 + params.time * 0.73 + phase),
    cos(current.x * 3.7 - params.time * 0.61 + phase * 1.3),
    sin((current.x + current.y) * 2.8 + params.time * 0.52 + phase * 0.7)
  );
  let agitation = (0.10 + params.bass * 0.40) * (0.14 + loose * 0.86);
  var acceleration = (goal - current) * (15.0 + reveal * 8.0) - velocity * 6.3;
  acceleration += turbulence * agitation;
  if(params.count>2u){
    // Weak velocity coupling between stable sample pairs.
    let peer = (index+1u)%params.count;
    acceleration += (previous[peer].velocity.xyz-velocity)*.52;
  }

  let nextVelocity = (velocity + acceleration * step) * exp(-step * 0.42);
  let nextPosition = current + nextVelocity * step;
  next[index].position = vec4<f32>(nextPosition, original.w);
  next[index].velocity = vec4<f32>(nextVelocity, 0.0);
}
`;

const RENDER_WGSL = /* wgsl */ `
struct Params {
  resolution: vec2<f32>,
  scale: f32,
  time: f32,
  progress: f32,
  bass: f32,
  mode: f32,
  optical: f32,
  pointer: vec2<f32>,
  dt: f32,
  frame: f32,
  count: u32,
  sourceCount: u32,
  orbit: vec2<f32>,
  follow: vec4<f32>,
};

struct Particle {
  position: vec4<f32>,
  velocity: vec4<f32>,
};

struct VertexOutput {
  @builtin(position) clipPosition: vec4<f32>,
  @location(0) sprite: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) lum: f32,
  @location(3) depth: f32,
  @location(4) focusDistance: f32,
  @location(5) edgeFade: f32,
};

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> source: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> particles: array<Particle>;
@group(0) @binding(3) var<storage,read> flow: array<vec4<f32>>;

@vertex
fn vertex(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) instanceIndex: u32
) -> VertexOutput {
  var corners = array<vec2<f32>, 4>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0,  1.0)
  );
  let corner = corners[vertexIndex];
  let particle = particles[instanceIndex];
  let motion=flow[instanceIndex];
  var pos=particle.position.xyz+motion.xyz;
  let eye=motion.w<=-2.;
  let flash=motion.w<0. && !eye;
  let wave=select(abs(motion.w),0.,eye);
  let id=f32(instanceIndex);
  let seed=fract(sin(id*12.971)*43758.54);
  let dust=!eye && instanceIndex%max(3u,params.count/510u)==0u;
  let travel=fract(seed+params.time*(.135+.09*fract(id*.312)));
  let camera=2.65-.52*exp(-pow(abs(params.progress-.43)*4.,2.))+.07*sin(params.time*.52);
  if(dust){
    let z=-2.9+travel*6.35;
    let lane=fract(id*.37139);
    let path=source[instanceIndex].xy*1.25+vec2f(.1*sin(id+params.time),.09*cos(id+params.time));
    let endScale=select(select(1.28,.28,lane<.22),.035,lane<.055);
    pos=vec3f(path*mix(1.,endScale,smoothstep(.15,2.50,z)),z);
  }
  let cy=cos(params.orbit.x); let sy=sin(params.orbit.x);
  let cp=cos(params.orbit.y); let sp=sin(params.orbit.y);
  let rotated=vec3f(cy*pos.x-sy*pos.z,pos.y,sy*pos.x+cy*pos.z);
  pos=vec3f(rotated.x,cp*rotated.y-sp*rotated.z,sp*rotated.y+cp*rotated.z);
  let depth=camera-pos.z;
  let lens=camera/max(.025,depth);
  let original = source[instanceIndex % params.sourceCount];
  let lum = select(clamp(original.w, 0.0, 1.0),-2.-motion.w,eye);
  let depthScale = clamp(lens,.52,17.)*(1.+wave*.47)*(.85+seed*.5);
  let radius = (0.50 + lum * 0.72 + params.bass * 0.12) * depthScale;
  let pixel = pos.xy * lens * params.scale + params.resolution * 0.5;
  var clip = vec2<f32>(
    pixel.x / params.resolution.x * 2.0 - 1.0,
    pixel.y / params.resolution.y * 2.0 - 1.0
  );
  let px = corner * radius * 1.7;
  clip += vec2<f32>(px.x * 2.0 / params.resolution.x, px.y * 2.0 / params.resolution.y);

  let pointerWorld = params.pointer * params.resolution / (2.0 * max(params.scale, 1.0));
  let focusDistance = length(pos.xy - pointerWorld);
  let sideLight = 0.78 + 0.22 * smoothstep(-1.0, 0.95, pos.x);
  let movingLight = 0.84 + 0.16 * sin(params.time * 0.38 + pos.x * 2.8);
  var light = sideLight * movingLight;
  if (params.mode > 3.5) {
    let sweep = sin(params.time * 0.62 - pos.x * 3.0);
    light *= 0.72 + 0.28 * smoothstep(-0.4, 0.9, sweep);
  }
  let cool = mix(vec3<f32>(0.34, 0.57, 0.82), vec3<f32>(0.82, 0.93, 1.0), 0.25 + lum * 0.75);

  var output: VertexOutput;
  output.clipPosition = vec4<f32>(clip, clamp(0.58 - pos.z * 0.035, 0.0, 1.0), 1.0);
  output.sprite = corner;
  let wipe = smoothstep(0.,.3,params.progress*1.3-(original.x+.75)*.6);
  let sparkle=select(0.,pow(max(0.,sin(id*131.19+params.time*5.2)),18.)*min(1.,wave*4.+params.follow.y*.46),seed>.94);
  let pulse=select(vec3f(1.7,.26,.025),vec3f(.04,.69,1.8),flash);
  let hue=mix(vec3f(.73,.88,1.),pulse,clamp(wave*2.7+sparkle,0.,1.));
  output.color=hue*light*smoothstep(0.,.22,params.progress)*select(1.,wipe,params.mode>3.5)*(1.+wave*1.6+sparkle*6.)/(1.+dot(motion.xy,motion.xy)*48.+motion.z*3.);
  if(eye){output.color=vec3f(.73,.88,1.)*lum*1.8;}
  if(flash){output.color+=pulse;}
  if(dust){output.color *= smoothstep(.025,.30,depth)*smoothstep(0.,.09,travel)*.53;}
  if(depth<=.025){output.clipPosition=vec4f(3.,3.,0.,1.);}
  output.lum = lum;
  output.depth = abs(pos.z);
  output.focusDistance = focusDistance;
  output.edgeFade = 1.0 - smoothstep(0.72, 1.0, abs(original.y));
  return output;
}

@fragment
fn fragment(input: VertexOutput) -> @location(0) vec4<f32> {
  let radial = length(input.sprite);
  let opticalBlur = select(0.0, smoothstep(0.18, 1.6, input.focusDistance), params.optical > 0.5);
  let focusMode = select(0.0, smoothstep(0.16, 1.25, input.focusDistance) * 0.45, params.mode > 2.5 && params.mode < 3.5);
  let blur = clamp(opticalBlur * 0.52 + focusMode, 0.0, 0.62);
  let core = exp(-radial * radial * mix(6.6, 3.0, blur));
  let halo = exp(-radial * radial * mix(2.4, 1.3, blur));
  let depthHaze = 1.0 / (1.0 + input.depth * 0.12);
  let densityGain = min(2.6, .84 * params.scale * params.scale / f32(params.count));
  let brightness = (0.06 + input.lum * 0.93) * depthHaze * input.edgeFade * densityGain;
  let glow = (core * (0.72 - blur * 0.32) + halo * (0.14 + blur * 0.08)) * brightness;
  return vec4<f32>(input.color * glow, glow);
}
`;

/**
 * Creates a GPU-resident particle portrait renderer. The simulation and draw are
 * both submitted asynchronously by WebGPU, so draw() itself stays synchronous.
 */
export async function createGPU(canvas, points, count, rig) {
  if (!globalThis.navigator?.gpu) {
    throw new Error("WebGPU is not available in this browser.");
  }
  if (!(points instanceof Float32Array) || points.length < 4) {
    throw new TypeError("createGPU expects an interleaved Float32Array of x, y, z, luminance points.");
  }

  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("No WebGPU adapter is available.");
  const device = await adapter.requestDevice();
  const context = canvas.getContext("webgpu");
  if (!context) throw new Error("Could not acquire a WebGPU canvas context.");

  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "opaque" });

  const sourceCount = Math.floor(points.length / 4);
  const particleCount = Math.max(1, Math.floor(count ?? sourceCount));
  const pointBytes = points.subarray(0, sourceCount * 4);
  const sourceBuffer = device.createBuffer({
    size: Math.max(16, pointBytes.byteLength),
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(sourceBuffer, 0, pointBytes);

  const update=dynamics(points);
  const motionBuffer=device.createBuffer({size:points.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
  const stateSize = particleCount * 32;
  const stateA = device.createBuffer({
    size: stateSize,
    usage: GPUBufferUsage.STORAGE,
  });
  const stateB = device.createBuffer({
    size: stateSize,
    usage: GPUBufferUsage.STORAGE,
  });
  const uniformBuffer = device.createBuffer({
    size: 80,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const params = new ArrayBuffer(80);
  const floats = new Float32Array(params);
  const uints = new Uint32Array(params);
  uints[12] = particleCount;
  uints[13] = sourceCount;

  const computeModule = device.createShaderModule({ code: COMPUTE_WGSL });
  const renderModule = device.createShaderModule({ code: RENDER_WGSL });
  for(const module of [computeModule,renderModule]){
    const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
    if(errors.length)throw Error(errors.map(e=>e.message).join(' / '))
  }
  const computePipeline = await device.createComputePipelineAsync({
    layout: "auto",
    compute: { module: computeModule, entryPoint: "update" },
  });
  const renderPipeline = await device.createRenderPipelineAsync({
    layout: "auto",
    vertex: { module: renderModule, entryPoint: "vertex" },
    fragment: {
      module: renderModule,
      entryPoint: "fragment",
      targets: [{
        format,
        blend: {
          color: { srcFactor: "one", dstFactor: "one", operation: "add" },
          alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
        },
      }],
    },
    primitive: { topology: "triangle-strip", cullMode: "none" },
  });

  const computeGroups = [
    device.createBindGroup({
      layout: computePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: { buffer: sourceBuffer } },
        { binding: 2, resource: { buffer: stateA } },
        { binding: 3, resource: { buffer: stateB } },
      ],
    }),
    device.createBindGroup({
      layout: computePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: { buffer: sourceBuffer } },
        { binding: 2, resource: { buffer: stateB } },
        { binding: 3, resource: { buffer: stateA } },
      ],
    }),
  ];
  const renderGroups = [stateA, stateB].map((buffer) => device.createBindGroup({
    layout: renderPipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: { buffer: sourceBuffer } },
      { binding: 2, resource: { buffer } },
      { binding: 3, resource: {buffer:motionBuffer} },
    ],
  }));

  let frame = 0;
  let lastTime = null;
  let stateIndex = 0;
  let previousT = 0;
  return {
    draw({ view, glint=0, t = 0, p = 1, mode = 0, optical = false, touch, beat, bass = 0 } = {}) {
      const width = Math.max(1, canvas.width);
      const height = Math.max(1, canvas.height);
      const currentTime = Number.isFinite(t) ? t : previousT;
      const dt = lastTime === null ? 0.016 : Math.max(0.001, Math.min(0.034, currentTime - lastTime));
      lastTime = currentTime;
      previousT = currentTime;

      floats[0] = width;
      floats[1] = height;
      floats[2] = Math.min(width * 1.41, height * 1.19) * 0.5;
      floats[3] = currentTime;
      floats[4] = Math.max(0, Math.min(1, Number.isFinite(p) ? p : 1));
      floats[5] = Math.max(0, Math.min(1, Number.isFinite(bass) ? bass : 0));
      floats[6] = Math.max(0, Math.min(4, Number.isFinite(mode) ? mode : 0));
      floats[7] = optical ? 1 : 0;
      const {x,y,data}=update(t,touch,bass,beat,width/(2*floats[2]),height/(2*floats[2]),view,p);
      floats[14]=view?.yaw||0;
      floats[15]=view?.pitch||0;
      floats[16]=view?.mix||0;
      floats[17]=glint;
      device.queue.writeBuffer(motionBuffer,0,rig?rig(data,t,view):data);
      floats[8] = Math.max(-1, Math.min(1, Number.isFinite(x) ? x : 0));
      floats[9] = Math.max(-1, Math.min(1, Number.isFinite(y) ? y : 0));
      floats[10] = dt;
      floats[11] = frame === 0 || p < .008 ? 0 : 1;
      device.queue.writeBuffer(uniformBuffer, 0, params);

      const encoder = device.createCommandEncoder();
      const computePass = encoder.beginComputePass();
      computePass.setPipeline(computePipeline);
      computePass.setBindGroup(0, computeGroups[stateIndex]);
      computePass.dispatchWorkgroups(Math.ceil(particleCount / 256));
      computePass.end();

      const nextState = 1 - stateIndex;
      const renderPass = encoder.beginRenderPass({
        colorAttachments: [{
          view: context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        }],
      });
      renderPass.setPipeline(renderPipeline);
      renderPass.setBindGroup(0, renderGroups[nextState]);
      renderPass.draw(4, particleCount);
      renderPass.end();
      device.queue.submit([encoder.finish()]);

      stateIndex = nextState;
      frame += 1;
    },
    destroy() {
      device.destroy();
    },
  };
}
