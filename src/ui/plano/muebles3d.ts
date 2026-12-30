/** Formas de los muebles. Local: x = ancho, z = fondo, y = altura; el respaldo mira a +z. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { alturaDe } from '../../dominio/catalogo';
import { colorDe, PRINCIPAL, type Estilo, type Paleta } from '../../dominio/estilos';
import type { Mueble } from '../../dominio/tipos';
import { material, proyectarUV, type Clase } from './materiales3d';

import { FAMILIA, type Parte as Parte3 } from '../../dominio/modelos';
import { otroModelo } from './modelos3d';

export interface Parte { geometria: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; sombra: boolean }

const liso = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); const r = mergeVertices(g, 1e-5); r.computeVertexNormals(); return r; };
/** Bloque acolchado: cantos redondos y caras algo abombadas, como un cojín de asiento. */
function acolchado(w: number, h: number, d: number, R: number) {
  const N = 10, g = new THREE.BoxGeometry(2, 2, 2, N, N, N), p = g.getAttribute('position'), S = [w / 2, h / 2, d / 2], v = [0, 0, 0], bulto = Math.min(0.028, Math.min(w, h, d) * 0.12);
  for (let i = 0; i < p.count; i++) {
    const s = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.sin((x * Math.PI) / 2)), eje = s.findIndex((x) => Math.abs(x) > 0.9999); let L = 0; const q = s.map((x, k) => { const c = Math.max(-(S[k] - R), Math.min(S[k] - R, x * S[k])); v[k] = x * S[k] - c; L += v[k] * v[k]; return c; }); L = Math.sqrt(L) || 1;
    const b = eje < 0 ? 0 : bulto * s.reduce((a, x, k) => (k === eje ? a : a * (1 - x * x)), 1); p.setXYZ(i, ...(q.map((c, k) => c + (v[k] / L) * R + (k === eje ? Math.sign(s[k]) * b : 0)) as [number, number, number]));
  } return liso(g);
}
/** Cojín cosido por los bordes: gordo en el centro y con las esquinas en punta. */
export function almohada(w: number, h: number, g: number) {
  const N = 14, b = new THREE.BoxGeometry(2, 2, 2, N, N, 1), p = b.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = Math.sign(p.getZ(i)), e = ((1 - x ** 4) * (1 - y ** 4)) ** 0.55, pliegue = 1 + 0.05 * Math.sin(x * 9 + y * 4) * (1 - e); p.setXYZ(i, (x * w * (1 - 0.055 * (1 - y * y)) * pliegue) / 2, (y * h * (1 - 0.055 * (1 - x * x))) / 2, z * (0.004 + (e * g) / 2)); }
  return liso(b);
}
const BLANDAS: Clase[] = ['tela', 'piel', 'terciopelo', 'pelo'];

