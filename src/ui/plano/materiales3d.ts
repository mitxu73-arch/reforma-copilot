/** Materiales y texturas del 3D, generados en el dispositivo: no se descarga nada. */
import * as THREE from 'three';
import type { Suelo } from '../../dominio/tipos';

export type Clase = 'madera' | 'lacado' | 'tela' | 'pelo' | 'metal' | 'inox' | 'piedra' | 'ceramica' | 'vidrio' | 'espejo' | 'pantalla' | 'negro' | 'hoja' | 'mate' | 'yeso' | 'azulejo' | 'piel' | 'terciopelo' | 'agua';

const azarDe = (k: number) => () => (k = (k * 16807) % 2147483647) / 2147483647;
function lienzo(N: number, pinta: (x: CanvasRenderingContext2D, azar: () => number) => void, metros: number, color = true) {
  const c = document.createElement('canvas'); c.width = c.height = N; pinta(c.getContext('2d')!, azarDe(7));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / metros, 1 / metros); if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const una = <T,>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); };

// Dibujos en gris casi blanco: el color lo pone el material.
/** Ruido suave que se repite sin costura cada `px` por `py` celdas. */
const TABLA = una(() => { const a = azarDe(77); return Float32Array.from({ length: 4096 }, a); });
function ruido(x: number, y: number, px: number, py: number, s = 0) {
  const t = TABLA(), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (m: number, n: number) => t[((((m % px) + px) % px) * 57 + (((n % py) + py) % py) * 131 + s * 911) & 4095];
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
/** Tono de la madera en un punto, de 0 (oscuro) a 1: aguas anchas, anillos y poro. `x` va con la veta. */
function fibra(x: number, y: number, P: number, s: number) {
  const o = ruido(x * 3 * P, y * 6 * P, 3 * P, 6 * P, s), r = (y * 9 * P + o * 2.6) % 1, anillo = r < 0.8 ? r / 0.8 : (1 - r) / 0.2, poro = ruido(x * 26 * P, y * 260 * P, 26 * P, 260 * P, s + 3), fina = ruido(x * 9 * P, y * 110 * P, 9 * P, 110 * P, s + 5);
  return 0.5 + (o - 0.5) * 0.42 + (0.5 - anillo) * 0.24 + (fina - 0.5) * 0.3 - (poro > 0.74 ? (poro - 0.74) * 1.5 : 0);
}
const pixeles = (x: CanvasRenderingContext2D, N: number, f: (u: number, v: number, i: number, j: number) => [number, number, number]) => { const g = x.createImageData(N, N), d = g.data; for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) { const c = f(i / N, j / N, i, j); d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; } x.putImageData(g, 0, 0); };
const veta = una(() => lienzo(1024, (x) => pixeles(x, 1024, (u, v) => { const q = fibra(u, v, 1, 1), k = 158 + q * 92; return [k, k * 0.985, k * 0.965]; }), 0.9));
/** Tejido de lino: hilos de grosor desigual. El relieve añade arrugas anchas. */
const hilos = (i: number, j: number) => { const a = i % 6, b = j % 6, sobre = (Math.floor(i / 6) + Math.floor(j / 6)) % 2, h = sobre ? 1 - Math.abs(b - 2.5) / 3.2 : 1 - Math.abs(a - 2.5) / 3.2; return h; };
const trama = una(() => lienzo(768, (x) => pixeles(x, 768, (u, v, i, j) => { const g = 196 + hilos(i, j) * 40 + (ruido(u * 128, v * 9, 128, 9, 2) - 0.5) * 26 + (ruido(u * 9, v * 128, 9, 128, 4) - 0.5) * 26; return [g, g, g]; }), 0.36));
const arrugas = una(() => lienzo(768, (x) => pixeles(x, 768, (u, v, i, j) => { const o = ruido(u * 4, v * 4, 4, 4, 6), g = 60 + hilos(i, j) * 30 + ruido(u * 6 + o * 2, v * 3, 6, 3, 8) * 90 + ruido(u * 12, v * 12, 12, 12, 9) * 34; return [g, g, g]; }), 0.36, false));
/** Alfombra y mantas de punto grueso: cordones trenzados. */
const trenza = (i: number, j: number) => { const f = Math.floor(j / 16), y = (j % 16) / 16, x = ((i + (f % 2 ? 9 : 0) + (y < 0.5 ? y : 1 - y) * 16) % 18) / 18; return Math.sin(y * Math.PI) ** 0.6 * (0.45 + 0.55 * Math.sin(x * Math.PI) ** 0.5); };
const pelo = una(() => lienzo(576, (x) => pixeles(x, 576, (u, v, i, j) => { const g = 118 + trenza(i, j) * 112 + (ruido(u * 150, v * 150, 150, 150, 3) - 0.5) * 44 + (ruido(u * 6, v * 36, 6, 36, 7) - 0.5) * 30; return [g, g, g]; }), 0.42));
/** Pintura lisa: el leve grano del rodillo. */
const rodillo = una(() => lienzo(256, (x) => pixeles(x, 256, (u, v) => { const g = 110 + ruido(u * 70, v * 70, 70, 70, 1) * 70 + ruido(u * 120, v * 120, 120, 120, 2) * 60; return [g, g, g]; }), 0.32, false));
const azulejo = una(() => lienzo(512, (x, a) => {
  x.fillStyle = '#cfd1cf'; x.fillRect(0, 0, 512, 512);
  // Pieza de 30 x 10 cm a junta corrida.
  for (let j = 0; j < 6; j++) for (let i = -1; i < 3; i++) { const v = 246 + a() * 9; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i * 256 + (j % 2 ? 128 : 0) + 2, j * 85.33 + 2, 252, 81.3); }
}, 0.6));
const piedra = una(() => lienzo(256, (x, a) => { x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = a() * 255; x.fillStyle = `rgba(${v},${v},${v},.13)`; x.fillRect(a() * 256, a() * 256, 1 + a() * 2, 1 + a() * 2); } }, 0.5));

