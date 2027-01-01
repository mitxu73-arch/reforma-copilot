/** Piezas de la escena 3D: luz, paredes, suelos, muebles que se arrastran y cámaras. */
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { alturaDe, COLOR_RED } from '../../dominio/catalogo';
import { encajarMueble } from '../../dominio/diseno';
import { esquemaDe, type P3 } from '../../dominio/esquema';
import type { Estilo } from '../../dominio/estilos';
import { dist, estanciaEn, ladoPuerta, proyectar, trocearPared } from '../../dominio/geometria';
import { DATOS_CIRCUITO } from '../../dominio/normativa';
import type { Escena } from '../../dominio/simulacion';
import { CIRCUITOS, type Estancia, type Mueble, type Pared, type Proyecto, type Punto } from '../../dominio/tipos';
import type { Mirada } from '../../dominio/vistas';
import { cajaDe, focosDe, Iluminador } from './iluminacion';
import { ajustes, brilloPantallas, conReflejos, material, materialSuelo, proyectarUV } from './materiales3d';
import { construir } from './muebles3d';
import { EXPOSICION, halton, Revelado, type Luz } from './revelado';

/** Lo que comparten los componentes de la escena sin volver a pintar React. */
export interface Compartido { luz: Luz; /** Sube cuando cambia algo visible. */ version: number; /** Se está arrastrando un mueble. */ agarrado: boolean; ocupado: boolean; destino: Punto | null; /** Hacia dónde girar la vista: el mueble recién puesto. */ mirar: Punto | null; /** Avisa de dónde está y hacia dónde mira quien pasea. */ alMover?: (q: Punto, giro: number) => void; gl?: THREE.WebGLRenderer; escena?: THREE.Scene; camara?: THREE.PerspectiveCamera; despertar?: () => void; /** Luz de interior realista. */ ilu?: Iluminador; interior?: boolean }
export const nuevoCompartido = (): Compartido => ({ luz: () => {}, version: 0, agarrado: false, ocupado: false, destino: null, mirar: null });
type Comp = { k: Compartido };

/** Dibuja al momento mientras algo se mueve y, al parar, va refinando la imagen. */
export function Revelador({ k, activo }: Comp & { activo: boolean }) {
  const { gl, scene, camera, invalidate } = useThree(), r = useRef<Revelado | null>(null), antes = useRef({ m: new THREE.Matrix4(), v: -1, w: 0, h: 0, f: 0 }), espera = useRef<ReturnType<typeof setTimeout>>(undefined), listo = useRef(false), lento = useRef({ t: 0, tope: 96 }), sirve = useMemo(() => Revelado.sirve(gl), [gl]);
  k.gl = gl; k.escena = scene; k.camara = camera as THREE.PerspectiveCamera;
  useEffect(() => { gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = EXPOSICION; const x = new Revelado(gl); r.current = x; return () => { clearTimeout(espera.current); x.fin(); r.current = null; }; }, [gl]);
  useFrame(() => {
    if (k.ocupado) return;
    const c = camera as THREE.PerspectiveCamera, a = antes.current, t = gl.getDrawingBufferSize(new THREE.Vector2()); c.updateMatrixWorld();
    const quieto = a.v === k.version && a.f === c.fov && a.w === t.x && a.h === t.y && a.m.equals(c.matrixWorld);
    if (!quieto || !listo.current || !activo || !sirve || !r.current) {
      if (!quieto) { a.m.copy(c.matrixWorld); a.v = k.version; a.f = c.fov; a.w = t.x; a.h = t.y; listo.current = false; if (r.current) r.current.n = 0; clearTimeout(espera.current); if (activo && sirve) espera.current = setTimeout(() => { listo.current = true; lento.current = { t: performance.now(), tope: 96 }; invalidate(); }, 450); }
      else if (r.current?.n) return;
      gl.render(scene, c); return;
    }
    const x = r.current, l = lento.current; if (x.n >= l.tope) return;
    if (x.n === 0) { if (k.ilu) k.ilu.suave = 0.6; prepararLuz(k); } x.foto = !!k.interior && !!k.ilu?.hecho; x.exposicion = x.foto ? k.ilu!.exposicion : EXPOSICION;
    x.tamano(t.x, t.y); x.pasada(scene, c, k.luz);
    // Se enseña cada cuatro pasadas: cada grupo lleva una de sol y tres de cielo. Las primeras se callan: tendrían sombras a trozos.
    if (x.n % 4 === 0) { if (x.foto ? x.n >= 16 && x.n % 8 === 0 : x.n >= 12) x.mostrar(); if (x.n === 8) x.esperar(); if (x.n === 8 && performance.now() - l.t > 1200) l.tope = 24; }
    if (x.n < l.tope) invalidate();
  }, 1);
  return null;
}

/** Calcula la luz de la habitación si hace falta. Si el dispositivo no puede, se queda la luz sencilla. */
export function prepararLuz(k: Compartido, desde?: THREE.Vector3) {
  if (!k.interior || !k.ilu || !k.camara) return; try { k.ilu.preparar(desde ?? new THREE.Vector3(k.camara.position.x, 1.45, k.camara.position.z)); k.luz(null); } catch (x) { console.error(x); k.ilu.olvidar(); k.interior = false; k.luz(null); }
}