/** Junta las piezas del mismo material: menos trabajo para el móvil. */
export class Taller {
  /** Partes que ha usado el mueble, para poder cambiarlas una a una. */ usadas = new Set<Parte3>(); constructor(private acabados: Record<string, string> = {}) {}
  grupos = new Map<string, { clase: Clase; color: string; gs: THREE.BufferGeometry[] }>();
  pon(clase: Clase, tinta: string, g: THREE.BufferGeometry, x: number, y: number, z: number, giro?: [number, number, number]) {
    // Los colores de la paleta llegan como «parte|#color»: así se sabe a qué parte pertenece cada pieza.
    const [parte, hex] = tinta.split('|') as [Parte3, string | undefined], color = hex ?? tinta; if (hex) { this.usadas.add(parte); const a = this.acabados[parte] as Clase | undefined, f = FAMILIA[parte] as Clase[]; if (a && f.includes(a) && f.includes(clase)) clase = a; }
    const s = proyectarUV(g.index ? g.toNonIndexed() : g); if (giro) s.rotateX(giro[0]).rotateY(giro[1]).rotateZ(giro[2]); s.translate(x, y, z);
    const k = clase + color, q = this.grupos.get(k) ?? { clase, color, gs: [] }; q.gs.push(s); this.grupos.set(k, q);
  }
  /** Caja apoyada en `y`; con `r`, de cantos redondeados. */
  c(clase: Clase, color: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0, giro?: [number, number, number]) { const R = Math.min(r, w / 2.02, h / 2.02, d / 2.02); this.pon(clase, color, R >= 0.035 && BLANDAS.includes(clase) ? acolchado(w, h, d, R) : R > 0.002 ? new RoundedBoxGeometry(w, h, d, R > 0.03 ? 3 : 2, R) : new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, giro); }
  cil(clase: Clase, color: string, x: number, y: number, z: number, r: number, h: number, r2 = r, giro?: [number, number, number], abierto = false) { this.pon(clase, color, new THREE.CylinderGeometry(r2, r, h, 28, 1, abierto), x, y + h / 2, z, giro); }
  bola(clase: Clase, color: string, x: number, y: number, z: number, a: number, b: number, e: number) { this.pon(clase, color, new THREE.SphereGeometry(1, 20, 14).scale(a, b, e), x, y, z); }
  /** Planta pequeña de hojas sueltas, para adornar mesas. */
  mata(x: number, y: number, z: number, r: number, tono = '#6b9158') { for (let i = 0; i < 64; i++) { const q = (i + 0.5) / 64, f = Math.acos(1 - 1.5 * q), a = i * 2.39996, k = r * (0.72 + 0.4 * ((i * 0.618) % 1)), L = r * 0.44, g = new THREE.SphereGeometry(1, 6, 5).scale(L * 0.42, L, L * 0.06).toNonIndexed(); g.translate(0, L * 0.5, 0); this.pon('hoja', i % 3 ? tono : '#8aab6c', g, x + Math.sin(f) * Math.sin(a) * k * 0.72, y + Math.cos(f) * k * 0.8, z + Math.sin(f) * Math.cos(a) * k * 0.72, [f * Math.cos(a) * 1.1, 0, -f * Math.sin(a) * 1.1]); } }
  partes(): Parte[] { return [...this.grupos.values()].map(({ clase, color, gs }) => { const g = gs.length > 1 ? mergeGeometries(gs)! : gs[0]; g.computeBoundingSphere(); return { geometria: g, material: material(clase, color), sombra: clase !== 'vidrio' }; }); }
}

export const construir = (m: Mueble, estilo: Estilo): Parte[] => montar(m, estilo).partes();
/** Partes del mueble que se pueden cambiar, con su color de ahora. */
export function partesDe(m: Mueble, estilo: Estilo): [Parte3, string][] { const t = montar(m, estilo); for (const g of t.grupos.values()) g.gs.forEach((x) => x.dispose()); return [...t.usadas].map((k) => [k, colorParte(m, k, estilo)]); }
export const colorParte = (m: Mueble, k: Parte3, estilo: Estilo) => (PRINCIPAL[m.tipo] === k && m.color) || m.partes?.[k] || estilo.paleta[k];

