/**
 * Luz de interior como la de una foto: sale de las ventanas y de las lámparas, y rebota en paredes, suelo y muebles.
 * Cada pasada usa una sola luz con sombra; la suma de muchas da el resultado. Todo se calcula en el dispositivo.
 */
import * as THREE from 'three';
import { dentro as dentroDe, estanciaEn } from '../../dominio/geometria';
import { alturaDe } from '../../dominio/catalogo';
import type { Escena } from '../../dominio/simulacion';
import type { Estancia, Proyecto, Punto } from '../../dominio/tipos';
import { ajustes } from './materiales3d';
import { halton, Revelado } from './revelado';

/** Superficie que da luz: una ventana o una lámpara. */
interface Foco { c: THREE.Vector3; n: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; color: THREE.Color; fuerza: number; sala: string }
export interface Piezas { sol: THREE.DirectionalLight; foco: THREE.SpotLight; cielo: THREE.HemisphereLight; puntos: THREE.Group | null; techos: THREE.Group | null; paredes: THREE.Group | null; muebles: THREE.Group | null; fondo: THREE.Mesh | null }
interface Cara { cam: THREE.PerspectiveCamera; px: Float32Array }

const DIA = new THREE.Color('#e9f1ff'), CALIDA = new THREE.Color('#ffecd6'), FRIA = new THREE.Color('#fff0dd');
const LADO = 48;
/** Parte del rebote que llega sin sombra: suaviza las manchas. */
export const ENVOLVENTE = 0.35;

export function focosDe(p: Proyecto, e: Escena, dia: number, lamparas: boolean): Foco[] {
  const r: Foco[] = [], con = new Set<string>(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const h of e.huecos) {
    if (h.tipo !== 'ventana') continue; const w = e.paredes.find((x) => x.id === h.paredId); if (!w) continue;
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, q = { x: w.a.x + u.x * h.pos * L, y: w.a.y + u.y * h.pos * L };
    for (const s of [1, -1]) {
      const n = { x: -u.y * s, y: u.x * s }, sala = estanciaEn({ x: q.x + n.x * (w.grosor / 2 + 0.1), y: q.y + n.y * (w.grosor / 2 + 0.1) }, p.estancias); if (!sala || sala.tipo === 'terraza') continue;
      const otro = estanciaEn({ x: q.x - n.x * (w.grosor / 2 + 0.1), y: q.y - n.y * (w.grosor / 2 + 0.1) }, p.estancias); if (otro && otro.tipo !== 'terraza') continue;
      con.add(sala.id); const A = h.ancho * h.alto; if (dia > 0.02) r.push({ c: V(q.x - n.x * (w.grosor / 2 + 0.05), h.antepecho + h.alto / 2, q.y - n.y * (w.grosor / 2 + 0.05)), n: V(n.x, -0.18, n.y).normalize(), u: V(u.x * h.ancho * 0.46, 0, u.y * h.ancho * 0.46), v: V(0, h.alto * 0.46, 0), color: DIA, fuerza: A * 5.2 * dia, sala: sala.id });
    }
  }
  const alto = p.vivienda.alturaTecho, abajo = V(0, -1, 0), luz = (x: number, y: number, z: number, sala: Estancia, f: number, radio = 0.12) => r.push({ c: V(x, z, y), n: abajo, u: V(radio, 0, 0), v: V(0, 0, radio), color: sala.tipo === 'bano' || sala.tipo === 'cocina' ? FRIA : CALIDA, fuerza: f, sala: sala.id });
  for (const s of p.estancias) {
    if (s.tipo === 'terraza') continue; const oscura = !con.has(s.id) || dia < 0.35; if (!oscura && !lamparas) continue;
    const suyas = p.electricos.filter((x) => x.tipo === 'luz' && dentroDe(x, s.puntos)), k = lamparas && !oscura ? 0.9 : 2.2;
    for (const x of suyas) luz(x.x, x.y, Math.min(x.altura, alto) - 0.07, s, k);
    if (!suyas.length && oscura) { const c = s.puntos.reduce((a, q) => ({ x: a.x + q.x / s.puntos.length, y: a.y + q.y / s.puntos.length }), { x: 0, y: 0 }); if (dentroDe(c, s.puntos)) luz(c.x, c.y, alto - 0.06, s, k * 1.3, 0.3); }
  }
  if (e.muebles) for (const m of p.muebles) if (m.tipo === 'lampara-techo') { const s = estanciaEn(m, p.estancias); if (s && (lamparas || !con.has(s.id) || dia < 0.35)) luz(m.x, m.y, alturaDe(m) - 0.03, s, 1.6, 0.1); }
  return r;
}