/** Compartido por todos los materiales: de dónde se tomaron los reflejos y cuánta luz ambiente dan. */
export const ajustes = { cajaMin: { value: new THREE.Vector3() }, cajaMax: { value: new THREE.Vector3() }, sonda: { value: new THREE.Vector3() }, difuso: { value: 1 }, conCaja: { value: 0 }, /** Claridad de lo que se ve por la ventana. */ fuera: { value: 1 } };
/** Reflejos a la distancia de las paredes de la habitación, y no en el infinito. */
export function conReflejos<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { rMin: ajustes.cajaMin, rMax: ajustes.cajaMax, rSonda: ajustes.sonda, rDif: ajustes.difuso, rCaja: ajustes.conCaja });
    s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', `uniform vec3 rMin, rMax, rSonda; uniform float rDif, rCaja;
${THREE.ShaderChunk.envmap_physical_pars_fragment.replace('return PI * envMapColor.rgb * envMapIntensity;', 'return rDif * PI * envMapColor.rgb * envMapIntensity;').replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec', `if (rCaja > .5) { vec3 rp = cameraPosition + transformDirectionByInverseViewMatrix( -normalize(vViewPosition), viewMatrix ) * length(vViewPosition);
      if (all(greaterThan(rp, rMin - .1)) && all(lessThan(rp, rMax + .1))) { vec3 rq = (mix(rMin, rMax, step(0., reflectVec)) - rp) / (reflectVec + step(abs(reflectVec), vec3(1e-4)) * 1e-4); float rk = max(.05, min(min(rq.x, rq.y), rq.z)); reflectVec = normalize(rp + reflectVec * rk - rSonda); } }
      vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec`)}`);
  }; m.customProgramCacheKey = () => 'reflejos'; return m;
}