function montar(m: Mueble, estilo: Estilo): Taller {
  const t = new Taller(m.acabados), { ancho: w, fondo: d, alto: h } = m, z0 = alturaDe(m), P = Object.fromEntries((Object.keys(estilo.paleta) as Parte3[]).map((k) => [k, `${k}|${colorParte(m, k, estilo)}`])) as unknown as Paleta;
  if (otroModelo(t, m, P, z0)) return t;
  const F = -d / 2, patas = (alto: number, r = 0.018, dx = 0.07, dz = 0.07, clase: Clase = 'madera', col = P.madera) => { for (const a of [-1, 1]) for (const b of [-1, 1]) t.cil(clase, col, a * (w / 2 - dx), 0, b * (d / 2 - dz), r * 0.75, alto, r); };
  const tirador = (x: number, y: number, largo: number, vertical = false) => t.c('metal', P.metal, x, vertical ? y - largo / 2 : y, F - 0.026, vertical ? 0.012 : largo, vertical ? largo : 0.012, 0.012, 0.004);
  /** Frentes de n columnas con una rendija entre ellos. */
  const frentes = (n: number, y: number, alto: number, clase: Clase, col: string, ancho = w) => { const a = ancho / n; for (let i = 0; i < n; i++) t.c(clase, col, -ancho / 2 + a * (i + 0.5), y + 0.002, F - 0.009, a - 0.005, alto - 0.005, 0.018, 0.003); return Array.from({ length: n }, (_, i) => -ancho / 2 + a * (i + 0.5)); };
  const encimera = () => { t.c(estilo.id === 'nordico' ? 'madera' : 'piedra', P.encimera, 0, h - 0.035, -0.01, w, 0.035, d + 0.02, 0.004); t.c('mate', '#3d4143', 0, 0, 0.04, w, 0.1, d - 0.1); };
  const cojin = (x: number, y: number, z: number, a: number, col: string, giro = -0.25) => t.pon('tela', col, almohada(a * 1.06, a * 0.98, 0.17), x, y + a * 0.46, z, [giro, 0, x * 0.12]);
  switch (m.tipo) {
    case 'sofa': case 'sillon': {
      const b = m.tipo === 'sofa' ? 0.17 : 0.13, col = m.tipo === 'sofa' ? P.tela : P.textil, n = w > 1.95 ? 3 : m.tipo === 'sofa' ? 2 : 1, a = (w - b * 2) / n, as = h * 0.56; patas(0.12, 0.02);
      t.c('tela', col, 0, 0.12, 0, w, as - 0.27, d, 0.04); for (const s of [-1, 1]) t.c('tela', col, s * (w / 2 - b / 2), 0.12, -0.01, b, h * 0.78 - 0.12, d - 0.02, 0.06); t.c('tela', col, 0, 0.12, d / 2 - 0.1, w - 0.03, h - 0.14, 0.2, 0.07);
      for (let i = 0; i < n; i++) { const x = -w / 2 + b + a * (i + 0.5); t.c('tela', col, x, as - 0.17, -0.09, a - 0.012, 0.17, d - 0.2, 0.055); t.c('tela', col, x, as - 0.02, d / 2 - 0.27, a - 0.02, h - as + 0.1, 0.17, 0.075, [0.12, 0, 0]); }
      if (m.tipo === 'sofa') { cojin(-w / 2 + b + 0.24, as, d / 2 - 0.42, 0.42, P.acento); cojin(w / 2 - b - 0.24, as, d / 2 - 0.42, 0.42, P.textil); cojin(w / 2 - b - 0.55, as, d / 2 - 0.44, 0.36, P.acento); t.c('pelo', P.textil, -w / 2 + b / 2, h * 0.78 - 0.02, -0.05, b + 0.05, 0.03, 0.5, 0.012); t.c('pelo', P.textil, -w / 2 - 0.012, h * 0.3, -0.05, 0.02, h * 0.48, 0.5, 0.008); for (let i = 0; i < 17; i++) t.cil('tela', P.textil, -w / 2 - 0.013 + (i % 2) * 0.004, h * 0.3 - 0.06, -0.05 - 0.24 + i * 0.03, 0.004, 0.065, 0.005); }
      break;
    }
    case 'cama': case 'cama-doble': {
      const doble = m.tipo === 'cama-doble', n = doble ? 2 : 1, L = d - 0.07; patas(0.14, 0.025, 0.1, 0.14);
      t.c('madera', P.madera, 0, 0.13, 0, w, 0.13, d, 0.015); t.c(estilo.id === 'nordico' || estilo.id === 'japandi' ? 'madera' : 'tela', estilo.id === 'nordico' || estilo.id === 'japandi' ? P.madera : P.tela, 0, 0.13, d / 2 - 0.03, w + 0.04, 0.92, 0.06, 0.02);
      t.c('tela', '#fbfaf7', 0, 0.24, -0.02, w - 0.04, h - 0.24, L - 0.02, 0.06); const e = L * 0.7;
      t.c('tela', P.textil, 0, 0.27, -d / 2 + e / 2 - 0.005, w + 0.05, h - 0.2, e, 0.075); t.c('tela', '#fdfcf9', 0, h - 0.02, -d / 2 + e - 0.12, w + 0.055, 0.1, 0.32, 0.045);
      t.c('pelo', P.acento, 0, 0.3, -d / 2 + 0.36, w + 0.065, h - 0.215, 0.56, 0.07);
      for (let i = 0; i < n; i++) { const a = w / n, x = -w / 2 + a * (i + 0.5); t.pon('tela', '#fdfcf9', almohada(a - 0.06, 0.46, 0.2), x, h + 0.07, d / 2 - 0.27, [Math.PI / 2 - 0.3, 0, 0]); if (doble) t.pon('tela', i ? P.tela : P.acento, almohada(a * 0.62, 0.4, 0.17), x, h + 0.18, d / 2 - 0.45, [0.5, 0, 0]); }
      if (!doble) t.c('tela', P.tela, 0, h, d / 2 - 0.45, 0.4, 0.34, 0.13, 0.06, [0.5, 0, 0]);
      break;
    }
    case 'mesita': { patas(0.16, 0.016, 0.05, 0.05); t.c('madera', P.madera, 0, 0.16, 0, w, h - 0.16, d, 0.012); frentes(1, 0.2, h - 0.24, 'lacado', P.lacado, w - 0.05); t.bola('metal', P.metal, 0, 0.16 + (h - 0.16) / 2, F - 0.026, 0.012, 0.012, 0.012);
      t.cil('ceramica', '#fff', 0, h, 0.04, 0.05, 0.13, 0.025); t.cil('pantalla', '#fff5e4', 0, h + 0.13, 0.04, 0.1, 0.15, 0.075, undefined, true); t.c('mate', P.acento, -0.1, h, -0.09, 0.13, 0.025, 0.18, 0, [0, 0.2, 0]); break; }
    case 'comoda': case 'zapatero': { patas(0.14, 0.018); t.c('madera', P.madera, 0, h - 0.025, 0, w, 0.025, d, 0.005); t.c('lacado', P.lacado, 0, 0.14, 0.005, w - 0.01, h - 0.165, d - 0.01, 0.004); const f = m.tipo === 'comoda' ? 3 : 2, a = (h - 0.18) / f; for (let i = 0; i < f; i++) { const xs = frentes(w > 0.7 && m.tipo === 'comoda' ? 2 : 1, 0.15 + a * i, a, 'lacado', P.lacado, w - 0.03); xs.forEach((x) => tirador(x, 0.15 + a * (i + 0.72), 0.12)); }
      t.cil('ceramica', '#fff', -w * 0.3, h, 0, 0.055, 0.2, 0.035); for (let i = 0; i < 7; i++) t.c('hoja', '#8b9a72', -w * 0.3 + Math.sin(i * 2.1) * 0.05, h + 0.18, Math.cos(i * 2.1) * 0.05, 0.02, 0.24, 0.004, 0, [Math.cos(i * 2.1) * 0.35, i, -Math.sin(i * 2.1) * 0.35]); t.c('mate', P.acento, w * 0.22, h, 0.02, 0.22, 0.03, 0.16); t.c('mate', P.textil, w * 0.22, h + 0.03, 0.02, 0.19, 0.025, 0.14, 0, [0, 0.15, 0]); break; }
    case 'estanteria': { const n = Math.max(3, Math.round(h / 0.36)), a = (h - 0.03) / n; for (const s of [-1, 1]) t.c('madera', P.madera, s * (w / 2 - 0.012), 0, 0, 0.024, h, d, 0.003); t.c('madera', P.madera, 0, 0, d / 2 - 0.006, w, h, 0.012); for (let i = 0; i <= n; i++) t.c('madera', P.madera, 0, i * a, 0, w - 0.03, 0.024, d - 0.01);
      const cs = [P.acento, P.textil, P.tela, P.lacado, P.metal]; for (let i = 0; i < n; i++) { const y = i * a + 0.024; if (i === 0) t.c('tela', P.textil, 0, y, -0.01, w - 0.12, a * 0.7, d - 0.05, 0.02); else if (i % 3 === 2) { t.cil('ceramica', '#fff', -w * 0.2, y, 0, 0.05, 0.16, 0.03); t.c('mate', cs[i % 5], w * 0.16, y, 0, 0.2, 0.05, 0.17); } else { let x = -w / 2 + 0.05; for (let k = 0; x < w * (i % 2 ? 0.2 : -0.02); k++) { const g = 0.022 + ((k * 7 + i * 3) % 4) * 0.008, al = Math.min(a - 0.05, 0.2 + ((k * 5 + i) % 4) * 0.022); t.c('mate', cs[(k * 3 + i) % 5], x + g / 2, y, 0, g - 0.002, al, 0.17); x += g; } if (i % 2) t.mata(w * 0.33, y + 0.17, 0, 0.09, '#6d8a62'); } } break; }
    case 'armario': { t.c('lacado', P.frentes, 0, 0, 0.005, w, h, d - 0.01, 0.003); const n = Math.max(2, Math.round(w / 0.5)); const xs = frentes(n, 0.06, h - 0.08, 'lacado', P.frentes); xs.forEach((x, i) => tirador(x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.05), h * 0.55, 0.26, true)); break; }
    case 'mesa': case 'escritorio': { patas(h - 0.03, 0.028, 0.08, 0.08); t.c('madera', P.madera, 0, h - 0.035, 0, w, 0.035, d, 0.012);
      if (m.tipo === 'mesa') { t.cil('ceramica', '#fff', 0, h, 0, 0.1, 0.06, 0.15); for (let i = 0; i < 4; i++) t.bola('mate', i % 2 ? '#c5c95a' : '#d8a24a', Math.cos(i * 1.6) * 0.06, h + 0.075, Math.sin(i * 1.6) * 0.06, 0.04, 0.036, 0.04); }
      else { t.c('negro', '#111', -0.05, h + 0.09, d / 2 - 0.16, Math.min(0.6, w * 0.5), 0.34, 0.02, 0.006); t.c('metal', P.metal, -0.05, h, d / 2 - 0.15, 0.2, 0.012, 0.14, 0.004); t.c('metal', P.metal, -0.05, h, d / 2 - 0.14, 0.03, 0.16, 0.02); t.c('mate', '#f3f3f1', -0.05, h, -0.06, 0.4, 0.014, 0.13, 0.005); t.cil('mate', P.acento, w / 2 - 0.12, h, d / 2 - 0.12, 0.035, 0.1); } break; }
    case 'mesa-redonda': { t.cil('madera', P.madera, 0, h - 0.03, 0, w / 2, 0.03); t.cil('madera', P.madera, 0, 0.02, 0, 0.05, h - 0.05, 0.035); t.cil('madera', P.madera, 0, 0, 0, w * 0.27, 0.025); t.cil('ceramica', '#fff', 0, h, 0, 0.05, 0.17, 0.03); break; }
    case 'silla': { patas(0.43, 0.016, 0.045, 0.045); t.c('tela', P.textil, 0, 0.43, 0, w - 0.02, 0.045, d - 0.03, 0.022); for (const s of [-1, 1]) t.cil('madera', P.madera, s * (w / 2 - 0.045), 0.43, d / 2 - 0.035, 0.014, h - 0.45, 0.012); t.c('madera', P.madera, 0, h - 0.17, d / 2 - 0.035, w - 0.03, 0.17, 0.022, 0.01); break; }
    case 'taburete': { patas(h - 0.04, 0.015, 0.06, 0.06); t.cil('madera', P.madera, 0, h - 0.045, 0, w / 2 - 0.02, 0.045); t.cil('metal', P.metal, 0, 0.24, 0, w / 2 - 0.05, 0.012); break; }
    case 'mesa-centro': { patas(h - 0.03, 0.02, 0.08, 0.08); t.c('madera', P.madera, 0, h - 0.035, 0, w, 0.035, d, 0.016); t.c('madera', P.madera, 0, 0.13, 0, w - 0.18, 0.016, d - 0.16, 0.004); t.c('mate', P.acento, -w * 0.18, h, 0, 0.24, 0.028, 0.17, 0, [0, 0.25, 0]); t.c('mate', P.textil, -w * 0.18, h + 0.028, 0, 0.2, 0.022, 0.15, 0, [0, 0.05, 0]); t.cil('ceramica', '#fff', w * 0.22, h, 0.04, 0.045, 0.11, 0.055); t.mata(w * 0.22, h + 0.17, 0.04, 0.085, '#7d9569'); break; }
    case 'tv': { const s = Math.min(w * 0.42, 0.62); t.c('madera', P.madera, 0, 0.14, 0, w, h - 0.14, d, 0.01); patas(0.14, 0.018); const xs = frentes(Math.max(2, Math.round(w / 0.5)), 0.17, h - 0.2, 'lacado', P.lacado, w - 0.05); xs.forEach((x) => tirador(x, h - 0.09, 0.09)); t.c('negro', '#111', 0, h + 0.09, d / 2 - 0.06, s / 0.5625, s, 0.03, 0.006); t.c('metal', P.metal, 0, h, d / 2 - 0.1, 0.3, 0.012, 0.18, 0.004); t.c('metal', P.metal, 0, h, d / 2 - 0.05, 0.06, 0.14, 0.02); if (w > 1.3) { t.cil('ceramica', '#fff', -w / 2 + 0.14, h, -0.03, 0.05, 0.12, 0.06); t.mata(-w / 2 + 0.14, h + 0.2, -0.03, 0.1, '#6d8a62'); } break; }
    case 'alfombra': { t.c('pelo', P.textil, 0, 0.002, 0, w, h, d, 0.006); for (const s of [-1, 1]) for (const k of [0.86, 0.78]) t.c('pelo', P.acento, 0, h + 0.0025, s * (d / 2) * k, w * 0.94, 0.002, 0.018); break; }
    case 'planta': { const r = Math.min(w, d) / 2; t.cil('ceramica', '#fff', 0, 0, 0, r * 0.6, h * 0.24, r * 0.78); t.cil('mate', '#4a3a2c', 0, h * 0.225, 0, r * 0.7, 0.012);
      for (let i = 0; i < 20; i++) { const a = i * 2.4, q = i / 20, al = h * (0.4 + 0.55 * q), inc = (1 - q) * 0.75 + 0.12, x = Math.sin(a), z = Math.cos(a), base = h * 0.23, Lh = Math.min(0.5, al * 0.5), rad = Math.min(r * 1.15, r * (0.25 + inc)); t.cil('hoja', '#5d7a4c', (x * rad) / 2, base, (z * rad) / 2, 0.005, al - base, 0.004, [Math.atan2(z * rad, al - base), 0, -Math.atan2(x * rad, al - base)]);
        const g = new THREE.SphereGeometry(1, 10, 8).scale(Lh * 0.24, Lh * 0.5, 0.004); t.pon('hoja', i % 3 ? '#5f8757' : '#78a068', g, x * rad, al, z * rad, [z * inc * 1.2, 0, -x * inc * 1.2]); } break; }
    case 'lampara-pie': { t.cil('metal', P.metal, 0, 0, 0, 0.14, 0.02); t.cil('metal', P.metal, 0, 0.02, 0, 0.011, h - 0.25); t.cil('pantalla', P.textil, 0, h - 0.28, 0, Math.min(w, d) / 2, 0.28, Math.min(w, d) / 2 - 0.05, undefined, true); break; }
    case 'cuadro': { t.c('madera', P.madera, 0, z0, 0, w, h, 0.025, 0.003); t.c('mate', '#fbfaf6', 0, z0 + 0.02, -0.012, w - 0.04, h - 0.04, 0.006); const g = -0.0165; t.c('mate', P.acento, -w * 0.1, z0 + h * 0.2, g, w * 0.36, h * 0.34, 0.002); t.pon('mate', P.madera, new THREE.CylinderGeometry(h * 0.16, h * 0.16, 0.002, 32), w * 0.12, z0 + h * 0.6, g - 0.001, [Math.PI / 2, 0, 0]); t.c('mate', P.tela, 0, z0 + h * 0.16, g - 0.001, w * 0.62, h * 0.05, 0.002); break; }
    case 'espejo': { t.c('madera', P.madera, 0, z0, 0, w, h, 0.03, 0.004); t.c('espejo', '#fff', 0, z0 + 0.02, -0.014, w - 0.04, h - 0.04, 0.006); break; }
    case 'cortina': { t.cil('metal', P.metal, 0, z0 + h - w / 2, 0, 0.012, w, 0.012, [0, 0, Math.PI / 2]); const a = w * 0.27, n = 7; for (const s of [-1, 1]) for (let i = 0; i < n; i++) t.cil('tela', P.textil, s * (w / 2 - (a * (i + 0.5)) / n), z0, i % 2 ? 0.014 : -0.014, a / n / 1.5, h - 0.02); break; }
    case 'mueble-bajo': case 'fregadero': case 'lavavajillas': case 'cocina': {
      t.c('lacado', P.frentes, 0, 0.1, 0.005, w, h - 0.135, d - 0.01); encimera();
      if (m.tipo === 'cocina') { t.c('negro', '#111', 0, h, -0.01, w - 0.04, 0.008, d - 0.1, 0.003); for (const [x, z, r] of [[-0.14, -0.12, 0.085], [0.14, -0.12, 0.07], [-0.14, 0.13, 0.07], [0.14, 0.13, 0.09]]) t.cil('mate', '#4a4f52', x, h + 0.008, z, r, 0.0008); t.c('negro', '#111', 0, 0.2, F - 0.009, w - 0.02, 0.5, 0.02, 0.004); t.c('inox', '#fff', 0, 0.72, F - 0.009, w - 0.02, 0.1, 0.018, 0.003); t.c('inox', '#fff', 0, 0.64, F - 0.035, w - 0.12, 0.016, 0.016, 0.005); }
      else { const n = m.tipo === 'lavavajillas' ? 1 : Math.max(1, Math.round(w / 0.5)); frentes(n, 0.11, h - 0.15, 'lacado', P.frentes).forEach((x) => tirador(x, h - 0.11, Math.min(0.2, w / n - 0.1))); }
      if (m.tipo === 'fregadero') { t.c('inox', '#fff', 0, h - 0.001, -0.02, w * 0.72, 0.006, 0.42, 0.003); t.c('metal', '#7d8486', 0, h + 0.004, -0.02, w * 0.66, 0.002, 0.36); t.cil('inox', '#fff', 0, h, d / 2 - 0.08, 0.016, 0.3); t.c('inox', '#fff', 0, h + 0.285, d / 2 - 0.17, 0.024, 0.02, 0.2, 0.008); }
      if (m.tipo === 'mueble-bajo') { t.cil('ceramica', '#fff', w * 0.12, h, d / 2 - 0.16, 0.05, 0.14); t.c('madera', P.madera, -w * 0.12, h, d / 2 - 0.05, 0.22, 0.32, 0.02, 0.01, [0.12, 0, 0]); }
      break;
    }
    case 'mueble-alto': { t.c('lacado', P.frentes, 0, z0, 0.005, w, h, d - 0.01); const n = Math.max(1, Math.round(w / 0.5)); frentes(n, z0, h, 'lacado', P.frentes).forEach((x) => tirador(x, z0 + 0.05, Math.min(0.2, w / n - 0.1))); t.c('pantalla', '#fff5e4', 0, z0 - 0.008, 0, w - 0.06, 0.008, 0.03); break; }
    case 'frigorifico': { const n = estilo.id === 'nordico' ? 'lacado' : 'inox'; t.c('mate', '#d5d8d8', 0, 0.03, 0.02, w, h - 0.03, d - 0.04, 0.006); t.c(n, '#f4f5f4', 0, 0.05, F + 0.01, w - 0.004, h * 0.34, 0.05, 0.012); t.c(n, '#f4f5f4', 0, 0.056 + h * 0.34, F + 0.01, w - 0.004, h * 0.66 - 0.07, 0.05, 0.012); for (const [y, l] of [[h * 0.2, 0.26], [h * 0.42, 0.5]]) t.c('inox', '#fff', -w / 2 + 0.06, y, F - 0.035, 0.018, l, 0.018, 0.006); break; }
    case 'lavadora': { t.c('lacado', '#f8f8f6', 0, 0.01, 0, w, h - 0.01, d, 0.012); t.cil('inox', '#fff', 0, h * 0.46 - 0.01, F - 0.012, 0.19, 0.03, 0.19, [Math.PI / 2, 0, 0]); t.cil('negro', '#111', 0, h * 0.46 - 0.01, F - 0.02, 0.145, 0.03, 0.145, [Math.PI / 2, 0, 0]); t.c('mate', '#d9dcdc', w * 0.12, h - 0.12, F - 0.004, w * 0.6, 0.07, 0.008); break; }
    case 'termo': { const r = Math.min(w, d) / 2; t.cil('lacado', '#f8f8f6', 0, z0 + 0.04, 0, r, h - 0.08); t.bola('lacado', '#f8f8f6', 0, z0 + h - 0.04, 0, r, 0.05, r); t.bola('lacado', '#f8f8f6', 0, z0 + 0.04, 0, r, 0.05, r); break; }
    case 'inodoro': { t.bola('ceramica', '#fff', 0, h * 0.62, -d * 0.12, w * 0.48, h * 0.38, d * 0.36); t.c('ceramica', '#fff', 0, 0, d * 0.05, w * 0.6, h * 0.7, d * 0.55, 0.06); t.pon('ceramica', '#fff', new THREE.CylinderGeometry(1, 1, 0.04, 32).scale(w * 0.49, 1, d * 0.37), 0, h, -d * 0.12); t.c('ceramica', '#fff', 0, h * 0.8, d / 2 - 0.09, w, 0.5, 0.17, 0.03); t.cil('inox', '#fff', 0, h * 0.8 + 0.5, d / 2 - 0.09, 0.022, 0.008); break; }
    case 'bide': { t.bola('ceramica', '#fff', 0, h * 0.62, -0.02, w * 0.48, h * 0.38, d * 0.46); t.c('ceramica', '#fff', 0, 0, 0.05, w * 0.6, h * 0.6, d * 0.6, 0.06); t.cil('inox', '#fff', 0, h - 0.02, d / 2 - 0.1, 0.014, 0.1); break; }
    case 'lavabo': { t.c('madera', P.madera, 0, 0.32, 0.005, w, h - 0.45, d - 0.02, 0.006); frentes(1, 0.33, h - 0.47, 'madera', P.madera); tirador(0, h - 0.2, Math.min(0.2, w * 0.4)); t.c('ceramica', '#fff', 0, h - 0.13, 0, w, 0.13, d, 0.025); t.pon('mate', '#dfe5e4', new THREE.CylinderGeometry(1, 0.9, 0.004, 36).scale(w * 0.33, 1, d * 0.29), 0, h + 0.001, -0.04);
      t.cil('metal', P.metal, 0, h, d / 2 - 0.08, 0.014, 0.15); t.c('metal', P.metal, 0, h + 0.14, d / 2 - 0.14, 0.02, 0.016, 0.14, 0.006); t.pon('madera', P.madera, new THREE.CylinderGeometry(0.29, 0.29, 0.02, 48), 0, 1.5, d / 2 - 0.02, [Math.PI / 2, 0, 0]); t.pon('espejo', '#fff', new THREE.CylinderGeometry(0.275, 0.275, 0.02, 48), 0, 1.5, d / 2 - 0.026, [Math.PI / 2, 0, 0]); break; }
    case 'ducha': {
      // A ras de suelo, con mampara fija en el lado largo que da a la habitación.
      t.c('piedra', '#e9e7e1', 0, 0.004, 0, w, Math.min(h, 0.03), d, 0.004); t.c('inox', '#fff', w * 0.25, Math.min(h, 0.03) + 0.004, 0, 0.12, 0.003, 0.12); t.c('vidrio', '#fff', -w * 0.12, 0.03, F + 0.012, w * 0.74, 1.95, 0.01); t.c('metal', P.metal, -w * 0.12, 1.98, F + 0.012, w * 0.74, 0.02, 0.02); t.c('metal', P.metal, w * 0.25, 0.03, F + 0.012, 0.02, 1.95, 0.02);
      t.c('metal', P.metal, w * 0.25, 1, d / 2 - 0.03, 0.022, 1.15, 0.022, 0.005); t.c('metal', P.metal, w * 0.25, 2.14, d / 2 - 0.2, 0.02, 0.016, 0.36, 0.005); t.cil('metal', P.metal, w * 0.25, 2.11, d / 2 - 0.36, 0.12, 0.012); t.c('metal', P.metal, w * 0.25, 1.05, d / 2 - 0.05, 0.24, 0.04, 0.05, 0.012); break;
    }
    case 'banera': { t.c('ceramica', '#fff', 0, 0, 0, w, h, d, 0.05); t.pon('mate', '#e3e9e8', new THREE.CylinderGeometry(1, 1, 0.004, 40).scale(w * 0.38, 1, d * 0.43), 0, h + 0.001, 0); t.c('metal', P.metal, 0, h, d / 2 - 0.05, 0.03, 0.16, 0.03, 0.008); t.c('metal', P.metal, 0, h + 0.14, d / 2 - 0.13, 0.024, 0.02, 0.18, 0.008); break; }
    case 'bajante': t.cil('mate', '#c9cdcc', 0, 0, 0, w / 2, h); break;
    default: t.c('mate', colorDe(m, estilo), 0, z0, 0, w, h, d, 0.01);
  }
  return t;
}
