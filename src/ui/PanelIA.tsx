/** Panel del copiloto: conversación, citas, riesgos y consulta a un profesional. */
import { Camera, ExternalLink, HardHat, LoaderCircle, Send, Settings, Square, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EN_CLAUDE, usar, type Claude } from '../claude/plataforma';
import { avisoTope, contarPregunta, leerTope, useTope } from '../claude/tope';
import { useAlmacen } from '../datos/almacen';
import { ErrorArchivo, prepararImagen } from '../datos/archivos';
import { bd } from '../datos/bd';
import { AVISO } from '../dominio/normativa';
import { detectarRiesgos } from '../dominio/riesgos';
import { nuevoId, type Cita, type Mensaje } from '../dominio/tipos';
import { responder } from '../ia/asistente';
import { aplicarOrdenes, leerOrden, type Orden } from '../dominio/ordenes';
import { esLocal } from '../ia/proveedor';
import { Confirmar, Dialogo, irA, Nota } from './componentes';

const EJEMPLOS = EN_CLAUDE ? ['Amuebla toda la casa', 'Coloca la electricidad y la fontanería', 'Revisa mi proyecto y dime qué me falta', '¿Por dónde empiezo la obra?', '¿En qué puedo ahorrar?'] : ['Amuebla toda la casa', '¿Puedo tirar la pared de la cocina?', '¿A qué distancia de la ducha puede ir un enchufe?', '¿Qué pendiente necesita el desagüe?', '¿Cuánto va a costar la reforma?'];
const CONF = { alta: ['bien', 'Confianza alta'], media: ['info', 'Confianza media'], baja: ['aviso', 'Confianza baja'], ninguna: ['', 'Sin respuesta en las fuentes'] } as const;

