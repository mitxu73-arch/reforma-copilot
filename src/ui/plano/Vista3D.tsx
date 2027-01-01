/** Diseño de interiores en 3D: habitaciones, estilos, muebles que se mueven con el dedo, colores y foto. */
import { Canvas } from '@react-three/fiber';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Armchair, Bookmark, Clapperboard, Grid2x2, ScanLine, Sofa, Shapes, Camera, Check, Copy, Droplets, Footprints, Glasses, Paintbrush, Palette, RotateCw, Ruler, SlidersHorizontal, Sparkles, Trash2, WandSparkles, X, Waypoints, Zap, type LucideIcon, SquareArrowDownLeft } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { useAlmacen } from '../../datos/almacen';
import { alturaDe, CATALOGO, COLOR_RED, ficha, GRUPOS, NOMBRE_RED, NOMBRE_SUELO, textoSobre, type Grupo } from '../../dominio/catalogo';
import { guardarDiseno, disenoActual, MAX_DISENOS, ponerDiseno } from '../../dominio/disenos';
import { encajarMueble, mejorSitio, meterDentro, moverMueble, mueblesFuera, revisarDiseno } from '../../dominio/diseno';
import { aplicarEstilo, ESTILOS, estiloDe, PRINCIPAL, type Estilo } from '../../dominio/estilos';
import { area, centroide, estanciaEn, limites, rectangulo, redondear } from '../../dominio/geometria';
import { ACABADOS, FAMILIA, MADERAS, modeloDe, MODELOS, nombreParte, type Acabado, type Parte } from '../../dominio/modelos';
import { MEDIDAS } from '../../dominio/muebles';
import { DATOS_CIRCUITO } from '../../dominio/normativa';
import { aplicarOrdenes, COLORES, type Hecho, type Orden } from '../../dominio/ordenes';
import { escenaEnPaso, PASOS, ULTIMO_PASO } from '../../dominio/simulacion';
import { CIRCUITOS, nuevoId, REDES, SUELOS, type Mueble, type Proyecto, type Punto, type Suelo } from '../../dominio/tipos';
import { mejorMirada, type Mirada } from '../../dominio/vistas';
import { Barrera } from '../Barrera';
import { Dialogo, Nota } from '../componentes';
import { Electricidad, Luces, Muebles, nuevoCompartido, Orbita, Paredes, Paseo, prepararLuz, Revelador, Suelos, Tuberias, Cambio, type Mando } from './Escena3D';
import { texturaSuelo } from './materiales3d';
import { useMiniaturas } from './miniaturas';
import { hacerFoto, Revelado } from './revelado';
import { useColores } from './util';
import { puedeRodar, rodar, suave, type Plano, type Rodada } from './pelicula';
import { ENVOLVENTE } from './iluminacion';
import { Minimapa } from './Minimapa';
import { partesDe } from './muebles3d';
import { EnMiFoto } from './EnMiFoto';
import { hayVuelta } from '../../claude/vuelta';
import { EntrarGafas } from './EntrarGafas';
import { Gafas, type Modo } from './Gafas';

type Hoja = 'disenar' | 'estilo' | 'muebles' | 'colores' | 'mas' | 'color' | 'tamano' | 'modelo' | 'foto' | null;
const PESTANAS: [Exclude<Hoja, null>, string, LucideIcon][] = [['disenar', 'Diseñar', WandSparkles], ['estilo', 'Estilo', Sparkles], ['muebles', 'Muebles', Armchair], ['colores', 'Colores', Paintbrush]];
const cielo = (hora: number, dia: string) => { const s = Math.max(0, Math.min(1, Math.sin(((hora - 7) / 14) * Math.PI) * 2)); return `#${new THREE.Color('#16222c').lerp(new THREE.Color(dia), s).getHexString()}`; };
/** La habitación que se estaba mirando se mantiene al cambiar de pantalla. */
let ultima = '';

