/** Editor 2D. Internamente el lienzo usa centímetros; el modelo, metros. */
import { DoorOpen, FileUp, Hand, Keyboard, Maximize, MousePointer2, Pentagon, Plus, Ruler, Scaling, Square, AppWindow, ZoomIn, ZoomOut, BrickWall } from 'lucide-react';
import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Arrow, Circle, Group, Image as Imagen, Layer, Line, Rect, Shape, Stage, Text } from 'react-konva';
import { useAlmacen, type Coleccion, type Seleccion } from '../../datos/almacen';
import { ErrorArchivo, prepararPlano } from '../../datos/archivos';
import { guardarBlob } from '../../datos/bd';
import { COLOR_RED, ELECTRICOS, ficha, textoSobre } from '../../dominio/catalogo';
import { moverMueble } from '../../dominio/diseno';
import { colorDe, estiloDe } from '../../dominio/estilos';
import { sugerirCircuito } from '../../dominio/electricidad';
import { conectados, diametroSugerido } from '../../dominio/fontaneria';
import { ajustar, centroide, dist, ladoPuerta, limites, longitud, medirEstancia, proyectar, redondear, estanciaSolapada } from '../../dominio/geometria';
import { DATOS_CIRCUITO } from '../../dominio/normativa';
import { escenaEnPaso, PASOS } from '../../dominio/simulacion';
import { nuevoId, type Mueble, type Pared, type Proyecto, type Punto, type Red, type TipoElectrico } from '../../dominio/tipos';
import { Dialogo, Nota, Numero, Selector, useBlob } from '../componentes';
import { Lateral } from './Lateral';
import { borrarElemento, TODAS, useColores, useImagen, type Capas } from './util';

const K = 100;
const HERR = [
  { id: 'sel', nombre: 'Elegir', tecla: 'V', I: MousePointer2 }, { id: 'mano', nombre: 'Mover vista', tecla: 'H', I: Hand }, { id: 'pared', nombre: 'Pared', tecla: 'P', I: BrickWall },
  { id: 'rect', nombre: 'Habitación', tecla: 'E', I: Square }, { id: 'poli', nombre: 'Habitación irregular', tecla: 'G', I: Pentagon }, { id: 'puerta', nombre: 'Puerta', tecla: 'D', I: DoorOpen },
  { id: 'ventana', nombre: 'Ventana', tecla: 'W', I: AppWindow }, { id: 'medir', nombre: 'Medir', tecla: 'M', I: Ruler },
] as const;
const DOS_PUNTOS = ['pared', 'rect', 'medir', 'calibrar'];
const encadena = (h: string) => h === 'poli' || h.startsWith('t:');
const GUIA: Record<string, string> = {
  pared: 'Toca el inicio y el final. La siguiente pared continúa desde ahí.', rect: 'Toca dos esquinas opuestas de la habitación.', poli: 'Toca cada esquina y termina en la primera.', puerta: 'Toca la pared donde va la puerta.', ventana: 'Toca la pared donde va la ventana.',
  medir: 'Toca dos puntos para medir la distancia.', calibrar: 'Toca los dos extremos de una medida que conozcas, por ejemplo una pared acotada.',
};
const guiaDe = (h: string) => GUIA[h] ?? (h.startsWith('t:') ? 'Toca cada cambio de dirección y pulsa Terminar.' : h.startsWith('e:') ? 'Toca dónde va. Puedes colocar varios seguidos.' : 'Toca dónde va.');
const n2 = (n: number) => redondear(n).toLocaleString('es-ES', { minimumFractionDigits: 2 });
const fino = matchMedia('(pointer: fine)').matches;
/** La capa elegida se mantiene al cambiar de pantalla. */
let capasGuardadas: Capas = TODAS;