export function PanelIA() {
  const s = useAlmacen(), p = s.proyecto!, [texto, setTexto] = useState(s.preguntaIA ?? ''), [cita, setCita] = useState<Cita | null>(null), [ocupado, setOcupado] = useState(false), [borrar, setBorrar] = useState(false), [estado, setEstado] = useState('');
  const control = useRef<AbortController | null>(null), fin = useRef<HTMLDivElement>(null), campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }); }, [s.mensajes.length, ocupado]);
  useEffect(() => { if (s.preguntaIA !== null) setTexto(s.preguntaIA); campo.current?.focus(); }, [s.preguntaIA]);
  useEffect(() => () => control.current?.abort(), []);
  // undefined mientras se comprueba; null si aquí no se puede usar.
  const [claude, setClaude] = useState<Claude | null | undefined>(EN_CLAUDE ? undefined : null), [admiteFoto, setAdmiteFoto] = useState(false), [foto, setFoto] = useState<Blob | null>(null), [parcial, setParcial] = useState('');
  const elegir = useRef<HTMLInputElement>(null), vista = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);
  useEffect(() => { if (EN_CLAUDE) void usar('sample').then((c) => { setClaude(() => c); return c?.limits(); }).then((l) => setAdmiteFoto(!!l?.images)).catch(() => {}); }, []);
  const ponerFoto = async (f: File | undefined) => { if (!f) return; try { setFoto((await prepararImagen(f, 1600)).blob); campo.current?.focus(); } catch (e) { console.error(e); s.avisar(e instanceof ErrorArchivo ? e.message : 'No se ha podido leer la foto.', 'error'); } };
  const usadas = useTope((t) => t.n), agotado = EN_CLAUDE && usadas >= s.ia.topeDiario, aviso = EN_CLAUDE && claude ? avisoTope(usadas, s.ia.topeDiario) : null;
  useEffect(() => { if (EN_CLAUDE) void leerTope().catch(console.error); }, [s.mensajes.length]);
  const conModelo = EN_CLAUDE ? !!claude : s.ia.activo && !!s.ia.modelo;

  /** Último cambio hecho desde aquí, para poder deshacerlo mientras no se toque nada más. */
  const [cambio, setCambio] = useState<{ id: string; p: typeof p } | null>(null);
  /** Aplica las órdenes en un solo paso de deshacer y cuenta el resultado. */
  const aplicar = (m: Mensaje, ordenes: Orden[]): Mensaje => {
    const g = useAlmacen.getState(); if (g.proyecto?.id !== m.proyectoId) return m;
    let r: ReturnType<typeof aplicarOrdenes> = []; g.editar((d) => { r = aplicarOrdenes(d, ordenes); }); g.seleccionar(null);
    const si = r.filter((x) => x.ok).map((x) => `- ${x.texto}`), no = r.filter((x) => !x.ok).map((x) => x.texto); if (si.length) setCambio({ id: m.id, p: useAlmacen.getState().proyecto! });
    return { ...m, texto: [m.texto, si.join('\n')].filter(Boolean).join('\n\n'), avisos: [...m.avisos, ...no] };
  };

  const guardar = async (m: Mensaje) => {
    const g = useAlmacen.getState(); if (g.proyecto?.id === m.proyectoId) g.ponerMensajes([...g.mensajes, m]);
    try { await (await bd()).put('mensajes', m); } catch (e) { console.error(e); g.avisar('La conversación no se ha podido guardar.', 'error'); }
  };
  const enviar = async (q: string) => {
    const pregunta = q.trim(); if (!pregunta || ocupado) return;
    const historial = s.mensajes; setTexto(''); setOcupado(true); setParcial(''); setEstado('Buscando en tus fuentes…'); control.current = new AbortController();
    await guardar({ id: nuevoId(), proyectoId: p.id, fecha: new Date().toISOString(), autor: 'usuario', texto: foto ? `${pregunta}\n(Con una foto adjunta)` : pregunta, citas: [], riesgos: [], confianza: null, motivoConfianza: '', modelo: null, avisos: [] });
    // Lo que se entiende sin duda se hace aquí mismo, sin gastar uso de Claude.
    const claro = foto ? null : leerOrden(pregunta, p);
    if (claro) { try { await guardar(aplicar({ id: nuevoId(), proyectoId: p.id, fecha: new Date().toISOString(), autor: 'copiloto', texto: 'Hecho. Míralo en Diseño y dime qué cambio.', citas: [], riesgos: [], confianza: null, motivoConfianza: '', modelo: null, avisos: [] }, claro)); setEstado('Cambios hechos'); } finally { setOcupado(false); } return; }
    try { const { ordenes, ...resp } = await responder({ pregunta, proyecto: p, documentos: s.documentos, historial, ajustes: s.ia, clave: s.clave, senal: control.current.signal, claude: EN_CLAUDE && !agotado ? (claude === undefined ? await usar('sample') : claude) : null, foto, alEscribir: setParcial }), m = ordenes?.length ? aplicar(resp, ordenes) : resp; if (m.modelo === 'Claude') await contarPregunta().catch(console.error); await guardar(m); setEstado('Respuesta lista'); } catch (e) {
      if (control.current?.signal.aborted) { setTexto(pregunta); setEstado('Cancelado'); } else { console.error(e); setTexto(pregunta); s.avisar('No se ha podido responder. Tu pregunta sigue escrita: inténtalo de nuevo.', 'error'); }
    } finally { setOcupado(false); setParcial(''); }
  };
  /** Apunta la duda en el plan de obra y copia un texto listo para enviar. */
  const consultar = async (m: Mensaje, i: number) => {
    const pregunta = s.mensajes.slice(0, i).findLast((x) => x.autor === 'usuario')?.texto ?? 'Duda de la reforma', quien = (m.riesgos[0] ?? detectarRiesgos(pregunta)[0])?.profesional ?? 'Arquitecto técnico o profesional del gremio', titulo = `Consultar: ${pregunta}`.slice(0, 200);
    if (p.tareas.some((t) => t.titulo === titulo)) { s.avisar('Ya tienes esta consulta en el plan de obra.', 'ok', { texto: 'Ver', fn: () => irA('obra') }); return; }
    const mensaje = `Hola, estoy reformando mi vivienda${p.vivienda.anio ? ` (edificio de ${p.vivienda.anio})` : ''} y necesito consultar lo siguiente: ${pregunta}`;
    s.editar((d) => { let f = d.fases[0]; if (!f) { f = { id: nuevoId(), nombre: 'Preparación y permisos', efecto: 'ninguno' }; d.fases.push(f); } d.tareas.push({ id: nuevoId(), faseId: f.id, titulo, notas: `Mensaje para enviar:\n${mensaje}`, estado: 'pendiente', dias: 1, dependeDe: [], desde: null, profesional: quien, pos: null, checklist: [] }); });
    let copiado = false; try { await navigator.clipboard.writeText(mensaje); copiado = true; } catch { /* sin permiso de portapapeles: queda en las notas */ }
    s.avisar(`Apuntado en el plan de obra. ${copiado ? 'He copiado un mensaje para enviarlo.' : 'El mensaje para enviar está en sus notas.'}`, 'ok', { texto: 'Ver', fn: () => { irA('obra'); if (innerWidth <= 820) s.abrirIA(false); } });
  };

  return (
    <aside className="ia" aria-label="Copiloto">
      <div className="fila entre" style={{ padding: '8px 8px 8px 16px', borderBottom: '1px solid var(--linea)' }}>
        <div className="crece"><h2>Copiloto</h2><p className="peq tenue corta">{EN_CLAUDE ? (claude === undefined ? 'Conectando con Claude…' : claude ? 'Claude, con tu plan' : 'Claude no está disponible aquí: solo busca y cita') : conModelo ? `${s.ia.modelo}${esLocal(s.ia.url) ? ', en tu red' : ', servidor externo'}` : 'Busca y cita, sin modelo de IA'}</p></div>
        {s.mensajes.length > 0 && <button className="btn plano ico" aria-label="Borrar la conversación" title="Borrar la conversación" onClick={() => setBorrar(true)}><Trash2 size={18} /></button>}
        <a className="btn plano ico" href="#/ajustes" aria-label="Ajustes de IA" title="Ajustes de IA" onClick={() => { if (innerWidth <= 820) s.abrirIA(false); }}><Settings size={18} /></a><button className="btn plano ico" onClick={() => s.abrirIA(false)} aria-label="Cerrar copiloto"><X size={20} /></button>
      </div>
      <div className="mensajes" tabIndex={0} role="log" aria-label="Conversación">
        {!s.mensajes.length && <div className="pila"><p>{EN_CLAUDE ? 'Soy Claude. Pídeme cambios, como «pon una planta en el salón», o pregúntame lo que quieras. Conozco tu proyecto y te digo de dónde sale cada dato. Cuando algo es orientación general mía, lo señalo.' : 'Pregunta sobre tu reforma. Busco en tus documentos, en tu proyecto y en una guía básica, y te digo de dónde sale cada dato. Si no aparece, te lo digo.'}</p>{EN_CLAUDE && claude && <p className="peq tenue">Cada pregunta gasta del uso de tu plan de Claude y le envía los datos del proyecto, los fragmentos de documentos que hagan falta, la conversación reciente y la foto que adjuntes. La primera vez te pedirá permiso.</p>}<ul className="lista">{EJEMPLOS.map((e) => <li key={e}><button className="btn" style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', fontWeight: 400 }} onClick={() => void enviar(e)}>{e}</button></li>)}</ul>{!s.documentos.length && <p className="peq tenue">Aún no has subido documentos. <a href="#/documentos">Añade el REBT, un manual o un presupuesto</a>.</p>}</div>}
        {s.mensajes.map((m, i) => m.autor === 'usuario' ? <div key={m.id} className="burbuja usuario"><span className="oculto">Tú: </span>{m.texto}</div> : (
          <article key={m.id} className="burbuja pila" aria-label="Respuesta del copiloto">
            {m.riesgos.map((r) => <Nota key={r.id} tipo={r.nivel === 'alto' ? 'error' : 'aviso'}><strong>{r.titulo}</strong><p className="peq">{r.detalle}</p><p className="peq"><strong>Profesional:</strong> {r.profesional}</p></Nota>)}
            <Formato texto={m.texto} citas={m.citas} abrir={setCita} />
            {m.avisos.map((a) => <Nota key={a} tipo="aviso"><span className="peq">{a}</span></Nota>)}
            {m.confianza && <div className="pila s"><div className="fila envuelve"><span className={`chip ${CONF[m.confianza][0]}`}>{CONF[m.confianza][1]}</span>{m.modelo && <span className="peq tenue">{m.modelo}</span>}</div><span className="peq tenue">{m.motivoConfianza}</span></div>}
            {m.citas.length > 0 && <div className="pila s"><h3 className="peq">Fuentes</h3>{m.citas.map((c) => <button key={c.n} className="btn plano" style={{ justifyContent: 'flex-start', textAlign: 'left', fontWeight: 400, padding: '4px 6px', fontSize: '0.875rem' }} onClick={() => setCita(c)}><span className="cita" style={{ margin: 0 }}>{c.n}</span><span>{c.documento}, {c.seccion}{c.pagina && `, pág. ${c.pagina}`}</span></button>)}</div>}
            {cambio?.id === m.id && cambio.p === p && <div className="fila envuelve"><button className="btn pri" onClick={() => { irA('3d'); if (innerWidth <= 820) s.abrirIA(false); }}>Ver cómo queda</button><button className="btn" onClick={() => { s.deshacer(); setCambio(null); s.avisar('Deshecho.'); }}>Deshacer</button></div>}
            {m.confianza && <div><button className="btn" onClick={() => void consultar(m, i)}><HardHat size={18} aria-hidden /> {m.confianza === 'ninguna' ? 'No lo sé: consultar a un profesional' : 'Consultar a un profesional'}</button></div>}
          </article>
        ))}
        {ocupado && parcial && <div className="burbuja pila" aria-hidden><Formato texto={parcial} citas={[]} abrir={() => {}} /></div>}
        {ocupado && <p className="fila tenue"><LoaderCircle size={18} className="gira" aria-hidden /> {parcial ? 'Escribiendo. Al terminar compruebo las citas y las cifras.' : EN_CLAUDE && conModelo ? 'Claude está pensando. Puede tardar un minuto…' : conModelo ? 'Leyendo las fuentes y redactando…' : 'Buscando…'}</p>}
        <div ref={fin} />
      </div>
      <span className="oculto" role="status">{estado}</span>
      <form onSubmit={(e) => { e.preventDefault(); void enviar(texto); }}>
        {aviso && <div style={{ marginBottom: 8 }}><Nota tipo="aviso"><span className="peq">{aviso} <a href="#/ajustes" onClick={() => { if (innerWidth <= 820) s.abrirIA(false); }}>Cambiar el tope</a></span></Nota></div>}
        {vista && <div className="fila" style={{ marginBottom: 8 }}><img src={vista} alt="Foto adjunta" style={{ height: 56, borderRadius: 6 }} /><span className="peq tenue crece">Se envía con cada pregunta hasta que la quites. No se guarda.</span><button type="button" className="btn plano ico" aria-label="Quitar la foto" onClick={() => setFoto(null)}><X size={18} /></button></div>}
        <div className="fila" style={{ alignItems: 'flex-end' }}>{admiteFoto && <><button type="button" className="btn ico" aria-label="Adjuntar una foto" title="Adjuntar una foto" onClick={() => elegir.current!.click()}><Camera size={18} /></button><input ref={elegir} type="file" accept="image/*" hidden aria-label="Foto para Claude" onChange={(e) => { void ponerFoto(e.target.files?.[0]); e.target.value = ''; }} /></>}<label className="crece"><span className="oculto">Tu pregunta</span><textarea ref={campo} rows={2} value={texto} maxLength={4000} placeholder="Pide un cambio o pregunta" onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void enviar(texto); } }} /></label>
          {ocupado ? <button type="button" className="btn ico" aria-label="Parar" onClick={() => control.current?.abort()}><Square size={18} /></button> : <button className="btn pri ico" aria-label="Enviar" disabled={!texto.trim()}><Send size={18} /></button>}</div>
        <p className="peq tenue" style={{ marginTop: 6 }}>{AVISO}</p>
      </form>
      {cita && <Dialogo titulo={`Fuente ${cita.n}`} onCerrar={() => setCita(null)}><div><strong>{cita.documento}</strong><p className="tenue">{cita.seccion}{cita.pagina && `, página ${cita.pagina}`}</p></div><blockquote tabIndex={0}>{cita.texto}</blockquote>{cita.origen === 'guia' && <p className="peq">Es un resumen propio de la app, no el texto literal de la norma.</p>}{cita.url && /^https:/.test(cita.url) && <a href={cita.url} target="_blank" rel="noopener noreferrer">Consultar la fuente original <ExternalLink size={14} aria-hidden /></a>}</Dialogo>}
      {borrar && <Confirmar titulo="¿Borrar la conversación?" texto="Se borran las preguntas, las respuestas y las fuentes consultadas de este proyecto. No se puede deshacer." accion="Borrar" onNo={() => setBorrar(false)} onSi={() => { setBorrar(false); void bd().then(async (db) => { for (const m of s.mensajes) await db.delete('mensajes', m.id); s.ponerMensajes([]); }); }} />}
    </aside>
  );
}

