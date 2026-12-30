import { Camera, ChevronLeft, ChevronRight, HardHat, Lock, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { ErrorArchivo, prepararImagen } from '../../datos/archivos';
import { guardarBlob } from '../../datos/bd';
import { creaCiclo, diasEntre, generarPlan, programar, progreso } from '../../dominio/planObra';
import { hoy, nuevoId, type Foto, type Tarea } from '../../dominio/tipos';
import { Hoy } from './Hoy';
import { Confirmar, Dialogo, fechaCorta, Nota, Numero, Pestanas, Selector, useBlob } from '../componentes';

const ESTADO = [['pendiente', 'Pendiente'], ['en-curso', 'En curso'], ['hecha', 'Hecha']] as const;
export default function Obra() {
  const p = useAlmacen((s) => s.proyecto)!, editar = useAlmacen((s) => s.editar), [t, setT] = useState<'hoy' | 'tareas' | 'calendario' | 'fotos'>('hoy'), [abierta, setAbierta] = useState<string | null>(null), [rehacer, setRehacer] = useState(false);
  const { fechas, ciclo } = useMemo(() => programar(p.tareas, p.inicioObra), [p.tareas, p.inicioObra]), tarea = p.tareas.find((x) => x.id === abierta), avance = progreso(p.tareas);
  const regenerar = () => editar((d) => { Object.assign(d, generarPlan(p)); });
  return (
    <div className="pagina">
      <h1>Plan de obra</h1>
      <div className="panel fila envuelve entre"><div className="crece" style={{ minWidth: 200 }}><p className="fila entre"><span>Avance</span><strong className="num">{avance} %</strong></p><div className="progreso" role="progressbar" aria-label="Avance de la obra" aria-valuenow={avance} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${avance}%` }} /></div></div>
        <label className="campo"><span>Inicio de la obra</span><input type="date" value={p.inicioObra} onChange={(e) => { if (e.target.value) editar((d) => { d.inicioObra = e.target.value; }, 'inicio'); }} /></label></div>
      <Pestanas etiqueta="Plan de obra" valor={t} onCambio={setT} opciones={[['hoy', 'Hoy'], ['tareas', 'Todas las tareas'], ['calendario', 'Calendario'], ['fotos', 'Fotos']]} />
      {ciclo.length > 0 && <Nota tipo="error">Hay tareas que dependen unas de otras en círculo. Abre «{p.tareas.find((x) => x.id === ciclo[0])?.titulo}» y quita una dependencia.</Nota>}
      {t === 'hoy' && <Hoy fechas={fechas} abrir={setAbierta} />}
      {t === 'tareas' && <div className="pila l">
        {p.fases.map((f) => <section key={f.id} className="pila s"><h2>{f.nombre}</h2><ul className="lista lineas">{p.tareas.filter((x) => x.faseId === f.id).map((x) => { const pr = fechas.get(x.id)!, hechos = x.checklist.filter((c) => c.hecho).length; return <li key={x.id} className="fila">
          <input type="checkbox" aria-label={`Hecha: ${x.titulo}`} checked={x.estado === 'hecha'} onChange={(e) => editar((d) => { const y = d.tareas.find((z) => z.id === x.id); if (y) y.estado = e.target.checked ? 'hecha' : 'pendiente'; })} />
          <button className="btn plano crece" style={{ justifyContent: 'flex-start', textAlign: 'left', fontWeight: 400, padding: '4px 8px' }} onClick={() => setAbierta(x.id)}><span><strong style={x.estado === 'hecha' ? { textDecoration: 'line-through' } : undefined}>{x.titulo}</strong><br /><span className="peq tenue num">{fechaCorta(pr.inicio)} a {fechaCorta(pr.fin)}{x.checklist.length > 0 && ` · ${hechos} de ${x.checklist.length} pasos`}</span><span className="fila envuelve" style={{ gap: 6 }}>{x.estado === 'en-curso' && <span className="chip info">En curso</span>}{x.profesional && <span className="chip aviso" style={{ whiteSpace: 'normal' }}><HardHat size={13} aria-hidden /> {x.profesional}</span>}{pr.bloqueada && x.estado !== 'hecha' && <span className="chip"><Lock size={12} aria-hidden /> Espera a otra tarea</span>}</span></span></button></li>; })}</ul>
          <div><button className="btn plano" onClick={() => { const id = nuevoId(); editar((d) => { d.tareas.push({ id, faseId: f.id, titulo: 'Tarea nueva', notas: '', estado: 'pendiente', dias: 1, dependeDe: [], desde: null, checklist: [], profesional: null, pos: null }); }); setAbierta(id); }}><Plus size={18} aria-hidden /> Añadir tarea</button></div></section>)}
        <div><button className="btn" onClick={() => setRehacer(true)}>Volver a generar el plan</button></div></div>}
      {t === 'calendario' && <Calendario fechas={fechas} abrir={setAbierta} />}
      {t === 'fotos' && <Fotos />}
      {tarea && <EditorTarea key={tarea.id} t={tarea} cerrar={() => setAbierta(null)} />}
      {rehacer && <Confirmar titulo="¿Generar el plan de nuevo?" texto="Se sustituyen todas las fases y tareas, incluidos los avances marcados. Puedes deshacerlo justo después." accion="Generar de nuevo" onNo={() => setRehacer(false)} onSi={() => { regenerar(); setRehacer(false); }} />}
    </div>
  );
}

function EditorTarea({ t, cerrar }: { t: Tarea; cerrar: () => void }) {
  const p = useAlmacen((s) => s.proyecto)!, { editar, avisar, abrirIA } = useAlmacen(), [paso, setPaso] = useState('');
  const con = (campo: string, fn: (x: Tarea) => void) => editar((d) => { const x = d.tareas.find((y) => y.id === t.id); if (x) fn(x); }, `${t.id}-${campo}`);
  return <Dialogo ancho titulo="Tarea" onCerrar={cerrar}>
    <label className="campo"><span>Título</span><input value={t.titulo} maxLength={200} onChange={(e) => con('t', (x) => { x.titulo = e.target.value; })} /></label>
    {t.profesional && <Nota tipo="aviso">Esta tarea necesita un profesional: {t.profesional}.</Nota>}
    <div className="rejilla"><Selector etiqueta="Estado" valor={t.estado} opciones={ESTADO} onCambio={(v) => con('e', (x) => { x.estado = v; })} /><Numero etiqueta="Duración" sufijo="días" min={1} max={365} valor={t.dias} onCambio={(v) => con('d', (x) => { x.dias = Math.round(v); })} /><label className="campo"><span>No antes de</span><input type="date" value={t.desde ?? ''} onChange={(e) => con('f', (x) => { x.desde = e.target.value || null; })} /></label><Selector etiqueta="Fase" valor={t.faseId} opciones={p.fases.map((f) => [f.id, f.nombre] as const)} onCambio={(v) => con('fa', (x) => { x.faseId = v; })} /></div>
    <section><h3>Pasos</h3>{t.checklist.map((c) => <div key={c.id} className="fila"><label className="marcable crece"><input type="checkbox" checked={c.hecho} onChange={(e) => con(`c${c.id}`, (x) => { const y = x.checklist.find((z) => z.id === c.id); if (y) y.hecho = e.target.checked; })} />{c.texto}</label><button className="btn plano ico" aria-label={`Quitar paso: ${c.texto}`} onClick={() => con('q', (x) => { x.checklist = x.checklist.filter((y) => y.id !== c.id); })}><Trash2 size={16} /></button></div>)}
      <form className="fila" onSubmit={(e) => { e.preventDefault(); if (!paso.trim()) return; con('n', (x) => { x.checklist.push({ id: nuevoId(), texto: paso.trim(), hecho: false }); }); setPaso(''); }}><label className="crece"><span className="oculto">Paso nuevo</span><input value={paso} maxLength={200} placeholder="Añadir un paso" onChange={(e) => setPaso(e.target.value)} /></label><button className="btn">Añadir</button></form></section>
    <details><summary>Depende de {t.dependeDe.length} {t.dependeDe.length === 1 ? 'tarea' : 'tareas'}</summary>{p.tareas.filter((x) => x.id !== t.id).map((x) => { const no = !t.dependeDe.includes(x.id) && creaCiclo(p.tareas, t.id, x.id); return <label key={x.id} className="marcable"><input type="checkbox" disabled={no} checked={t.dependeDe.includes(x.id)} onChange={(e) => con('dep', (y) => { y.dependeDe = e.target.checked ? [...y.dependeDe, x.id] : y.dependeDe.filter((z) => z !== x.id); })} /><span className={no ? 'tenue' : ''}>{x.titulo}{no && ' (depende de esta)'}</span></label>; })}</details>
    <label className="campo"><span>Notas</span><textarea rows={3} value={t.notas} maxLength={5000} onChange={(e) => con('no', (x) => { x.notas = e.target.value; })} /></label>
    <label className="campo"><span>Profesional necesario</span><input value={t.profesional ?? ''} maxLength={200} placeholder="Ninguno" onChange={(e) => con('p', (x) => { x.profesional = e.target.value || null; })} /></label>
    <div className="fila envuelve entre"><button className="btn" onClick={() => { cerrar(); abrirIA(true, t.titulo); }}>Preguntar al copiloto</button><button className="btn pel" onClick={() => { cerrar(); editar((d) => { d.tareas = d.tareas.filter((x) => x.id !== t.id); for (const x of d.tareas) x.dependeDe = x.dependeDe.filter((y) => y !== t.id); }); avisar('Tarea borrada.', 'ok', { texto: 'Deshacer', fn: useAlmacen.getState().deshacer }); }}><Trash2 size={18} aria-hidden /> Borrar</button></div>
  </Dialogo>;
}

function Calendario({ fechas, abrir }: { fechas: ReturnType<typeof programar>['fechas']; abrir: (id: string) => void }) {
  const p = useAlmacen((s) => s.proyecto)!, [mes, setMes] = useState(p.inicioObra.slice(0, 7));
  const fin = [...fechas.values()].reduce((m, f) => (f.fin > m ? f.fin : m), p.inicioObra), total = diasEntre(p.inicioObra, fin) + 1;
  const [a, m] = mes.split('-').map(Number), dias = new Date(a, m, 0).getDate(), hueco = (new Date(a, m - 1, 1).getDay() + 6) % 7, mover = (n: number) => { const d = new Date(a, m - 1 + n, 1); setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  if (!p.tareas.length) return <div className="vacio"><p>Añade tareas para ver el calendario.</p></div>;
  return <div className="pila l">
    <section className="pila"><h2>Línea de tiempo</h2><p className="tenue">Del {fechaCorta(p.inicioObra)} al {fechaCorta(fin)}, {total} días naturales. En amarillo, lo que necesita un profesional.</p>
      <div className="tabla"><div className="gantt">{[...p.tareas].sort((x, y) => fechas.get(x.id)!.inicio.localeCompare(fechas.get(y.id)!.inicio)).flatMap((t) => { const f = fechas.get(t.id)!; return [<button key={`${t.id}n`} className="btn plano corta" style={{ minHeight: 30, padding: '2px 4px', fontWeight: 400, display: 'block', textAlign: 'left' }} title={t.titulo} onClick={() => abrir(t.id)}>{t.titulo}</button>, <div key={t.id} className="carril" title={`${fechaCorta(f.inicio)} a ${fechaCorta(f.fin)}`}><div className={`barrita ${t.estado === 'hecha' ? 'hecha' : t.profesional ? 'pro' : ''}`} style={{ left: `${(diasEntre(p.inicioObra, f.inicio) / total) * 100}%`, width: `${(t.dias / total) * 100}%` }} /></div>]; })}</div></div></section>
    <section className="pila"><div className="fila entre"><h2 style={{ textTransform: 'capitalize' }}>{new Date(a, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</h2><div className="fila"><button className="btn ico" aria-label="Mes anterior" onClick={() => mover(-1)}><ChevronLeft size={20} /></button><button className="btn ico" aria-label="Mes siguiente" onClick={() => mover(1)}><ChevronRight size={20} /></button></div></div>
      <div className="mes">{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x, i) => <div key={i} className="cab">{x}</div>)}{Array.from({ length: hueco }, (_, i) => <div key={`h${i}`} />)}{Array.from({ length: dias }, (_, i) => { const f = `${mes}-${String(i + 1).padStart(2, '0')}`; return <div key={f} className={f === hoy() ? 'hoy' : ''}><span className="num">{i + 1}</span>{p.tareas.filter((t) => { const x = fechas.get(t.id)!; return x.inicio <= f && f <= x.fin && (x.inicio === f || i === 0 || (hueco + i) % 7 === 0); }).map((t) => <button key={t.id} className="corta" onClick={() => abrir(t.id)} title={t.titulo}>{t.titulo}</button>)}</div>; })}</div></section></div>;
}

const MOMENTO = [['antes', 'Antes'], ['durante', 'Durante'], ['despues', 'Después']] as const;
export function useSubirFotos(momento: Foto['momento'], est: string) {
  const p = useAlmacen((s) => s.proyecto)!, { editar, avisar } = useAlmacen(), [sube, setSube] = useState(false);
  const subir = async (fs: FileList | null, titulo = '') => {
    if (!fs?.length) return false; setSube(true);
    try { for (const f of [...fs]) { const { blob } = await prepararImagen(f), blobId = nuevoId(); await guardarBlob(p.id, blobId, blob); editar((d) => { d.fotos.push({ id: nuevoId(), blobId, fecha: hoy(), titulo, momento, estanciaId: est || null }); }); } return true; } catch (e) { console.error(e); avisar(e instanceof ErrorArchivo ? e.message : 'No se ha podido guardar la foto. Puede faltar espacio.', 'error'); return false; } finally { setSube(false); }
  };
  return { subir, sube };
}
function Fotos() {
  const p = useAlmacen((s) => s.proyecto)!, { editar, avisar } = useAlmacen(), archivo = useRef<HTMLInputElement>(null), [momento, setMomento] = useState<Foto['momento']>('durante'), [est, setEst] = useState(''), { subir, sube } = useSubirFotos(momento, est);
  const nombre = (id: string | null) => p.estancias.find((e) => e.id === id)?.nombre, orden = [...p.fotos].sort((a, b) => a.fecha.localeCompare(b.fecha)), dias = [...new Set(orden.map((f) => f.fecha))];
  return <div className="pila l">
    <div className="panel fila envuelve" style={{ alignItems: 'flex-end' }}><Selector etiqueta="Momento" valor={momento} opciones={MOMENTO} onCambio={setMomento} /><Selector etiqueta="Habitación" valor={est} opciones={[['', 'General'], ...p.estancias.map((e) => [e.id, e.nombre] as const)]} onCambio={setEst} /><button className="btn pri" disabled={sube} onClick={() => archivo.current!.click()}><Camera size={18} aria-hidden /> {sube ? 'Guardando…' : 'Añadir fotos'}</button><input ref={archivo} type="file" accept="image/*" multiple hidden aria-label="Fotos de la obra" onChange={(e) => { void subir(e.target.files).then(() => { if (archivo.current) archivo.current.value = ''; }); }} /></div>
    {!p.fotos.length && <div className="vacio"><p>Haz fotos antes de empezar y, sobre todo, de tubos y cables antes de taparlos. Te ahorrarán taladrar donde no debes.</p></div>}
    {p.fotos.length > 1 && <Comparador />}
    {dias.map((dia) => <section key={dia} className="pila"><h2>{fechaCorta(dia)}</h2><div className="fotos">{orden.filter((f) => f.fecha === dia).map((f) => <figure key={f.id}><FotoImg f={f} /><figcaption className="pila s" style={{ marginTop: 6 }}><span className="peq tenue">{MOMENTO.find(([m]) => m === f.momento)![1]}{f.estanciaId && nombre(f.estanciaId) && `, ${nombre(f.estanciaId)}`}</span><div className="fila"><input aria-label="Descripción de la foto" placeholder="Describe la foto" value={f.titulo} maxLength={200} onChange={(e) => editar((d) => { const x = d.fotos.find((y) => y.id === f.id); if (x) x.titulo = e.target.value; }, `foto-${f.id}`)} /><button className="btn plano ico" aria-label="Borrar foto" onClick={() => { editar((d) => { d.fotos = d.fotos.filter((x) => x.id !== f.id); }); avisar('Foto borrada.', 'ok', { texto: 'Deshacer', fn: useAlmacen.getState().deshacer }); }}><Trash2 size={16} /></button></div></figcaption></figure>)}</div></section>)}
  </div>;
}
const FotoImg = ({ f, estilo }: { f: Foto; estilo?: React.CSSProperties }) => { const u = useBlob(f.blobId); return u ? <img src={u} alt={f.titulo || `Foto del ${fechaCorta(f.fecha)}`} style={estilo} draggable={false} /> : <div style={{ aspectRatio: '4/3' }} />; };

function Comparador() {
  const { fotos } = useAlmacen((s) => s.proyecto)!, ord = [...fotos].sort((a, b) => a.fecha.localeCompare(b.fecha)), [ia, setA] = useState(''), [ib, setB] = useState(''), [x, setX] = useState(50);
  const a = fotos.find((f) => f.id === ia) ?? ord.find((f) => f.momento === 'antes') ?? ord[0], b = fotos.find((f) => f.id === ib) ?? ord.findLast((f) => f.momento === 'despues' && f !== a) ?? ord.findLast((f) => f !== a)!;
  const ops = ord.map((f, i) => [f.id, f.titulo || `Foto ${i + 1}, ${fechaCorta(f.fecha)}`] as const);
  return <section className="pila"><h2>Comparar antes y después</h2><div className="rejilla"><Selector etiqueta="Antes" valor={a.id} opciones={ops} onCambio={setA} /><Selector etiqueta="Después" valor={b.id} opciones={ops} onCambio={setB} /></div>
    <div className="comparador" style={{ maxWidth: 720 }}><FotoImg f={b} /><FotoImg f={a} estilo={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} /><div className="linea" style={{ left: `${x}%` }} /><span className="etq" style={{ left: 8 }}>Antes</span><span className="etq" style={{ right: 8 }}>Después</span></div>
    <input type="range" min={0} max={100} value={x} aria-label="Posición de la comparación" style={{ maxWidth: 720 }} onChange={(e) => setX(+e.target.value)} /></section>;
}
