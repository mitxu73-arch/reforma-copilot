/** La casa sin muebles ni decoración: por dónde van los cables y los tubos, con cada pieza numerada y sus distancias. */
import { Box, Droplets, Grid2x2, List, Minus, Plus, RotateCw, Ruler, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { COLOR_RED, NOMBRE_RED } from '../../dominio/catalogo';
import { enRecta, esquemaDe, medida, recorrido, type P3, type Pieza, type Sistema, type Tramo } from '../../dominio/esquema';
import { centroide, trocearPared } from '../../dominio/geometria';
import { DATOS_CIRCUITO } from '../../dominio/normativa';
import { aplicarOrdenes } from '../../dominio/ordenes';
import { CIRCUITOS, REDES, type Proyecto, type Punto } from '../../dominio/tipos';
import { FichaPieza, FichaTramo } from './FichaInstalacion';

interface Camara { giro: number; alto: number; s: number; tx: number; ty: number }
type Elegido = { tipo: 'pieza' | 'tramo'; id: string } | null;
const DE_LADO = { giro: -0.3, alto: 0.95 }, PLANO = { giro: 0, alto: Math.PI / 2 }, MIN = 12, MAX = 900;
const lim = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
/** Se recuerda al ir a otra pantalla y volver. */
let ultimo: { sis: Sistema; sala: string } = { sis: 'E', sala: '' };
const colorDe = (t: Tramo) => (t.agua ? COLOR_RED[t.agua.red] : DATOS_CIRCUITO[t.conductos![0].circuito].color);

export default function Instalaciones() {
  const s = useAlmacen(), p = s.proyecto!;
  const [sis, setSis] = useState<Sistema>(() => { const h = location.hash.split('/')[2]; return h === 'agua' ? 'F' : h === 'luz' ? 'E' : ultimo.sis; }), [sala, setSala] = useState(() => (p.estancias.some((e) => e.id === ultimo.sala) ? ultimo.sala : ''));
  const [sel, setSel] = useState<Elegido>(null), [medidas, setMedidas] = useState(true), [arriba, setArriba] = useState(false), [lista, setLista] = useState(false), [midiendo, setMidiendo] = useState<string | null>(null), [regla, setRegla] = useState<[string, string] | null>(null);
  const [caja, setCaja] = useState({ w: 360, h: 480 }), [cam, setCam] = useState<Camara>({ ...DE_LADO, s: 40, tx: 180, ty: 240 }), zona = useRef<HTMLDivElement>(null);
  const x = useMemo(() => esquemaDe(p, sis), [p, sis]), por = useMemo(() => new Map(x.piezas.map((q) => [q.id, q])), [x]), H = p.vivienda.alturaTecho, estancia = p.estancias.find((e) => e.id === sala);
  useEffect(() => { ultimo = { sis, sala }; }, [sis, sala]);

  const centro = useMemo((): Punto => { const ps = p.paredes.flatMap((w) => [w.a, w.b]).concat(p.estancias.flatMap((e) => e.puntos)); if (!ps.length) return { x: 0, y: 0 }; const xs = ps.map((q) => q.x), ys = ps.map((q) => q.y); return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }; }, [p.paredes, p.estancias]);
  const ver = (c: Camara) => { const C = Math.cos(c.giro), S = Math.sin(c.giro), a = Math.sin(c.alto), b = Math.cos(c.alto); return (q: P3) => { const dx = q.x - centro.x, dy = q.y - centro.y; return { x: (dx * C - dy * S) * c.s + c.tx, y: ((dx * S + dy * C) * a - q.z * b) * c.s + c.ty }; }; };
  const V = ver(cam);
  /** Encaja en la pantalla la casa entera o la habitación elegida. */
  const encuadrar = (c: Camara, id = sala, t = caja) => {
    const e = p.estancias.find((z) => z.id === id), base = (e ? e.puntos : p.paredes.flatMap((w) => [w.a, w.b])).flatMap((q) => [{ ...q, z: 0 }, { ...q, z: H }]); if (!base.length) return c;
    const f = ver({ ...c, s: 1, tx: 0, ty: 0 }), qs = base.map(f), x0 = Math.min(...qs.map((q) => q.x)), x1 = Math.max(...qs.map((q) => q.x)), y0 = Math.min(...qs.map((q) => q.y)), y1 = Math.max(...qs.map((q) => q.y));
    const izq = 34, der = 80, sup = 52, inf = 66, k = lim(Math.min((t.w - izq - der) / (x1 - x0 || 1), (t.h - sup - inf) / (y1 - y0 || 1)), MIN, MAX);
    return { ...c, s: k, tx: izq + (t.w - izq - der) / 2 - ((x0 + x1) / 2) * k, ty: sup + (t.h - sup - inf) / 2 - ((y0 + y1) / 2) * k };
  };
  useEffect(() => { const z = zona.current; if (!z) return; let antes = 0; const o = new ResizeObserver(() => { const t = { w: z.clientWidth, h: z.clientHeight }; setCaja(t); if (Math.abs(t.w - antes) > 1) { antes = t.w; setCam((c) => encuadrar(c, sala, t)); } }); o.observe(z); return () => o.disconnect(); }, [!x.piezas.length, sala]);
  const irSala = (id: string) => { setSala(id); setSel(null); setRegla(null); setMidiendo(null); setLista(false); setCam((c) => encuadrar(c, id)); };
  const deLado = (v: boolean) => { setArriba(v); setCam((c) => encuadrar({ ...c, ...(v ? PLANO : DE_LADO) })); };
  const acercar = (k: number, q = { x: caja.w / 2, y: caja.h / 2 }) => setCam((c) => { const n = lim(c.s * k, MIN, MAX), r = n / c.s; return { ...c, s: n, tx: q.x - (q.x - c.tx) * r, ty: q.y - (q.y - c.ty) * r }; });
  /** Lo elegido queda por encima de la ficha. */
  const antes = useRef<Camara | null>(null), mostrar = (q: P3) => { if (!sel) antes.current = cam; setCam((c) => { const a = ver(c)(q), dx = a.x < 40 || a.x > caja.w - 80 ? caja.w / 2 - 30 - a.x : 0, dy = a.y < 40 || a.y > caja.h * 0.36 ? caja.h * 0.2 - a.y : 0; return dx || dy ? { ...c, tx: c.tx + dx, ty: c.ty + dy } : c; }); };
  const elegirPieza = (id: string) => {
    const q = por.get(id); if (!q) return; setLista(false);
    if (midiendo && midiendo !== id) { setRegla([midiendo, id]); setMidiendo(null); setSel(null); return; }
    setRegla(null); setMidiendo(null); setSel({ tipo: 'pieza', id }); if (estancia && q.salaId !== sala) setSala(''); mostrar(q.pos);
  };
  const medio = (t: Tramo): P3 => { let m = 0, r = t.puntos[0]; t.puntos.slice(1).forEach((b, i) => { const a = t.puntos[i], A = V(a), B = V(b), l = Math.hypot(A.x - B.x, A.y - B.y); if (l > m) { m = l; r = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }; } }); return r; };
  const elegirTramo = (t: Tramo) => { if (midiendo) return; setRegla(null); setLista(false); setSel({ tipo: 'tramo', id: t.id }); mostrar(medio(t)); };
  const cambiarSis = (n: Sistema) => { setSis(n); setSel(null); setRegla(null); setMidiendo(null); setLista(false); };
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); setRegla(null); setMidiendo(null); setLista(false); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);

  // ---------- Dedos ----------
  const dedos = useRef(new Map<number, Punto>()), movido = useRef(false), inicio = useRef<Punto>({ x: 0, y: 0 });
  const abajo = (e: React.PointerEvent) => { const o = zona.current!.getBoundingClientRect(); if (!dedos.current.size) { movido.current = false; inicio.current = { x: e.clientX, y: e.clientY }; } dedos.current.set(e.pointerId, { x: e.clientX - o.left, y: e.clientY - o.top }); };
  const mueve = (e: React.PointerEvent) => {
    const a = dedos.current.get(e.pointerId); if (!a) return; const o = zona.current!.getBoundingClientRect(), b = { x: e.clientX - o.left, y: e.clientY - o.top };
    if (!movido.current && dedos.current.size < 2 && Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y) < 7) return;
    if (!movido.current) { movido.current = true; for (const id of dedos.current.keys()) try { zona.current!.setPointerCapture(id); } catch { /* ya se ha levantado */ } }
    const otro = [...dedos.current].find(([id]) => id !== e.pointerId)?.[1]; dedos.current.set(e.pointerId, b);
    if (otro) { const k = Math.hypot(b.x - otro.x, b.y - otro.y) / (Math.hypot(a.x - otro.x, a.y - otro.y) || 1), m0 = { x: (a.x + otro.x) / 2, y: (a.y + otro.y) / 2 }, m1 = { x: (b.x + otro.x) / 2, y: (b.y + otro.y) / 2 }; setCam((c) => { const n = lim(c.s * k, MIN, MAX), r = n / c.s; return { ...c, s: n, tx: m1.x - (m0.x - c.tx) * r, ty: m1.y - (m0.y - c.ty) * r }; }); return; }
    const dx = b.x - a.x, dy = b.y - a.y;
    if (arriba || e.shiftKey) setCam((c) => ({ ...c, tx: c.tx + dx, ty: c.ty + dy }));
    // Se gira alrededor de lo que hay en el centro de la pantalla.
    else setCam((c) => { const n = { ...c, giro: c.giro - dx * 0.008, alto: lim(c.alto + dy * 0.006, 0.2, Math.PI / 2) }, C = Math.cos(c.giro), S = Math.sin(c.giro), ce = { x: caja.w / 2, y: caja.h / 2 }, u = (ce.x - c.tx) / c.s, v = ((ce.y - c.ty) / c.s + (H / 2) * Math.cos(c.alto)) / Math.sin(c.alto), q = { x: centro.x + u * C + v * S, y: centro.y - u * S + v * C, z: H / 2 }, r = ver(n)(q); return { ...n, tx: n.tx + ce.x - r.x, ty: n.ty + ce.y - r.y }; });
  };
  const suelta = (e: React.PointerEvent) => { dedos.current.delete(e.pointerId); };
  useEffect(() => { const z = zona.current; if (!z) return; const f = (e: WheelEvent) => { if ((e.target as HTMLElement).closest('.hojab')) return; e.preventDefault(); const o = z.getBoundingClientRect(); acercar(Math.exp(-e.deltaY * 0.0015), { x: e.clientX - o.left, y: e.clientY - o.top }); }; z.addEventListener('wheel', f, { passive: false }); return () => z.removeEventListener('wheel', f); }, [!x.piezas.length]);
  const toque = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); if (!movido.current) f(); };
  const tecla = (f: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); movido.current = false; f(); } };

  // ---------- Qué se ve ----------
  const suyo = (q?: Pieza) => !sala || q?.salaId === sala, tramo = sel?.tipo === 'tramo' ? x.tramos.find((t) => t.id === sel.id) : undefined, pieza = sel?.tipo === 'pieza' ? por.get(sel.id) : undefined;
  const toca = (t: Tramo) => (tramo ? t === tramo : pieza ? t.a === pieza.id || t.b === pieza.id : false), vivo = (t: Tramo) => toca(t) || suyo(por.get(t.a)) || suyo(por.get(t.b));
  const cerca = new Set(tramo ? [tramo.a, tramo.b] : pieza ? [pieza.id, ...x.tramos.filter(toca).flatMap((t) => [t.a, t.b])] : regla ?? []), hay = !!(tramo || pieza);
  const orden = (q: Pieza) => (cerca.has(q.id) ? -2 : 0) + (q.id === pieza?.id ? -2 : 0) + ({ cuadro: 0, caja: 0, llave: 0, termo: 0, bajante: 0, aparato: 0.2, te: 0.5 } as Record<string, number>)[q.clase]! || 1;
  const usados: { x: number; y: number; w: number; h: number }[] = [], libre = (b: (typeof usados)[0]) => !usados.some((o) => Math.abs(o.x - b.x) < (o.w + b.w) / 2 + 2 && Math.abs(o.y - b.y) < (o.h + b.h) / 2 + 2);
  const visibles = x.piezas.filter((q) => suyo(q) || cerca.has(q.id)).sort((a, b) => orden(a) - orden(b));
  const rotulos = visibles.map((q) => {
    const c = V(q.pos), w = 14 + q.cod.length * 8, h = 24, op = [[0, -18], [0, 18], [w / 2 + 10, 0], [-w / 2 - 10, 0], [w / 2 + 6, -22], [-w / 2 - 6, -22], [w / 2 + 6, 22], [-w / 2 - 6, 22], [0, -44], [0, 44], [w + 12, 0], [-w - 12, 0]], k = op.map(([a, b]) => ({ x: c.x + a, y: c.y + b, w, h })).find(libre) ?? (cerca.has(q.id) ? { x: c.x, y: c.y - 18, w, h } : null);
    if (k) usados.push(k); return { q, c, k };
  });
  const cotas = (medidas || hay) && !regla ? x.tramos.filter((t) => (hay ? toca(t) : vivo(t)) && t.largo > 0.05).flatMap((t) => { const c = V(medio(t)), txt = medida(t.largo), w = txt.length * 6.4 + 10, l = Math.max(...t.puntos.slice(1).map((b, i) => { const A = V(t.puntos[i]), B = V(b); return Math.hypot(A.x - B.x, A.y - B.y); })), b = [[0, 0], [0, -14], [0, 14]].map(([m, n]) => ({ x: c.x + m, y: c.y + n, w, h: 17 })).find(libre); if (!b || (l < 24 && !hay)) return []; usados.push(b); return [{ t, txt, b }]; }) : [];
  const d = (ps: P3[]) => ps.map((q) => { const r = V(q); return `${r.x.toFixed(1)},${r.y.toFixed(1)}`; }).join(' ');
  // En planta, los circuitos que comparten camino se pintan uno al lado del otro.
  const aLado = (ps: P3[], k: number) => (arriba ? ps.map((q) => ({ ...q, x: q.x + k * 0.05, y: q.y + k * 0.05 })) : ps);
  const gordo = (mm: number) => lim((mm / 1000) * cam.s * 1.4, 3, 10);

  const nombreSis = sis === 'E' ? 'electricidad' : 'fontanería', vacia = !x.piezas.length;
  const proponer = () => { s.editar((q) => { aplicarOrdenes(q, [{ accion: 'instalar', que: sis === 'E' ? 'electricidad' : 'fontaneria' }]); }); s.avisar('Propuesta hecha. Revísala: las posiciones son supuestas.', 'ok', { texto: 'Deshacer', fn: s.deshacer }); };
  if (!p.paredes.length) return <div className="pagina"><h1>Instalaciones</h1><div className="vacio"><p>Dibuja primero las paredes y las habitaciones.</p><a className="btn pri" href="#/plano">Ir al plano</a></div></div>;
  const rA = regla && por.get(regla[0]), rB = regla && por.get(regla[1]), largoRegla = regla && recorrido(x, regla[0], regla[1]), abierta = !!(pieza || tramo || lista || (rA && rB));
  const cerrar = () => { setSel(null); setLista(false); setRegla(null); if (antes.current) setCam(antes.current); antes.current = null; };

  return <div className="diseno inst">
    <h1 className="oculto">Instalaciones</h1>
    <div className="chips salas" role="group" aria-label="Qué quieres ver">
      <button className="chipb" aria-pressed={!sala} onClick={() => irSala('')}>Toda la casa</button>{p.estancias.map((e) => <button key={e.id} className="chipb" aria-pressed={e.id === sala} onClick={() => irSala(e.id)}>{e.nombre}</button>)}
    </div>
    <div className="zona papel" ref={zona} onPointerDown={abajo} onPointerMove={mueve} onPointerUp={suelta} onPointerCancel={suelta}>
      {!vacia && <svg width={caja.w} height={caja.h} role="group" aria-label={`Esquema de ${nombreSis}${estancia ? ` de ${estancia.nombre}` : ''}`} onClick={() => { if (!movido.current && (sel || regla)) cerrar(); }}>
        <Casa p={p} V={V} sala={sala} d={d} />
        <g className="rutas">{x.tramos.map((t) => { const op = hay || regla ? (toca(t) ? 1 : 0.16) : vivo(t) ? 1 : 0.12; return <g key={t.id} opacity={op}>
          {t.conductos?.map((c) => { const q = d(aLado(c.puntos, CIRCUITOS.indexOf(c.circuito) - 2)); return <g key={c.circuito}><polyline points={q} className="borde" strokeWidth={4.6} /><polyline points={q} stroke={DATOS_CIRCUITO[c.circuito].color} strokeWidth={3} strokeDasharray="9 3" /></g>; })}
          {t.agua && <><polyline points={d(t.puntos)} className="borde" strokeWidth={gordo(t.agua.diametro) + 1.6} /><polyline points={d(t.puntos)} stroke={colorDe(t)} strokeWidth={gordo(t.agua.diametro)} /></>}
          {vivo(t) && <polyline points={d(t.puntos)} className="toque" onClick={toque(() => elegirTramo(t))} />}
        </g>; })}</g>
        {rA && rB && <polyline points={d([rA.pos, rB.pos])} className="regla" />}
        {cotas.map(({ t, txt, b }) => <g key={t.id} className="cota" aria-hidden onClick={toque(() => elegirTramo(t))}><rect x={b.x - b.w / 2} y={b.y - 8.5} width={b.w} height={17} rx={4} /><text x={b.x} y={b.y + 4}>{txt}</text></g>)}
        {/* Primero los puntos y sus guías; los códigos van siempre por encima, para que se puedan tocar. */}
        <g className="guias" aria-hidden>{rotulos.filter((r) => r.k).map(({ q, c, k }) => <g key={q.id} opacity={(hay || regla) && !cerca.has(q.id) ? 0.35 : 1} onClick={toque(() => elegirPieza(q.id))}><line x1={c.x} y1={c.y} x2={k!.x} y2={k!.y} /><circle cx={c.x} cy={c.y} r={4.5} className="nudo" /></g>)}</g>
        {[...rotulos].sort((a, b) => Number(!!a.k) - Number(!!b.k)).map(({ q, c, k }) => <g key={q.id} opacity={(hay || regla) && !cerca.has(q.id) ? 0.35 : 1} className={`pz ${q.sistema} ${sel?.id === q.id || midiendo === q.id ? 'on' : ''} ${q.supuesta ? 'sup' : ''}`} role="button" tabIndex={0} aria-label={`${q.cod}, ${q.nombre}, ${q.sala}`} onClick={toque(() => elegirPieza(q.id))} onKeyDown={tecla(() => elegirPieza(q.id))}>
          {k ? <><rect x={k.x - k.w / 2} y={k.y - 12} width={k.w} height={24} rx={q.sistema === 'E' ? 5 : 12} /><text x={k.x} y={k.y + 4.5}>{q.cod}</text></> : <><circle cx={c.x} cy={c.y} r={12} fill="transparent" /><circle cx={c.x} cy={c.y} r={4.5} className="nudo" /></>}
        </g>)}
      </svg>}
      {vacia && <div className="vacio centro"><p>Todavía no hay {nombreSis} en el plano.</p><button className="btn pri" onClick={proponer}>Proponer {nombreSis}</button></div>}
      <div className="capas" role="group" aria-label="Qué se enseña" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-pressed={sis === 'E'} onClick={() => cambiarSis('E')}><Zap size={20} aria-hidden />Luz</button><button aria-pressed={sis === 'F'} onClick={() => cambiarSis('F')}><Droplets size={20} aria-hidden />Agua</button>
        {!abierta && <><button aria-pressed={medidas} onClick={() => setMedidas(!medidas)}><Ruler size={20} aria-hidden />Metros</button><button aria-pressed={arriba} aria-label="Arriba: ver como un plano" onClick={() => deLado(!arriba)}><Grid2x2 size={20} aria-hidden />Arriba</button><button onClick={() => { cerrar(); setLista(true); }}><List size={20} aria-hidden />Lista</button></>}
      </div>
      {!abierta && !vacia && <div className="lupa" role="group" aria-label="Mover la vista" onPointerDown={(e) => e.stopPropagation()}><button className="btn ico" aria-label="Alejar" onClick={() => acercar(1 / 1.35)}><Minus size={20} /></button><button className="btn ico" aria-label="Acercar" onClick={() => acercar(1.35)}><Plus size={20} /></button><button className="btn ico" aria-label="Girar la casa" onClick={() => setCam((c) => encuadrar({ ...c, giro: c.giro + Math.PI / 4 }))}><RotateCw size={20} /></button><button className="btn ico" aria-label="Ver entero" onClick={() => setCam((c) => encuadrar(c))}><Box size={20} /></button></div>}
      {!abierta && !vacia && <p key={`${midiendo}`} className="pista" aria-live="polite">{midiendo ? `Toca la otra pieza para medir desde ${por.get(midiendo)?.cod}.` : arriba ? 'Toca un código o una línea. Arrastra para mover.' : 'Toca un código o una línea. Arrastra para girar.'}</p>}
      {abierta && <section key={sel?.id ?? (lista ? 'lista' : 'medida')} className="hojab" aria-label="Información" onPointerDown={(e) => e.stopPropagation()}>
        {pieza ? <FichaPieza key={pieza.id} p={p} x={x} q={pieza} ir={elegirPieza} verTramo={elegirTramo} medir={() => { setMidiendo(pieza.id); setSel(null); }} cerrar={cerrar} />
          : tramo ? <FichaTramo x={x} t={tramo} ir={elegirPieza} cerrar={cerrar} />
            : rA && rB ? <><div className="fila entre"><h2>De {rA.cod} a {rB.cod}</h2><button className="btn plano ico" aria-label="Cerrar panel" onClick={cerrar}><X size={20} /></button></div><dl className="datos"><div><dt>En línea recta</dt><dd>{medida(enRecta(rA.pos, rB.pos))}</dd></div><div><dt>En el plano, sin contar la altura</dt><dd>{medida(Math.hypot(rA.pos.x - rB.pos.x, rA.pos.y - rB.pos.y))}</dd></div><div><dt>Por el recorrido</dt><dd>{largoRegla === null ? 'No están unidos' : medida(largoRegla)}</dd></div></dl></>
              : <Listado x={x.piezas.filter(suyo)} faltan={x.faltan} ir={elegirPieza} cerrar={cerrar} />}
      </section>}
    </div>
    <div className="leyinst" role="group" tabIndex={0} aria-label="Colores">{sis === 'E' ? CIRCUITOS.filter((c) => x.tramos.some((t) => t.conductos!.some((k) => k.circuito === c))).map((c) => <span key={c}><i style={{ background: DATOS_CIRCUITO[c].color }} />{c} {DATOS_CIRCUITO[c].nombre}</span>) : REDES.filter((r) => x.tramos.some((t) => t.agua!.red === r)).map((r) => <span key={r}><i style={{ background: COLOR_RED[r] }} />{NOMBRE_RED[r]}</span>)}</div>
  </div>;
}