/** Avisa de que la escena ha cambiado cada vez que se vuelve a pintar quien lo contiene. */
export function Cambio({ k }: Comp) { const { invalidate } = useThree(); useLayoutEffect(() => { k.version++; invalidate(); }); return null; }

const _c = new THREE.Color();
/** Lo que se ve por la ventana: cielo claro y una línea de árboles y tejados desenfocada. */
let vista: THREE.Texture | undefined;
function texturaFuera() {
  if (vista) return vista; const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 512); [[0, '#a9cdf0'], [0.36, '#d8e8f7'], [0.49, '#f7f9fa'], [0.56, '#dfe3dc'], [1, '#b9b7ac']].forEach(([a, b]) => g.addColorStop(a as number, b as string)); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  let a = 11; const z = () => (a = (a * 16807) % 2147483647) / 2147483647; x.filter = 'blur(5px)';
  for (let i = 0; i < 26; i++) { const w = 30 + z() * 60, h = 12 + z() * 34; x.fillStyle = ['#d9cfc0', '#cbbfae', '#e4ddd1', '#bfae9c'][i % 4]; x.fillRect(z() * 1024, 262 - h, w, h + 30); }
  for (let i = 0; i < 90; i++) { const r = 8 + z() * 20; x.fillStyle = ['#8ea57c', '#a3b58e', '#7c946c'][i % 3]; x.beginPath(); x.arc(z() * 1024, 270 + z() * 14, r, 0, 7); x.fill(); }
  vista = new THREE.CanvasTexture(c); vista.colorSpace = THREE.SRGBColorSpace; return vista;
}
export function Luces({ k, p, e, hora, lamparas, centro, radio, techos, paredes, muebles, sala, clave }: Comp & { muebles: React.RefObject<THREE.Group | null>; p: Proyecto; e: Escena; hora: number; lamparas: boolean; centro: Punto; radio: number; techos: React.RefObject<THREE.Group | null>; paredes: React.RefObject<THREE.Group | null>; /** La habitación en la que se está; sin ella, la maqueta. */ sala?: Estancia; /** Cambia cuando cambia algo que influye en la luz. */ clave: string }) {
  const dentro = !!sala, sol = Math.max(0, Math.sin(((hora - 7) / 14) * Math.PI)), az = ((hora - 14) / 7) * 1.4, dir = useRef<THREE.DirectionalLight>(null), hemi = useRef<THREE.HemisphereLight>(null), foco = useRef<THREE.SpotLight>(null), pts = useRef<THREE.Group>(null), fondo = useRef<THREE.Mesh>(null), taller = useRef<THREE.Texture>(null), { scene, gl } = useThree(), R = radio + 2;
  const matFondo = useMemo(() => new THREE.MeshBasicMaterial({ map: texturaFuera(), side: THREE.BackSide, depthWrite: false, fog: false }), []), matLuz = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#ffe6c0' }), []);
  useEffect(() => () => { matFondo.dispose(); matLuz.dispose(); }, [matFondo, matLuz]);
  useEffect(() => { const g = new THREE.PMREMGenerator(gl), s = new RoomEnvironment(), t = g.fromScene(s, 0.04); taller.current = t.texture; if (!k.ilu?.hecho) scene.environment = t.texture; g.dispose(); s.dispose(); return () => { scene.environment = null; t.dispose(); }; }, [gl, scene]);
  useEffect(() => { const x = k.ilu = new Iluminador(gl, scene, { sol: dir.current!, foco: foco.current!, cielo: hemi.current!, puntos: pts.current, techos: techos.current, paredes: paredes.current, muebles: muebles.current, fondo: fondo.current }, centro, radio); k.version++; return () => { x.soltar(); if (k.ilu === x) k.ilu = undefined; }; }, [gl, scene, centro, radio]);
  useLayoutEffect(() => {
    const l = dir.current!, h = hemi.current!; scene.add(l.target, foco.current!.target); l.target.position.set(centro.x, 0.5, centro.y);
    const alSol = new THREE.Vector3(-Math.sin(az) * 1.1, 0.25 + sol * 1.15, 0.75).normalize(), v = new THREE.Vector3(), cs = _c.set(sol < 0.45 ? '#ffc186' : '#fff1dc').clone(), cc = new THREE.Color(dentro ? '#fffaf1' : '#f6f9ff'), luz = 0.16 + sol * 0.84, H = luz * (dentro ? 2.3 : 1.45), S = sol * (dentro ? 3.2 : 2.1), E = 0.05 + sol * 0.2, D = luz * 2.4, h2 = luz * 0.36;
    const techo = (si: boolean) => { techos.current?.children.forEach((x) => { x.castShadow = si; }); }, encendidas = lamparas || sol < 0.35;
    const x = k.ilu; if (x) { x.focos = dentro ? focosDe(p, e, Math.min(1, sol * 1.6), encendidas) : []; x.sol = { dir: alSol, color: cs, fuerza: sol * 9 }; x.sala = sala?.id ?? ''; x.dia = Math.min(1, sol * 1.6); x.clave = clave; }
    if (x) x.alMedir = () => { TECHO.emissiveIntensity = 0; matLuz.emissiveIntensity = 0; brilloPantallas(0.25); };
    if (sala) cajaDe(sala, p.vivienda.alturaTecho);
    k.interior = dentro;
    k.luz = (i) => {
      const y = k.ilu, listo = dentro && !!y?.hecho; ajustes.conCaja.value = listo ? 1 : 0; if (fondo.current) fondo.current.visible = listo; foco.current!.intensity = 0; if (pts.current) pts.current.visible = true;
      // Lámparas y pantallas encendidas tienen que verse claras con cualquier exposición.
      const g = listo ? 1 / y.exposicion : 1, on = encendidas || (dentro && !x?.focos.some((o) => o.sala === sala!.id && Math.abs(o.n.y) < 0.9)); matLuz.emissiveIntensity = (on && dentro ? 2.6 : lamparas ? 1.5 : 0.1) * g; TECHO.emissiveIntensity = listo ? 0 : 0.55; brilloPantallas(listo ? 0.85 * g : 0.35);
      if (listo) {
        gl.toneMappingExposure = y.exposicion; scene.environmentIntensity = 1; ajustes.difuso.value = i === null ? 1 : y.suave; if (i !== null) { y.luz(i); return; }
        y.fin(); y.directa(); if (pts.current) pts.current.visible = false; h.intensity = 0; l.color.copy(cs).multiply(y.blanco); l.intensity = sol * 9; l.shadow.radius = 1.5; v.copy(alSol); l.position.set(centro.x + v.x * (R + 8), 0.5 + v.y * (R + 8), centro.y + v.z * (R + 8)); return;
      }
      // El foco sigue contando para las sombras del suelo aunque esté apagado: se aparta bajo tierra, mirando hacia abajo.
      const fo = foco.current!; fo.position.set(centro.x, -50, centro.y); fo.target.position.set(centro.x, -60, centro.y); fo.target.updateMatrixWorld();
      if (taller.current) scene.environment = taller.current; gl.toneMappingExposure = EXPOSICION; ajustes.difuso.value = 1;
      scene.environmentIntensity = i === null ? E : E * 0.5; if (i === null) { v.copy(alSol); l.intensity = S; l.color.copy(cs); h.intensity = H; techo(true); }
      else if (i % 4 === 0 && sol > 0.03) { const n = i / 4 + 1, a = halton(n, 2) * 6.283, r = 0.022 * Math.sqrt(halton(n, 3)); v.set(alSol.x + Math.cos(a) * r, alSol.y + Math.sin(a) * r, alSol.z + Math.sin(a) * r).normalize(); l.intensity = S * 4; l.color.copy(cs); h.intensity = h2; techo(true); }
      // Luz de cielo desde una dirección distinta en cada pasada: de ahí salen las sombras de contacto.
      else { const n = sol > 0.03 ? i - Math.floor(i / 4) : i + 1, a = halton(n, 2) * 6.283, y = Math.sqrt(1 - 0.94 * halton(n, 3)), r = Math.sqrt(1 - y * y); v.set(Math.cos(a) * r, y, Math.sin(a) * r); l.intensity = D * (sol > 0.03 ? 4 / 3 : 1); l.color.copy(cc); h.intensity = h2; techo(false); }
      l.position.set(centro.x + v.x * (R + 8), 0.5 + v.y * (R + 8), centro.y + v.z * (R + 8));
    };
    k.luz(null); return () => { scene.remove(l.target); };
  });
  const puntos = p.electricos.filter((q) => q.tipo === 'luz').slice(0, 10), noche = 1 - sol;
  return <>
    <hemisphereLight ref={hemi} args={['#f6f9ff', '#d9cdbb', 1]} />
    <directionalLight ref={dir} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.014}><orthographicCamera key={R} attach="shadow-camera" args={[-R, R, R, -R, 0.5, R * 2 + 18]} /></directionalLight>
    <spotLight ref={foco} castShadow intensity={0} angle={1.38} penumbra={1} decay={2} shadow-mapSize={[1024, 1024]} shadow-bias={-0.002} shadow-normalBias={0.02} shadow-camera-near={0.06} shadow-camera-far={25} />
    <mesh ref={fondo} visible={false} position={[centro.x, 1.5, centro.y]} material={matFondo} renderOrder={-10} raycast={() => null} onBeforeRender={() => { matFondo.color.setScalar(ajustes.fuera.value); }}><sphereGeometry args={[45, 32, 16]} /></mesh>
    {puntos.map((q) => <mesh key={q.id} position={[q.x, Math.min(q.altura, p.vivienda.alturaTecho) - 0.012, q.y]} material={matLuz}><cylinderGeometry args={[0.13, 0.13, 0.025, 40]} /></mesh>)}
    <group ref={pts}>{lamparas && puntos.map((q) => <pointLight key={q.id} position={[q.x, q.altura - 0.2, q.y]} color="#ffd9a4" intensity={1.6 + noche * 4} distance={6} decay={1.5} />)}</group>
  </>;
}

