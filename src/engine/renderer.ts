import { containScale } from './scene';

const VERTEX = `#version 300 es
in vec2 a_pos;
uniform vec2 u_scale;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos * u_scale, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_opacity;
out vec4 outColor;
void main() {
  vec4 color = texture(u_tex, v_uv);
  outColor = vec4(color.rgb, color.a * u_opacity);
}`;

export type TextureSource = TexImageSource & { width?: number; height?: number };

export interface DrawItem {
  /** Cache key for the texture; static sources are uploaded once. */
  key: string;
  source: TextureSource;
  width: number;
  height: number;
  /** Video frames change every render and must be re-uploaded. */
  dynamic: boolean;
  opacity?: number;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Shader failed to compile: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

/**
 * Draws a list of layers, bottom first, into a WebGL2 canvas. Each layer is a textured
 * quad fitted "contain" into the frame. Phase 4 adds colour and transition shaders here.
 */
export class Renderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly uScale: WebGLUniformLocation;
  private readonly uOpacity: WebGLUniformLocation;
  private readonly textures = new Map<string, WebGLTexture>();

  static create(canvas: HTMLCanvasElement): Renderer | null {
    const gl = canvas.getContext('webgl2', { alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    return gl ? new Renderer(gl) : null;
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Link failed');
    this.program = program;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    this.uScale = gl.getUniformLocation(program, 'u_scale')!;
    this.uOpacity = gl.getUniformLocation(program, 'u_opacity')!;
    gl.uniform1i(gl.getUniformLocation(program, 'u_tex'), 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  get width() {
    return this.gl.drawingBufferWidth;
  }

  get height() {
    return this.gl.drawingBufferHeight;
  }

  private texture(item: DrawItem): WebGLTexture {
    const { gl } = this;
    let texture = this.textures.get(item.key);
    const fresh = !texture;
    if (!texture) {
      texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.textures.set(item.key, texture);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, texture);
    }
    if (fresh || item.dynamic) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, item.source);
    }
    return texture;
  }

  /** Frees textures whose keys are no longer in use. */
  retain(keys: Set<string>) {
    for (const [key, texture] of this.textures) {
      if (!keys.has(key)) {
        this.gl.deleteTexture(texture);
        this.textures.delete(key);
      }
    }
  }

  render(items: DrawItem[]) {
    const { gl } = this;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    for (const item of items) {
      if (!item.width || !item.height) continue;
      gl.bindTexture(gl.TEXTURE_2D, this.texture(item));
      const [sx, sy] = containScale(item.width, item.height, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(this.uScale, sx, sy);
      gl.uniform1f(this.uOpacity, item.opacity ?? 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  dispose() {
    this.retain(new Set());
    this.gl.deleteProgram(this.program);
  }
}
