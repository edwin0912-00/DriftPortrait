import {palettes} from './colors.js'
export function createPost(canvas) {
  if (!canvas || typeof canvas.getContext !== "function") {
    throw new TypeError("createPost expects an output canvas");
  }

  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) throw new Error("This postprocessor requires WebGL2");

  const vertexSource = `#version 300 es
    precision highp float;
    out vec2 vUV;
    void main() {
      vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
      vUV = p;
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }
  `;

  const blurSource = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uSource;
    uniform vec2 uCrop;
    uniform vec2 uStep;
    uniform float uWeights[5];
    uniform int uAdaptive;
    out vec4 outColor;

    vec2 sourceUV(vec2 uv) {
      return (uv - 0.5) * uCrop + 0.5;
    }

    float edgeWeight(vec3 center, vec3 sampleColor) {
      vec3 delta = sampleColor - center;
      float similarity = exp(-dot(delta, delta) * 9.0);
      return mix(0.36, 1.0, similarity);
    }

    void main() {
      vec2 centerUV = sourceUV(vUV);
      vec4 center = texture(uSource, centerUV);
      vec4 sum = center * uWeights[0];
      float total = uWeights[0];
      for (int i = 1; i <= 4; i++) {
        vec2 offset = uStep * float(i) * uCrop;
        vec4 a = texture(uSource, centerUV - offset);
        vec4 b = texture(uSource, centerUV + offset);
        float wa = uWeights[i];
        float wb = uWeights[i];
        if (uAdaptive == 1) {
          wa *= edgeWeight(center.rgb, a.rgb);
          wb *= edgeWeight(center.rgb, b.rgb);
        }
        sum += a * wa + b * wb;
        total += wa + wb;
      }
      outColor = sum / total;
    }
  `;

  const compositeSource = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uSource;
    uniform sampler2D uBlur;
    uniform vec2 uCrop;
    uniform vec2 uSize;
    uniform vec4 uRects[10];
    uniform int uRectCount;
    uniform int uHasBlur;
    uniform int uGrain;
    uniform vec3 uBase,uCold,uHot;
    uniform float uStrength;
    uniform float uTime;
    out vec4 outColor;

    float boxDistance(vec2 p, vec2 lo, vec2 hi) {
      vec2 q = abs(p - (lo + hi) * 0.5) - (hi - lo) * 0.5;
      return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = (vUV - 0.5) * uCrop + 0.5;
      vec4 color = texture(uSource, uv);

      if (uHasBlur > 0) {
        vec2 screenUV = vec2(vUV.x, 1.0 - vUV.y);
        vec2 pixel = screenUV * uSize;
        float mask = 0.0;
        for (int i = 0; i < 10; i++) {
          if (i >= uRectCount) break;
          vec4 r = uRects[i];
          float d = boxDistance(pixel, r.xy * uSize, r.zw * uSize);
          float feather = clamp(min(uSize.x,uSize.y)*.065,22.,100.);
          mask = max(mask, 1.0 - smoothstep(0., feather, d));
        }
        float amount = mask * uStrength;
        vec3 soft = texture(uBlur, vUV).rgb;
        if(uHasBlur==2) amount *= smoothstep(.015,.23,length(color.rgb-soft)+length(soft)*.45);
        color.rgb = mix(color.rgb, soft*.58, amount);
      }

      {
        float frame = floor(uTime * 24.0);
        vec2 p = floor(gl_FragCoord.xy) + vec2(frame * 17.0, frame * 31.0);
        float noise = hash(p) * 2.0 - 1.0;
        float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
        float tonal = 0.38 + 0.62 * (1.0 - abs(luma * 2.0 - 1.0));
        color.rgb += vec3(noise * (uGrain==1?.065:.027) * tonal);
      }

      float l=dot(color.rgb,vec3(.21,.72,.07));
      float blue=max(0.,color.b-color.r*1.52);
      float pink=max(0.,color.r-color.g*1.04);
      float contact=clamp((blue+pink)*1.6/(l+.09),0.,1.);
      vec3 accent=mix(uCold,uHot,pink/(blue+pink+.0001));
      vec3 silver=mix(uBase*1.25,vec3(1.),smoothstep(.48,1.,l)*.72)*l;
      color.rgb=mix(silver,accent*max(color.r,max(color.g,color.b))*1.16,contact);
      // Sparse streaks and a soft halo follow the bright wave particles.
      vec3 halo=vec3(0.);
      for(int i=0;i<8;i++){
        float angle=float(i)*.7853981634;
        vec2 axis=vec2(cos(angle),sin(angle));
        vec3 tap=texture(uSource,uv+axis*(i%2==0?3.:1.65)/uSize).rgb;
        float warmth=max(0.,tap.r-tap.b*1.22);
        float white=max(0.,tap.b-tap.r*1.7);
        halo+=uHot*warmth+uCold*white;
      }
      color.rgb+=halo*.062;
      outColor = vec4(clamp(color.rgb, 0.0, 1.0), 1.0);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || "unknown shader error";
      gl.deleteShader(shader);
      throw new Error(`Postprocessor shader compilation failed: ${message}`);
    }
    return shader;
  }

  function program(fragmentSource) {
    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    const result = gl.createProgram();
    gl.attachShader(result, vertex);
    gl.attachShader(result, fragment);
    gl.linkProgram(result);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(result) || "unknown link error";
      gl.deleteProgram(result);
      throw new Error(`Postprocessor program linking failed: ${message}`);
    }
    return result;
  }

  const blurProgram = program(blurSource);
  const compositeProgram = program(compositeSource);

  function uniforms(p, names) {
    const found = {};
    for (const name of names) found[name] = gl.getUniformLocation(p, name);
    return found;
  }

  const blurUniforms = uniforms(blurProgram, [
    "uSource", "uCrop", "uStep", "uWeights[0]", "uAdaptive",
  ]);
  const compositeUniforms = uniforms(compositeProgram, [
    "uSource", "uBlur", "uCrop", "uSize", "uRects[0]", "uRectCount",
    "uHasBlur", "uGrain", "uBase","uCold","uHot", "uStrength", "uTime",
  ]);

  function texture() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  const sourceTexture = texture();
  const blurTextureA = texture();
  const blurTextureB = texture();
  const framebuffer = gl.createFramebuffer();
  let sourceWidth = 0;
  let sourceHeight = 0;
  let blurWidth = 0;
  let blurHeight = 0;

  function allocateTarget(tex, width, height) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  function prepareBlurTargets(width, height) {
    if (width === blurWidth && height === blurHeight) return;
    blurWidth = width;
    blurHeight = height;
    allocateTarget(blurTextureA, width, height);
    allocateTarget(blurTextureB, width, height);
  }

  function renderTo(tex, width, height) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, width, height);
  }

  function sourceSize(source) {
    return {
      width: source.videoWidth || source.naturalWidth || source.width || 0,
      height: source.videoHeight || source.naturalHeight || source.height || 0,
    };
  }

  function isVideo(source) {
    return typeof HTMLVideoElement !== "undefined" && source instanceof HTMLVideoElement;
  }

  function coverScale(sourceWidth, sourceHeight, outputWidth, outputHeight) {
    const sourceAspect = sourceWidth / sourceHeight;
    const outputAspect = outputWidth / outputHeight;
    if (sourceAspect > outputAspect) return [outputAspect / sourceAspect, 1];
    if (sourceAspect < outputAspect) return [1, sourceAspect / outputAspect];
    return [1, 1];
  }


  function normalizeRects(rects) {
    const normalized = [];
    for (const rect of Array.isArray(rects) ? rects : []) {
      if (!rect || normalized.length === 10) break;
      let left = Number(rect.left);
      let top = Number(rect.top);
      let right = Number(rect.right);
      let bottom = Number(rect.bottom);
      if (![left, top, right, bottom].every(Number.isFinite)) continue;
      left = Math.max(0, Math.min(1, left));
      top = Math.max(0, Math.min(1, top));
      right = Math.max(0, Math.min(1, right));
      bottom = Math.max(0, Math.min(1, bottom));
      const x0 = Math.min(left, right);
      const y0 = Math.min(top, bottom);
      const x1 = Math.max(left, right);
      const y1 = Math.max(top, bottom);
      if (x1 - x0 < 0.0001 || y1 - y0 < 0.0001) continue;
      normalized.push([x0, y0, x1, y1]);
    }
    return normalized;
  }

  function weights(sigma) {
    const values = [];
    for (let i = 0; i <= 4; i++) {
      const distance = i * 2;
      values.push(Math.exp(-(distance * distance) / (2 * sigma * sigma)));
    }
    return values;
  }

  function setSource(source, width, height) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (sourceWidth !== width || sourceHeight !== height) {
      sourceWidth = width;
      sourceHeight = height;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  function runBlur(crop, outputWidth, outputHeight, level) {
    const width = Math.max(1, Math.ceil(outputWidth / 2));
    const height = Math.max(1, Math.ceil(outputHeight / 2));
    prepareBlurTargets(width, height);
    const sigma = level === 2 ? 2.7 : level === 3 ? 4.7 : 5.8;
    const filterWeights = new Float32Array(weights(sigma));
    gl.useProgram(blurProgram);
    gl.uniform1i(blurUniforms.uSource, 0);
    gl.uniform2f(blurUniforms.uCrop, crop[0], crop[1]);
    gl.uniform2f(blurUniforms.uStep, 2 / outputWidth, 0);
    gl.uniform1fv(blurUniforms["uWeights[0]"], filterWeights);
    gl.uniform1i(blurUniforms.uAdaptive, level === 4 ? 1 : 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    renderTo(blurTextureA, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.uniform2f(blurUniforms.uCrop, 1, 1);
    gl.uniform2f(blurUniforms.uStep, 0, 2 / outputHeight);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, blurTextureA);
    renderTo(blurTextureB, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.SCISSOR_TEST);

  return function composite(source, options = {}) {
    if (!source || gl.isContextLost()) return;
    const { width: sourceW, height: sourceH } = sourceSize(source);
    if (!sourceW || !sourceH) return;
    if (isVideo(source) && source.readyState < 2) return;

    const { width, height } = canvas;
    const level = Math.max(0, Math.min(4, Math.round(Number(options.blur) || 0)));
    const strength = Math.max(0, Math.min(1, Number.isFinite(Number(options.strength)) ? Number(options.strength) : 1));
    const grain = Math.round(Number(options.grain)) === 1 ? 1 : 0;
    const rects = normalizeRects(options.rects);
    const doBlur = level >= 2 && strength > 0 && rects.length > 0;
    const crop = isVideo(source) ? coverScale(sourceW, sourceH, width, height) : [1, 1];

    setSource(source, sourceW, sourceH);
    if (doBlur) runBlur(crop, width, height, level);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(compositeProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTexture);
    gl.uniform1i(compositeUniforms.uSource, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, doBlur ? blurTextureB : blurTextureA);
    gl.uniform1i(compositeUniforms.uBlur, 1);
    gl.uniform2f(compositeUniforms.uCrop, crop[0], crop[1]);
    gl.uniform2f(compositeUniforms.uSize, width, height);
    gl.uniform1i(compositeUniforms.uRectCount, doBlur ? rects.length : 0);
    gl.uniform1i(compositeUniforms.uHasBlur, doBlur ? (level===4?2:1) : 0);
    gl.uniform1i(compositeUniforms.uGrain, grain);
    const colors=options.colors||palettes[options.palette]||palettes.silver
    gl.uniform3fv(compositeUniforms.uBase,colors[0])
    gl.uniform3fv(compositeUniforms.uCold,colors[1])
    gl.uniform3fv(compositeUniforms.uHot,colors[2])
    gl.uniform1f(compositeUniforms.uStrength, strength);
    const time = Number(options.t);
    gl.uniform1f(compositeUniforms.uTime, Number.isFinite(time) ? time : performance.now() / 1000);

    const rectData = new Float32Array(40);
    for (let i = 0; i < rects.length; i++) rectData.set(rects[i], i * 4);
    gl.uniform4fv(compositeUniforms["uRects[0]"], rectData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