export default function VistaPlano() {
  const { proyecto, seleccion: sel, editar, seleccionar, avisar } = useAlmacen(), p = proyecto!;
  const c = useColores(), caja = useRef<HTMLDivElement>(null), escenario = useRef<Konva.Stage>(null), archivo = useRef<HTMLInputElement>(null);
  const [tam, setTam] = useState({ w: 0, h: 0 }), [v, setV] = useState({ x: 0, y: 0, z: 1 });
  const [herr, setHerr] = useState('sel'), [pts, setPts] = useState<Punto[]>([]), [cursor, setCursor] = useState<Punto | null>(null), [medida, setMedida] = useState<[Punto, Punto] | null>(null);
  const [iman, setIman] = useState(true), [capas, setCapasE] = useState(capasGuardadas), [paso, setPaso] = useState<number | null>(null), [lateral, setLateral] = useState(false);
  const [calibra, setCalibra] = useState<{ a: Punto; b: Punto; real: number } | null>(null), [ayuda, setAyuda] = useState(false), [subiendo, setSubiendo] = useState(false), [pdf, setPdf] = useState<{ f: File; paginas: number; pagina: number } | null>(null);
  const fondo = useImagen(useBlob(p.fondo?.blobId)), gesto = useRef<{ x: number; y: number; nuevo: boolean } | null>(null), multi = useRef<{ d: number; cx: number; cy: number } | null>(null), arrastre = useRef<string[]>([]);
  const setCapas = (x: Capas) => { capasGuardadas = x; setCapasE(x); };

  const elegir = useCallback((h: string) => { setHerr(h); setPts([]); setMedida(null); if (h !== 'sel') seleccionar(null); if (!fino && h !== 'sel') setLateral(false); }, [seleccionar]);

  const encajar = useCallback((w: number, h: number) => {
    const q = useAlmacen.getState().proyecto, l = (q && limites(q)) ?? { x0: -1, y0: -1, x1: 9, y1: 7 };
    const z = Math.min(4, Math.max(0.05, Math.min(w / ((l.x1 - l.x0 + 1.2) * K), h / ((l.y1 - l.y0 + 1.6) * K))));
    setV({ z, x: w / 2 - ((l.x0 + l.x1) / 2) * K * z, y: h / 2 - ((l.y0 + l.y1) / 2) * K * z });
  }, []);
  useEffect(() => {
    let primera = true;
    const o = new ResizeObserver(([e]) => { const { width: w, height: h } = e.contentRect; if (!w || !h) return; setTam({ w, h }); if (primera) { primera = false; encajar(w, h); } });
    o.observe(caja.current!); return () => o.disconnect();
  }, [encajar]);
  const zoom = useCallback((k: number, cx = tam.w / 2, cy = tam.h / 2) => setV((a) => { const z = Math.min(8, Math.max(0.05, a.z * k)), r = z / a.z; return { z, x: cx - (cx - a.x) * r, y: cy - (cy - a.y) * r }; }), [tam]);

  // ---------- Dibujo ----------
  const libre = (): Punto | null => { const q = escenario.current?.getPointerPosition(); return q ? { x: (q.x - v.x) / v.z / K, y: (q.y - v.y) / v.z / K } : null; };
  const ajusta = (q: Punto, desde?: Punto) => (herr === 'calibrar' ? q : iman ? ajustar(q, p.paredes, { rejilla: 0.05, tolerancia: Math.min(0.3, 14 / (v.z * K)), desde }) : { x: redondear(q.x, 3), y: redondear(q.y, 3) });

  const nuevaPared = (a: Punto, b: Punto) => editar((d) => { d.paredes.push({ id: nuevoId(), a, b, grosor: 0.1, altura: d.vivienda.alturaTecho, tipo: 'desconocida', estado: 'existente' }); });
  const nuevaEstancia = (puntos: Punto[], segura = false) => {
    // Al mover el plano con el dedo es fácil dibujar una habitación encima de otra sin querer.
    const ya = !segura && estanciaSolapada(puntos, p.estancias);
    if (ya) { elegir('sel'); avisar(`Ahí ya está «${ya.nombre}». No he creado otra habitación.`, 'ok', { texto: 'Crearla igual', fn: () => nuevaEstancia(puntos, true) }); return; }
    const id = nuevoId();
    editar((d) => { d.estancias.push({ id, nombre: `Habitación ${d.estancias.length + 1}`, tipo: 'otro', puntos, suelo: 'madera', colorPared: '#f3efe6', sueloAntes: 'gres-gris', colorParedAntes: '#d9cfb8' }); });
    elegir('sel'); seleccionar({ col: 'estancias', id });
  };
  const completar = (b: Punto, porArrastre: boolean) => {
    const a = pts[0];
    if (!a || dist(a, b) < 0.05) return;
    if (herr === 'pared') { nuevaPared(a, b); setPts(porArrastre ? [] : [b]); }
    else if (herr === 'rect') { if (Math.abs(a.x - b.x) < 0.2 || Math.abs(a.y - b.y) < 0.2) return; nuevaEstancia([a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]); }
    else if (herr === 'medir') { setMedida([a, b]); setPts([]); }
    else { setCalibra({ a, b, real: redondear(dist(a, b)) }); setPts([]); }
  };
  const terminar = (lista = pts) => {
    if (herr === 'poli') { if (lista.length >= 3) nuevaEstancia(lista); else avisar('Una habitación necesita al menos tres esquinas.', 'error'); return; }
    if (herr.startsWith('t:') && lista.length >= 2) {
      const red = herr.slice(2) as Red, id = nuevoId();
      editar((d) => {
        const t = { id, red, puntos: lista, material: red === 'desague' ? 'PVC' as const : 'PEX' as const, diametro: 20, pendiente: 2.5, altura: { fria: 0.05, caliente: 0.15, desague: -0.05 }[red] };
        const ap = conectados(t, d);
        t.diametro = Math.max(...(ap.length ? ap.map((m) => diametroSugerido(red, m)) : [diametroSugerido(red)]));
        d.tuberias.push(t);
      });
    }
    setPts([]);
  };
  const colocar = (h: string, q: Punto) => {
    if (h === 'puerta' || h === 'ventana') {
      const w = p.paredes.map((x) => ({ x, r: proyectar(q, x.a, x.b) })).sort((a, b) => a.r.d - b.r.d)[0], L = w && dist(w.x.a, w.x.b);
      if (!w || w.r.d > 0.4) { avisar('Toca encima de una pared.', 'error'); return; }
      const ancho = Math.min(h === 'puerta' ? 0.8 : 1.2, L * 0.9), id = nuevoId(), m = ancho / 2 / L;
      editar((d) => { d.huecos.push({ id, paredId: w.x.id, tipo: h, pos: Math.min(1 - m, Math.max(m, w.r.t)), ancho, alto: h === 'puerta' ? 2.05 : 1.2, antepecho: h === 'puerta' ? 0 : 1 }); });
      return;
    }
    const [t, tipo] = [h.slice(0, 2), h.slice(2)], r = { x: redondear(q.x), y: redondear(q.y) }, id = nuevoId();
    if (t === 'e:') editar((d) => { const e = { id, tipo: tipo as TipoElectrico, ...r, altura: tipo === 'luz' ? d.vivienda.alturaTecho - 0.05 : ELECTRICOS[tipo as TipoElectrico].altura, circuito: null }; d.electricos.push({ ...e, circuito: sugerirCircuito(d, e) }); });
    else if (t === 'm:') { const f = ficha(tipo); editar((d) => { const x = { id, tipo, ...r, ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot: 0 }; d.muebles.push({ ...x, ...moverMueble(p, x, r) }); }); elegir('sel'); seleccionar({ col: 'muebles', id }); }
    else if (t === 'k:') { editar((d) => { const x = d.tareas.find((y) => y.id === tipo); if (x) x.pos = r; }); elegir('sel'); seleccionar({ col: 'tareas', id: tipo }); }
  };

  const abajo = (e: KonvaEventObject<PointerEvent>) => {
    if (!e.evt.isPrimary || e.evt.button > 0) return;
    const q = libre(); if (!q) return;
    gesto.current = { x: e.evt.clientX, y: e.evt.clientY, nuevo: pts.length === 0 };
    if (DOS_PUNTOS.includes(herr) && !pts.length) { setPts([ajusta(q)]); setMedida(null); }
    setCursor(ajusta(q, pts[pts.length - 1]));
  };
  const mueve = () => { if (multi.current || herr === 'sel' || herr === 'mano') return; const q = libre(); if (q) setCursor(ajusta(q, pts[pts.length - 1])); };
  const arriba = (e: KonvaEventObject<PointerEvent>) => {
    const g = gesto.current; gesto.current = null;
    if (!g || multi.current || !e.evt.isPrimary) return;
    const q = libre(); if (!q) return;
    const mov = Math.hypot(e.evt.clientX - g.x, e.evt.clientY - g.y), b = ajusta(q, pts[pts.length - 1]);
    if (herr === 'sel') { if (mov < 6 && e.target === e.target.getStage()) seleccionar(null); return; }
    if (herr === 'mano') return;
    if (DOS_PUNTOS.includes(herr)) { if (!g.nuevo) completar(b, false); else if (mov > 12) completar(b, true); return; }
    if (mov > 12) return;
    if (encadena(herr)) {
      if (herr === 'poli' && pts.length >= 3 && dist(b, pts[0]) < 0.2) { terminar(); return; }
      if (!pts.length || dist(b, pts[pts.length - 1]) > 0.02) setPts([...pts, b]);
      return;
    }
    colocar(herr, b);
  };
  // Dos dedos: zoom y desplazamiento, en cualquier herramienta.
  const tactil = (e: KonvaEventObject<TouchEvent>) => {
    const t = e.evt.touches; if (t.length < 2) return;
    e.evt.preventDefault(); escenario.current?.stopDrag();
    const r = caja.current!.getBoundingClientRect(), cx = (t[0].clientX + t[1].clientX) / 2 - r.left, cy = (t[0].clientY + t[1].clientY) / 2 - r.top, d = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const m = multi.current;
    if (!m) { if (gesto.current?.nuevo) setPts([]); gesto.current = null; }
    else setV((a) => { const z = Math.min(8, Math.max(0.05, (a.z * d) / m.d)), k = z / a.z; return { z, x: cx - (m.cx - a.x) * k, y: cy - (m.cy - a.y) * k }; });
    multi.current = { d, cx, cy };
  };

  // ---------- Teclado ----------
  const mandos = useRef({ terminar, elegir, zoom }); mandos.current = { terminar, elegir, zoom };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useAlmacen.getState(), k = e.key, m = mandos.current;
      if (k === 'Escape') { setPts((x) => { if (!x.length) m.elegir('sel'); return []; }); setMedida(null); }
      else if (k === 'Enter' && encadena(herr) && !(e.target as HTMLElement).closest('button, a')) m.terminar();
      else if (k === '+') m.zoom(1.25); else if (k === '-') m.zoom(0.8); else if (k === '?') setAyuda(true);
      else if ((k === 'Delete' || k === 'Backspace') && s.seleccion) { const x = s.seleccion; s.editar((d) => borrarElemento(d, x)); s.seleccionar(null); s.avisar('Elemento borrado.', 'ok', { texto: 'Deshacer', fn: s.deshacer }); }
      else if (k.toLowerCase() === 'r' && s.seleccion?.col === 'muebles') { const { id } = s.seleccion; s.editar((d) => { const x = d.muebles.find((y) => y.id === id); if (x) x.rot = (x.rot + 90) % 360; }); }
      else if (k.startsWith('Arrow') && s.seleccion && !(e.target as HTMLElement).closest('[role=tablist]')) {
        const paso = e.shiftKey ? 0.5 : 0.05, dx = k === 'ArrowLeft' ? -paso : k === 'ArrowRight' ? paso : 0, dy = k === 'ArrowUp' ? -paso : k === 'ArrowDown' ? paso : 0, x = s.seleccion;
        e.preventDefault(); s.editar((d) => desplazar(d, x, dx, dy), `flecha-${x.id}`);
      } else { const h = HERR.find((x) => x.tecla.toLowerCase() === k.toLowerCase()); if (h) m.elegir(h.id); }
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, [herr]);

  // ---------- Plano de fondo ----------
  const subir = async (f: File, pagina?: number) => {
    setSubiendo(true); setPdf(null);
    try {
      const r = await prepararPlano(f, pagina);
      if (r.paginas > 1 && !pagina) { setPdf({ f, paginas: r.paginas, pagina: 1 }); return; }
      const id = nuevoId(); await guardarBlob(p.id, id, r.blob);
      editar((d) => { d.fondo = { blobId: id, anchoPx: r.ancho, altoPx: r.alto, x: 0, y: 0, metrosPorPx: 10 / r.ancho, opacidad: 0.6, calibrado: false }; });
      encajar(tam.w, tam.h); elegir('calibrar');
    } catch (e) { console.error(e); avisar(e instanceof ErrorArchivo ? e.message : 'No se ha podido guardar el plano. Puede faltar espacio en el dispositivo.', 'error'); } finally { setSubiendo(false); }
  };
  const calibrar = () => {
    if (!calibra) return;
    const { a, b, real } = calibra, k = real / dist(a, b);
    editar((d) => { const f = d.fondo; if (!f) return; f.metrosPorPx *= k; f.x = a.x - (a.x - f.x) * k; f.y = a.y - (a.y - f.y) * k; f.calibrado = true; });
    setCalibra(null); encajar(tam.w, tam.h); elegir('pared'); avisar('Escala lista. Ya puedes calcar las paredes.');
  };

  // ---------- Pintado ----------
  const esc = useMemo(() => (paso === null ? null : escenaEnPaso(p, paso)), [p, paso]);
  const paredes = esc?.paredes ?? p.paredes, huecos = esc?.huecos ?? p.huecos, activo = herr === 'sel';
  const verInst = !esc || esc.instalaciones, verMueb = !esc || esc.muebles, px = 1 / v.z;
  const marcado = (col: Coleccion, id: string) => sel?.col === col && sel.id === id;
  const elige = (col: Coleccion, id: string) => (activo ? { onClick: () => seleccionar({ col, id }), onTap: () => seleccionar({ col, id }) } : {});
  const arrastrable = (col: Coleccion, id: string) => activo && paso === null && (fino || marcado(col, id));
  /** Al soltar, traslada el elemento lo que se ha movido el nodo. */
  const soltar = (s: Seleccion) => (e: KonvaEventObject<DragEvent>) => { e.cancelBubble = true; const n = e.target, r = (x: number) => (iman ? Math.round(x / 5) * 5 : x) / K, dx = r(n.x()), dy = r(n.y()); n.position({ x: 0, y: 0 }); if (dx || dy) editar((d) => desplazar(d, s, dx, dy)); seleccionar(s); };
  const comunes = (col: Coleccion, id: string) => ({ ...elige(col, id), draggable: arrastrable(col, id), onDragEnd: soltar({ col, id }) });

  /** Extremos que se mueven juntos al arrastrar una esquina compartida. */
  const juntos = (q: Punto) => [
    ...p.paredes.flatMap((w) => (['a', 'b'] as const).filter((k) => dist(w[k], q) < 0.02).map((k) => `p|${w.id}|${k}`)),
    ...p.estancias.flatMap((e) => e.puntos.flatMap((x, i) => (dist(x, q) < 0.02 ? [`e|${e.id}|${i}`] : []))),
  ];
  const tirador = (q: Punto, clave: string, inicio: () => string[], quieto?: Punto) => (
    <Circle key={clave} x={q.x * K} y={q.y * K} radius={(fino ? 7 : 12) * px} fill={c.marca} stroke={c.tinta} strokeWidth={1.5 * px} draggable hitStrokeWidth={16 * px}
      onDragStart={(e) => { e.cancelBubble = true; arrastre.current = inicio(); }}
      onDragMove={(e) => {
        e.cancelBubble = true;
        const claves = arrastre.current, otras = p.paredes.filter((w) => !claves.some((x) => x.includes(w.id))), bruto = { x: e.target.x() / K, y: e.target.y() / K };
        const n = iman ? ajustar(bruto, otras, { rejilla: 0.05, tolerancia: Math.min(0.2, 10 / (v.z * K)), desde: quieto }) : bruto;
        e.target.position({ x: n.x * K, y: n.y * K });
        editar((d) => { for (const x of claves) { const [t, id, i] = x.split('|'); if (t === 'p') { const w = d.paredes.find((y) => y.id === id); if (w) w[i as 'a' | 'b'] = { ...n }; } else { const o = (t === 'e' ? d.estancias : d.tuberias).find((y) => y.id === id); if (o) o.puntos[+i] = { ...n }; } } }, `tirador-${clave}`);
      }} onDragEnd={(e) => { e.cancelBubble = true; }} />
  );
  const cota = (a: Punto, b: Punto, clave: string) => { const t = `${n2(dist(a, b))} m`, an = t.length * 7.6 + 12; return <Group key={clave} x={((a.x + b.x) / 2) * K} y={((a.y + b.y) / 2) * K} scaleX={px} scaleY={px} listening={false}><Rect x={-an / 2} y={-28} width={an} height={22} fill={c.tinta} cornerRadius={4} /><Text x={-an / 2} y={-23} width={an} align="center" text={t} fontSize={13} fontFamily="Atkinson Hyperlegible Next Variable" fill={c.superficie} /></Group>; };
  const colorPared = (w: Pared) => (paso !== null ? c.muro : w.estado === 'demoler' ? c.error : w.estado === 'nuevo' ? c.bien : c.muro);
  const selPared = sel?.col === 'paredes' ? p.paredes.find((w) => w.id === sel.id) : undefined, selEst = sel?.col === 'estancias' ? p.estancias.find((e) => e.id === sel.id) : undefined, selTub = sel?.col === 'tuberias' ? p.tuberias.find((t) => t.id === sel.id) : undefined;
  const previa = cursor && herr === 'rect' && pts[0] ? [pts[0], { x: cursor.x, y: pts[0].y }, cursor, { x: pts[0].x, y: cursor.y }, pts[0]] : cursor && (pts.length || !DOS_PUNTOS.includes(herr)) ? [...pts, cursor] : pts;
  const dibuja = herr !== 'sel' && herr !== 'mano', plana = (q: Punto[]) => q.flatMap((x) => [x.x * K, x.y * K]);
  const vacio = !p.fondo && !p.paredes.length && !p.estancias.length && !p.muebles.length && !p.electricos.length && !p.tuberias.length;
  const alCentro = () => {
    const q = { x: redondear((tam.w / 2 - v.x) / v.z / K, 1), y: redondear((tam.h / 2 - v.y) / v.z / K, 1) };
    if (herr === 'pared') { nuevaPared({ x: q.x - 1.5, y: q.y }, { x: q.x + 1.5, y: q.y }); seleccionar({ col: 'paredes', id: useAlmacen.getState().proyecto!.paredes.at(-1)!.id }); setHerr('sel'); }
    else if (herr === 'rect') nuevaEstancia([{ x: q.x - 1.5, y: q.y - 1.5 }, { x: q.x + 1.5, y: q.y - 1.5 }, { x: q.x + 1.5, y: q.y + 1.5 }, { x: q.x - 1.5, y: q.y + 1.5 }]);
    else colocar(herr, q);
  };

  return (
    <>
      <h1 className="oculto">Plano</h1>
      <div className="herramientas" role="toolbar" aria-label="Herramientas del plano">
        <button className="btn solomovil" aria-expanded={lateral} onClick={() => { seleccionar(null); setLateral(!lateral); }}><Plus size={18} aria-hidden /> Añadir</button>
        {HERR.map((h) => <button key={h.id} className="btn plano" aria-pressed={herr === h.id} title={`${h.nombre} (${h.tecla})`} onClick={() => elegir(h.id)}><h.I size={18} aria-hidden /><span className={['mano', 'poli'].includes(h.id) ? 'oculto' : ''}>{h.nombre}</span></button>)}
        <span className="sep" />
        <button className="btn plano" disabled={subiendo} onClick={() => archivo.current!.click()}><FileUp size={18} aria-hidden /> {subiendo ? 'Preparando…' : p.fondo ? 'Cambiar plano' : 'Subir plano'}</button>
        <input ref={archivo} type="file" accept="image/*,application/pdf" hidden aria-label="Foto o PDF del plano" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void subir(f); }} />
        {p.fondo && <><button className="btn plano" aria-pressed={herr === 'calibrar'} onClick={() => elegir('calibrar')}><Scaling size={18} aria-hidden /> Calibrar</button>
          <label className="fila peq" style={{ flex: 'none' }}>Opacidad <input type="range" min={0} max={1} step={0.05} value={p.fondo.opacidad} style={{ width: 90 }} onChange={(e) => editar((d) => { if (d.fondo) d.fondo.opacidad = +e.target.value; }, 'opacidad')} /></label></>}
        <span className="sep" />
        <label className="fila peq" style={{ flex: 'none' }}><input type="checkbox" checked={iman} onChange={(e) => setIman(e.target.checked)} /> Imán</label>
        <div style={{ width: 190, flex: 'none' }}><Selector oculta etiqueta="Fase de la obra" valor={paso === null ? '' : String(paso)} opciones={[['', 'Editar todo'], ...PASOS.map((x, i) => [String(i), `Fase: ${x.nombre}`] as const)]} onCambio={(x) => { setPaso(x === '' ? null : +x); if (x !== '') elegir('sel'); }} /></div>
        <button className="btn plano ico" onClick={() => setAyuda(true)} aria-label="Atajos de teclado" title="Atajos (?)"><Keyboard size={18} /></button>
      </div>
      {p.fondo && !p.fondo.calibrado && herr !== 'calibrar' && <div className="nota aviso" style={{ borderRadius: 0 }}><span className="crece">El plano no tiene escala: las medidas aún no son reales.</span><button className="btn" onClick={() => elegir('calibrar')}>Calibrar</button></div>}
      <div className="lienzo">
        <div ref={caja} className="zona" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }} onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0]; if (f) { void subir(f); return; }
          const h = e.dataTransfer.getData('text/plain'); if (!/^[em]:/.test(h)) return;
          escenario.current!.setPointersPositions(e.nativeEvent); const q = libre(); if (q) colocar(h, q);
        }} style={{ cursor: herr === 'mano' ? 'grab' : dibuja ? 'crosshair' : 'default' }}>
          {tam.w > 0 && <div role="img" aria-label={`Plano con ${p.paredes.length} paredes y ${p.estancias.length} habitaciones. Usa la lista de elementos para elegirlos con el teclado.`}><Stage ref={escenario} width={tam.w} height={tam.h} x={v.x} y={v.y} scaleX={v.z} scaleY={v.z} draggable={!dibuja}
            onDragEnd={(e) => { if (e.target === e.target.getStage()) setV((a) => ({ ...a, x: e.target.x(), y: e.target.y() })); }}
            onPointerDown={abajo} onPointerMove={mueve} onPointerUp={arriba} onTouchMove={tactil} onTouchEnd={(e) => { if (e.evt.touches.length === 0) multi.current = null; }}
            onWheel={(e) => { e.evt.preventDefault(); const q = escenario.current!.getPointerPosition(); zoom(Math.exp(-Math.max(-60, Math.min(60, e.evt.deltaY)) / 300), q?.x, q?.y); }}>
            <Layer listening={activo}>
              <Rejilla v={v} tam={tam} c={c} />
              {fondo && p.fondo && <Imagen image={fondo} x={p.fondo.x * K} y={p.fondo.y * K} width={p.fondo.anchoPx * p.fondo.metrosPorPx * K} height={p.fondo.altoPx * p.fondo.metrosPorPx * K} opacity={p.fondo.opacidad} listening={false} />}
              {capas.arquitectura && p.estancias.map((e) => {
                const nuevo = !esc || esc.acabadosNuevos;
                return <Line key={e.id} {...elige('estancias', e.id)} points={plana(e.puntos)} closed fill={nuevo ? e.colorPared : e.colorParedAntes} opacity={p.fondo ? 0.35 : 0.55} stroke={marcado('estancias', e.id) ? c.primario : undefined} strokeWidth={3 * px} />;
              })}
              {p.muebles.map((m) => {
                const f = ficha(m.tipo), capa = f.capa === 'mobiliario' ? capas.mobiliario : capas.fontaneria; if (!capa || (!verMueb && !['bajante', 'llave'].includes(m.tipo))) return null;
                return <Group key={m.id} {...comunes('muebles', m.id)}><Group x={m.x * K} y={m.y * K} rotation={m.rot}><Rect x={(-m.ancho / 2) * K} y={(-m.fondo / 2) * K} width={m.ancho * K} height={m.fondo * K} fill={colorDe(m, estiloDe(p))} opacity={m.tipo === 'alfombra' ? 0.7 : 1} stroke={marcado('muebles', m.id) ? c.primario : '#5b6b70'} strokeWidth={(marcado('muebles', m.id) ? 3 : 1) * px} cornerRadius={m.tipo === 'mesa-redonda' || m.tipo === 'planta' || m.tipo === 'lampara-pie' ? (m.ancho / 2) * K : m.tipo === 'inodoro' || m.tipo === 'banera' ? 14 : m.tipo === 'sofa' || m.tipo === 'sillon' ? 9 : 3} />
                  <Detalle m={m} />
                  {m.tipo === 'inodoro' && <Circle y={6} radius={12} stroke="#5b6b70" strokeWidth={1} />}{(m.tipo === 'ducha' || m.tipo === 'banera' || m.tipo === 'fregadero' || m.tipo === 'lavabo') && <Circle radius={5} stroke="#5b6b70" strokeWidth={1} />}
                  {m.ancho * v.z > 0.55 && m.fondo > 0.3 && !['silla', 'inodoro', 'alfombra', 'planta', 'lampara-pie', 'mesita', 'taburete', 'mueble-alto', 'termo'].includes(m.tipo) && <Text rotation={((m.rot % 360) + 360) % 360 > 90 && ((m.rot % 360) + 360) % 360 < 270 ? 180 : 0} width={m.ancho * K} offsetX={(m.ancho / 2) * K} offsetY={m.tipo === 'fregadero' ? 20 : 5} align="center" text={f.corto ?? f.nombre} fontSize={9} fill={textoSobre(colorDe(m, estiloDe(p)))} listening={false} />}</Group></Group>;
              })}
              {capas.arquitectura && paredes.map((w) => <Line key={w.id} points={plana([w.a, w.b])} stroke={marcado('paredes', w.id) ? c.primario : colorPared(w)} strokeWidth={w.grosor * K} lineCap="square" opacity={p.fondo ? 0.75 : 1} dash={w.estado === 'demoler' && paso === null ? [16, 14] : undefined} hitStrokeWidth={Math.max(w.grosor * K, 18 * px)} {...comunes('paredes', w.id)} />)}
              {capas.arquitectura && huecos.map((h) => {
                const w = p.paredes.find((x) => x.id === h.paredId); if (!w) return null;
                const L = dist(w.a, w.b), g = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI, an = h.ancho * K, gr = w.grosor * K, lado = ladoPuerta(w, h, p.estancias), col = marcado('huecos', h.id) ? c.primario : c.tinta;
                return <Group key={h.id} x={(w.a.x + (w.b.x - w.a.x) * h.pos) * K} y={(w.a.y + (w.b.y - w.a.y) * h.pos) * K} rotation={g} {...elige('huecos', h.id)} draggable={arrastrable('huecos', h.id)}
                  onDragMove={(e) => { e.cancelBubble = true; const r = proyectar({ x: e.target.x() / K, y: e.target.y() / K }, w.a, w.b), m = Math.min(0.5, h.ancho / 2 / L), t = Math.min(1 - m, Math.max(m, r.t)); e.target.position({ x: (w.a.x + (w.b.x - w.a.x) * t) * K, y: (w.a.y + (w.b.y - w.a.y) * t) * K }); }}
                  onDragEnd={(e) => { e.cancelBubble = true; const t = proyectar({ x: e.target.x() / K, y: e.target.y() / K }, w.a, w.b).t; editar((d) => { const x = d.huecos.find((y) => y.id === h.id); if (x) x.pos = t; }); seleccionar({ col: 'huecos', id: h.id }); }}>
                  <Rect x={-an / 2} y={-gr / 2 - 1} width={an} height={gr + 2} fill={c.plano} stroke={col} strokeWidth={1.5 * px} hitStrokeWidth={14 * px} />
                  {h.tipo === 'ventana' ? <Line points={[-an / 2, 0, an / 2, 0]} stroke={col} strokeWidth={1.5 * px} /> : <><Line points={[-an / 2, 0, -an / 2, -an * lado]} stroke={col} strokeWidth={2.5 * px} /><Shape stroke={col} strokeWidth={px} listening={false} sceneFunc={(x, s) => { x.beginPath(); x.arc(-an / 2, 0, an, (-Math.PI / 2) * lado, 0, lado < 0); x.strokeShape(s); }} /></>}
                </Group>;
              })}
              {capas.arquitectura && p.estancias.map((e) => { const q = centroide(e.puntos); return <Text key={e.id} x={q.x * K - 90} y={q.y * K - 16} width={180} align="center" text={`${e.nombre}\n${n2(medirEstancia(e, p).suelo)} m²`} fontSize={14} lineHeight={1.25} fontStyle="600" fontFamily="Atkinson Hyperlegible Next Variable" fill="#14252b" stroke="#ffffffcc" strokeWidth={3.5} fillAfterStrokeEnabled listening={false} />; })}
              {capas.fontaneria && verInst && p.tuberias.map((t) => { const m = marcado('tuberias', t.id), P = { points: plana(t.puntos), stroke: COLOR_RED[t.red], strokeWidth: Math.max(t.diametro / 14, 3) + (m ? 3 : 0), hitStrokeWidth: 16 * px, lineJoin: 'round' as const, ...comunes('tuberias', t.id) }; return t.red === 'desague' ? <Arrow key={t.id} {...P} fill={COLOR_RED[t.red]} pointerLength={9} pointerWidth={9} dash={[14, 6]} /> : <Line key={t.id} {...P} />; })}
              {capas.electricidad && verInst && p.electricos.map((e) => { const col = e.circuito ? DATOS_CIRCUITO[e.circuito].color : '#5b6b70', m = marcado('electricos', e.id); return <Group key={e.id} {...comunes('electricos', e.id)}><Group x={e.x * K} y={e.y * K}>{e.tipo === 'cuadro' ? <Rect x={-14} y={-10} width={28} height={20} fill="#5b6b70" stroke={m ? c.primario : '#fff'} strokeWidth={m ? 4 : 1} /> : <Circle radius={10} fill={col} stroke={m ? c.primario : '#fff'} strokeWidth={m ? 4 : 1} hitStrokeWidth={10 * px} />}<Text x={-14} y={-4.5} width={28} align="center" text={ELECTRICOS[e.tipo].siglas} fontSize={9.5} fontStyle="bold" fill={e.tipo === 'cuadro' ? '#fff' : textoSobre(col)} listening={false} /></Group></Group>; })}
              {capas.tareas && p.tareas.map((t) => t.pos && <Group key={t.id} {...comunes('tareas', t.id)}><Group x={t.pos.x * K} y={t.pos.y * K}><Line points={[0, 0, -9, -18, 9, -18]} closed fill={c.marca} stroke={c.tinta} strokeWidth={1} /><Circle y={-22} radius={11} fill={c.marca} stroke={c.tinta} strokeWidth={marcado('tareas', t.id) ? 3 : 1} /><Text x={-10} y={-27} width={20} align="center" text={t.estado === 'hecha' ? '✓' : '!'} fontSize={12} fontStyle="bold" fill="#14252b" listening={false} /></Group></Group>)}
              {paso === null && activo && selPared && <>{cota(selPared.a, selPared.b, 'cs')}{tirador(selPared.a, 'a', () => juntos(selPared.a), selPared.b)}{tirador(selPared.b, 'b', () => juntos(selPared.b), selPared.a)}</>}
              {paso === null && activo && selEst?.puntos.map((q, i) => tirador(q, `e${i}`, () => [`e|${selEst.id}|${i}`]))}
              {paso === null && activo && selTub?.puntos.map((q, i) => tirador(q, `t${i}`, () => [`t|${selTub.id}|${i}`]))}
            </Layer>
            <Layer listening={false}>
              {dibuja && previa.length > 1 && <><Line points={plana(previa)} stroke={herr.startsWith('t:') ? COLOR_RED[herr.slice(2) as Red] : c.primario} strokeWidth={herr === 'pared' ? 10 : 3 * px} opacity={0.75} dash={herr === 'pared' ? undefined : [8 * px, 5 * px]} />{herr === 'rect' ? <>{cota(previa[0], previa[1], 'r1')}{cota(previa[1], previa[2], 'r2')}</> : cota(previa[previa.length - 2], previa[previa.length - 1], 'cp')}</>}
              {medida && <><Line points={plana(medida)} stroke={c.primario} strokeWidth={2 * px} />{cota(...medida, 'cm')}</>}
              {dibuja && [...pts, ...(cursor ? [cursor] : [])].map((q, i) => <Circle key={i} x={q.x * K} y={q.y * K} radius={5 * px} fill={c.marca} stroke={c.tinta} strokeWidth={px} />)}
            </Layer>
          </Stage></div>}
          {dibuja && <div className="guia"><div role="status"><span>{guiaDe(herr)}{herr.startsWith('t:') && pts.length > 1 && ` Llevas ${n2(longitud(pts))} m.`}</span>
            {encadena(herr) && pts.length > 1 && <button className="btn pri" onClick={() => terminar()}>Terminar</button>}
            {!encadena(herr) && !['medir', 'calibrar', 'puerta', 'ventana'].includes(herr) && !pts.length && <button className="btn soloancho" onClick={alCentro}>Poner en el centro</button>}
            <button className="btn" onClick={() => { if (pts.length) setPts([]); else elegir('sel'); }}>{pts.length ? 'Cancelar' : 'Salir'}</button></div></div>}
          {vacio && herr === 'sel' && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 16, pointerEvents: 'none' }}><div className="panel pila" style={{ maxWidth: 420, pointerEvents: 'auto' }}><h2>Empieza por tu plano</h2><p>Sube una foto o un PDF para calcarlo, o dibuja las paredes con las medidas que hayas tomado.</p><div className="fila envuelve"><button className="btn pri" onClick={() => archivo.current!.click()} disabled={subiendo}><FileUp size={18} aria-hidden /> Subir plano</button><button className="btn" onClick={() => elegir('pared')}>Dibujar paredes</button></div></div></div>}
          <div className="flotante" style={{ right: 12, bottom: 12 }}><button className="btn plano ico" onClick={() => zoom(0.8)} aria-label="Alejar"><ZoomOut size={20} /></button><button className="btn plano ico" onClick={() => zoom(1.25)} aria-label="Acercar"><ZoomIn size={20} /></button><button className="btn plano ico" onClick={() => encajar(tam.w, tam.h)} aria-label="Ver todo"><Maximize size={20} /></button></div>
        </div>
        <Lateral herr={herr} elegir={elegir} capas={capas} setCapas={setCapas} abierto={lateral || !!sel} cerrar={() => setLateral(false)} />
      </div>
      {calibra && <Dialogo titulo="¿Cuánto mide en realidad?" onCerrar={() => setCalibra(null)}><form className="pila" onSubmit={(e) => { e.preventDefault(); calibrar(); }}><p>Escribe la medida real entre los dos puntos que has marcado.</p><Numero etiqueta="Medida real" sufijo="m" min={0.1} max={200} valor={calibra.real} onCambio={(real) => setCalibra({ ...calibra, real })} />{p.paredes.length > 0 && <Nota tipo="aviso">Las paredes que ya has dibujado no cambian de tamaño.</Nota>}<div><button className="btn pri">Aplicar escala</button></div></form></Dialogo>}
      {pdf && <Dialogo titulo="¿En qué página está el plano?" onCerrar={() => setPdf(null)}><form className="pila" onSubmit={(e) => { e.preventDefault(); void subir(pdf.f, Math.round(pdf.pagina)); }}><Numero etiqueta={`Página, de 1 a ${pdf.paginas}`} min={1} max={pdf.paginas} valor={pdf.pagina} onCambio={(pagina) => setPdf({ ...pdf, pagina })} /><div><button className="btn pri">Usar esta página</button></div></form></Dialogo>}
      {ayuda && <Dialogo titulo="Atajos de teclado" onCerrar={() => setAyuda(false)}><table><tbody>{[...HERR.map((h) => [h.tecla, h.nombre]), ['Intro', 'Terminar tubería o habitación irregular'], ['Esc', 'Cancelar'], ['Supr', 'Borrar lo elegido'], ['Flechas', 'Mover 5 cm (con Mayús, 50 cm)'], ['R', 'Girar mueble'], ['+ y −', 'Acercar y alejar'], ['Ctrl+Z', 'Deshacer'], ['Ctrl+Mayús+Z', 'Rehacer'], ['Ctrl+I', 'Preguntar al copiloto']].map(([k, t]) => <tr key={t}><td><strong>{k}</strong></td><td>{t}</td></tr>)}</tbody></table></Dialogo>}
    </>
  );
}

