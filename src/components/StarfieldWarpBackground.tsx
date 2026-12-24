import { useEffect, useRef } from 'react';

const VERTEX_SHADER_SOURCE = `attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER_SOURCE = `precision highp float;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform vec3 uBaseColor;
uniform vec3 uAccentColor;
uniform float uSpeed;
uniform float uIntensity;
uniform float uScale;
uniform vec2 uOffset;
uniform float uMouseInfluence;
uniform float uGrain;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

vec3 applyGrain(vec3 col, vec2 fragCoord) {
  float g = (hash21(fragCoord + fract(uTime * 17.3)) - 0.5) * uGrain * 0.16;
  return max(col + g, 0.0);
}

float starLayer(vec2 uv, float scale, float t) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale);
  float n = hash21(id);
  vec2 offs = vec2(n - 0.5, fract(n * 34.12) - 0.5) * 0.65;
  float d = length(gv - offs);
  float twinkle = 0.65 + 0.35 * sin(t * 2.5 + n * 62.8);
  return smoothstep(0.06, 0.005, d) * twinkle * step(0.58, n);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution.xy) / min(uResolution.x, uResolution.y);
  vec2 m = (uMouse - 0.5) * uMouseInfluence;
  float t = uTime * uSpeed * 0.22;

  vec2 p = (uv - uOffset * 0.35) / max(uScale, 0.25);
  float stars = 0.0;

  for (int i = 0; i < 4; i++) {
    float fi = float(i) + 1.0;
    float depth = fract(fi * 0.25 - t);
    float s = mix(14.0, 2.2, depth);
    float fade = smoothstep(0.0, 0.2, depth) * smoothstep(1.0, 0.65, depth);
    stars += starLayer(
      p * s + m * fi * 0.25 + fi * 13.7,
      1.0,
      uTime * uSpeed
    ) * fade;
  }

  float nebula = fbm(p * 2.2 + vec2(t * 0.4, -t * 0.3))
    * exp(-dot(p, p) * 1.4)
    * 0.32;
  float energy = (stars * 1.35 + nebula) * uIntensity;

  vec3 col = uBaseColor;
  col += mix(uAccentColor, vec3(1.0), smoothstep(0.35, 1.1, stars)) * energy;
  col = applyGrain(col, gl_FragCoord.xy);
  gl_FragColor = vec4(col, 1.0);
}`;

const FULL_SCREEN_TRIANGLES = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);

/**
 * Compiles one WebGL shader and reports compilation failures.
 * @param gl - Active WebGL rendering context.
 * @param type - Shader type constant.
 * @param source - GLSL shader source.
 * @returns The compiled shader, or null when compilation fails.
 */
const compileShader = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (shader === null) {
    console.error('Unable to create the starfield WebGL shader.');
    return null;
  }

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) {
    console.error('Unable to compile the starfield WebGL shader.', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }

  return shader;
};

/**
 * Links the vertex and fragment shaders into a renderable program.
 * @param gl - Active WebGL rendering context.
 * @param vertexShader - Compiled vertex shader.
 * @param fragmentShader - Compiled fragment shader.
 * @returns The linked program, or null when linking fails.
 */
const createProgram = (
  gl: WebGLRenderingContext,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader
) => {
  const program = gl.createProgram() as WebGLProgram | null;
  if (program === null) {
    console.error('Unable to create the starfield WebGL program.');
    return null;
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    console.error('Unable to link the starfield WebGL program.', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  return program;
};

/**
 * Matches the drawing buffer dimensions to the displayed canvas.
 * @param canvas - Canvas whose client dimensions determine the buffer size.
 * @param gl - Active WebGL rendering context.
 */
const resizeCanvas = (canvas: HTMLCanvasElement, gl: WebGLRenderingContext) => {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.max(1, Math.floor(canvas.clientWidth * pixelRatio));
  canvas.height = Math.max(1, Math.floor(canvas.clientHeight * pixelRatio));
  gl.viewport(0, 0, canvas.width, canvas.height);
};

interface StarfieldUniforms {
  time: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
  mouse: WebGLUniformLocation | null;
  baseColor: WebGLUniformLocation | null;
  accentColor: WebGLUniformLocation | null;
  speed: WebGLUniformLocation | null;
  intensity: WebGLUniformLocation | null;
  scale: WebGLUniformLocation | null;
  offset: WebGLUniformLocation | null;
  mouseInfluence: WebGLUniformLocation | null;
  grain: WebGLUniformLocation | null;
}

interface StarfieldScene {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  vertexShader: WebGLShader;
  fragmentShader: WebGLShader;
  program: WebGLProgram;
  buffer: WebGLBuffer;
  uniforms: StarfieldUniforms;
}

/**
 * Releases GPU resources owned by a starfield scene.
 * @param scene - Initialized scene resources.
 */
const releaseScene = (scene: StarfieldScene) => {
  scene.gl.deleteBuffer(scene.buffer);
  scene.gl.deleteShader(scene.vertexShader);
  scene.gl.deleteShader(scene.fragmentShader);
  scene.gl.deleteProgram(scene.program);
};

/**
 * Resolves the shader uniform handles required for each frame.
 * @param gl - Active WebGL rendering context.
 * @param program - Linked shader program.
 * @returns Uniform handles keyed by their application purpose.
 */
const getUniformLocations = (gl: WebGLRenderingContext, program: WebGLProgram) => ({
  time: gl.getUniformLocation(program, 'uTime'),
  resolution: gl.getUniformLocation(program, 'uResolution'),
  mouse: gl.getUniformLocation(program, 'uMouse'),
  baseColor: gl.getUniformLocation(program, 'uBaseColor'),
  accentColor: gl.getUniformLocation(program, 'uAccentColor'),
  speed: gl.getUniformLocation(program, 'uSpeed'),
  intensity: gl.getUniformLocation(program, 'uIntensity'),
  scale: gl.getUniformLocation(program, 'uScale'),
  offset: gl.getUniformLocation(program, 'uOffset'),
  mouseInfluence: gl.getUniformLocation(program, 'uMouseInfluence'),
  grain: gl.getUniformLocation(program, 'uGrain'),
});

/**
 * Uploads uniform values that remain constant for the scene lifetime.
 * @param gl - Active WebGL rendering context.
 * @param uniforms - Resolved shader uniform locations.
 */
const setConstantUniforms = (gl: WebGLRenderingContext, uniforms: StarfieldUniforms) => {
  gl.uniform2f(uniforms.mouse, 0.5, 0.5);
  gl.uniform3f(uniforms.baseColor, 0.0235, 0.0706, 0.1765);
  gl.uniform3f(uniforms.accentColor, 0.9882, 0.8275, 0.302);
  gl.uniform1f(uniforms.speed, 0.05);
  gl.uniform1f(uniforms.intensity, 0.35);
  gl.uniform1f(uniforms.scale, 1.5);
  gl.uniform2f(uniforms.offset, 0, 0);
  gl.uniform1f(uniforms.mouseInfluence, 0);
  gl.uniform1f(uniforms.grain, 0);
};

/**
 * Compiles shaders and prepares the full-screen geometry for rendering.
 * @param canvas - Target canvas.
 * @param gl - Active WebGL rendering context.
 * @returns An initialized scene, or null when GPU setup fails.
 */
const createScene = (canvas: HTMLCanvasElement, gl: WebGLRenderingContext) => {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  if (vertexShader === null || fragmentShader === null) {
    if (vertexShader !== null) {
      gl.deleteShader(vertexShader);
    }
    if (fragmentShader !== null) {
      gl.deleteShader(fragmentShader);
    }
    return null;
  }

  const program = createProgram(gl, vertexShader, fragmentShader);
  if (program === null) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    return null;
  }

  const buffer = gl.createBuffer() as WebGLBuffer | null;
  const position = gl.getAttribLocation(program, 'aPos');
  if (buffer === null || position < 0) {
    if (buffer !== null) {
      gl.deleteBuffer(buffer);
    }
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    gl.deleteProgram(program);
    console.error('Unable to initialize the starfield WebGL geometry.');
    return null;
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, FULL_SCREEN_TRIANGLES, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uniforms = getUniformLocations(gl, program);
  gl.useProgram(program);
  setConstantUniforms(gl, uniforms);

  return {
    canvas,
    gl,
    vertexShader,
    fragmentShader,
    program,
    buffer,
    uniforms,
  } satisfies StarfieldScene;
};

/**
 * Draws one starfield frame with the configured visual values.
 * @param scene - Initialized scene resources.
 * @param elapsed - Seconds elapsed since animation startup.
 */
const drawScene = (scene: StarfieldScene, elapsed: number) => {
  const { canvas, gl, program, uniforms } = scene;

  gl.useProgram(program);
  gl.uniform1f(uniforms.time, elapsed);
  gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
};

/**
 * Checks the motion preference when the browser exposes matchMedia.
 * @returns True when the user prefers reduced motion.
 */
const prefersReducedMotion = () => {
  const matchMedia = Reflect.get(window, 'matchMedia') as Window['matchMedia'] | undefined;
  return matchMedia?.call(window, '(prefers-reduced-motion: reduce)').matches === true;
};

/**
 * Starts animation, observes canvas resizing, and returns cleanup logic.
 * @param scene - Initialized scene resources.
 * @returns Cleanup callback for observers, animation, and GPU resources.
 */
const startScene = (scene: StarfieldScene) => {
  const { canvas, gl } = scene;
  const shouldReduceMotion = prefersReducedMotion();
  const resize = () => {
    resizeCanvas(canvas, gl);
    if (shouldReduceMotion) {
      drawScene(scene, 0);
    }
  };
  let animationFrame: number | null = null;
  const onContextLost = (event: Event) => {
    event.preventDefault();
    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }
  };

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener('webglcontextlost', onContextLost);

  const start = performance.now();
  const render = (now: number) => {
    drawScene(scene, (now - start) * 0.001);
    animationFrame = requestAnimationFrame(render);
  };
  if (!shouldReduceMotion) {
    animationFrame = requestAnimationFrame(render);
  }

  return () => {
    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
    }
    observer.disconnect();
    canvas.removeEventListener('webglcontextlost', onContextLost);
    releaseScene(scene);
  };
};

/**
 * Renders a WebGL starfield behind the application.
 * @returns A non-interactive, full-screen background canvas.
 */
const StarfieldWarpBackground = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof WebGLRenderingContext === 'undefined') {
      return;
    }

    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (gl === null) {
      return;
    }

    const scene = createScene(canvas, gl);
    if (scene === null) {
      return;
    }

    return startScene(scene);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      tabIndex={-1}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
};

export default StarfieldWarpBackground;
