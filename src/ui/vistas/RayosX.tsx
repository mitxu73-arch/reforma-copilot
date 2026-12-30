/** Lo que lleva cada pared por dentro según el plano: de frente, con medidas, o encima de una foto de la pared real. */
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Save } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent as Puntero } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { entregarArchivo } from '../../datos/intercambio';
import { carasDe, cuadroValido, MARGEN, mirarPunto, perspectiva, type CaraPared, type Linea } from '../../dominio/rayosx';
import type { Punto } from '../../dominio/tipos';
import { leerFoto, type FotoLeida } from '../foto';
import { Nota, Numero, Selector } from '../componentes';

const cm = (m: number) => Math.round(m * 100);
/** Banda a los dos lados de un cable o tubo, en metros de pared. */
function banda(l: Linea, m: number): Punto[] { const L = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) || 1, ux = (l.b.x - l.a.x) / L, uy = (l.b.y - l.a.y) / L; return [[l.a, -1, 1], [l.b, 1, 1], [l.b, 1, -1], [l.a, -1, -1]].map(([q, s, n]) => ({ x: (q as Punto).x + ux * m * (s as number) - uy * m * (n as number), y: (q as Punto).y + uy * m * (s as number) + ux * m * (n as number) })); }

/** Todo se dibuja en metros de pared y `f` lo lleva a la pantalla: sirve igual de frente y sobre la foto. Colores fijos para poder guardarlo. */
function Dibujo({ c, f, u, sobreFoto, toque, x0, x1 }: { c: CaraPared; f: (p: Punto) => Punto; /** Grosor base de los trazos. */ u: number; sobreFoto: boolean; toque: Punto | null; x0: number; x1: number }) {
  const lim = (p: Punto) => ({ x: Math.max(x0, Math.min(x1, p.x)), y: Math.max(0, Math.min(c.H, p.y)) }), pts = (ps: Punto[]) => ps.map((p) => { const q = f(lim(p)); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' '), dentro = (x: number) => x >= x0 - 0.001 && x <= x1 + 0.001, rect = (a: number, b: number, d: number, e: number) => [{ x: a, y: b }, { x: d, y: b }, { x: d, y: e }, { x: a, y: e }];
  const lineas = c.lineas.filter((l) => Math.max(l.a.x, l.b.x) >= x0 && Math.min(l.a.x, l.b.x) <= x1), T = u * 5.2;
  const e0 = f({ x: x0, y: c.H }), e1 = f({ x: x1, y: 0 }), azulejos = c.sala.tipo === 'bano';
  return <g strokeLinejoin="round" fontFamily="system-ui, sans-serif">
    {!sobreFoto && <><defs>
      <radialGradient id="rx-luz" cx="50%" cy="-8%" r="120%"><stop offset="0" stopColor="#fff" stopOpacity="0.55" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#1c1408" stopOpacity="0.24" /></radialGradient>
      <linearGradient id="rx-suelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c1408" stopOpacity="0" /><stop offset="1" stopColor="#1c1408" stopOpacity="0.2" /></linearGradient>
      <pattern id="rx-azulejo" width="60" height="20" patternUnits="userSpaceOnUse" x={e0.x} y={e0.y}><path d="M0 0H60M0 10H60M0 0V10M30 0V10M15 10V20M45 10V20" stroke="#8d918f" strokeOpacity="0.45" strokeWidth="0.6" fill="none" /></pattern>
      <filter id="rx-sombra" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="1" stdDeviation="1.2" floodColor="#000" floodOpacity="0.45" /></filter></defs>
      <rect x={e0.x} y={e0.y} width={e1.x - e0.x} height={e1.y - e0.y} fill={c.sala.colorPared} />{azulejos && <rect x={e0.x} y={e0.y} width={e1.x - e0.x} height={e1.y - e0.y} fill="url(#rx-azulejo)" />}
      <rect x={e0.x} y={e0.y} width={e1.x - e0.x} height={e1.y - e0.y} fill="url(#rx-luz)" /><rect x={e0.x} y={e1.y - 60} width={e1.x - e0.x} height={60} fill="url(#rx-suelo)" />{!azulejos && <rect x={e0.x} y={e1.y - 8} width={e1.x - e0.x} height={8} fill="#f7f6f2" stroke="#00000030" strokeWidth="0.5" />}</>}
    <polygon points={pts(rect(x0, 0, x1, c.H))} fill="none" stroke={sobreFoto ? '#f2b705' : '#2b3b41'} strokeWidth={u} />
    {lineas.map((l, i) => <polygon key={`b${i}`} points={pts(banda(l, MARGEN))} fill="#d1301f" opacity={sobreFoto ? 0.26 : 0.13} />)}
    {c.huecos.filter((h) => h.x1 > x0 && h.x0 < x1).map((h, i) => <polygon key={`h${i}`} points={pts(rect(h.x0, h.y0, h.x1, h.y1))} fill={sobreFoto ? 'none' : h.tipo === 'puerta' ? '#d9c7a6' : '#cfe6ee'} stroke={sobreFoto ? '#ffffff' : '#7b8c91'} strokeWidth={u * 0.7} strokeDasharray={sobreFoto ? `${u * 3} ${u * 2}` : undefined} />)}
    {lineas.map((l, i) => { const p = pts([l.a, l.b]); return <g key={`l${i}`} fill="none"><polyline points={p} stroke="#fff" strokeWidth={u * 2.7} /><polyline points={p} stroke={l.color} strokeWidth={u * (l.clase === 'tubo' ? 2 : 1.5)} strokeDasharray={l.clase === 'cable' ? `${u * 4} ${u * 2}` : undefined} />{l.clase === 'tubo' && <polyline points={p} stroke="#fff" strokeOpacity={0.45} strokeWidth={u * 0.5} />}</g>; })}
    {c.marcas.map((m, i) => { if (!dentro(m.x)) return null; const q = f(m), k = 0.05; return <g key={m.id}><polygon filter={sobreFoto ? undefined : 'url(#rx-sombra)'} points={pts(rect(m.x - k, m.y - k, m.x + k, m.y + k))} fill={m.detras ? '#ffffff' : m.color} stroke={m.detras ? m.color : '#ffffff'} strokeWidth={u * 0.8} /><circle cx={q.x + T * 1.5} cy={q.y - T * 0.9} r={T * 0.86} fill="#14252b" /><text x={q.x + T * 1.5} y={q.y - T * 0.9 + T * 0.37} fontSize={T * 1.05} fontWeight="700" textAnchor="middle" fill="#fff">{i + 1}</text></g>; })}
    {toque && (() => { const q = f(toque), r = T * 1.1; return <g stroke="#14252b" strokeWidth={u * 1.1} fill="none"><circle cx={q.x} cy={q.y} r={r} fill="#f2b705" fillOpacity={0.55} /><path d={`M${q.x - r * 1.6} ${q.y}H${q.x + r * 1.6}M${q.x} ${q.y - r * 1.6}V${q.y + r * 1.6}`} /></g>; })()}
  </g>;
}

export default function RayosX() {
  const p = useAlmacen((s) => s.proyecto)!, avisar = useAlmacen((s) => s.avisar), salas = p.estancias, [sala, setSala] = useState(() => salas.find((e) => location.hash.endsWith(e.id))?.id ?? salas.find((e) => carasDe(p, e).some((c) => c.lineas.length))?.id ?? salas[0]?.id ?? '');
  const [n, setN] = useState<number | null>(null), [toque, setToque] = useState<Punto | null>(null), [foto, setFoto] = useState<FotoLeida | null>(null), [qs, setQs] = useState<Punto[]>([]), [tramo, setTramo] = useState<[number, number] | null>(null), [colocar, setColocar] = useState(true);
  const svg = useRef<SVGSVGElement>(null), haz = useRef<HTMLInputElement>(null), abre = useRef<HTMLInputElement>(null), asa = useRef<number | null>(null);
  const e = salas.find((x) => x.id === sala) ?? salas[0], caras = useMemo(() => (e ? carasDe(p, e) : []), [p, e]), i = Math.min(n ?? Math.max(0, caras.findIndex((c) => c.lineas.length > 0)), caras.length - 1), c = caras[i];
  if (!c) return <div className="pagina"><h1>Rayos X</h1><div className="vacio"><p>Dibuja primero las paredes y las habitaciones. Después verás aquí por dónde van los cables y los tubos de cada pared.</p><a className="btn pri" href="#/plano">Ir al plano</a></div></div>;
  const [x0, x1] = tramo ?? [0, c.L], per = foto && qs.length === 4 && cuadroValido(qs) ? perspectiva(x0, x1, c.H, qs) : null, v = toque && mirarPunto(c, toque);
  const otra = (k: number) => { setN(k); setToque(null); setFoto(null); setTramo(null); };
  const elegir = async (f?: File) => { if (!f) return; try { const r = await leerFoto(f); setFoto(r); const a = 0.08; setQs([{ x: r.w * a, y: r.h * a }, { x: r.w * (1 - a), y: r.h * a }, { x: r.w * (1 - a), y: r.h * (1 - a) }, { x: r.w * a, y: r.h * (1 - a) }]); setColocar(true); setToque(null); } catch (x) { console.error(x); avisar('No se ha podido abrir esa foto. Prueba con otra.', 'error'); } };
  const M = 26, W = c.L * 100, H = c.H * 100, u = foto ? Math.max(foto.w, foto.h) / 420 : Math.max(W / 220, 1.35), frente = (q: Punto) => ({ x: M + q.x * 100, y: 12 + H - q.y * 100 }), f = foto ? per?.ida : frente;
  const enSvg = (ev: Puntero) => { const m = svg.current!.getScreenCTM()!.inverse(), q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m); return { x: q.x, y: q.y }; };
  const tocar = (ev: Puntero) => { if (asa.current !== null || (foto && colocar)) return; const s = enSvg(ev), q = foto ? per?.vuelta(s) : { x: (s.x - M) / 100, y: (12 + H - s.y) / 100 }; if (q && q.x >= x0 && q.x <= x1 && q.y >= 0 && q.y <= c.H) setToque(q); };
  const mover = (ev: Puntero) => { if (asa.current === null || !foto) return; const q = enSvg(ev), k = asa.current; setQs(qs.map((o, j) => (j === k ? { x: Math.max(0, Math.min(foto.w, q.x)), y: Math.max(0, Math.min(foto.h, q.y)) } : o))); };
  const guardar = async () => {
    try {
      const s = svg.current!.cloneNode(true) as SVGSVGElement, w = foto?.w ?? 1600, h = foto?.h ?? Math.round((1600 * (H + 40)) / (W + M * 2)); s.querySelectorAll('.asa').forEach((x) => x.remove()); s.setAttribute('width', String(w)); s.setAttribute('height', String(h)); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const im = new Image(); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(s))}`; await im.decode(); const l = document.createElement('canvas'); l.width = w; l.height = h; const x = l.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); if (foto) { const b = new Image(); b.src = foto.url; await b.decode(); x.drawImage(b, 0, 0, w, h); } x.drawImage(im, 0, 0, w, h);
      const b = await new Promise<Blob | null>((ok) => l.toBlob(ok, 'image/jpeg', 0.92)); if (!b) throw new Error('Sin imagen'); await entregarArchivo('rayos-x-pared.jpg', b);
    } catch (x) { if ((x as Error).name === 'AbortError') return; console.error(x); avisar('No se ha podido guardar. Haz una captura de pantalla.', 'error'); }
  };
  const archivo = (r: React.RefObject<HTMLInputElement | null>, t: string, cam: boolean) => <input ref={r} type="file" accept="image/*" capture={cam ? 'environment' : undefined} hidden aria-label={t} onChange={(ev) => { void elegir(ev.target.files?.[0]); ev.target.value = ''; }} />;
  const leyenda = [...new Map(c.lineas.map((l) => [l.nombre, l])).values()];
  return <div className="pagina">
    <h1>Rayos X</h1>
    <Selector etiqueta="Habitación" valor={e.id} opciones={salas.map((x) => [x.id, x.nombre] as const)} onCambio={(id) => { setSala(id); otra(0); setN(null); }} />
    <div className="fila entre"><button className="btn ico" aria-label="Pared de la izquierda" onClick={() => otra((i - 1 + caras.length) % caras.length)}><ChevronLeft size={22} /></button><span className="fila"><Situacion c={c} /><strong aria-live="polite">{c.nombre} de {caras.length}<br /><span className="peq tenue">{cm(c.L)} × {cm(c.H)} cm</span></strong></span><button className="btn ico" aria-label="Pared de la derecha" onClick={() => otra((i + 1) % caras.length)}><ChevronRight size={22} /></button></div>
    <div className="pared" style={foto ? { aspectRatio: `${foto.w} / ${foto.h}`, width: `min(100%, ${(64 * foto.w) / foto.h}dvh)` } : undefined}>
      {foto && <img src={foto.url} alt="Tu pared" />}
      <svg ref={svg} role="img" aria-label={`${c.nombre} de ${e.nombre}: ${c.marcas.length} mecanismos y ${c.lineas.length} cables o tubos.`} viewBox={foto ? `0 0 ${foto.w} ${foto.h}` : `0 0 ${W + M * 2} ${H + 40}`} style={{ touchAction: foto && colocar ? 'none' : 'manipulation' }} onPointerUp={(ev) => { tocar(ev); asa.current = null; }} onPointerMove={mover} onPointerCancel={() => { asa.current = null; }}>
        {f && <Dibujo {...{ c, f, u, toque, x0, x1 }} sobreFoto={!!foto} />}
        {!foto && <g fontFamily="system-ui, sans-serif" fontSize={u * 5} fill="#4b5d64" stroke="none"><text x={M + W / 2} y={H + 34} textAnchor="middle" className="pie">{cm(c.L)} cm</text></g>}
        {foto && colocar && qs.map((q, k) => <g key={k} className="asa" onPointerDown={(ev) => { ev.currentTarget.ownerSVGElement!.setPointerCapture(ev.pointerId); asa.current = k; }}><circle cx={q.x} cy={q.y} r={foto.w * 0.075} fill="#f2b705" fillOpacity={0.3} stroke="#14252b" strokeWidth={u} /><circle cx={q.x} cy={q.y} r={u * 1.6} fill="#14252b" /></g>)}
      </svg></div>
    {foto && <>{!per && <Nota tipo="aviso">Las esquinas se han cruzado. Pon cada círculo en su esquina de la pared.</Nota>}
      {colocar ? <><p><strong>Arrastra los cuatro círculos</strong> a las esquinas de la pared: dos en el techo y dos en el suelo.</p><details><summary>La pared no cabe entera en la foto</summary><div className="rejilla" style={{ marginTop: 10 }}><Numero etiqueta="La foto empieza a" sufijo="cm" min={0} max={cm(x1) - 20} valor={cm(x0)} onCambio={(x) => setTramo([x / 100, x1])} /><Numero etiqueta="y termina a" sufijo="cm" min={cm(x0) + 20} max={cm(c.L)} valor={cm(x1)} onCambio={(x) => setTramo([x0, x / 100])} /></div><p className="peq tenue">Medido desde la esquina izquierda. El suelo y el techo sí tienen que verse.</p></details><button className="btn pri" disabled={!per} onClick={() => setColocar(false)}>Ya están en su sitio</button></> : <button className="btn" onClick={() => setColocar(true)}>Volver a mover las esquinas</button>}</>}
    {(!foto || !colocar) && <div aria-live="polite">{v && toque ? <Nota tipo={v.nivel === 'no' ? 'error' : v.nivel === 'cerca' ? 'aviso' : 'info'}><strong>{v.texto}</strong><p className="peq">Punto a {cm(toque.x)} cm de la esquina izquierda y a {cm(toque.y)} cm del suelo.{v.nivel === 'nada' && ' Compruébalo con un detector antes de taladrar.'}</p></Nota> : <p className="tenue"><strong>Toca donde quieras taladrar.</strong> En rojo, lo que queda a menos de {cm(MARGEN)} cm de un cable o un tubo.</p>}</div>}
    <Nota tipo="aviso"><strong>Enseña lo que pone en tu plano, no lo que hay hoy dentro de la pared.</strong> Antes de taladrar, corta la luz y pasa un detector.</Nota>
    <div className="fila envuelve">{!foto ? <><button className="btn pri" onClick={() => haz.current?.click()}><Camera size={20} aria-hidden /> Verlo sobre mi pared</button><button className="btn" onClick={() => abre.current?.click()}><ImagePlus size={20} aria-hidden /> Usar una foto que ya tengo</button></> : <button className="btn" onClick={() => { setFoto(null); setTramo(null); }}>Quitar la foto</button>}<button className="btn" disabled={!f} onClick={() => void guardar()}><Save size={20} aria-hidden /> Guardar la imagen</button></div>
    {archivo(haz, 'Hacer una foto de la pared', true)}{archivo(abre, 'Elegir una foto de la pared', false)}
    {leyenda.length > 0 && <p className="fila envuelve peq">{leyenda.map((l) => <span key={l.nombre} className="fila" style={{ gap: 6 }}><i className="trazo" style={{ background: l.clase === 'tubo' ? l.color : `repeating-linear-gradient(90deg, ${l.color} 0 7px, transparent 7px 11px)` }} />{l.nombre}</span>)}</p>}
    <section className="pila s"><h2>Medidas para marcar</h2>{c.marcas.length ? <ol className="lista lineas marcas">{c.marcas.map((m, k) => <li key={m.id} className="fila"><span className="numm">{k + 1}</span><span><strong>{m.nombre}</strong>{m.detras && ' (al otro lado de la pared)'}<br /><span className="num">A {cm(m.x)} cm de la esquina izquierda y a {cm(m.y)} cm del suelo</span></span></li>)}</ol> : <p className="tenue">En el plano no hay enchufes ni interruptores en esta pared.</p>}
      <p className="peq tenue">Se mide al centro del mecanismo. Los desagües no salen aquí porque el plano los lleva por el suelo. Es un recorrido propuesto: el definitivo lo decide tu instalador.</p></section>
  </div>;
}
/** Plano pequeño que enseña qué pared se está mirando. */
function Situacion({ c }: { c: CaraPared }) {
  const p = useAlmacen((s) => s.proyecto)!, ps = c.sala.puntos, xs = ps.map((q) => q.x), ys = ps.map((q) => q.y), x = Math.min(...xs) - 0.3, y = Math.min(...ys) - 0.3, w = Math.max(...xs) - x + 0.3, h = Math.max(...ys) - y + 0.3, k = Math.min(96 / w, 60 / h);
  const caras = useMemo(() => carasDe(p, c.sala), [p, c.sala]), este = caras.find((q) => q.id === c.id) ?? c;
  return <svg className="situacion" width={w * k} height={h * k} viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true"><polygon points={ps.map((q) => `${q.x},${q.y}`).join(' ')} /><line x1={este.a.x} y1={este.a.y} x2={este.b.x} y2={este.b.y} /></svg>;
}