const Muro = memo(function Muro({ x, y, l, h, g, mats, ghost }: { x: number; y: number; l: number; h: number; g: number; mats: THREE.Material[]; ghost: boolean }) {
  const geo = useMemo(() => { const q = new THREE.BoxGeometry(l, h, g).translate(x, y + h / 2, 0); return proyectarUV(q, true); }, [x, y, l, h, g]); useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={mats} castShadow={!ghost} receiveShadow />;
}, (a, b) => a.x === b.x && a.y === b.y && a.l === b.l && a.h === b.h && a.g === b.g && a.ghost === b.ghost && a.mats.every((m, i) => m === b.mats[i]));
const fantasmas = new Map<string, THREE.Material>(), fantasma = (c: string) => { const ya = fantasmas.get(c); if (ya) return ya; const m = new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.22, depthWrite: false }); fantasmas.set(c, m); return m; };
const Caja = ({ p, t, m, s = true }: { p: [number, number, number]; t: [number, number, number]; m: THREE.Material; s?: boolean }) => <mesh position={p} material={m} castShadow={s} receiveShadow><boxGeometry args={t} /></mesh>;

/** No se ve, solo da sombra: prolonga las paredes por encima del techo para que no quede una raya de luz en el borde. */
const SOMBRA = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide });
/** `corte` deja las paredes a media altura para ver la casa desde fuera, como en una maqueta. */
export function Paredes({ grupo, p, e, translucida, corte, estilo }: { grupo: React.RefObject<THREE.Group | null>; p: Proyecto; e: Escena; translucida: boolean; corte: number; estilo: Estilo }) {
  const blanco = material('lacado', '#f7f6f2'), metal = material('metal', estilo.paleta.metal), vidrio = material('vidrio', '#fff');
  return <group ref={grupo}>{e.paredes.map((w0) => {
    const w = { ...w0, altura: Math.min(w0.altura, corte) }, L = dist(w.a, w.b), G = w.grosor; if (L < 0.02) return null;
    const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, ang = Math.atan2(u.y, u.x);
    // Se corta donde llegan otras paredes: cada lado puede dar a varias habitaciones.
    const cortes = e.paredes.flatMap((o) => (o === w0 ? [] : [o.a, o.b])).flatMap((q) => { const r = proyectar(q, w.a, w.b); return r.d < 0.08 ? [r.t * L] : []; });
    return <group key={w.id} position={[w.a.x, 0, w.a.y]} rotation={[0, -ang, 0]}>
      {!translucida && corte > w0.altura && <mesh position={[L / 2, w.altura + 0.3, 0]} material={SOMBRA} castShadow raycast={() => null}><boxGeometry args={[L + G, 0.64, G]} /></mesh>}
      {/* Cierra la rendija entre la pared y el techo o el suelo de la habitación. */}
      {!translucida && corte > w0.altura && [[w.altura + 0.004, 1], [-0.004, 0]].map(([y, t]) => <mesh key={y} position={[L / 2, y, 0]} material={t ? TECHO : material('mate', '#6f665c')} castShadow={!!t} receiveShadow={!t} raycast={() => null}><boxGeometry args={[L + G + 0.2, 0.006, G + 0.24]} /></mesh>)}
      {!translucida && corte > w0.altura && <mesh position={[L / 2, w.altura + 0.12, 0]} material={SOMBRA} castShadow raycast={() => null}><boxGeometry args={[L + G + 0.2, 0.006, G + 0.24]} /></mesh>}
      {trocearPared(w, e.huecos, cortes).map((t, i) => {
        const i0 = t.i < 0.001 ? -G / 2 : t.i, f0 = t.f > L - 0.001 ? L + G / 2 : t.f, m = (t.i + t.f) / 2, l = f0 - i0;
        const lado = (s: number) => { const d = s * (G / 2 + 0.06); return estanciaEn({ x: w.a.x + u.x * m - u.y * d, y: w.a.y + u.y * m + u.x * d }, p.estancias); };
        const cara = (s: number) => { const r = lado(s), c = r ? (e.acabadosNuevos ? r.colorPared : r.colorParedAntes) : '#dedad2'; return translucida ? fantasma(c) : material(r?.tipo === 'bano' && e.acabadosNuevos ? 'azulejo' : 'yeso', c); };
        const canto = translucida ? fantasma('#dad6cd') : material('yeso', '#e9e6df'), tapa = translucida ? fantasma('#8d979a') : material('mate', '#7f898c'), a = cara(1), b = cara(-1);
        return <group key={i}><Muro x={(i0 + f0) / 2} y={t.z0} l={l} h={t.z1 - t.z0} g={G} ghost={translucida} mats={[canto, canto, tapa, canto, a, b]} />
          {t.z0 === 0 && !translucida && e.acabadosNuevos && [1, -1].map((s) => { const r = lado(s); return r && r.tipo !== 'bano' && <Caja key={s} s={false} p={[m, 0.035, s * (G / 2 + 0.006)]} t={[t.f - t.i, 0.07, 0.012]} m={blanco} />; })}</group>;
      })}
      {e.huecos.filter((h) => h.paredId === w.id).map((h) => {
        const x = h.pos * L, A = h.ancho, alto = Math.min(h.alto, corte - h.antepecho); if (alto < 0.05) return null; const entero = alto === h.alto;
        if (h.tipo === 'ventana') return <group key={h.id} position={[x, h.antepecho, 0]}>
          <mesh position={[0, alto / 2, 0]} material={vidrio}><boxGeometry args={[A, alto, 0.012]} /></mesh>
          {([[-A / 2 + 0.03, alto / 2, 0.06, alto], [A / 2 - 0.03, alto / 2, 0.06, alto], [0, alto / 2, 0.07, alto], [0, 0.03, A, 0.06], ...(entero ? [[0, alto - 0.03, A, 0.06]] : [])] as number[][]).map(([a, b, c, d], i) => <Caja key={i} p={[a, b, 0]} t={[c, d, 0.07]} m={blanco} />)}
          <Caja p={[0, -0.012, 0]} t={[A + 0.06, 0.024, G + 0.06]} m={blanco} /></group>;
        const hoja = e.acabadosNuevos ? blanco : material('madera', '#8a6a45'), s = ladoPuerta(w, h, p.estancias);
        return <group key={h.id} position={[x, 0, 0]}>
          {[-1, 1].map((k) => <Caja key={k} p={[k * (A / 2 + 0.01), alto / 2, 0]} t={[0.07, alto, G + 0.03]} m={hoja} />)}{entero && <Caja p={[0, alto + 0.01, 0]} t={[A + 0.09, 0.07, G + 0.03]} m={hoja} />}
          <group position={[-A / 2 + 0.03, 0, 0]} rotation={[0, 1.45 * s, 0]}><Caja p={[A / 2 - 0.03, alto / 2, 0]} t={[A - 0.06, alto - 0.01, 0.038]} m={hoja} />{alto > 1.05 && [-1, 1].map((k) => <Caja key={k} p={[A - 0.16, 1.02, k * 0.045]} t={[0.12, 0.018, 0.018]} m={metal} />)}</group></group>;
      })}
    </group>;
  })}</group>;
}

