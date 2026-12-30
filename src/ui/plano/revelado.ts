/**
 * «Revelado»: suma muchas pasadas con la luz movida un poco cada vez. Da sombras suaves y contacto entre objetos
 * como en un render, usando solo la gráfica del dispositivo. No envía nada a ningún servidor.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Quien monta la escena dice cómo es la luz de cada pasada; `null` es la luz normal, de una sola pasada. */
export type Luz = (pasada: number | null) => void;
export const EXPOSICION = 1;

const vertice = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Mismo tono que NeutralToneMapping de three, para que la imagen no salte al terminar. */
const REVELAR = `uniform sampler2D a, brillo; uniform float e, foto; varying vec2 u;
vec3 neutro(vec3 c){ float x = min(c.r, min(c.g, c.b)); float o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = .24; float n = 1. - d * d / (p + d - .76); c *= n / p; float g = 1. - 1. / (.15 * (p - n) + 1.); return mix(c, vec3(n), g); }
void main(){ vec3 q = texture2D(a, u).rgb * e;
  if (foto > 0.) { q = mix(q, texture2D(brillo, u).rgb, .07); q *= 1. - .16 * smoothstep(.35, .8, length(u - .5)); }
  vec3 c = clamp(neutro(q), 0., 1.); if (foto > 0.) c = mix(c, c * c * (3. - 2. * c), .26); gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;

/** El color que, después de pasar por «neutro», da el del fondo: así el fondo no cambia al revelar. */
function sinTono(c: THREE.Color) {
  const n = Math.min(0.985, Math.max(c.r, c.g, c.b)), d = 0.24, p = n < 0.76 ? n : (d * d) / (1 - n) + 0.76 - d, k = p / Math.max(n, 0.001);
  return new THREE.Color(c.r * k + 0.04, c.g * k + 0.04, c.b * k + 0.04);
}

export class Revelado {
  n = 0; private prev?: THREE.WebGLRenderTarget; private sig?: THREE.WebGLRenderTarget; private toma?: THREE.WebGLRenderTarget; private w = 0; private h = 0;
  private mezcla = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } }, vertexShader: vertice, fragmentShader: 'uniform sampler2D a, b; uniform float k; varying vec2 u; void main(){ gl_FragColor = mix(texture2D(a, u), min(texture2D(b, u), vec4(24.)), k); }', depthTest: false, depthWrite: false });
  private final = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, e: { value: EXPOSICION }, brillo: { value: null }, foto: { value: 0 } }, vertexShader: vertice, fragmentShader: REVELAR, depthTest: false, depthWrite: false });
  /** Halo suave alrededor de ventanas y lámparas, como en una cámara. */
  private halo = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, e: { value: 1 }, d: { value: new THREE.Vector2() } }, vertexShader: vertice, fragmentShader: 'uniform sampler2D a; uniform float e; uniform vec2 d; varying vec2 u; void main(){ vec3 s = vec3(0.); float t = 0.; for (int i = -8; i <= 8; i++) { float x = float(i) / 8., k = exp(-4. * x * x); s += min(texture2D(a, u + d * x).rgb * e, vec3(6.)) * k; t += k; } gl_FragColor = vec4(s / t, 1.); }', depthTest: false, depthWrite: false });
  private qh = new FullScreenQuad(this.halo); private bl: THREE.WebGLRenderTarget[] = [];
  /** Con luz de interior: exposición propia y acabado de foto. */ exposicion = EXPOSICION; foto = false;
  private qm = new FullScreenQuad(this.mezcla); private qf = new FullScreenQuad(this.final);
  static sirve(gl: THREE.WebGLRenderer) { return gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float'); }
  constructor(private gl: THREE.WebGLRenderer) {}
  tamano(w: number, h: number) {
    if (w === this.w && h === this.h) return; this.soltar(); this.w = w; this.h = h;
    const o = { type: this.gl.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
    this.prev = new THREE.WebGLRenderTarget(w, h, o); this.sig = new THREE.WebGLRenderTarget(w, h, o); this.toma = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  }
  /** Lo acumulado, en luz lineal. */
  leer(): Float32Array { const { gl, w, h } = this, t = this.prev!, n = w * h * 4; if (t.texture.type === THREE.FloatType) { const r = new Float32Array(n); gl.readRenderTargetPixels(t, 0, 0, w, h, r); return r; } const m = new Uint16Array(n); gl.readRenderTargetPixels(t, 0, 0, w, h, m); return Float32Array.from(m, (x) => THREE.DataUtils.fromHalfFloat(x)); }
  /** `vista` coloca el encuadre dentro de la imagen completa; sin ella, la cámara tal cual. */
  pasada(escena: THREE.Scene, camara: THREE.PerspectiveCamera, luz?: Luz, vista?: { baja: number }) {
    const { gl, w, h } = this, i = this.n;
    // Se mueve la imagen menos de un píxel: bordes sin dientes de sierra.
    camara.setViewOffset(w, h, halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5 + (vista?.baja ?? 0) * h, w, h); luz?.(i);
    const fondo = escena.background; if (fondo instanceof THREE.Color) escena.background = sinTono(fondo);
    gl.setRenderTarget(this.toma!); gl.render(escena, camara); camara.clearViewOffset(); luz?.(null); escena.background = fondo;
    this.mezcla.uniforms.a.value = this.prev!.texture; this.mezcla.uniforms.b.value = this.toma!.texture; this.mezcla.uniforms.k.value = 1 / (i + 1);
    gl.setRenderTarget(this.sig!); this.qm.render(gl); [this.prev, this.sig] = [this.sig, this.prev]; gl.setRenderTarget(null); this.n++;
  }
  mostrar(destino: THREE.WebGLRenderTarget | null = null) { const f = this.final.uniforms, h = this.halo.uniforms; f.a.value = this.prev!.texture; f.e.value = this.exposicion; f.foto.value = this.foto ? 1 : 0;
    if (this.foto) { if (!this.bl.length) this.bl = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.ceil(this.w / 6), Math.ceil(this.h / 6), { type: THREE.HalfFloatType, depthBuffer: false })); const r = 0.045, k = this.w / this.h; h.a.value = this.prev!.texture; h.e.value = this.exposicion; h.d.value.set(r / Math.max(1, k), 0); this.gl.setRenderTarget(this.bl[0]); this.qh.render(this.gl); h.a.value = this.bl[0].texture; h.e.value = 1; h.d.value.set(0, r * Math.min(1, k)); this.gl.setRenderTarget(this.bl[1]); this.qh.render(this.gl); f.brillo.value = this.bl[1].texture; }
    this.gl.setRenderTarget(destino); this.qf.render(this.gl); this.gl.setRenderTarget(null); }
  /** Espera a que la gráfica termine: así el progreso y el tiempo son reales. */
  esperar() { const t = this.prev!; this.gl.readRenderTargetPixels(t, 0, 0, 1, 1, t.texture.type === THREE.FloatType ? new Float32Array(4) : new Uint16Array(4)); }
  soltar() { this.prev?.dispose(); this.sig?.dispose(); this.toma?.dispose(); this.bl.forEach((b) => b.dispose()); this.bl = []; this.n = 0; this.w = this.h = 0; }
  fin() { this.soltar(); this.mezcla.dispose(); this.final.dispose(); this.halo.dispose(); this.qh.dispose(); this.qm.dispose(); this.qf.dispose(); }
}
export function halton(i: number, b: number) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

/** Hace la foto a buena resolución, sin bloquear la pantalla, y la devuelve como JPEG. */
export async function hacerFoto(gl: THREE.WebGLRenderer, escena: THREE.Scene, camara: THREE.PerspectiveCamera, luz: Luz, op: { lado: number; pasadas: number; /** Exposición de interior; sin ella, la vista de la casa entera. */ exposicion?: number; baja?: number; avance: (x: number) => void; seguir: () => boolean }): Promise<Blob | null> {
  const lado = Math.min(op.lado, gl.capabilities.maxTextureSize), a = camara.aspect, w = Math.round(a >= 1 ? lado : lado * a), h = Math.round(a >= 1 ? lado / a : lado), r = new Revelado(gl), salida = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
  if (op.exposicion) { r.exposicion = op.exposicion; r.foto = true; }
  try {
    r.tamano(w, h); let total = op.pasadas; const t0 = performance.now();
    while (r.n < total) {
      await new Promise((ok) => setTimeout(ok, 0)); if (!op.seguir()) return null;
      r.pasada(escena, camara, luz, { baja: op.baja ?? 0 }); if (r.n % 4 === 0) { r.esperar(); op.avance(r.n / total); }
      // En un móvil lento se queda en menos pasadas: como mucho, unos 35 segundos.
      if (r.n >= 24 && r.n % 8 === 0 && performance.now() - t0 > (import.meta.env.DEV ? 200_000 : 35_000)) total = r.n;
    }
    r.mostrar(salida); const px = new Uint8Array(w * h * 4); gl.readRenderTargetPixels(salida, 0, 0, w, h, px);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!, img = x.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    x.putImageData(img, 0, 0); return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.93));
  } finally { r.fin(); salida.dispose(); gl.setRenderTarget(null); }
}