function Casa({ p, V, sala, d }: { p: Proyecto; V: (q: P3) => Punto; sala: string; d: (ps: P3[]) => string }) {
  const H = p.vivienda.alturaTecho;
  return <g className="casa" aria-hidden>
    {p.estancias.map((e) => { const c = V({ ...centroide(e.puntos), z: 0 }); return <g key={e.id} opacity={sala && e.id !== sala ? 0.3 : 1}><polygon points={d(e.puntos.map((q) => ({ ...q, z: 0 })))} className="piso" /><text x={c.x} y={c.y}>{e.nombre}</text></g>; })}
    {p.paredes.filter((w) => w.estado !== 'demoler').flatMap((w) => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, q = (l: number, z: number): P3 => ({ x: w.a.x + ((w.b.x - w.a.x) * l) / L, y: w.a.y + ((w.b.y - w.a.y) * l) / L, z }); return trocearPared({ ...w, altura: Math.min(w.altura, H) }, p.huecos).map((t, i) => <g key={`${w.id}${i}`}><polygon points={d([q(t.i, t.z0), q(t.f, t.z0), q(t.f, t.z1), q(t.i, t.z1)])} className="muro" />{t.z0 === 0 && <polyline points={d([q(t.i, 0), q(t.f, 0)])} className="pie" />}</g>); })}
  </g>;
}

function Listado({ x, faltan, ir, cerrar }: { x: Pieza[]; faltan: string[]; ir: (id: string) => void; cerrar: () => void }) {
  return <><div className="fila entre"><h2>{x.length} piezas</h2><button className="btn plano ico" aria-label="Cerrar panel" onClick={cerrar}><X size={20} /></button></div>
    {faltan.length > 0 && <div className="nota aviso"><ul className="lista peq">{faltan.map((f) => <li key={f}>{f}</li>)}</ul></div>}
    <ul className="lista piezas">{x.map((q) => <li key={q.id}><button onClick={() => ir(q.id)}><b className={`cod ${q.sistema}`}>{q.cod}</b><span className="crece">{q.nombre}</span><span className="peq tenue">{q.sala}</span></button></li>)}</ul></>;
}