const TECHO = conReflejos(new THREE.MeshStandardMaterial({ color: '#fbfaf7', emissive: '#fbfaf7', emissiveIntensity: 0.55, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.95 }));
export function Suelos({ p, e, techos, conTecho, tocar }: { p: Proyecto; e: Escena; techos: React.RefObject<THREE.Group | null>; conTecho: boolean; tocar: (id: string, q: Punto) => void }) {
  const formas = useMemo(() => p.estancias.map((r) => new THREE.Shape(r.puntos.map((q) => new THREE.Vector2(q.x, q.y)))), [p.estancias]);
  return <>
    {p.estancias.map((r, i) => { const s = e.acabadosNuevos ? r.suelo : r.sueloAntes; return <mesh key={r.id} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} material={materialSuelo(s)} receiveShadow onClick={(ev) => { if (ev.delta < 6) { ev.stopPropagation(); tocar(r.id, { x: ev.point.x, y: ev.point.z }); } }}>
      {/* El eje y del plano pasa a ser z: se gira y se ve la cara trasera. */}
      <shapeGeometry args={[formas[i]]} /></mesh>; })}
    {!conTecho && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow raycast={() => null}><planeGeometry args={[200, 200]} /><shadowMaterial opacity={0.2} /></mesh>}
    {/* Tejado que no se ve: evita la raya de sol en lo alto de las paredes. */}
    <group ref={techos}>{conTecho && p.estancias.map((r, i) => r.tipo !== 'terraza' && <mesh key={`${r.id}t`} rotation={[Math.PI / 2, 0, 0]} position={[0, p.vivienda.alturaTecho + 0.12, 0]} material={SOMBRA} castShadow raycast={() => null}><shapeGeometry args={[formas[i]]} /></mesh>)}{conTecho && p.estancias.map((r, i) => r.tipo !== 'terraza' && <mesh key={r.id} rotation={[Math.PI / 2, 0, 0]} position={[0, p.vivienda.alturaTecho, 0]} material={TECHO} castShadow><shapeGeometry args={[formas[i]]} /></mesh>)}</group>
  </>;
}