const guardados = new Map<string, THREE.MeshStandardMaterial>();
/** Un solo material por clase y color, compartido por toda la vivienda. */
export function material(clase: Clase, color: string): THREE.MeshStandardMaterial {
  const k = clase + color, ya = guardados.get(k); if (ya) return ya;
  const M = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color, ...o });
  const m = {
    madera: () => M({ map: veta(), bumpMap: veta(), bumpScale: 0.35, roughness: 0.48 }), lacado: () => M({ roughness: 0.42 }), mate: () => M({ roughness: 0.85 }), tela: () => new THREE.MeshPhysicalMaterial({ color, map: trama(), bumpMap: arrugas(), bumpScale: 1.6, roughness: 0.95, envMapIntensity: 0.7, sheen: 0.35, sheenRoughness: 0.7, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.5) }),
    pelo: () => M({ map: pelo(), bumpMap: pelo(), bumpScale: 4, roughness: 1, envMapIntensity: 0.6 }), metal: () => M({ roughness: 0.4, metalness: 0.75 }), inox: () => M({ color: '#c3c8ca', roughness: 0.28, metalness: 0.9 }),
    piedra: () => M({ map: piedra(), roughness: 0.35 }), ceramica: () => M({ color: '#fbfbf9', roughness: 0.12 }), vidrio: () => M({ color: '#d8ecee', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }),
    espejo: () => M({ color: '#dfe8ea', roughness: 0.04, metalness: 1 }), pantalla: () => M({ emissive: '#ffd9a0', emissiveIntensity: 0.35, roughness: 0.9, side: THREE.DoubleSide }), negro: () => M({ color: '#16191b', roughness: 0.18 }),
    piel: () => M({ bumpMap: piedra(), bumpScale: 0.5, roughness: 0.42, envMapIntensity: 0.8 }), terciopelo: () => new THREE.MeshPhysicalMaterial({ color, map: trama(), roughness: 0.8, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.45), envMapIntensity: 0.6 }),
    agua: () => M({ roughness: 0.06, transparent: true, opacity: 0.82, envMapIntensity: 1.6 }),
    hoja: () => M({ roughness: 0.6, side: THREE.DoubleSide }), // La sombra se toma de las dos caras: si no, la luz se cuela por las esquinas.
    yeso: () => M({ bumpMap: rodillo(), bumpScale: 0.25, roughness: 0.9, envMapIntensity: 1, shadowSide: THREE.DoubleSide }), azulejo: () => M({ map: azulejo(), bumpMap: azulejo(), bumpScale: 1.2, roughness: 0.16, shadowSide: THREE.DoubleSide }),
  }[clase]();
  guardados.set(k, conReflejos(m)); return m;
}

/** Coordenadas de textura en metros, según hacia dónde mira cada cara. La veta sigue el lado más largo. */
export function proyectarUV(g: THREE.BufferGeometry, enPared = false) {
  g.computeBoundingBox(); const t = g.boundingBox!.getSize(new THREE.Vector3()), p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], s = [t.x, t.y, t.z], eje = a[1] >= a[0] && a[1] >= a[2] ? 1 : a[0] > a[2] ? 0 : 2;
    let [u, w] = enPared ? (eje === 0 ? [2, 1] : eje === 1 ? [0, 2] : [0, 1]) : [0, 1, 2].filter((k) => k !== eje); if (!enPared && s[w] > s[u]) [u, w] = [w, u];
    uv[i * 2] = v[u]; uv[i * 2 + 1] = v[w];
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

