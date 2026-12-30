/** Pedir presupuesto a cada gremio y comparar las respuestas. */
import { Check, Copy, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { NOMBRE_GREMIO } from '../../dominio/catalogo';
import { ANTES_DE_ACEPTAR, comparar, encargo, estimado, peticion } from '../../dominio/ofertas';
import { euros, generarCompras, generarPartidas } from '../../dominio/presupuesto';
import { GREMIOS, hoy, nuevoId, type Gremio } from '../../dominio/tipos';
import { Dialogo, fechaCorta, Nota, Numero, Selector } from '../componentes';

export function Gremios() {
  const p = useAlmacen((s) => s.proyecto)!, [pedir, setPedir] = useState<Gremio | null>(null), [apuntar, setApuntar] = useState<Gremio | null>(null), con = GREMIOS.filter((g) => encargo(p, g).length || p.ofertas?.some((o) => o.gremio === g));
  const { editar, avisar, deshacer } = useAlmacen.getState();
  if (!con.length) return <div className="vacio"><p>Dibuja antes las habitaciones: el mensaje para cada empresa sale de las medidas del plano.</p></div>;
  const elegir = (id: string, g: Gremio, si: boolean) => { editar((d) => { if (si && !p.partidas.length) { d.partidas = generarPartidas(p); d.compras = generarCompras({ ...d, partidas: d.partidas } as typeof p); } for (const o of d.ofertas ?? []) if (o.gremio === g) o.elegida = si && o.id === id; }); if (si) avisar('Elegido. El total de tu obra ya usa este precio.', 'ok', { texto: 'Deshacer', fn: deshacer }); };
  return <div className="pila l">
    <p>Envía a cada empresa el mismo mensaje, con tus medidas. Así los precios que te den se pueden comparar. Lo normal es pedir tres.</p>
    {con.map((g) => { const cs = comparar(p, g), est = estimado(p, g), max = Math.max(est, ...cs.map((c) => c.total)); return <section key={g} className="panel pila">
      <div><h2>{NOMBRE_GREMIO[g]}</h2>{est > 0 && <p className="tenue num">Estimación de la aplicación: {euros(est)} con IVA</p>}</div>
      {cs.length > 0 && <ul className="lista lineas">{cs.map(({ oferta: o, total, dif, barata, aviso }) => <li key={o.id} className="pila s">
        <div className="fila entre"><strong>{o.empresa}</strong><strong className="num">{euros(total)}</strong></div>
        <div className="progreso" aria-hidden="true"><div style={{ width: `${(total / max) * 100}%` }} /></div>
        <p className="peq tenue num">{fechaCorta(o.fecha)}{!o.conIva && `, ${euros(o.importe)} sin IVA`}{dif !== null && `, ${Math.abs(dif) < 0.03 ? 'casi igual que la estimación' : `${Math.round(Math.abs(dif) * 100)} % ${dif > 0 ? 'más' : 'menos'} que la estimación`}`}</p>
        {(barata || o.elegida) && <p className="fila envuelve" style={{ gap: 6 }}>{o.elegida && <span className="chip bien"><Check size={13} aria-hidden /> Elegido</span>}{barata && <span className="chip info">El más barato</span>}</p>}
        {aviso && <Nota tipo="aviso">{aviso}</Nota>}{o.notas && <p className="peq">{o.notas}</p>}
        <div className="fila"><button className="btn" aria-pressed={o.elegida} onClick={() => elegir(o.id, g, !o.elegida)}>{o.elegida ? 'Quitar la elección' : 'Elegir este'}</button><button className="btn plano ico" aria-label={`Borrar el presupuesto de ${o.empresa}`} onClick={() => { editar((d) => { d.ofertas = d.ofertas?.filter((x) => x.id !== o.id); }); avisar('Presupuesto borrado.', 'ok', { texto: 'Deshacer', fn: deshacer }); }}><Trash2 size={18} /></button></div></li>)}</ul>}
      <div className="fila envuelve"><button className="btn pri" disabled={!encargo(p, g).length} onClick={() => setPedir(g)}><MessageCircle size={18} aria-hidden /> Pedir presupuesto</button><button className="btn" onClick={() => setApuntar(g)}><Plus size={18} aria-hidden /> Apuntar un precio</button></div></section>; })}
    <details className="panel"><summary>Antes de aceptar un presupuesto</summary><ul>{ANTES_DE_ACEPTAR.map((x) => <li key={x}>{x}</li>)}</ul></details>
    <Nota>La estimación sale de precios orientativos, algunos sin contrastar. Si varias empresas dan más, lo normal es que se equivoque la estimación.</Nota>
    {pedir && <Pedir g={pedir} cerrar={() => setPedir(null)} />}{apuntar && <Apuntar g0={apuntar} cerrar={() => setApuntar(null)} />}
  </div>;
}

function Pedir({ g, cerrar }: { g: Gremio; cerrar: () => void }) {
  const p = useAlmacen((s) => s.proyecto)!, avisar = useAlmacen((s) => s.avisar), [texto, setTexto] = useState(() => peticion(p, g)), caja = useRef<HTMLTextAreaElement>(null);
  const copiar = async () => { let ok = false; try { await navigator.clipboard.writeText(texto); ok = true; } catch { caja.current?.focus(); caja.current?.select(); try { ok = document.execCommand('copy'); } catch { /* queda seleccionado para copiarlo a mano */ } } avisar(ok ? 'Copiado. Pégalo donde quieras.' : 'No se ha podido copiar solo. Mantén pulsado el texto y elige «Copiar».', ok ? 'ok' : 'error'); };
  return <Dialogo ancho titulo={`Pedir presupuesto de ${NOMBRE_GREMIO[g].toLowerCase()}`} onCerrar={cerrar}>
    <label className="campo"><span>Mensaje. Puedes cambiarlo antes de enviarlo.</span><textarea ref={caja} rows={13} value={texto} maxLength={8000} onChange={(e) => setTexto(e.target.value)} /></label>
    <div className="fila envuelve"><button className="btn pri" onClick={() => void copiar()}><Copy size={18} aria-hidden /> Copiar el mensaje</button><a className="btn" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden /> Abrir en WhatsApp</a></div>
    <p className="peq tenue">No se envía nada hasta que elijas tú el contacto. Lo que haces tú no se pide.</p>
  </Dialogo>;
}

function Apuntar({ g0, cerrar }: { g0: Gremio; cerrar: () => void }) {
  const editar = useAlmacen((s) => s.editar), [o, setO] = useState({ gremio: g0, empresa: '', importe: 0, conIva: 'si' as 'si' | 'no', notas: '' }), vale = !!o.empresa.trim() && o.importe > 0;
  return <Dialogo titulo="Apuntar un precio" onCerrar={cerrar}><form className="pila" onSubmit={(e) => { e.preventDefault(); if (!vale) return; editar((d) => { (d.ofertas ??= []).push({ id: nuevoId(), gremio: o.gremio, empresa: o.empresa.trim(), importe: o.importe, conIva: o.conIva === 'si', fecha: hoy(), notas: o.notas.trim(), elegida: false }); }); cerrar(); }}>
    <label className="campo"><span>Empresa o persona</span><input value={o.empresa} maxLength={200} required onChange={(e) => setO({ ...o, empresa: e.target.value })} /></label>
    <div className="rejilla"><Numero etiqueta="Precio total" sufijo="€" valor={o.importe} onCambio={(importe) => setO((x) => ({ ...x, importe }))} /><Selector etiqueta="¿Lleva el IVA?" valor={o.conIva} opciones={[['si', 'Sí, con IVA'], ['no', 'No, sin IVA']]} onCambio={(conIva) => setO({ ...o, conIva })} /></div>
    <label className="campo"><span>Notas (opcional)</span><textarea rows={2} maxLength={2000} placeholder="Qué no incluye, cuándo puede empezar…" value={o.notas} onChange={(e) => setO({ ...o, notas: e.target.value })} /></label>
    <div><button className="btn pri" disabled={!vale}>Guardar</button></div></form></Dialogo>;
}