const Pieza = memo(function Pieza({ m, estilo }: { m: Mueble; estilo: Estilo }) {
  const partes = useMemo(() => construir(m, estilo), [m.tipo, m.ancho, m.fondo, m.alto, m.color, m.modelo, m.z, JSON.stringify([m.partes, m.acabados]), estilo]); useEffect(() => () => partes.forEach((q) => q.geometria.dispose()), [partes]);
  return <>{partes.map((q, i) => <mesh key={i} geometry={q.geometria} material={q.material} castShadow={q.sombra} receiveShadow />)}</>;
});

/** Un toque elige el mueble; arrastrarlo lo mueve y se pega solo a la pared. */
export function Muebles({ grupo, k, p, lista, estilo, elegido, elegir, mover, corte, dentro }: Comp & { /** Se mira desde dentro de una habitación. */ dentro: boolean; grupo: React.RefObject<THREE.Group | null>; p: Proyecto; lista: Mueble[]; estilo: Estilo; elegido: string | null; elegir: (id: string) => void; mover: (id: string, a: Pick<Mueble, 'x' | 'y' | 'rot'>) => void; corte: number }) {
  const { camera, gl, invalidate } = useThree(), [vivo, setVivo] = useState<{ id: string; x: number; y: number; rot: number } | null>(null), soltar = useRef<() => void>(undefined);
  useEffect(() => () => soltar.current?.(), []);
  const coger = (m: Mueble) => (ev: ThreeEvent<PointerEvent>) => {
    if (m.id !== elegido || ev.nativeEvent.button > 0 || k.agarrado) return; ev.stopPropagation(); k.agarrado = true;
    const id = ev.pointerId, plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), -Math.min(ev.point.y, 1.2)), rayo = new THREE.Raycaster(), hit = new THREE.Vector3(), r = gl.domElement.getBoundingClientRect(), inicio = { x: ev.clientX, y: ev.clientY }; let sep: Punto | null = null, fin: Pick<Mueble, 'x' | 'y' | 'rot'> | null = null, actual = m;
    const donde = (x: number, y: number) => { rayo.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera); const h = rayo.ray.intersectPlane(plano, hit); return h && h.distanceTo(camera.position) < 60 ? { x: h.x, y: h.z } : null; };
    const o = donde(inicio.x, inicio.y); if (o) sep = { x: m.x - o.x, y: m.y - o.y };
    const mv = (e: PointerEvent) => { if (e.pointerId !== id || !sep || (!fin && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 5)) return; const q = donde(e.clientX, e.clientY); if (!q) return; fin = encajarMueble(p, actual, { x: q.x + sep.x, y: q.y + sep.y }, { sinCruzar: dentro }); actual = { ...actual, ...fin }; setVivo({ id: m.id, ...fin }); };
    const acabar = (e?: PointerEvent) => { if (e && e.pointerId !== id) return; removeEventListener('pointermove', mv); removeEventListener('pointerup', acabar); removeEventListener('pointercancel', acabar); soltar.current = undefined; k.agarrado = false; if (fin && e?.type !== 'pointercancel') mover(m.id, fin); setVivo(null); invalidate(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', acabar); addEventListener('pointercancel', acabar); soltar.current = () => acabar();
  };
  return <><Cambio k={k} /><group ref={grupo}>{lista.map((m0) => {
    const m = vivo?.id === m0.id ? { ...m0, ...vivo } : m0, z = alturaDe(m); if (z + 0.05 > corte || (m.tipo === 'cortina' && corte < 2)) return null;
    return <group key={m.id} userData={{ sala: estanciaEn(m, p.estancias)?.id }} position={[m.x, 0, m.y]} rotation={[0, (-m.rot * Math.PI) / 180, 0]} onPointerDown={coger(m0)} onClick={(ev) => { if (ev.delta < 6) { ev.stopPropagation(); elegir(m.id); } }}>
      <Pieza m={m0} estilo={estilo} />{m.id === elegido && <Marco m={m} z={z} />}</group>;
  })}</group></>;
}
function Marco({ m, z }: { m: Mueble; z: number }) {
  const g = useMemo(() => { const c = new THREE.BoxGeometry(m.ancho + 0.05, m.alto + 0.03, m.fondo + 0.05), e = new THREE.EdgesGeometry(c); c.dispose(); return e; }, [m.ancho, m.alto, m.fondo]); useEffect(() => () => g.dispose(), [g]);
  return <><lineSegments geometry={g} position={[0, z + m.alto / 2 + 0.01, 0]}><lineBasicMaterial color="#f2b705" toneMapped={false} depthTest={false} transparent /></lineSegments><mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}><planeGeometry args={[m.ancho + 0.16, m.fondo + 0.16]} /><meshBasicMaterial color="#f2b705" transparent opacity={0.45} depthWrite={false} /></mesh></>;
}