const suelos = new Map<Suelo, THREE.CanvasTexture>();
export function texturaSuelo(s: Suelo) {
  const ya = suelos.get(s); if (ya) return ya;
  const N = s === 'madera' || s === 'roble-oscuro' ? 1536 : 1024, t = lienzo(N, (x, azar) => {
    const losa = (n: number, base: string, junta: string) => { x.fillStyle = junta; x.fillRect(0, 0, N, N); const l = N / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = base; x.fillRect(i * l + 2, j * l + 2, l - 4, l - 4); x.fillStyle = `rgba(0,0,0,${azar() * 0.045})`; x.fillRect(i * l + 2, j * l + 2, l - 4, l - 4); } for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(90,85,75,${azar() * 0.05})`; x.beginPath(); x.arc(azar() * N, azar() * N, azar() * 5, 0, 7); x.fill(); } };
    if (s === 'madera' || s === 'roble-oscuro') {
      // Lamas de 20 cm con el corte a distinta altura en cada fila.
      const n = 12, h = N / n, claro = s === 'madera', A = claro ? [166, 126, 84] : [70, 43, 27], B = claro ? [222, 187, 142] : [128, 85, 56], lamas = Array.from({ length: n }, () => ({ corte: azar(), t: [azar(), azar()], s: [Math.floor(azar() * 900), Math.floor(azar() * 900)] }));
      pixeles(x, N, (u, v, _i, j) => {
        const f = Math.min(n - 1, Math.floor(j / h)), l = lamas[f], q = (u - l.corte + 1) % 1, k = q < 0.5 ? 0 : 1, y = j - f * h, borde = Math.min(y, h - y, (q % 0.5) * N, (0.5 - (q % 0.5)) * N), g = Math.min(1, Math.max(0, fibra(u, v, 2, l.s[k]) + (l.t[k] - 0.5) * 0.3)), z = borde < 1.2 ? 0.42 : borde < 2.6 ? 0.8 : 1;
        return [(A[0] + (B[0] - A[0]) * g) * z, (A[1] + (B[1] - A[1]) * g) * z, (A[2] + (B[2] - A[2]) * g) * z];
      });
    } else if (s === 'gres-claro') losa(3, '#e6e3dc', '#bdb9af'); else if (s === 'gres-gris') losa(4, '#b1b0aa', '#8b8a85');
    else if (s === 'cemento') {
      // Aguas muy suaves y grano fino, como un microcemento pulido.
      x.fillStyle = '#c3c1bb'; x.fillRect(0, 0, N, N);
      for (let i = 0; i < 70; i++) { const r = 160 + azar() * 260, cx = azar() * N, cy = azar() * N, tono = i % 2 ? '255,253,248' : '96,94,88', f = 0.02 + azar() * 0.03; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { const g = x.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, r); g.addColorStop(0, `rgba(${tono},${f})`); g.addColorStop(1, `rgba(${tono},0)`); x.fillStyle = g; x.fillRect(Math.max(0, cx + dx - r), Math.max(0, cy + dy - r), r * 2, r * 2); } }
      for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${azar() > 0.5 ? '255,255,255' : '70,68,62'},${azar() * 0.06})`; x.fillRect(azar() * N, azar() * N, 2, 2); }
    }
    else { losa(8, '#e9e4d6', '#c9c3b2'); const l = N / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const cx = (i + 0.5) * l, cy = (j + 0.5) * l; x.fillStyle = (i + j) % 2 ? '#3f6d86' : '#8fa9b4'; x.beginPath(); for (let k = 0; k < 16; k++) { const r = k % 2 ? l * 0.2 : l * 0.44, a = (k * Math.PI) / 8; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.fill(); x.fillStyle = '#e9e4d6'; x.beginPath(); x.arc(cx, cy, l * 0.1, 0, 7); x.fill(); } }
  }, s === 'madera' || s === 'roble-oscuro' ? 2.4 : s === 'cemento' ? 3 : 1.6);
  suelos.set(s, t); return t;
}
export const brilloPantallas = (x: number) => { for (const [k, m] of guardados) if (k.startsWith('pantalla')) m.emissiveIntensity = x; };
const pisos = new Map<Suelo, THREE.MeshStandardMaterial>();
export function materialSuelo(s: Suelo) { const ya = pisos.get(s); if (ya) return ya; const t = texturaSuelo(s), m = conReflejos(new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.7, roughness: RUGOSIDAD[s], side: THREE.DoubleSide })); pisos.set(s, m); return m; }
const RUGOSIDAD: Record<Suelo, number> = { madera: 0.46, 'roble-oscuro': 0.42, 'gres-claro': 0.16, 'gres-gris': 0.24, cemento: 0.38, hidraulico: 0.3 };
