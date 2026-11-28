import { NEUTRAL_GRADE, type ColorGrade } from '../model/types';
import { containScale, transitionLook, type TransitionLook } from './scene';

const VERTEX = `#version 300 es
in vec2 a_pos;
uniform vec2 u_scale;
uniform vec2 u_offset;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos * u_scale + u_offset, 0.0, 1.0);
}`;

/**
 * One pass per layer: colour grade, then the transition (brightness for dips, a wipe
 * edge, opacity for fades). Grading works on display values, which is plenty for a
 * browser editor and keeps every control predictable.
 */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_opacity;
uniform float u_brightness;
uniform float u_wipe;
uniform bool u_grade;
uniform float u_exposure;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_temperature;
uniform float u_tint;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_vignette;
out vec4 outColor;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

vec3 grade(vec3 c) {
  c *= exp2(u_exposure);
  c *= vec3(1.0 + 0.25 * u_temperature, 1.0 - 0.2 * u_tint, 1.0 - 0.25 * u_temperature);
  float l = dot(c, LUMA);
  c += u_shadows * 0.25 * (1.0 - smoothstep(0.0, 0.5, l));
  c += u_highlights * 0.25 * smoothstep(0.5, 1.0, l);
  c = (c - 0.5) * (1.0 + u_contrast) + 0.5;
  c = mix(vec3(dot(c, LUMA)), c, 1.0 + u_saturation);
  float d = distance(v_uv, vec2(0.5)) * 1.4142;
  c *= 1.0 - u_vignette * smoothstep(0.35, 1.0, d);
  return clamp(c, 0.0, 1.0);
}

void main() {
  if (v_uv.x > u_wipe) discard;
  vec4 color = texture(u_tex, v_uv);
  vec3 rgb = u_grade ? grade(color.rgb) : color.rgb;
  outColor = vec4(rgb * u_brightness, color.a * u_opacity);
}`;

const GRADE_UNIFORMS = Object.keys(NEUTRAL_GRADE) as (keyof ColorGrade)[];

export type TextureSource = TexImageSource & { width?: number; height?: number };

export interface DrawItem {
  /** Cache key for the texture; static sources are uploaded once. */
  key: string;
  source: TextureSource;
  width: number;
  height: number;
  /** Video frames change every render and must be re-uploaded. */
  dynamic: boolean;
  /** Colour grade; absent draws the source as it is. */
  grade?: ColorGrade;
  /** How the layer looks at its point in a transition. */
  look?: TransitionLook;
  /**
   * Draw into this part of the frame instead of filling it: pixels of a frame that is
   * `frameWidth` × `frameHeight`. Lets small layers (characters) upload small textures.
   */
  rect?: { x: number; y: number; w: number; h: number; frameWidth: number; frameHeight: number };
}

/** Where a layer's quad goes in clip space: its scale and centre. */
export function quadPlacement(item: Pick<DrawItem, 'width' | 'height' | 'rect'>, bufferWidth: number, bufferHeight: number) {
  if (!item.rect) {
    const [sx, sy] = containScale(item.width, item.height, bufferWidth, bufferHeight);
    return { sx, sy, cx: 0, cy: 0 };
  }
  const { x, y, w, h, frameWidth, frameHeight } = item.rect;
  const [fx, fy] = containScale(frameWidth, frameHeight, bufferWidth, bufferHeight);
  return {
    sx: (w / frameWidth) * fx,
    sy: (h / frameHeight) * fy,
    cx: (((x + w / 2) / frameWidth) * 2 - 1) * fx,
    cy: (1 - ((y + h / 2) / frameHeight) * 2) * fy,
  };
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
  private readonly uniforms: Record<string, WebGLUniformLocation | null> = {};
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

    for (const name of ['u_scale', 'u_offset', 'u_opacity', 'u_brightness', 'u_wipe', 'u_grade', ...GRADE_UNIFORMS.map((k) => `u_${k}`)]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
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
    const u = this.uniforms;
    for (const item of items) {
      const look = item.look ?? transitionLook(undefined);
      if (!item.width || !item.height || !look.visible || look.opacity <= 0) continue;
      gl.bindTexture(gl.TEXTURE_2D, this.texture(item));
      const q = quadPlacement(item, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(u.u_scale, q.sx * look.scale, q.sy * look.scale);
      gl.uniform2f(u.u_offset, q.cx * look.scale + look.offsetX * 2, q.cy * look.scale);
      gl.uniform1f(u.u_opacity, look.opacity);
      gl.uniform1f(u.u_brightness, look.brightness);
      gl.uniform1f(u.u_wipe, look.wipe >= 1 ? 2 : look.wipe);
      gl.uniform1i(u.u_grade, item.grade ? 1 : 0);
      const grade = item.grade ?? NEUTRAL_GRADE;
      for (const key of GRADE_UNIFORMS) gl.uniform1f(u[`u_${key}`], grade[key]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  dispose() {
    this.retain(new Set());
    this.gl.deleteProgram(this.program);
  }
}