// ---------- Instalaciones ----------
function Tubo({ a, b, r, color }: { a: THREE.Vector3; b: THREE.Vector3; r: number; color: string }) {
  const L = a.distanceTo(b); if (L < 0.001) return null;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return <mesh position={a.clone().add(b).multiplyScalar(0.5)} quaternion={q}><cylinderGeometry args={[r, r, L + r, 10]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>;
}
/** Cable en trazos: se distingue de las tuberías, que son continuas, sin depender del color. */
function Cable({ tramos, color }: { tramos: [THREE.Vector3, THREE.Vector3][]; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null), TRAZO = 0.16, PASO = 0.26, huella = tramos.map(([a, b]) => [...a.toArray(), ...b.toArray()].map((n) => n.toFixed(3)).join()).join('|');
  const matrices = useMemo(() => tramos.flatMap(([a, b]) => {
    const L = a.distanceTo(b); if (L < 0.01) return [];
    const u = b.clone().sub(a).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u), n = Math.max(1, Math.round(L / PASO)), paso = L / n;
    return Array.from({ length: n }, (_, i) => new THREE.Matrix4().compose(a.clone().addScaledVector(u, (i + 0.5) * paso), q, new THREE.Vector3(1, Math.min(TRAZO, paso * 0.65), 1)));
  }), [huella]);
  const { invalidate } = useThree();
  useLayoutEffect(() => { const m = ref.current; if (!m) return; matrices.forEach((x, i) => m.setMatrixAt(i, x)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); invalidate(); }, [matrices, invalidate]);
  return <instancedMesh key={matrices.length} ref={ref} args={[undefined, undefined, matrices.length]}><cylinderGeometry args={[0.014, 0.014, 1, 8]} /><meshStandardMaterial color={color} roughness={0.5} /></instancedMesh>;
}
/** Cada tubo baja o sube hasta su aparato desde la altura a la que va tendido. */
export const Tuberias = ({ p }: { p: Proyecto }) => <>{p.tuberias.flatMap((t) => { const V = (q: Punto, y = t.altura) => new THREE.Vector3(q.x, y, q.y), r = Math.max(t.diametro / 2000, 0.012), c = COLOR_RED[t.red], alto = t.altura > 1.5, u = t.puntos[t.puntos.length - 1]; return [...t.puntos.slice(1).map((b, i) => <Tubo key={`${t.id}${i}`} a={V(t.puntos[i])} b={V(b)} r={r} color={c} />), ...(alto ? [t.puntos[0], u].map((q, i) => <Tubo key={`${t.id}v${i}`} a={V(q)} b={V(q, 0.55)} r={r} color={c} />) : [])]; })}</>;