export default function Vista3D() {
  const s = useAlmacen(), p = s.proyecto!, c = useColores(), estilo = estiloDe(p), k = useRef(nuevoCompartido()).current;
  const [est, setEstado] = useState(() => (p.estancias.some((x) => x.id === ultima) ? ultima : '')), [hoja, setHoja] = useState<Hoja>(p.muebles.length ? null : 'disenar'), [andar, setAndar] = useState(false), [vuelta, setVuelta] = useState(0);
  const [paso, setPaso] = useState<number>(ULTIMO_PASO), [hora, setHora] = useState(13), [lamparas, setLamparas] = useState(false), [luz, setLuz] = useState(false), [agua, setAgua] = useState(false), [arriba, setArriba] = useState(false), [rodando, setRodando] = useState<{ x: number; t: string } | null>(null), [peli, setPeli] = useState<(Rodada & { url: string }) | null>(null), [musica, setMusica] = useState(true), [enFoto, setEnFoto] = useState(false), [llevando, setLlevando] = useState(false), [parte, setParte] = useState<Parte | null>(null), [prueba, setPrueba] = useState<string | null>(null), [previas, setPrevias] = useState<{ de: string; v: Record<string, string> }>({ de: '', v: {} }), [verMuebles, setVerMuebles] = useState(true), [altas, setAltas] = useState(false), [variante, setVariante] = useState(0);
  const [foto, setFoto] = useState<{ avance: number; url?: string; blob?: Blob } | null>(null), [hecho, setHecho] = useState<Hecho[] | null>(null), [grupo, setGrupo] = useState<Grupo>('estar'), mando = useRef<Mando>({ av: 0, lat: 0 }), techos = useRef<THREE.Group>(null), muros = useRef<THREE.Group>(null), piezas = useRef<THREE.Group>(null), [apaisada, setApaisada] = useState(true), haciendo = useRef(false), zona = useRef<HTMLDivElement>(null), [eligiendo, setEligiendo] = useState(hayVuelta), [gafas, setGafas] = useState<{ modo: Modo; lentes: number; cuenta: number } | null>(null);
  const sel = s.seleccion?.col === 'muebles' ? p.muebles.find((m) => m.id === s.seleccion!.id) : undefined, sala = p.estancias.find((x) => x.id === est), dentro = !!sala;
  const setEst = (id: string) => { ultima = id; setEstado(id); setVuelta((n) => n + 1); s.seleccionar(null); };
  const e = useMemo(() => escenaEnPaso(p, paso), [p, paso]), verLuz = e.instalaciones && (luz || paso === 3), verAgua = e.instalaciones && (agua || paso === 3), verInst = verLuz || verAgua, fuera = useMemo(() => mueblesFuera(p), [p]), l = useMemo(() => limites({ ...p, fondo: null, muebles: p.muebles.filter((m) => !fuera.includes(m)) }), [p, fuera]);
  // Mientras se preparan las miniaturas, la escena se viste un momento con cada estilo sin tocar el proyecto.
  const pv = useMemo(() => { if (!prueba || prueba === estiloDe(p).id) return p; const d = JSON.parse(JSON.stringify(p)) as typeof p; aplicarEstilo(d, prueba); return d; }, [p, prueba]), ev3 = useMemo(() => (pv === p ? e : escenaEnPaso(pv, ULTIMO_PASO)), [pv, e]);
  const [centro, radio] = useMemo((): [Punto, number] => (l ? [{ x: (l.x0 + l.x1) / 2, y: (l.y0 + l.y1) / 2 }, Math.max(3.5, Math.hypot(l.x1 - l.x0, l.y1 - l.y0) * 0.62)] : [{ x: 0, y: 0 }, 6]), [l?.x0, l?.x1, l?.y0, l?.y1]);
  // Solo al entrar: editar no debe mover la cámara.
  const mirada = useMemo((): Mirada => (sala ? mejorMirada(p, sala) : { q: centro, giro: 0 }), [est, vuelta]);
  const corte = dentro || altas || verInst ? 10 : 1.25, avisos = useMemo(() => revisarDiseno(p), [p]);
  useEffect(() => () => { haciendo.current = false; k.ocupado = false; useAlmacen.getState().seleccionar(null); }, [k]);
  useEffect(() => () => { if (foto?.url) URL.revokeObjectURL(foto.url); }, [foto?.url]);
  useEffect(() => { if (s.seleccion && s.seleccion.col !== 'muebles') s.seleccionar(null); }, []);
  const cambiar = (id: string, f: (m: Mueble) => void, clave?: string) => s.editar((d) => { const m = d.muebles.find((x) => x.id === id); if (m) f(m); }, clave && `${id}-${clave}`);
  const quitar = (m: Mueble) => { s.editar((d) => { d.muebles = d.muebles.filter((x) => x.id !== m.id); }); s.seleccionar(null); s.avisar(`${ficha(m.tipo).nombre}: quitado.`, 'ok', { texto: 'Deshacer', fn: s.deshacer }); };
  useEffect(() => {
    if (!sel) return;
    const f = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement).closest('input,select,textarea,dialog') || ev.ctrlKey || ev.metaKey) return; const t = ev.key, d = t === 'ArrowLeft' ? [-0.05, 0] : t === 'ArrowRight' ? [0.05, 0] : t === 'ArrowUp' ? [0, -0.05] : t === 'ArrowDown' ? [0, 0.05] : null;
      if (d) { ev.preventDefault(); cambiar(sel.id, (m) => Object.assign(m, moverMueble(p, { ...m }, { x: redondear(m.x + d[0], 3), y: redondear(m.y + d[1], 3) })), 'flecha'); } else if (t === 'Delete' || t === 'Backspace') quitar(sel); else if (t.toLowerCase() === 'r') cambiar(sel.id, (m) => { m.rot = (m.rot + 45) % 360; }); else if (t === 'Escape') s.seleccionar(null);
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  });
  const meter = () => { let n = 0; const st = useAlmacen.getState(); st.editar((d) => { n = meterDentro(d); }); st.seleccionar(null); if (n) st.avisar(n === 1 ? 'El mueble ya está dentro de la casa.' : `${n} muebles ya están dentro de la casa.`, 'ok', { texto: 'Deshacer', fn: st.deshacer }); };
  if (!p.paredes.length && !p.estancias.length) return <div className="pagina"><h1>Diseño</h1><div className="vacio"><p>Dibuja primero las paredes y las habitaciones: la casa en 3D se construye sola a partir del plano.</p><a className="btn pri" href="#/plano">Ir al plano</a></div></div>;

  const ordenar = (o: Orden[], mirar = true) => {
    let r: Hecho[] = []; s.editar((d) => { r = aplicarOrdenes(d, o); }); s.seleccionar(null); const mal = r.filter((x) => !x.ok);
    if (r.some((x) => x.ok)) { s.avisar(r.find((x) => x.ok)!.texto, 'ok', { texto: 'Deshacer', fn: s.deshacer }); if (mirar) setVuelta((n) => n + 1); setPaso(ULTIMO_PASO); setVerMuebles(true); }
    mal.forEach((x) => s.avisar(x.texto, 'error')); return r;
  };
  const anadir = (tipo: string, modelo = '') => {
    // Sin terraza en el plano, lo de exterior va fuera, junto a la casa.
    if (ficha(tipo).grupo === 'exterior' && sala?.tipo !== 'terraza' && !p.estancias.some((x) => x.tipo === 'terraza') && l) { const f = ficha(tipo), m: Mueble = { id: nuevoId(), tipo, x: redondear(l.x1 + f.ancho / 2 + 0.4), y: redondear((l.y0 + l.y1) / 2), ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot: 0 }; s.editar((d) => { if (tipo === 'cesped') d.muebles.unshift(m); else d.muebles.push(m); }); setHoja(null); if (dentro) setEst(''); setPaso(ULTIMO_PASO); setVerMuebles(true); s.seleccionar({ col: 'muebles', id: m.id }); s.avisar(`${f.nombre}, al lado de la casa. Arrástralo a su sitio.`); return; }
    const mo = modeloDe(tipo, modelo), medidas: Partial<Mueble> = { ...(mo?.ancho && { ancho: mo.ancho }), ...(mo?.fondo && { fondo: mo.fondo }), ...(mo?.alto && { alto: mo.alto }), ...(mo?.z && { z: mo.z }), ...(modelo && { modelo }) };
    const g = ficha(tipo).grupo, destino = sala ?? p.estancias.find((x) => x.tipo === (g === 'exterior' ? 'terraza' : g === 'dormir' ? 'dormitorio' : g === 'bano' ? 'bano' : g === 'cocina' ? 'cocina' : 'salon')) ?? p.estancias.find((x) => x.tipo === 'salon') ?? p.estancias[0]; if (!destino) return;
    const f = ficha(tipo), sitio = mejorSitio(p, tipo, destino, undefined, medidas), m = sitio ?? { id: nuevoId(), tipo, ...centroide(destino.puntos), ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot: 0, ...medidas }, cabe = !!sitio;
    s.editar((d) => { if (tipo === 'alfombra') d.muebles.unshift(m); else d.muebles.push(m); }); setHoja(null); setPaso(ULTIMO_PASO); setVerMuebles(true); s.seleccionar({ col: 'muebles', id: m.id }); k.mirar = dentro ? { x: m.x, y: m.y } : null; s.avisar(cabe ? `${f.nombre} en ${destino.nombre}. Arrástralo para moverlo.` : `${f.nombre}: no queda hueco libre. Lo dejo en el centro para que lo coloques.`);
  };
  /** Suelta un mueble del catálogo donde está el dedo. */
  const soltar = (tipo: string, modelo: string, cx: number, cy: number) => {
    setLlevando(false); const o = k.gl?.domElement.getBoundingClientRect(); if (!o || !k.camara || cx < o.left || cx > o.right || cy < o.top || cy > o.bottom) return;
    const r = new THREE.Raycaster(), h = new THREE.Vector3(); r.setFromCamera(new THREE.Vector2(((cx - o.left) / o.width) * 2 - 1, -((cy - o.top) / o.height) * 2 + 1), k.camara); const f = ficha(tipo), mo = modeloDe(tipo, modelo), toca = r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), h), q = toca && { x: h.x, y: h.z }, donde = q && estanciaEn(q, p.estancias);
    if (!q || (!donde && f.grupo !== 'exterior')) { s.avisar('Suéltalo sobre el suelo de una habitación.'); return; }
    const m: Mueble = { id: nuevoId(), tipo, ...q, ancho: mo?.ancho ?? f.ancho, fondo: mo?.fondo ?? f.fondo, alto: mo?.alto ?? f.alto, rot: 0, ...(mo?.z && { z: mo.z }), ...(modelo && { modelo }) }, e = encajarMueble(p, m, q); Object.assign(m, { x: redondear(e.x, 3), y: redondear(e.y, 3), rot: redondear(e.rot, 1) });
    s.editar((d) => { if (tipo === 'alfombra' || tipo === 'cesped') d.muebles.unshift(m); else d.muebles.push(m); }); setHoja(null); setPaso(ULTIMO_PASO); setVerMuebles(true); s.seleccionar({ col: 'muebles', id: m.id });
  };
  const cambiarModelo = (m0: Mueble, id: string) => { const mo = modeloDe(m0.tipo, id), f = ficha(m0.tipo), viejo = modeloDe(m0.tipo, m0.modelo); cambiar(m0.id, (m) => { if (id) m.modelo = id; else delete m.modelo; for (const x of ['ancho', 'fondo', 'alto'] as const) if (mo?.[x] || viejo?.[x]) m[x] = mo?.[x] ?? f[x]; if (mo?.z) m.z = mo.z; else if (viejo?.z) delete m.z; Object.assign(m, encajarMueble(p, { ...m }, { x: m.x, y: m.y })); }); };
  const duplicar = (m: Mueble) => { const x = estanciaEn(m, p.estancias), n = x && mejorSitio(p, m.tipo, x, m, { ancho: m.ancho, fondo: m.fondo, alto: m.alto, z: m.z }), q = { ...m, ...(n ?? moverMueble(p, m, { x: m.x + 0.3, y: m.y + 0.3 })), id: nuevoId(), color: m.color }; if (!q.color) delete q.color; s.editar((d) => { d.muebles.push(q); }); s.seleccionar({ col: 'muebles', id: q.id }); };
  const fotografiar = async () => {
    const { gl, escena, camara } = k; if (!gl || !escena || !camara || haciendo.current) return; if (!Revelado.sirve(gl)) { s.avisar('Este dispositivo no puede hacer la foto realista. Haz una captura de pantalla.', 'error'); return; }
    s.seleccionar(null); setHoja(null); setFoto({ avance: 0 }); haciendo.current = true; await new Promise((ok) => setTimeout(ok, 120)); k.ocupado = true;
    try {
      if (k.ilu) k.ilu.suave = ENVOLVENTE; prepararLuz(k); const cam = camara.clone(), lado = import.meta.env.DEV ? Number(localStorage.getItem('rc-lado') ?? 1600) : 1600, luzDe = dentro && !verInst && k.ilu?.hecho; let baja = 0;
      if (dentro) {
        if (apaisada) { cam.aspect = 1.5; cam.fov = Math.min(66, 58 * Math.max(0.5, camara.fov / 80)); }
        // Como un fotógrafo de casas: la cámara recta y el encuadre desplazado, para que las paredes salgan verticales.
        const g = new THREE.Euler().setFromQuaternion(camara.quaternion, 'YXZ'); if (Math.abs(g.x) < 0.45) { baja = -Math.tan(g.x * (apaisada ? 0.8 : 1)) / (2 * Math.tan((cam.fov * Math.PI) / 360)); cam.rotation.set(0, g.y, 0, 'YXZ'); }
        cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      }
      const blob = await hacerFoto(gl, escena, cam, k.luz, { exposicion: luzDe ? k.ilu!.exposicion : undefined, baja, lado, pasadas: 160, avance: (avance) => setFoto({ avance }), seguir: () => haciendo.current }); setFoto(blob ? { avance: 1, blob, url: URL.createObjectURL(blob) } : null); }
    catch (x) { console.error(x); setFoto(null); s.avisar('No se ha podido hacer la foto. Prueba otra vez o haz una captura de pantalla.', 'error'); } finally { haciendo.current = false; k.ocupado = false; k.version++; }
  };
  // ---------- Gafas ----------
  const despierta = useRef<{ release: () => Promise<void> } | undefined>(undefined);
  const salirGafas = () => { setGafas(null); void k.gl?.xr.getSession()?.end().catch(() => {}); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); void despierta.current?.release().catch(() => {}); despierta.current = undefined; setVuelta((n) => n + 1); };
  const llenarPantalla = async (modo: Modo) => { try { if (!document.fullscreenElement) await zona.current?.requestFullscreen({ navigationUI: 'hide' }); if (modo === 'visor') await (screen.orientation as unknown as { lock?: (x: string) => Promise<void> }).lock?.('landscape'); } catch { /* se sigue sin ello */ } };
  const entrarGafas = async (modo: Modo, o: { lentes: number; sesion?: XRSession }) => {
    setEligiendo(false); setHoja(null); s.seleccionar(null); setLuz(false); setAgua(false); if (!sala) setEst((p.estancias.find((x) => x.tipo === 'salon') ?? [...p.estancias].sort((a, b) => area(b.puntos) - area(a.puntos))[0]).id);
    if (modo !== 'xr') {
      setGafas({ modo, lentes: o.lentes, cuenta: modo === 'visor' ? 6 : 0 });
      // Con pantalla completa el móvil no se apaga ni enseña las barras. Si no se puede, se ve igual en la ventana.
      await llenarPantalla(modo);
      despierta.current = await (navigator as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').catch(() => undefined);
    } else if (o.sesion && k.gl) {
      o.sesion.addEventListener('end', () => { setGafas(null); setVuelta((n) => n + 1); }); k.gl.xr.setReferenceSpaceType('local-floor');
      try { await k.gl.xr.setSession(o.sesion); setGafas({ modo, lentes: o.lentes, cuenta: 0 }); } catch (x) { console.error(x); void o.sesion.end().catch(() => {}); s.avisar('No se ha podido entrar con las gafas.', 'error'); }
    }
  };
  useEffect(() => { if (!gafas?.cuenta) return; const t = setTimeout(() => setGafas((g) => g && { ...g, cuenta: Math.max(0, g.cuenta - 1) }), 1000); return () => clearTimeout(t); }, [gafas]);
  useEffect(() => { if (!gafas || gafas.modo === 'xr') return; const f = () => { if (!document.fullscreenElement) salirGafas(); }, t = (ev: KeyboardEvent) => { if (ev.key === 'Escape') salirGafas(); }; document.addEventListener('fullscreenchange', f); addEventListener('keydown', t); return () => { document.removeEventListener('fullscreenchange', f); removeEventListener('keydown', t); }; }, [gafas?.modo]);
  useEffect(() => () => { if (peli) URL.revokeObjectURL(peli.url); }, [peli]);
  /** La casa como está hoy, las fases de la obra y un paseo por cada habitación ya terminada. */
  const filmar = async () => {
    const { gl, escena, camara } = k; if (!gl || !escena || !camara || haciendo.current) return; if (!puedeRodar()) { s.avisar('Este móvil no deja grabar vídeo desde aquí. Prueba con la foto.', 'error'); return; }
    const volver = { est, paso, luz, agua, altas, lamparas, verMuebles, hora }, cambia = p.paredes.some((w) => w.estado !== 'existente'), planos: Plano[] = [], v = new THREE.Vector3(), esquinas = p.paredes.flatMap((w) => [w.a, w.b]);
    const aerea = (a0: number, a1: number, z0 = 1, z1 = 1): Plano['camara'] => (c, t) => {
      const e = suave(t), a = a0 + (a1 - a0) * e, alto = 1.75, dir = new THREE.Vector3(Math.sin(a) * 0.75, alto, Math.cos(a) * 0.75).normalize(); c.fov = 42; c.updateProjectionMatrix();
      let d = radio; for (let i = 0; i < 45; i++, d *= 1.05) { c.position.set(centro.x + dir.x * d, dir.y * d, centro.y + dir.z * d); c.lookAt(centro.x, 0.3, centro.y); c.updateMatrixWorld(); if (esquinas.every((q) => { v.set(q.x, 1, q.y).project(c); return Math.abs(v.x) < 0.93 && Math.abs(v.y) < 0.84; })) break; }
      d *= z0 + (z1 - z0) * e; c.position.set(centro.x + dir.x * d, dir.y * d, centro.y + dir.z * d); c.lookAt(centro.x, 0.3, centro.y);
    };
    const fases = [[0, 'Punto de partida'], ...(cambia ? [[1, 'Se tira lo que sobra'], [2, 'Tabiques nuevos']] : []), ...(p.electricos.length || p.tuberias.length ? [[3, 'Electricidad y agua']] : []), [4, 'Suelos y pintura'], [5, 'Y tu casa, terminada']] as [number, string][];
    // En apaisado, una casa alargada se mira de lado para que llene la imagen.
    const lado = apaisada && l && l.y1 - l.y0 > l.x1 - l.x0 ? Math.PI / 2 : 0;
    fases.forEach(([n, titulo], i) => { const A = lado - 0.75, B = lado + 0.55, paso1 = (B - A) / fases.length; planos.push({ segundos: i === 0 ? 3.6 : i === fases.length - 1 ? 3.2 : 2.5, titulo, antes: () => { setEstado(''); setPaso(n); }, camara: (c, t) => aerea(A + paso1 * i, A + paso1 * (i + 1))(c, t * 0.999) }); });
    // Los armarios y los rincones no dan para un plano.
    const salas = [...p.estancias].filter((x) => x.tipo !== 'otro' && x.tipo !== 'pasillo' && area(x.puntos) > 2.5).slice(0, 8);
    for (const x of salas) { const m = mejorMirada(p, x), base = (c: THREE.PerspectiveCamera) => Math.min(84, Math.max(56, (2 * Math.atan(Math.tan(0.62) / c.aspect) * 180) / Math.PI)), signo = planos.length % 2 ? 1 : -1; planos.push({ segundos: 4.2, titulo: x.nombre, antes: () => { setPaso(ULTIMO_PASO); setEstado(x.id); }, camara: (c, t) => { const e = suave(t); c.fov = base(c) * (1.02 - 0.08 * e); c.position.set(m.q.x, Math.min(1.5, p.vivienda.alturaTecho - 0.15), m.q.y); c.rotation.set(0, m.giro + signo * (0.26 - 0.52 * e), 0, 'YXZ'); }, baja: (c) => 0.17 / (2 * Math.tan((c.fov * Math.PI) / 360)) }); }
    planos.push({ segundos: 3.6, titulo: p.nombre, antes: () => { setEstado(''); setPaso(ULTIMO_PASO); }, camara: aerea(lado + 0.35, lado + 0.75, 1, 1.12) });
    s.seleccionar(null); setHoja(null); setLuz(false); setAgua(false); setAltas(false); setLamparas(false); setVerMuebles(true); setHora(12); haciendo.current = true; k.ocupado = true; setRodando({ x: 0, t: 'Preparando' });
    // La pantalla no debe apagarse a mitad de la grabación.
    const despierta = await (navigator as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').catch(() => undefined);
    try { const r = await rodar({ gl, escena, camara, planos, nombre: p.nombre, musica, apaisada, luz: (i) => k.luz(i), preparar: () => { const y = k.ilu; if (y) y.suave = 0.65; prepararLuz(k); return k.interior && y?.hecho ? y.exposicion : undefined; },
      avance: (x, t, f) => { const n = f === undefined ? t : f > 75 ? `${t}. Faltan unos ${Math.round(f / 60)} min` : `${t}. Falta menos de ${f > 40 ? 'un minuto y medio' : 'un minuto'}`; setRodando((o) => (o && o.t === n && Math.floor(o.x * 100) === Math.floor(x * 100) ? o : { x, t: n })); }, seguir: () => haciendo.current }); if (r) setPeli({ ...r, url: URL.createObjectURL(r.blob) }); else if (haciendo.current) s.avisar('La película se ha cortado al salir de la aplicación. Prueba otra vez y deja la pantalla abierta.', 'error'); }
    catch (x) { console.error(x); s.avisar('No se ha podido hacer la película en este dispositivo.', 'error'); }
    finally { void despierta?.release().catch(() => {}); if (k.ilu) k.ilu.suave = ENVOLVENTE; haciendo.current = false; k.ocupado = false; setRodando(null); setEstado(volver.est); setPaso(volver.paso); setLuz(volver.luz); setAgua(volver.agua); setAltas(volver.altas); setLamparas(volver.lamparas); setVerMuebles(volver.verMuebles); setHora(volver.hora); setVuelta((n) => n + 1); k.version++; k.despertar?.(); }
  };
  /** Copia pequeña de lo que se ve ahora mismo en la vista 3D. */
  const miniatura = (w = 240, h = 180) => {
    const { gl, escena, camara } = k; if (!gl || !escena || !camara) return undefined; gl.render(escena, camara);
    const o = gl.domElement, c = document.createElement('canvas'); c.width = w; c.height = h; const f = Math.max(w / o.width, h / o.height), a = w / f, b = h / f;
    c.getContext('2d')!.drawImage(o, (o.width - a) / 2, (o.height - b) / 2, a, b, 0, 0, w, h); const u = c.toDataURL('image/jpeg', 0.72); return u.length < 39_000 ? u : undefined;
  };
  const clave = `${est}|${p.muebles.map((m) => [m.id, m.x, m.y, m.rot, m.color, m.modelo, m.ancho, m.fondo, m.alto, JSON.stringify(m.partes), JSON.stringify(m.acabados)].join()).join(';')}|${p.estilo}`;
  useEffect(() => {
    if (hoja !== 'estilo' || previas.de === clave || !k.gl) return; let vivo = true;
    void (async () => {
      const v: Record<string, string> = {}, turno = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 20))); k.ocupado = true;
      try { for (const x of ESTILOS) { setPrueba(x.id); await turno(); await turno(); if (!vivo) return; const u = miniatura(); if (u) { v[x.id] = u; setPrevias({ de: '', v: { ...v } }); } } setPrevias({ de: clave, v }); }
      catch (x) { console.error(x); } finally { setPrueba(null); k.ocupado = false; k.version++; k.despertar?.(); }
    })();
    return () => { vivo = false; };
  }, [hoja, clave]);
  const claveLuz = useMemo(() => JSON.stringify([pv.muebles, pv.paredes, pv.huecos, pv.estancias, pv.electricos, pv.estilo]).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7), [pv]);
  const guardar = () => { if ((p.disenos?.length ?? 0) >= MAX_DISENOS) { s.avisar(`Puedes guardar ${MAX_DISENOS} diseños. Borra alguno que ya no quieras.`, 'error'); return; } const mini = miniatura(); let n = ''; s.editar((d) => { n = guardarDiseno(d, undefined, mini)?.nombre ?? ''; }); s.avisar(`Diseño «${n}» guardado. Ya puedes probar otros sin perderlo.`); };
  const recuperar = (id: string, n: string) => { s.seleccionar(null); s.editar((d) => { ponerDiseno(d, id); }); setPaso(ULTIMO_PASO); setVerMuebles(true); s.avisar(`Has vuelto a «${n}».`, 'ok', { texto: 'Deshacer', fn: s.deshacer }); };
  const capa = (que: 'luz' | 'agua') => {
    const hay = que === 'luz' ? p.electricos.length : p.tuberias.length, nombre = que === 'luz' ? 'enchufes ni luces' : 'tuberías';
    if (!hay) { s.avisar(`Todavía no hay ${nombre}.`, 'ok', { texto: 'Proponer', fn: () => { ordenar([{ accion: 'instalar', que: que === 'luz' ? 'electricidad' : 'fontaneria' }], false); (que === 'luz' ? setLuz : setAgua)(true); } }); return; }
    setPaso(ULTIMO_PASO); setHoja(null); s.seleccionar(null); (que === 'luz' ? setLuz : setAgua)((x) => !x);
  };
  const guardarFoto = async () => { const { entregarArchivo, nombreArchivo } = await import('../../datos/intercambio'); await entregarArchivo(`${nombreArchivo(`${p.nombre} ${sala?.nombre ?? 'casa'}`)}.jpg`, foto!.blob!); };
  const guardarPeli = async () => { try { const { entregarArchivo, nombreArchivo } = await import('../../datos/intercambio'); await entregarArchivo(`${nombreArchivo(p.nombre)}-reforma.${peli!.ext}`, peli!.blob); } catch (x) { if ((x as Error).name !== 'AbortError') { console.error(x); s.avisar('No se ha podido guardar la película.', 'error'); } } };
  const boton = (n: string, I: LucideIcon, q: Partial<Mando>, col: number, fila: number) => { const pon = (v: boolean) => (ev: React.PointerEvent) => { if (v) (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId); mando.current = v ? { av: 0, lat: 0, ...q } : { av: 0, lat: 0 }; k.version++; if (v) k.despertar?.(); }; return <button className="btn" style={{ gridColumn: col, gridRow: fila }} aria-label={n} onPointerDown={pon(true)} onPointerUp={pon(false)} onPointerCancel={pon(false)} onContextMenu={(ev) => ev.preventDefault()}><I size={22} /></button>; };
  const abrir = (h: Hoja) => { s.seleccionar(null); setHoja(hoja === h ? null : h); }, actual = disenoActual(p), lista = sala ? p.muebles.filter((m) => estanciaEn(m, p.estancias)?.id === sala.id && ficha(m.tipo).grupo) : [];

  const contenido = (): [string, ReactNode] | null => {
    switch (hoja) {
      case 'disenar': return ['Diseñar', <>
        <p className="peq tenue">Se aplica {sala ? `a ${sala.nombre}` : 'a toda la casa'}. Siempre puedes deshacerlo.</p>
        <div className="acciones">
          <button className="btn pri" onClick={() => { setVariante(0); ordenar([{ accion: 'amueblar', estancia: sala?.id }]); setHoja(null); }}><WandSparkles size={20} aria-hidden /> {sala ? 'Amueblar esta habitación' : 'Amueblar toda la casa'}</button>
          <button className="btn" onClick={() => { const v = variante + 1; setVariante(v); ordenar([{ accion: 'amueblar', estancia: sala?.id, variante: v }]); }}><RotateCw size={20} aria-hidden /> Probar otra distribución</button>
          <button className="btn" onClick={() => { setHecho(ordenar([{ accion: 'instalar', que: 'todo' }], false)); setLuz(true); setAgua(true); if (sala) setEst(''); setHoja(null); }}><SlidersHorizontal size={20} aria-hidden /> Proponer electricidad y agua</button>
        </div>
        {fuera.length > 0 && <button className="btn" onClick={() => { meter(); setHoja(null); }}><SquareArrowDownLeft size={20} aria-hidden /> Meter dentro lo que está fuera ({fuera.length})</button>}
        {avisos.length > 0 && <Nota tipo="aviso"><ul className="lista peq">{avisos.slice(0, 4).map((a) => <li key={a.id}>{a.texto}{a.elemento && <> <button className="btn plano" style={{ minHeight: 32, padding: '2px 8px' }} onClick={() => { const m = p.muebles.find((x) => x.id === a.elemento!.id), x = m && estanciaEn(m, p.estancias); if (x && x.id !== est) setEst(x.id); setHoja(null); s.seleccionar(a.elemento!); }}>Ver</button></>}</li>)}</ul></Nota>}</>];
      case 'estilo': return ['Estilo', <>
        <div className="fila entre envuelve"><h3>Mis diseños</h3>{actual ? <span className="peq tenue">Estás viendo «{actual.nombre}»</span> : <button className="btn" onClick={guardar}><Bookmark size={18} aria-hidden /> Guardar este diseño</button>}</div>
        {p.disenos?.length ? <div className="tarjetas">{p.disenos.map((x) => <div key={x.id} className="guardado"><button className="tarjeta" aria-pressed={x.id === actual?.id} onClick={() => recuperar(x.id, x.nombre)}>{x.mini ? <img src={x.mini} alt="" /> : <Bandas x={ESTILOS.find((y) => y.id === x.estilo) ?? estilo} />}<strong>{x.nombre}</strong><span className="peq tenue">{x.muebles.length} muebles</span></button><button className="btn ico" aria-label={`Borrar el diseño ${x.nombre}`} onClick={() => { s.editar((d) => { d.disenos = d.disenos?.filter((y) => y.id !== x.id); }); s.avisar(`Diseño «${x.nombre}» borrado.`, 'ok', { texto: 'Deshacer', fn: s.deshacer }); }}><Trash2 size={16} /></button></div>)}</div> : <p className="peq tenue">Guarda el que te guste y prueba otros sin miedo: podrás volver a él.</p>}
        <h3>Cambiar de estilo</h3><p className="peq tenue">Así quedaría {sala ? sala.nombre : 'tu casa'} en cada uno.</p><div className="tarjetas">{ESTILOS.map((x) => <button key={x.id} className="tarjeta" aria-pressed={p.estilo === x.id} onClick={() => ordenar([{ accion: 'estilo', estilo: x.id }], false)}>{previas.v[x.id] ? <img src={previas.v[x.id]} alt="" /> : <Bandas x={x} />}<strong>{x.nombre}</strong><span className="peq tenue">{x.frase}</span></button>)}</div></>];
      case 'muebles': return ['Añadir muebles', <><div className="chips" role="group" aria-label="Tipo de mueble">{(Object.keys(GRUPOS) as Grupo[]).map((g) => <button key={g} className="chipb" aria-pressed={grupo === g} onClick={() => setGrupo(g)}>{GRUPOS[g]}</button>)}</div><p className="peq tenue">Toca uno para ponerlo, o mantenlo pulsado y arrástralo a su sitio.</p><Catalogo grupo={grupo} poner={anadir} llevar={() => setLlevando(true)} soltar={soltar} dejar={() => setLlevando(false)} /><button className="btn" onClick={() => setEnFoto(true)}><Camera size={20} aria-hidden /> Verlo sobre una foto de mi casa</button>
        {lista.length > 0 && <details><summary>En {sala!.nombre} hay {lista.length}</summary><div className="chips envuelve">{lista.map((m) => <button key={m.id} className="chipb" onClick={() => { setHoja(null); s.seleccionar({ col: 'muebles', id: m.id }); }}>{ficha(m.tipo).nombre}</button>)}</div></details>}</>];
      case 'colores': { const es = sala ? [sala] : p.estancias, pared = es.every((x) => x.colorPared === es[0]?.colorPared) ? es[0]?.colorPared : undefined, suelo = es.every((x) => x.suelo === es[0]?.suelo) ? es[0]?.suelo : undefined, pinta = (o: { pared?: string; suelo?: Suelo }) => { s.editar((d) => { aplicarOrdenes(d, [{ accion: 'pintar', estancia: sala?.id, ...o }]); }, `pinta-${est}`); setPaso(Math.max(paso, 4)); };
        return [sala ? `Colores de ${sala.nombre}` : 'Colores de toda la casa', <><h3>Paredes</h3><Muestras valor={pared} poner={(x) => pinta({ pared: x })} /><h3>Suelo</h3><div className="chips envuelve">{SUELOS.map((x) => <button key={x} className="suelo" aria-pressed={suelo === x} onClick={() => pinta({ suelo: x })}><MuestraSuelo s={x} />{NOMBRE_SUELO[x]}</button>)}</div></>]; }
      case 'foto': return ['Foto y película', <div className="grandes una">
        <button onClick={() => void filmar()}><Clapperboard size={26} aria-hidden /><strong>Película de mi reforma</strong><span className="peq tenue">De cómo está hoy a la casa terminada, habitación por habitación. Se hace con luz realista y puede tardar unos minutos: deja la pantalla abierta.</span></button>
        <button onClick={() => void fotografiar()}><Camera size={26} aria-hidden /><strong>Foto realista</strong><span className="peq tenue">De lo que estás viendo ahora, con luz y sombras reales.</span></button>
        <button onClick={() => { setHoja(null); setEnFoto(true); }}><Sofa size={26} aria-hidden /><strong>Un mueble en mi casa</strong><span className="peq tenue">Colócalo encima de una foto de tu habitación.</span></button>
        <label className="marcable"><input type="checkbox" checked={musica} onChange={(ev) => setMusica(ev.target.checked)} />Película con música</label><label className="marcable"><input type="checkbox" checked={apaisada} onChange={(ev) => setApaisada(ev.target.checked)} />Formato apaisado, como en un anuncio</label></div>];
      case 'mas': return ['Más opciones', <>
        <label className="campo"><span>Hora del día: {hora}:00</span><input type="range" min={7} max={22} value={hora} aria-valuetext={`${hora} horas`} onChange={(ev) => setHora(+ev.target.value)} /></label>
        <div className="chips envuelve"><button className="chipb" aria-pressed={lamparas} onClick={() => setLamparas(!lamparas)}>Lámparas</button><button className="chipb" aria-pressed={verMuebles && e.muebles} disabled={!e.muebles} onClick={() => setVerMuebles(!verMuebles)}>Muebles visibles</button>{!dentro && <button className="chipb" aria-pressed={altas} onClick={() => setAltas(!altas)}>Paredes enteras</button>}<button className="chipb" aria-pressed={paso === 0} onClick={() => setPaso(0)}>Antes</button><button className="chipb" aria-pressed={paso === ULTIMO_PASO} onClick={() => setPaso(ULTIMO_PASO)}>Después</button></div>
        <label className="campo"><span>Fase de la obra: {PASOS[paso].nombre}</span><input type="range" min={0} max={ULTIMO_PASO} value={paso} aria-valuetext={PASOS[paso].nombre} onChange={(ev) => setPaso(+ev.target.value)} /></label>
</>];
      case 'modelo': return sel ? [`Modelo: ${ficha(sel.tipo).nombre}`, <Modelos m={sel} poner={(id) => cambiarModelo(sel, id)} foto={() => setEnFoto(true)} />] : null;
      case 'color': return sel ? [`Colores: ${ficha(sel.tipo).nombre}`, <Partes m={sel} estilo={estilo} parte={parte} elegir={setParte} cambiar={(g, clave) => cambiar(sel.id, g, clave)} />] : null;
      case 'tamano': return sel ? [`Medidas: ${ficha(sel.tipo).nombre}`, <Medidas m={sel} p={p} cambiar={(g, clave) => cambiar(sel.id, g, clave)} />] : null;
      default: return null;
    }
  }, panel = contenido();

  return (
    <div className="diseno">
      <h1 className="oculto">Diseño</h1>
      <div className="chips salas" inert={!!rodando || !!gafas} role="group" aria-label="Qué quieres ver">
        <button className="chipb" aria-pressed={!dentro} onClick={() => setEst('')}>Toda la casa</button>{p.estancias.map((x) => <button key={x.id} className="chipb" aria-pressed={x.id === est} onClick={() => setEst(x.id)}>{x.nombre}</button>)}
      </div>
      <div className="lienzo"><div ref={zona} className={gafas ? 'zona engafas' : 'zona'} style={{ cursor: 'grab' }}>
        <div role="img" aria-label={`${sala ? `Interior de ${sala.nombre}` : 'Maqueta 3D de la casa'}. ${PASOS[paso].nombre}, estilo ${estilo.nombre.toLowerCase()}.`} style={{ height: '100%' }}><Barrera mensaje="Este dispositivo no puede mostrar gráficos 3D. El resto de la app funciona con normalidad."><Canvas gl={{ preserveDrawingBuffer: true }} shadows="percentage" dpr={[1, 2]} frameloop="demand" camera={{ fov: 42, near: 0.05, far: 200 }} style={{ touchAction: 'none' }} onPointerMissed={() => s.seleccionar(null)} onCreated={({ invalidate }) => { k.despertar = invalidate; }}>
          <color attach="background" args={[cielo(hora, dentro ? '#dcebf3' : c.plano || '#fbfcfc')]} />
          <Luces k={k} p={p} hora={hora} lamparas={lamparas} centro={centro} radio={radio} techos={techos} paredes={muros} muebles={piezas} e={ev3} sala={sala} clave={`${claveLuz}|${paso}|${hora}|${lamparas}|${verMuebles}`} />
          <Suelos p={pv} e={ev3} techos={techos} conTecho={dentro} tocar={(id, q) => { if (gafas) return; if (sel) { s.seleccionar(null); return; } if (dentro) { k.destino = q; if (id !== est) { ultima = id; } k.despertar?.(); } else setEst(id); }} />
          <Paredes grupo={muros} p={pv} e={ev3} translucida={verInst} corte={corte} estilo={estiloDe(pv)} />
          <Muebles dentro={dentro} grupo={piezas} k={k} p={pv} estilo={estiloDe(pv)} corte={corte} lista={e.muebles && verMuebles ? pv.muebles : pv.muebles.filter((m) => m.tipo === 'bajante' || m.tipo === 'columna')} elegido={sel?.id ?? null} elegir={(id) => { if (gafas) return; setHoja(null); s.seleccionar({ col: 'muebles', id }); }} mover={(id, a) => cambiar(id, (m) => { m.x = redondear(a.x, 3); m.y = redondear(a.y, 3); m.rot = redondear(a.rot, 1); })} />
          {verAgua && <Tuberias p={p} />}{(verLuz || (e.muebles && !verAgua)) && <Electricidad p={p} canales={verLuz} corte={corte} />}
          {dentro ? <Paseo k={k} p={p} e={e} mirada={mirada} mando={mando} teclado={!sel && !gafas} /> : <Orbita puntos={[...p.paredes.flatMap((w) => [w.a, w.b]), ...p.muebles.filter((m) => ficha(m.tipo).grupo === 'exterior').flatMap(rectangulo)]} k={k} centro={centro} radio={radio} arriba={arriba} />}
          {gafas && dentro && <Gafas k={k} p={p} e={e} modo={gafas.modo} mirada={mirada} sala={est} ir={(id) => { ultima = id; setEstado(id); }} lentes={gafas.lentes} listo={!gafas.cuenta} />}
          <Cambio k={k} /><Revelador k={k} activo={!verInst} />
        </Canvas></Barrera></div>
        {dentro && !panel && <button className="btn ico flota" aria-pressed={andar} aria-label="Andar" title="Andar" onClick={() => setAndar(!andar)}><Footprints size={20} /></button>}
        {dentro && andar && !panel && <div className="mandos">{boton('Avanzar', ArrowUp, { av: 1 }, 2, 1)}{boton('Izquierda', ArrowLeft, { lat: -1 }, 1, 2)}{boton('Retroceder', ArrowDown, { av: -1 }, 2, 2)}{boton('Derecha', ArrowRight, { lat: 1 }, 3, 2)}</div>}
        {!panel && !foto && !rodando && !sel && <div className="capas" role="group" aria-label="Ver instalaciones"><button aria-pressed={verLuz} onClick={() => capa('luz')}><Zap size={20} aria-hidden />Luz</button><button aria-pressed={verAgua} onClick={() => capa('agua')}><Droplets size={20} aria-hidden />Agua</button><a href="#/instalaciones" aria-label="Esquema de instalaciones, sin muebles"><Waypoints size={20} aria-hidden />Esquema</a>{dentro && <a href={`#/rayosx/${est}`}><ScanLine size={20} aria-hidden />Rayos X</a>}{!dentro && <button aria-pressed={arriba} aria-label="Ver desde arriba" onClick={() => setArriba(!arriba)}><Grid2x2 size={20} aria-hidden />Arriba</button>}{p.estancias.length > 0 && <button aria-label="Pasear con gafas 3D" onClick={() => setEligiendo(true)}><Glasses size={20} aria-hidden />Gafas</button>}</div>}
        {gafas && <button className="btn salir" onClick={salirGafas}><X size={18} aria-hidden /> Salir</button>}
        {gafas?.modo === 'pantalla' && <p className="pista pie">Arrastra para mirar. Toca un círculo del suelo para ir hasta él.</p>}
        {gafas && gafas.cuenta > 0 && <button className="cuenta" onClick={() => { void llenarPantalla('visor'); setGafas({ ...gafas, cuenta: 0 }); }}><strong>{gafas.cuenta}</strong><span>Mete el móvil en las gafas, tumbado y con la pantalla hacia ti. Mira al frente.</span><small>Toca para empezar ya</small></button>}
        {!panel && !foto && !rodando && !sel && verInst && <Leyenda p={p} luz={verLuz} agua={verAgua} />}
        {dentro && !panel && !foto && !rodando && !verInst && !sel && <Minimapa k={k} p={p} est={est} ir={setEst} />}
        {fuera.length > 0 && !foto && !gafas && <div className="fuera" role="status"><span>{fuera.length === 1 ? `${ficha(fuera[0].tipo).nombre}: está fuera de la casa` : `${fuera.length} muebles están fuera de la casa`}</span><button className="btn pri" onClick={meter}>Meter dentro</button></div>}
        {!panel && !foto && !rodando && <p key={`${dentro}${!!sel}`} className="pista" aria-live="polite">{sel ? 'Arrástralo con el dedo. Se pega solo a la pared.' : dentro ? 'Arrastra para mirar. Toca un mueble o el suelo.' : 'Toca una habitación para entrar.'}</p>}
        {foto && !foto.url && <div className="revelando" role="status"><strong>Haciendo la foto… {Math.round(foto.avance * 100)} %</strong><progress value={foto.avance} max={1} aria-label="Progreso de la foto" /><button className="btn" onClick={() => { haciendo.current = false; }}>Cancelar</button></div>}
        {rodando && <div className="revelando abajo" role="status"><strong>{rodando.t}</strong><progress value={rodando.x} max={1} aria-label="Progreso de la película" /><button className="btn" onClick={() => { haciendo.current = false; }}>Parar</button></div>}
        {panel && <section className={`hojab ${llevando ? 'llevando' : ''}`} aria-label={panel[0]}><div className="fila entre"><h2>{panel[0]}</h2><button className="btn plano ico" aria-label="Cerrar panel" onClick={() => setHoja(null)}><X size={20} /></button></div>{panel[1]}</section>}
      </div></div>
      {rodando || gafas ? null : sel ? <div className="barrab" role="toolbar" aria-label={`Mueble elegido: ${ficha(sel.tipo).nombre}`}>
        <Boton I={RotateCw} t="Girar" f={() => cambiar(sel.id, (m) => { m.rot = redondear((m.rot + 45) % 360, 1); })} />
        {MODELOS[sel.tipo] && <Boton I={Shapes} t="Modelo" on={hoja === 'modelo'} f={() => setHoja(hoja === 'modelo' ? null : 'modelo')} />}
        {PRINCIPAL[sel.tipo] && <Boton I={Palette} t="Color" on={hoja === 'color'} f={() => { setParte(null); setHoja(hoja === 'color' ? null : 'color'); }} />}
        <Boton I={Ruler} t="Medidas" on={hoja === 'tamano'} f={() => setHoja(hoja === 'tamano' ? null : 'tamano')} /><Boton I={Copy} t="Duplicar" f={() => duplicar(sel)} /><Boton I={Trash2} t="Quitar" f={() => quitar(sel)} /><Boton I={Check} t="Listo" f={() => { s.seleccionar(null); setHoja(null); }} />
      </div> : <div className="barrab" role="toolbar" aria-label="Herramientas de diseño">{PESTANAS.map(([h, t, I]) => <Boton key={h} I={I} t={t} on={hoja === h} f={() => abrir(h)} />)}<Boton I={Camera} t="Foto" on={hoja === 'foto'} f={() => abrir('foto')} /><Boton I={SlidersHorizontal} t="Ajustes" on={hoja === 'mas'} f={() => abrir('mas')} /></div>}
      {eligiendo && <EntrarGafas cerrar={() => setEligiendo(false)} entrar={(m, o) => void entrarGafas(m, o)} />}
      {enFoto && <EnMiFoto de={sel} estilo={estilo} cerrar={() => setEnFoto(false)} />}
      {peli && <Dialogo titulo="Tu película" ancho onCerrar={() => setPeli(null)}><video src={peli.url} controls autoPlay playsInline style={{ width: '100%', maxHeight: '60dvh', borderRadius: 8, background: '#14252b' }} /><div className="fila envuelve"><button className="btn pri" onClick={() => void guardarPeli()}>Guardar la película</button><button className="btn" onClick={() => { setPeli(null); void filmar(); }}>Grabarla otra vez</button></div><p className="peq tenue">Se ha hecho en tu dispositivo, con las medidas de tu plano. Es orientativa. Guárdala para enviarla por WhatsApp.</p></Dialogo>}
      {foto?.url && <Dialogo titulo="Tu foto" ancho onCerrar={() => setFoto(null)}><img src={foto.url} alt={`Imagen del diseño: ${sala?.nombre ?? 'toda la casa'}, estilo ${estilo.nombre.toLowerCase()}`} style={{ width: '100%', maxHeight: '62dvh', objectFit: 'contain', borderRadius: 8 }} /><div className="fila envuelve"><button className="btn pri" onClick={() => void guardarFoto().catch((x) => { console.error(x); s.avisar('No se ha podido guardar la foto.', 'error'); })}>Guardar la foto</button><button className="btn" onClick={() => setFoto(null)}>Seguir diseñando</button></div><p className="peq tenue">Es una imagen orientativa hecha en tu dispositivo con las medidas de tu plano.</p></Dialogo>}
      {hecho && <Dialogo titulo="Propuesta de electricidad y agua" onCerrar={() => setHecho(null)}><ul className="lista">{hecho.map((x) => <li key={x.texto}>{x.texto}</li>)}</ul><div className="fila envuelve"><button className="btn pri" onClick={() => setHecho(null)}>Verla en 3D</button><a className="btn" href="#/plano">Verla en el plano</a></div></Dialogo>}
    </div>
  );
}