/** Lo justo para reconocer el mueble visto desde arriba. */
function Detalle({ m }: { m: Mueble }) {
  const w = m.ancho * K, d = m.fondo * K, l = { stroke: '#5b6b70', strokeWidth: 0.8, listening: false } as const, r = (x: number, y: number, a: number, b: number, fill?: string) => <Rect key={`${x}${y}`} x={x} y={y} width={a} height={b} cornerRadius={4} fill={fill} {...l} />;
  if (m.tipo === 'cama' || m.tipo === 'cama-doble') { const n = m.tipo === 'cama' ? 1 : 2; return <>{r(-w / 2 + 2, -d / 2 + d * 0.32, w - 4, d * 0.68 - 4, '#fbfaf7')}{Array.from({ length: n }, (_, i) => r(-w / 2 + 6 + (i * w) / n, d / 2 - 46, w / n - 12, 36, '#ffffff'))}</>; }
  if (m.tipo === 'sofa' || m.tipo === 'sillon') return <>{r(-w / 2 + 14, -d / 2 + 3, w - 28, d - 24)}{m.tipo === 'sofa' && <Line points={[0, -d / 2 + 3, 0, d / 2 - 21]} {...l} />}</>;
  if (m.tipo === 'armario') return <Line points={[-w / 2 + 5, 0, w / 2 - 5, 0]} dash={[5, 4]} {...l} />;
  if (m.tipo === 'cocina') return <>{[[-13, -11], [13, -11], [-13, 13], [13, 13]].map(([x, y]) => <Circle key={`${x}${y}`} x={x} y={y} radius={7} {...l} />)}</>;
  return null;
}