export function Electricidad({ p, canales, corte }: { p: Proyecto; /** Enseña los cables y agranda los mecanismos. */ canales: boolean; corte: number }) {
  const blanco = material('lacado', '#fdfdfb'), red = useMemo(() => (canales ? esquemaDe(p, 'E') : null), [p, canales]);
  return <>
    {p.electricos.filter((e) => e.tipo !== 'luz' && (canales || e.altura < corte)).map((e) => {
      const w = p.paredes.map((x) => ({ x, r: proyectar(e, x.a, x.b) })).sort((a, b) => a.r.d - b.r.d)[0], g = w ? Math.atan2(e.x - w.r.punto.x, e.y - w.r.punto.y) : 0, d = w && w.r.d < 0.4 ? w.r.d - w.x.grosor / 2 - 0.006 : 0, t: [number, number, number] = e.tipo === 'cuadro' ? [0.36, 0.28, 0.06] : canales ? [0.11, 0.11, 0.03] : [0.082, 0.082, 0.012];
      return <group key={e.id} position={[e.x - Math.sin(g) * d, e.altura, e.y - Math.cos(g) * d]} rotation={[0, g, 0]}><mesh material={canales && e.circuito ? material('mate', DATOS_CIRCUITO[e.circuito].color) : blanco}><boxGeometry args={t} /></mesh>{!canales && e.tipo === 'enchufe' && <mesh position={[0, 0, 0.0065]} rotation={[Math.PI / 2, 0, 0]} material={material('mate', '#dcdcd8')}><cylinderGeometry args={[0.02, 0.02, 0.002, 20]} /></mesh>}</group>;
    })}
    {red?.piezas.filter((q) => q.clase === 'caja' && q.supuesta).map((q) => <mesh key={q.id} position={[q.pos.x, q.pos.z, q.pos.y]} material={blanco}><boxGeometry args={[0.13, 0.13, 0.13]} /></mesh>)}
    {red && CIRCUITOS.map((c) => {
      const V = (q: P3) => new THREE.Vector3(q.x, q.z, q.y), tramos = red.tramos.flatMap((t) => (t.conductos ?? []).filter((k) => k.circuito === c).flatMap((k) => k.puntos.slice(1).map((b, i): [THREE.Vector3, THREE.Vector3] => [V(k.puntos[i]), V(b)])));
      return tramos.length > 0 && <Cable key={c} tramos={tramos} color={DATOS_CIRCUITO[c].color} />;
    })}
  </>;
}

