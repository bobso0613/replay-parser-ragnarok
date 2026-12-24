import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import StarfieldWarpBackground from './StarfieldWarpBackground';

const WEBGL_CONSTANTS = {
  VERTEX_SHADER: 1,
  FRAGMENT_SHADER: 2,
  COMPILE_STATUS: 3,
  LINK_STATUS: 4,
  ARRAY_BUFFER: 5,
  STATIC_DRAW: 6,
  FLOAT: 7,
  TRIANGLES: 8,
};

const createWebGlMock = () => {
  const shader = {} as WebGLShader;
  const program = {} as WebGLProgram;
  const buffer = {} as WebGLBuffer;
  const uniforms = new Map<string, WebGLUniformLocation>();

  const gl = {
    ...WEBGL_CONSTANTS,
    createShader: vi.fn(() => shader),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    getShaderInfoLog: vi.fn(),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => program),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(),
    deleteProgram: vi.fn(),
    createBuffer: vi.fn(() => buffer),
    deleteBuffer: vi.fn(),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    getAttribLocation: vi.fn(() => 0),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    getUniformLocation: vi.fn((_program: WebGLProgram, name: string) => {
      const location = { name } as WebGLUniformLocation;
      uniforms.set(name, location);
      return location;
    }),
    viewport: vi.fn(),
    useProgram: vi.fn(),
    uniform1f: vi.fn(),
    uniform2f: vi.fn(),
    uniform3f: vi.fn(),
    drawArrays: vi.fn(),
  };

  return { buffer, gl, program, shader, uniforms };
};

const observe = vi.fn();
const disconnect = vi.fn();
const cancelAnimationFrame = vi.fn();
const matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
let resizeCallback: ResizeObserverCallback | undefined;
let renderFrame: FrameRequestCallback | undefined;

beforeEach(() => {
  resizeCallback = undefined;
  renderFrame = undefined;
  observe.mockClear();
  disconnect.mockClear();
  cancelAnimationFrame.mockClear();
  vi.stubGlobal('WebGLRenderingContext', class WebGLRenderingContextStub {});
  vi.stubGlobal(
    'ResizeObserver',
    class ResizeObserverStub {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }

      observe = observe;
      disconnect = disconnect;
    }
  );
  vi.stubGlobal('matchMedia', matchMedia);
  vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame);
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      renderFrame = callback;
      return 41;
    })
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('StarfieldWarpBackground', () => {
  it('renders a decorative, non-focusable canvas', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const { container } = render(<StarfieldWarpBackground />);
    const canvas = container.querySelector('canvas');

    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas).toHaveAttribute('tabindex', '-1');
    expect(canvas).toHaveClass('pointer-events-none');
  });

  it('does not start animation when WebGL is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    render(<StarfieldWarpBackground />);

    expect(requestAnimationFrame).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();
  });

  it('draws the configured scene and releases its resources on unmount', () => {
    const { buffer, gl, program, shader, uniforms } = createWebGlMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never);

    const { unmount } = render(<StarfieldWarpBackground />);

    expect(renderFrame).toBeDefined();
    act(() => renderFrame?.(1000));

    expect(gl.uniform3f).toHaveBeenCalledWith(uniforms.get('uBaseColor'), 0.0235, 0.0706, 0.1765);
    expect(gl.uniform3f).toHaveBeenCalledWith(uniforms.get('uAccentColor'), 0.9882, 0.8275, 0.302);
    expect(gl.uniform1f).toHaveBeenCalledWith(uniforms.get('uScale'), 1.5);
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.TRIANGLES, 0, 6);
    expect(gl.uniform3f).toHaveBeenCalledTimes(2);

    const canvas = document.querySelector('canvas');
    const contextLost = new Event('webglcontextlost', { cancelable: true });
    canvas?.dispatchEvent(contextLost);

    expect(contextLost.defaultPrevented).toBe(true);
    expect(cancelAnimationFrame).toHaveBeenCalledWith(41);

    unmount();

    expect(cancelAnimationFrame).toHaveBeenCalledWith(41);
    expect(disconnect).toHaveBeenCalledOnce();
    expect(gl.deleteBuffer).toHaveBeenCalledWith(buffer);
    expect(gl.deleteShader).toHaveBeenCalledTimes(2);
    expect(gl.deleteShader).toHaveBeenCalledWith(shader);
    expect(gl.deleteProgram).toHaveBeenCalledWith(program);
  });

  it('renders a static frame and redraws on resize when reduced motion is preferred', () => {
    matchMedia.mockReturnValueOnce({ matches: true } as MediaQueryList);
    const { gl } = createWebGlMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never);

    render(<StarfieldWarpBackground />);

    expect(requestAnimationFrame).not.toHaveBeenCalled();
    expect(gl.drawArrays).toHaveBeenCalledOnce();

    act(() => resizeCallback?.([], {} as ResizeObserver));

    expect(gl.drawArrays).toHaveBeenCalledTimes(2);
    expect(gl.viewport).toHaveBeenCalledTimes(2);
  });

  it('falls back to animation when matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { gl } = createWebGlMock();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never);

    render(<StarfieldWarpBackground />);

    expect(requestAnimationFrame).toHaveBeenCalledOnce();
  });
});

describe('StarfieldWarpBackground setup failures', () => {
  it.each([
    [
      'shader allocation failure',
      (mock: ReturnType<typeof createWebGlMock>) =>
        mock.gl.createShader.mockReturnValueOnce(null as never),
      false,
      false,
    ],
    [
      'shader compilation failure',
      (mock: ReturnType<typeof createWebGlMock>) =>
        mock.gl.getShaderParameter.mockReturnValueOnce(false),
      false,
      false,
    ],
    [
      'program allocation failure',
      (mock: ReturnType<typeof createWebGlMock>) =>
        mock.gl.createProgram.mockReturnValueOnce(null as never),
      false,
      false,
    ],
    [
      'program linking failure',
      (mock: ReturnType<typeof createWebGlMock>) =>
        mock.gl.getProgramParameter.mockReturnValueOnce(false),
      true,
      false,
    ],
    [
      'buffer allocation failure',
      (mock: ReturnType<typeof createWebGlMock>) =>
        mock.gl.createBuffer.mockReturnValueOnce(null as never),
      true,
      false,
    ],
    [
      'missing position attribute',
      (mock: ReturnType<typeof createWebGlMock>) =>
        mock.gl.getAttribLocation.mockReturnValueOnce(-1),
      true,
      true,
    ],
  ])('cleans up after %s', (_name, configure, deletesProgram, deletesBuffer) => {
    const mock = createWebGlMock();
    configure(mock);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock.gl as never);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    render(<StarfieldWarpBackground />);

    expect(error).toHaveBeenCalled();
    expect(mock.gl.deleteShader).toHaveBeenCalled();
    if (deletesProgram === true) {
      expect(mock.gl.deleteProgram).toHaveBeenCalled();
    }
    if (deletesBuffer === true) {
      expect(mock.gl.deleteBuffer).toHaveBeenCalled();
    }
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });
});