export class Iluminador {
  private caras: Cara[] = []; private listo = ''; private env?: THREE.WebGLRenderTarget; private media: THREE.Color[] = []; exposicion = 1; /** Corrección de color de las luces. */ blanco = new THREE.Color(1, 1, 1);
  /** Se cambia desde fuera cuando cambian la hora, las lámparas o la vivienda. */
  focos: Foco[] = []; /** Apaga los brillos que solo son para la vista. */ alMedir?: () => void; sol = { dir: new THREE.Vector3(0, 1, 0), color: new THREE.Color('#fff1dc'), fuerza: 0 }; sala = ''; dia = 1; clave = '';
  /** Con pocas pasadas (película) hace falta más. */ suave = ENVOLVENTE; private rebote = false; private f = new THREE.Vector3();
  constructor(private gl: THREE.WebGLRenderer, private escena: THREE.Scene, private z: Piezas, private centro: Punto, private radio: number) {
    for (const [d, a] of [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]] as [number, number, number][][]) { const cam = new THREE.PerspectiveCamera(90, 1, 0.05, 60); cam.up.set(...a); cam.userData.d = d; this.caras.push({ cam, px: new Float32Array(LADO * LADO * 4) }); }
  }
  /** En el rebote solo dan sombra los muebles de la habitación: paredes y techo son los que alumbran. */
  private casco(si: boolean) {
    const pon = (g: THREE.Object3D | null, v: boolean) => g?.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.userData.da ??= m.castShadow; m.castShadow = v && m.userData.da; });
    pon(this.z.techos, si); pon(this.z.paredes, si); this.z.muebles?.children.forEach((g) => pon(g, si || g.userData.sala === this.sala)); this.z.foco.shadow.radius = this.suave > 0.5 ? 7 : 2.5; this.z.sol.shadow.radius = si ? 1.5 : this.suave > 0.5 ? 14 : 9;
  }
  private repartir(i: number): ['sol' | 'foco' | 'rebote', number, number] {
    const S = this.sol.fuerza > 0.05, orden = this.rebote ? (S ? 'frfrsrfr' : 'frfrfrfr') : S ? 'ffsfffsf' : 'ffffffff', c = orden[i % 8], n = [...orden].filter((x) => x === c).length;
    return [c === 's' ? 'sol' : c === 'f' ? 'foco' : 'rebote', Math.floor(i / 8) * n + [...orden.slice(0, i % 8)].filter((x) => x === c).length, 8 / n];
  }
  /** Coloca la luz de la pasada `i`. */
  luz(i: number) {
    const { sol, foco, cielo } = this.z, [clase, n, peso] = this.repartir(i), { x, y } = this.centro, R = this.radio + 10; sol.intensity = 0; foco.intensity = 0; cielo.intensity = 0; if (this.z.puntos) this.z.puntos.visible = false;
    if (clase === 'sol') {
      const a = halton(n + 1, 2) * 6.283, r = 0.02 * Math.sqrt(halton(n + 1, 3)), v = this.f.copy(this.sol.dir); v.x += Math.cos(a) * r; v.y += Math.sin(a) * r; v.z += Math.sin(a) * r; v.normalize();
      sol.color.copy(this.sol.color).multiply(this.blanco); sol.intensity = this.sol.fuerza * peso; sol.position.set(x + v.x * R, 0.5 + v.y * R, y + v.z * R); this.casco(true);
    } else if (clase === 'foco' && this.focos.length) {
      // La habitación que se mira se lleva dos de cada tres muestras; el resto se reparte entre las demás.
      const mios = this.focos.filter((o) => o.sala === this.sala), otros = this.focos.filter((o) => o.sala !== this.sala), turno = mios.length && otros.length ? n % 3 !== 2 : mios.length > 0, g = turno ? mios : otros, k = mios.length && otros.length ? (turno ? Math.floor(n / 3) * 2 + (n % 3) : Math.floor(n / 3)) : n, parte = mios.length && otros.length ? (turno ? 1.5 : 3) : 1;
      const o = g[k % g.length], m = Math.floor(k / g.length) + 1, q = foco.position.copy(o.c).addScaledVector(o.u, halton(m, 2) * 2 - 1).addScaledVector(o.v, halton(m, 3) * 2 - 1);
      foco.target.position.copy(q).add(o.n); foco.target.updateMatrixWorld(); foco.color.copy(o.color).multiply(this.blanco); foco.intensity = o.fuerza * g.length * peso * parte; this.casco(true);
    } else if (clase === 'rebote') {
      const h = 1 - 2 * halton(n + 1, 2), a = halton(n + 1, 3) * 6.2832, r = Math.sqrt(1 - h * h), v = this.f.set(Math.cos(a) * r, h, Math.sin(a) * r); sol.color.copy(this.hacia(v)); sol.intensity = 4 * Math.PI * peso * (1 - this.suave);
      sol.position.set(x + v.x * R, 0.5 + v.y * R, y + v.z * R); this.casco(false);
    }
  }
  /** Una sola luz con sombra, para mientras se mueve la vista: la principal de la habitación. */
  directa() {
    const { foco } = this.z, g = this.focos.filter((o) => o.sala === this.sala), o = g.reduce<Foco | null>((a, x) => (!a || x.fuerza > a.fuerza ? x : a), null); if (!o) { foco.intensity = 0; return; }
    foco.position.copy(o.c); foco.target.position.copy(o.c).add(o.n); foco.target.updateMatrixWorld(); foco.color.copy(o.color).multiply(this.blanco); foco.intensity = g.reduce((s, x) => s + x.fuerza, 0) * (Math.abs(o.n.y) > 0.9 ? 1 : 0.6); foco.shadow.radius = 5;
  }
  fin() { this.casco(true); if (this.z.puntos) this.z.puntos.visible = true; }

  // ---------- Lo que se ve alrededor desde un punto ----------
  private leer(d: THREE.Vector3): number[] {
    let c = this.caras[0], m = -2; for (const o of this.caras) { const q = o.cam.userData.d as number[], v = d.x * q[0] + d.y * q[1] + d.z * q[2]; if (v > m) { m = v; c = o; } }
    const e = c.cam.matrixWorld.elements, x = (d.x * e[0] + d.y * e[1] + d.z * e[2]) / m, y = (d.x * e[4] + d.y * e[5] + d.z * e[6]) / m, i = Math.min(LADO - 1, Math.max(0, Math.floor((x * 0.5 + 0.5) * LADO))), j = Math.min(LADO - 1, Math.max(0, Math.floor((y * 0.5 + 0.5) * LADO))), k = (j * LADO + i) * 4; return [c.px[k], c.px[k + 1], c.px[k + 2]];
  }
  /** Color medio que llega desde esa dirección, en celdas anchas para que no haya manchas. */
  private hacia(v: THREE.Vector3) { const i = Math.min(7, Math.floor((Math.acos(Math.max(-1, Math.min(1, v.y))) / Math.PI) * 8)), j = Math.min(15, Math.floor((Math.atan2(v.z, v.x) / 6.2832 + 0.5) * 16)); return this.media[i * 16 + j] ?? new THREE.Color(0, 0, 0); }
  private promediar() {
    const v = new THREE.Vector3(), r: THREE.Color[] = []; let suma = 0, peso = 0;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) { const s = [0, 0, 0]; let n = 0; for (let a = 0.125; a < 1; a += 0.25) for (let b = 0.125; b < 1; b += 0.25) { const t = ((i + a) / 8) * Math.PI, f = ((j + b) / 16 - 0.5) * 6.2832; v.set(Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)); this.leer(v).forEach((x, k) => { s[k] += Math.min(x, 12); }); n++; } const c = new THREE.Color(s[0] / n, s[1] / n, s[2] / n), w = Math.sin(((i + 0.5) / 8) * Math.PI); r.push(c); suma += (c.r * 0.21 + c.g * 0.72 + c.b * 0.07) * w; peso += w; }
    this.media = r; return suma / peso;
  }
  private mirar(pasadas: number, luz: (i: number) => void) {
    const { gl } = this, auto = gl.shadowMap.autoUpdate, rs = this.caras.map(() => new Revelado(gl)); gl.shadowMap.autoUpdate = false;
    try { rs.forEach((r) => r.tamano(LADO, LADO)); for (let i = 0; i < pasadas; i++) { luz(i); gl.shadowMap.needsUpdate = true; rs.forEach((r, c) => r.pasada(this.escena, this.caras[c].cam)); } rs.forEach((r, c) => { this.caras[c].px = r.leer(); }); }
    finally { rs.forEach((r) => r.fin()); gl.shadowMap.autoUpdate = auto; gl.shadowMap.needsUpdate = true; }
  }
  /** Calcula el rebote y los reflejos vistos desde `q`. Se reutiliza mientras no cambie nada. */
  preparar(q: THREE.Vector3) {
    const donde = `${this.sala}|${this.clave}`; if (donde === this.listo) return; const { escena, z } = this, fondo = escena.background, visible = z.fondo?.visible ?? false, antes = escena.environment;
    for (const c of this.caras) { const d = c.cam.userData.d as number[]; c.cam.position.copy(q); c.cam.lookAt(q.x + d[0], q.y + d[1], q.z + d[2]); c.cam.updateMatrixWorld(); }
    this.alMedir?.(); escena.background = null; escena.environment = null; if (z.fondo) z.fondo.visible = false; ajustes.difuso.value = 0;
    try {
      this.blanco.setRGB(1, 1, 1); this.rebote = false; this.media = []; this.mirar(16, (i) => this.luz(i)); const p0 = this.promediar(), m0 = this.media; this.rebote = true;
      this.mirar(24, (i) => this.luz(i)); const p1 = this.promediar(), k = Math.min(0.72, Math.max(0, (p1 - p0) / Math.max(1e-6, p0))), cola = k / (1 - k);
      this.media = this.media.map((c, i) => new THREE.Color(c.r + Math.max(0, c.r - m0[i].r) * cola, c.g + Math.max(0, c.g - m0[i].g) * cola, c.b + Math.max(0, c.b - m0[i].b) * cola));
      // Exposición automática, como la de una cámara.
      this.exposicion = Math.min(12, Math.max(0.12, 0.74 / Math.max(0.01, p0 + (p1 - p0) * (1 + cola)))); const px = this.caras.map((c) => c.px);
      // Balance de blancos a medias: quita el tono de las lámparas y la madera sin dejar la imagen fría.
      const m = this.media.reduce((a, c) => a.add(c), new THREE.Color(0, 0, 0)), l = m.r * 0.21 + m.g * 0.72 + m.b * 0.07, B = [m.r, m.g, m.b].map((x) => Math.min(1.7, Math.max(0.7, (l / Math.max(1e-6, x)) ** 0.85)));
      for (const c of this.media) c.setRGB(c.r * B[0], c.g * B[1], c.b * B[2]); this.blanco.setRGB(B[0], B[1], B[2]); px.forEach((c) => { for (let j = 0; j < c.length; j++) if (j % 4 < 3) c[j] *= B[j % 4]; });
      if (z.fondo) { z.fondo.visible = true; ajustes.fuera.value = 3 * Math.max(0.03, this.dia); }
      this.mirar(1, () => { this.rebote = false; this.focos.length ? this.luz(0) : 0; z.foco.intensity = z.sol.intensity = 0; }); this.caras.forEach((c, i) => { for (let j = 0; j < px[i].length; j++) c.px[j] += px[i][j]; });
      this.rebote = true; this.reflejos();
      // Lo de fuera se ve muy claro, sin quemar del todo.
      ajustes.fuera.value = Math.min(3, 1.5 / this.exposicion) * Math.max(0.06, this.dia);
      this.listo = donde;
    } catch (x) { escena.environment = antes; throw x; } finally { escena.background = fondo; if (z.fondo) z.fondo.visible = visible; ajustes.difuso.value = 1; this.fin(); }
    ajustes.sonda.value.copy(q);
  }
  private reflejos() {
    const W = 256, H = 128, d = new Float32Array(W * H * 4), v = new THREE.Vector3();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const f = ((i + 0.5) / W - 0.5) * 6.2832, t = ((j + 0.5) / H - 0.5) * Math.PI; v.set(Math.cos(t) * Math.cos(f), Math.sin(t), Math.cos(t) * Math.sin(f)); const c = this.leer(v), k = (j * W + i) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 1; }
    const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = this.gl.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true;
    const g = new THREE.PMREMGenerator(this.gl), nuevo = g.fromEquirectangular(t); g.dispose(); t.dispose(); this.env?.dispose(); this.env = nuevo; this.escena.environment = nuevo.texture; this.escena.environmentIntensity = 1;
  }
  olvidar() { this.listo = ''; }
  get hecho() { return this.listo !== ''; }
  soltar() { this.env?.dispose(); this.env = undefined; this.listo = ''; }
}
/** Zona de la habitación, para que los reflejos caigan en su sitio. */
export function cajaDe(s: Estancia, alto: number) { const xs = s.puntos.map((q) => q.x), ys = s.puntos.map((q) => q.y); ajustes.cajaMin.value.set(Math.min(...xs), 0, Math.min(...ys)); ajustes.cajaMax.value.set(Math.max(...xs), alto, Math.max(...ys)); }