// ---------- Cámaras ----------
export type Mando = { av: number; lat: number };
/** Dentro de una habitación: arrastrar mira, dos dedos acercan y tocar el suelo lleva hasta allí. */
export function Paseo({ k, p, e, mirada, mando, teclado }: Comp & { p: Proyecto; e: Escena; mirada: Mirada; mando: React.RefObject<Mando>; teclado: boolean }) {
  const { camera, gl, size, invalidate } = useThree(), giro = useRef({ y: 0, x: 0 }), pos = useRef<Punto>(mirada.q), teclas = useRef(new Set<string>()), zoom = useRef(1), libre = useRef(teclado); libre.current = teclado;
  useLayoutEffect(() => { pos.current = { ...mirada.q }; giro.current = { y: mirada.giro, x: -0.2 }; zoom.current = 1; k.destino = null; invalidate(); }, [mirada, k, invalidate]);
  useEffect(() => {
    const el = gl.domElement, dedos = new Map<number, Punto>(); let sep = 0;
    const abertura = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }, z = (f: number) => { zoom.current = Math.max(0.35, Math.min(1.15, zoom.current * f)); invalidate(); };
    const ab = (ev: PointerEvent) => { if (k.agarrado) return; dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (dedos.size === 2) sep = abertura(); };
    const mv = (ev: PointerEvent) => { const a = dedos.get(ev.pointerId); if (!a || k.agarrado) return; const v = 0.0045 * zoom.current; if (dedos.size === 1) { giro.current.y += (ev.clientX - a.x) * v; giro.current.x = Math.max(-1.3, Math.min(1.3, giro.current.x + (ev.clientY - a.y) * v)); } a.x = ev.clientX; a.y = ev.clientY; if (dedos.size === 2) { const s = abertura(); if (sep > 0) z(sep / s); sep = s; } invalidate(); };
    const ar = (ev: PointerEvent) => { dedos.delete(ev.pointerId); }, rueda = (ev: WheelEvent) => { ev.preventDefault(); z(Math.exp(ev.deltaY / 900)); };
    const kd = (ev: KeyboardEvent) => { if (!libre.current || ev.ctrlKey || ev.metaKey || (ev.target as HTMLElement).closest('input,select,textarea,dialog')) return; const t = ev.key.toLowerCase(); if (/^(arrow|[wasd]$)/.test(t)) { ev.preventDefault(); teclas.current.add(t); invalidate(); } }, ku = (ev: KeyboardEvent) => teclas.current.delete(ev.key.toLowerCase()), bl = () => teclas.current.clear();
    el.addEventListener('pointerdown', ab); el.addEventListener('wheel', rueda, { passive: false }); addEventListener('pointermove', mv); addEventListener('pointerup', ar); addEventListener('pointercancel', ar); addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', bl);
    return () => { el.removeEventListener('pointerdown', ab); el.removeEventListener('wheel', rueda); removeEventListener('pointermove', mv); removeEventListener('pointerup', ar); removeEventListener('pointercancel', ar); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', bl); };
  }, [gl, k, invalidate]);
  const choca = (q: Punto) => e.paredes.some((w: Pared) => { const r = proyectar(q, w.a, w.b), L = dist(w.a, w.b); return r.d < w.grosor / 2 + 0.12 && !e.huecos.some((h) => h.paredId === w.id && h.tipo === 'puerta' && Math.abs(h.pos * L - r.t * L) < h.ancho / 2 - 0.1); });
  useFrame((_, dt) => {
    const t = teclas.current, si = (...x: string[]) => (x.some((y) => t.has(y)) ? 1 : 0), m = mando.current, c = camera as THREE.PerspectiveCamera, q = pos.current;
    const av = si('w', 'arrowup') - si('s', 'arrowdown') + m.av, lat = si('d') - si('a') + m.lat, paso = Math.min(dt, 0.05), gira = si('arrowleft') - si('arrowright');
    giro.current.y += gira * paso * 1.6;     if (k.mirar) { const m = k.mirar, d = dist(m, q); k.mirar = null; if (d > 0.4) { giro.current.y = Math.atan2(q.x - m.x, q.y - m.y); giro.current.x = -Math.min(0.75, Math.atan2(0.9, d)); } }
    const g = giro.current.y; if (av || lat) { k.destino = null; const v = 1.7 * paso, dx = (-Math.sin(g) * av + Math.cos(g) * lat) * v, dy = (-Math.cos(g) * av - Math.sin(g) * lat) * v;
      // Por ejes separados, para deslizarse a lo largo de la pared en vez de quedarse pegado.
      if (dx && (!choca({ x: q.x + dx, y: q.y }) || choca(q))) q.x += dx; if (dy && (!choca({ x: q.x, y: q.y + dy }) || choca(q))) q.y += dy; }
    else if (k.destino) { const f = 1 - Math.exp(-paso * 5); q.x += (k.destino.x - q.x) * f; q.y += (k.destino.y - q.y) * f; if (dist(q, k.destino) < 0.01) k.destino = null; }
    // El campo se ajusta a la pantalla: en vertical hace falta abrirlo más.
    const a = size.width / size.height, fov = Math.min(84, Math.max(52, (2 * Math.atan(Math.tan(0.62) / a) * 180) / Math.PI)) * zoom.current; if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
    c.position.set(q.x, Math.min(1.5, p.vivienda.alturaTecho - 0.15), q.y); c.rotation.set(giro.current.x, g, 0, 'YXZ'); k.alMover?.(q, g);
    if (av || lat || gira || k.destino) invalidate();
  });
  return null;
}

export function Orbita({ k, centro, radio, puntos, arriba }: Comp & { /** Justo desde arriba, como un plano. */ arriba: boolean; centro: Punto; radio: number; /** Lo que tiene que caber en la pantalla. */ puntos: Punto[] }) {
  const { camera, invalidate, size } = useThree(), estrecho = size.width < size.height, ref = useRef<any>(null);
  // La casa entera, tan grande como quepa. Solo al entrar: después manda el dedo.
  const caben = useRef(puntos); caben.current = puntos;
  useLayoutEffect(() => {
    const c = camera as THREE.PerspectiveCamera, dir = new THREE.Vector3(...(arriba ? [0, 1, 0.002] : estrecho ? [0.07, 0.93, 0.35] : [0.2, 0.88, 0.44])).normalize(), v = new THREE.Vector3(); c.fov = 42; c.updateProjectionMatrix();
    let d = radio * 1.2; for (let i = 0; i < 40; i++, d *= 1.06) {
      c.position.set(centro.x + dir.x * d, dir.y * d, centro.y + dir.z * d); c.lookAt(centro.x, 0, centro.y); c.updateMatrixWorld();
      if (caben.current.every((q) => [0, 1.2].every((y) => { v.set(q.x, y, q.y).project(c); return Math.abs(v.x) < 0.94 && v.y < 0.84 && v.y > -0.94; }))) break;
    }
    invalidate();
  }, [camera, centro, radio, invalidate, estrecho, arriba]);
  // Mientras se arrastra un mueble, la vista no se mueve.
  useEffect(() => { const f = () => { if (ref.current) ref.current.enabled = !k.agarrado; }, g = () => { if (ref.current) ref.current.enabled = true; }; addEventListener('pointermove', f, true); addEventListener('pointerup', g); addEventListener('pointercancel', g); return () => { removeEventListener('pointermove', f, true); removeEventListener('pointerup', g); removeEventListener('pointercancel', g); }; }, [k]);
  return <OrbitControls ref={ref} makeDefault target={[centro.x, 0.4, centro.y]} maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={radio * 4} enableDamping={false} />;
}