const Bandas = ({ x }: { x: Estilo }) => <span className="muestras">{[x.pared, x.paleta.madera, x.paleta.tela, x.paleta.acento, x.paleta.metal].map((q, i) => <i key={i} style={{ background: q }} />)}</span>;
/** Qué es cada color. Los cables van a trazos y los tubos continuos, para no depender solo del color. */
function Leyenda({ p, luz, agua }: { p: Proyecto; luz: boolean; agua: boolean }) {
  const cs = CIRCUITOS.filter((c) => p.electricos.some((x) => x.circuito === c)), NOMBRE: Record<string, string> = { C1: 'Luces', C2: 'Enchufes', C3: 'Placa y horno', C4: 'Lavadora y termo', C5: 'Baño y encimera' };
  return <section className="leyenda" aria-label="Qué es cada color">
    {luz && cs.map((c) => <span key={c}><i className="trazo" style={{ background: `repeating-linear-gradient(90deg, ${DATOS_CIRCUITO[c].color} 0 7px, transparent 7px 11px)` }} />{NOMBRE[c]}</span>)}
    {agua && REDES.map((x) => <span key={x}><i className="trazo" style={{ background: COLOR_RED[x] }} />{NOMBRE_RED[x]}</span>)}
    <span className="tenue">Recorrido orientativo</span><a href={luz ? '#/electricidad' : '#/fontaneria'}>Ver detalles</a></section>;
}
const Boton = ({ I, t, f, on }: { I: LucideIcon; t: string; f: () => void; on?: boolean }) => <button onClick={f} aria-pressed={on}><I size={22} aria-hidden />{t}</button>;
type Cambiar = (f: (m: Mueble) => void, clave?: string) => void;
/** Tocar pone el mueble; mantenerlo pulsado (o arrastrar con el ratón) lo lleva a donde se suelte. */
function Catalogo({ grupo, poner, llevar, soltar, dejar }: { grupo: Grupo; poner: (t: string, modelo: string) => void; llevar: () => void; soltar: (t: string, modelo: string, x: number, y: number) => void; dejar: () => void }) {
  const estilo = estiloDe(useAlmacen((s) => s.proyecto)!), lista = CATALOGO.filter((x) => x.grupo === grupo).flatMap((x) => (MODELOS[x.tipo] ?? [{ id: '', nombre: '' }]).map((mo) => ({ ...x, ...mo, id: mo.id, tipo: x.tipo, nombre: x.nombre, modelo: mo.nombre }))), mini = useMiniaturas(lista.map((x) => `${x.tipo}/${x.id}`), estilo);
  const caja = useRef<HTMLDivElement>(null), fantasma = useRef<HTMLImageElement>(null), v = useRef<{ t: string; m: string; id: number; x: number; y: number; cogido: boolean; espera: ReturnType<typeof setTimeout> } | null>(null), acaba = useRef(0);
  // Mientras se lleva un mueble, el dedo no desplaza la lista.
  useEffect(() => { const el = caja.current!, f = (e: TouchEvent) => { if (v.current?.cogido) e.preventDefault(); }; el.addEventListener('touchmove', f, { passive: false }); return () => { el.removeEventListener('touchmove', f); clearTimeout(v.current?.espera); }; }, []);
  const pinta = (x: number, y: number) => { const g = fantasma.current; if (g) { g.style.display = 'block'; g.style.transform = `translate(${x - 48}px, ${y - 76}px)`; } };
  const coger = () => { const a = v.current; if (!a || a.cogido) return; a.cogido = true; const u = mini(a.t, a.m); if (fantasma.current && u) fantasma.current.src = u; pinta(a.x, a.y); navigator.vibrate?.(15); llevar(); };
  const fin = (e: React.PointerEvent, bien: boolean) => { const a = v.current; if (!a || a.id !== e.pointerId) return; clearTimeout(a.espera); v.current = null; if (fantasma.current) fantasma.current.style.display = 'none'; if (!a.cogido) return; acaba.current = performance.now(); if (bien) soltar(a.t, a.m, e.clientX, e.clientY); else dejar(); };
  return <><div className="catalogo" ref={caja}>{lista.map((x) => <button key={`${x.tipo}/${x.id}`} draggable={false} onContextMenu={(e) => e.preventDefault()} onClick={() => { if (performance.now() - acaba.current > 400) poner(x.tipo, x.id); }}
    onPointerDown={(e) => { if (e.button > 0 || v.current) return; e.currentTarget.setPointerCapture(e.pointerId); v.current = { t: x.tipo, m: x.id, id: e.pointerId, x: e.clientX, y: e.clientY, cogido: false, espera: setTimeout(coger, e.pointerType === 'mouse' ? 1e6 : 320) }; }}
    onPointerMove={(e) => { const a = v.current; if (!a || a.id !== e.pointerId) return; if (!a.cogido && Math.hypot(e.clientX - a.x, e.clientY - a.y) > 8) { if (e.pointerType === 'mouse') coger(); else { clearTimeout(a.espera); return; } } a.x = a.cogido ? e.clientX : a.x; a.y = a.cogido ? e.clientY : a.y; if (a.cogido) pinta(e.clientX, e.clientY); }}
    onPointerUp={(e) => fin(e, true)} onPointerCancel={(e) => fin(e, false)}>{mini(x.tipo, x.id) ? <img src={mini(x.tipo, x.id)} alt="" draggable={false} /> : <span className="hueco" />}<strong>{x.nombre}</strong>{x.modelo && x.modelo !== x.nombre && <span>{x.modelo}</span>}<span className="tenue">{Math.round(x.ancho * 100)} × {Math.round(x.fondo * 100)} cm</span></button>)}</div>{createPortal(<img ref={fantasma} className="fantasma" alt="" />, document.body)}</>;
}
function Modelos({ m, poner, foto }: { m: Mueble; poner: (id: string) => void; foto: () => void }) {
  const estilo = estiloDe(useAlmacen((s) => s.proyecto)!), l = MODELOS[m.tipo] ?? [], mini = useMiniaturas(l.map((x) => `${m.tipo}/${x.id}`), estilo);
  return <><div className="catalogo">{l.map((x) => <button key={x.id} aria-pressed={(m.modelo ?? '') === x.id} onClick={() => poner(x.id)}>{mini(m.tipo, x.id) ? <img src={mini(m.tipo, x.id)} alt="" /> : <span className="hueco" />}<strong>{x.nombre}</strong></button>)}</div><button className="btn" onClick={foto}><Camera size={20} aria-hidden /> Verlo sobre una foto de mi casa</button></>;
}
/** Color y acabado de cada parte del mueble. */
function Partes({ m, estilo, parte, elegir, cambiar }: { m: Mueble; estilo: Estilo; parte: Parte | null; elegir: (k: Parte) => void; cambiar: Cambiar }) {
  const ps = useMemo(() => { const l = partesDe(m, estilo), pr = PRINCIPAL[m.tipo]; return l.sort((a, b) => +(b[0] === pr) - +(a[0] === pr)); }, [m, estilo]), k = ps.some(([x]) => x === parte) ? parte! : ps[0]?.[0]; if (!k) return null;
  const es = PRINCIPAL[m.tipo] === k, ahora = ps.find(([x]) => x === k)![1], fam = FAMILIA[k], propio = es ? !!m.color : !!m.partes?.[k], ac = m.acabados?.[k];
  return <><div className="chips envuelve" role="group" aria-label="Parte del mueble">{ps.map(([x, c]) => <button key={x} className="chipb partem" aria-pressed={x === k} onClick={() => elegir(x)}><i style={{ background: c }} />{nombreParte(m.tipo, x)}</button>)}</div>
    {fam.length > 0 && <><h3>Material</h3><div className="chips envuelve" role="group" aria-label="Material"><button className="chipb" aria-pressed={!ac} onClick={() => cambiar((d) => { if (d.acabados) delete d.acabados[k]; })}>El habitual</button>{fam.map((a: Acabado) => <button key={a} className="chipb" aria-pressed={ac === a} onClick={() => cambiar((d) => { (d.acabados ??= {})[k] = a; })}>{ACABADOS[a]}</button>)}</div></>}
    <h3>Color</h3><Muestras lista={fam.includes('madera') ? [...MADERAS, ...COLORES.filter(([n]) => !MADERAS.some(([x]) => x === n))] : COLORES} valor={ahora} poner={(x) => cambiar((d) => { if (es) d.color = x; else (d.partes ??= {})[k] = x; }, `color-${k}`)} base={propio ? () => cambiar((d) => { if (es) delete d.color; else delete d.partes![k]; }) : undefined} /></>;
}
/** Medidas y posición exactas, en centímetros. */
function Medidas({ m, p, cambiar }: { m: Mueble; p: Proyecto; cambiar: Cambiar }) {
  const sala = estanciaEn(m, p.estancias), xs = sala?.puntos.map((q) => q.x) ?? [0], ys = sala?.puntos.map((q) => q.y) ?? [0], r = rectangulo(m), x0 = Math.min(...r.map((q) => q.x)), y0 = Math.min(...r.map((q) => q.y));
  const ajusta = (d: Mueble) => Object.assign(d, encajarMueble(p, { ...d }, { x: d.x, y: d.y })), cm = (v: number) => Math.round(v * 100);
  return <>{MEDIDAS[m.tipo] && !modeloDe(m.tipo, m.modelo)?.ancho && <><p className="peq tenue">Medidas habituales en tiendas</p><div className="chips envuelve">{MEDIDAS[m.tipo].map(([n, a, b]) => <button key={n} className="chipb" aria-pressed={Math.abs(m.ancho - a) < 0.005 && Math.abs(m.fondo - b) < 0.005} onClick={() => cambiar((d) => { d.ancho = a; d.fondo = b; ajusta(d); })}>{n}</button>)}</div></>}
    <h3>Tamaño</h3><div className="numeros">{(['ancho', 'fondo', 'alto'] as const).map((x) => <Numero key={x} n={x === 'ancho' ? 'Ancho' : x === 'fondo' ? 'Fondo' : 'Alto'} u="cm" v={cm(m[x])} min={1} max={600} paso={5} pon={(v) => cambiar((d) => { d[x] = v / 100; ajusta(d); }, x)} />)}</div>
    <h3>Posición</h3><div className="numeros"><Numero n="Giro" u="grados" v={Math.round(m.rot)} min={-360} max={720} paso={15} pon={(v) => cambiar((d) => { d.rot = ((v % 360) + 360) % 360; }, 'giro')} /><Numero n="Del suelo" u="cm" v={cm(alturaDe(m))} min={0} max={300} paso={5} pon={(v) => cambiar((d) => { d.z = v / 100; }, 'z')} />
      {sala && <><Numero n="De la izquierda" u="cm" v={cm(x0 - Math.min(...xs))} min={0} max={3000} paso={5} pon={(v) => cambiar((d) => Object.assign(d, moverMueble(p, { ...d }, { x: redondear(d.x + v / 100 - (x0 - Math.min(...xs)), 3), y: d.y })), 'px')} /><Numero n="De arriba" u="cm" v={cm(y0 - Math.min(...ys))} min={0} max={3000} paso={5} pon={(v) => cambiar((d) => Object.assign(d, moverMueble(p, { ...d }, { x: d.x, y: redondear(d.y + v / 100 - (y0 - Math.min(...ys)), 3) })), 'py')} /></>}</div>{sala && <p className="peq tenue">Izquierda y arriba, según el plano de {sala.nombre}.</p>}</>;
}
function Numero({ n, u, v, min, max, paso, pon }: { n: string; u: string; v: number; min: number; max: number; paso: number; pon: (v: number) => void }) {
  const [t, setT] = useState<string | null>(null), lim = (x: number) => Math.max(min, Math.min(max, x)), fin = () => { const x = t === null ? NaN : parseFloat(t.replace(',', '.')); setT(null); if (Number.isFinite(x) && x !== v) pon(lim(x)); };
  return <div className="numero"><span className="peq">{n}</span><div><button className="btn ico" aria-label={`Menos: ${n}`} onClick={() => pon(lim(v - paso))}>−</button><input inputMode="numeric" aria-label={`${n}, en ${u === 'cm' ? 'centímetros' : u}`} value={t ?? v} onFocus={(e) => e.target.select()} onChange={(e) => setT(e.target.value)} onBlur={fin} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /><button className="btn ico" aria-label={`Más: ${n}`} onClick={() => pon(lim(v + paso))}>+</button></div></div>;
}
function Muestras({ valor, poner, base, lista = COLORES }: { lista?: readonly (readonly [string, string])[]; valor?: string; poner: (c: string) => void; base?: () => void }) {
  return <div className="chips envuelve colores">{lista.map(([n, h]) => <button key={h} aria-label={n} title={n} aria-pressed={valor === h} style={{ background: h, color: textoSobre(h) }} onClick={() => poner(h)}>{valor === h && <Check size={20} aria-hidden />}</button>)}<label className="otro">Otro<input type="color" value={valor ?? '#f7f6f2'} onChange={(e) => poner(e.target.value)} aria-label="Otro color" /></label>{base && <button className="chipb" style={{ width: 'auto' }} onClick={base}>El del estilo</button>}</div>;
}
const muestrasSuelo = new Map<Suelo, string>();
/** Una imagen y no un lienzo: algunos navegadores dejan de pintar la vista 3D si tiene otros lienzos encima. */
function MuestraSuelo({ s }: { s: Suelo }) {
  let u = muestrasSuelo.get(s);
  if (!u) { const c = document.createElement('canvas'); c.width = c.height = 88; c.getContext('2d')?.drawImage(texturaSuelo(s).image as HTMLCanvasElement, 0, 0, 560, 560, 0, 0, 88, 88); u = c.toDataURL('image/jpeg', 0.85); muestrasSuelo.set(s, u); }
  return <img src={u} alt="" />;
}