/** Markdown mínimo y seguro: listas, negrita y citas. Nunca inserta HTML. */
function Formato({ texto, citas, abrir }: { texto: string; citas: Cita[]; abrir: (c: Cita) => void }) {
  const linea = (s: string): ReactNode[] => s.split(/(\[\d+\]|\*\*[^*]+\*\*)/).map((x, i) => { const n = /^\[(\d+)\]$/.exec(x), c = n && citas.find((y) => y.n === +n[1]); return c ? <button key={i} className="cita" onClick={() => abrir(c)} aria-label={`Ver fuente ${c.n}`}>{c.n}</button> : x.startsWith('**') ? <strong key={i}>{x.slice(2, -2)}</strong> : x; });
  const bloques: { t: 'p' | 'ol' | 'ul'; l: string[]; inicio?: number }[] = [];
  for (const l of texto.split('\n')) {
    if (!l.trim()) { bloques.push({ t: 'p', l: [] }); continue; }
    const o = /^\s*(\d+)[.)]\s+(.*)/.exec(l), u = /^\s*[-*•]\s+(.*)/.exec(l), t = o ? 'ol' : u ? 'ul' : 'p', ult = bloques[bloques.length - 1], cont = o ? o[2] : u ? u[1] : l.replace(/^#+\s*/, '');
    if (ult?.t === t && ult.l.length) ult.l.push(cont); else bloques.push({ t, l: [cont], inicio: o ? +o[1] : undefined });
  }
  return <>{bloques.filter((b) => b.l.length).map((b, i) => b.t === 'p' ? <p key={i}>{b.l.map((x, j) => <span key={j}>{j > 0 && <br />}{linea(x)}</span>)}</p> : b.t === 'ol' ? <ol key={i} start={b.inicio}>{b.l.map((x, j) => <li key={j}>{linea(x)}</li>)}</ol> : <ul key={i}>{b.l.map((x, j) => <li key={j}>{linea(x)}</li>)}</ul>)}</>;
}