function desplazar(d: Proyecto, s: Seleccion, dx: number, dy: number) {
  const m = (q: Punto) => { q.x = redondear(q.x + dx, 3); q.y = redondear(q.y + dy, 3); };
  if (s.col === 'paredes') { const w = d.paredes.find((x) => x.id === s.id); if (w) { m(w.a); m(w.b); } }
  else if (s.col === 'estancias' || s.col === 'tuberias') (d[s.col] as { id: string; puntos: Punto[] }[]).find((x) => x.id === s.id)?.puntos.forEach(m);
  else if (s.col === 'muebles') { const x = d.muebles.find((y) => y.id === s.id); if (x) Object.assign(x, moverMueble(d, { ...x }, { x: redondear(x.x + dx, 3), y: redondear(x.y + dy, 3) })); }
  else if (s.col === 'electricos') { const x = d.electricos.find((y) => y.id === s.id); if (x) m(x); }
  else if (s.col === 'tareas') { const t = d.tareas.find((x) => x.id === s.id); if (t?.pos) m(t.pos); }
}

function Rejilla({ v, tam, c }: { v: { x: number; y: number; z: number }; tam: { w: number; h: number }; c: ReturnType<typeof useColores> }) {
  return <Shape listening={false} sceneFunc={(x) => {
    const x0 = -v.x / v.z, y0 = -v.y / v.z, x1 = x0 + tam.w / v.z, y1 = y0 + tam.h / v.z;
    const lineas = (paso: number, color: string) => { if (paso * v.z < 7) return; x.beginPath(); for (let i = Math.floor(x0 / paso) * paso; i < x1; i += paso) { x.moveTo(i, y0); x.lineTo(i, y1); } for (let i = Math.floor(y0 / paso) * paso; i < y1; i += paso) { x.moveTo(x0, i); x.lineTo(x1, i); } x.setAttr('strokeStyle', color); x.setAttr('lineWidth', 1 / v.z); x.stroke(); };
    lineas(20, c.rejilla); lineas(100, c['rejilla-fuerte']);
  }} />;
}
