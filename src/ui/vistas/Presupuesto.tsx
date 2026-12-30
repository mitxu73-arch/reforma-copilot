import { Calculator, Download, FileText, FileUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { entregarArchivo, nombreArchivo } from '../../datos/intercambio';
import { NOMBRE_GREMIO } from '../../dominio/catalogo';
import { costePartida, euros, generarCompras, generarPartidas, presupuestoCSV, totales } from '../../dominio/presupuesto';
import { GREMIOS, hoy, nuevoId, type Gremio, type Partida } from '../../dominio/tipos';
import { Confirmar, fechaCorta, Nota, NotaLegal, Numero, Pestanas, Selector } from '../componentes';
import { opciones } from '../plano/Lateral';
import { Compras } from './Compras';
import { Gremios } from './Gremios';
import { MueblesLista } from './MueblesLista';
import { ImportarPrecios } from './ImportarPrecios';

export default function Presupuesto() {
  const deRuta = () => (location.hash.endsWith('/compras') ? 'compras' : location.hash.endsWith('/muebles') ? 'muebles' : location.hash.endsWith('/gremios') ? 'gremios' : null), [t, setT] = useState<'partidas' | 'gremios' | 'muebles' | 'compras' | 'gastos'>(deRuta() ?? 'partidas');
  useEffect(() => { const f = () => { const r = deRuta(); if (r) setT(r); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return <div className="pagina"><h1>Presupuesto</h1><Cifras /><Pestanas etiqueta="Presupuesto" valor={t} onCambio={setT} opciones={[['partidas', 'Obra'], ['gremios', 'Pedir precio'], ['muebles', 'Muebles'], ['compras', 'Materiales'], ['gastos', 'Gastos reales']]} />{t === 'partidas' ? <Partidas /> : t === 'gremios' ? <Gremios /> : t === 'muebles' ? <MueblesLista /> : t === 'compras' ? <Compras /> : <Gastos />}<NotaLegal /></div>;
}

function Cifras() {
  const p = useAlmacen((s) => s.proyecto)!, t = totales(p), queda = t.total - t.gastado;
  if (!p.partidas.length && !p.gastos.length) return null;
  return <div className="panel rejilla"><div><p className="peq tenue">Total con IVA</p><p className="cifra">{euros(t.total)}</p></div><div><p className="peq tenue">Imprevistos incluidos</p><p className="cifra">{euros(t.imprevistos)}</p></div><div><p className="peq tenue">Ahorras por hacerlo tú</p><p className="cifra">{euros(t.ahorro)}</p></div><div><p className="peq tenue">{queda < 0 ? 'Te has pasado en' : 'Te queda por gastar'}</p><p className="cifra" style={queda < 0 ? { color: 'var(--error)' } : undefined}>{euros(Math.abs(queda))}</p></div></div>;
}

/** Gremios con trabajos que no debe asumir un particular sin ayuda. */
const DELICADO: Partial<Record<Gremio, string>> = { electricidad: 'La parte eléctrica debe ejecutarla o supervisarla una empresa habilitada, aunque hagas tú las rozas.' };

function Partidas() {
  const p = useAlmacen((s) => s.proyecto)!, { editar, avisar } = useAlmacen(), [recalcular, setRecalcular] = useState(false), [importar, setImportar] = useState(false);
  const generar = () => { const r = generarPartidas(p); if (!r.length) { avisar('Dibuja antes las habitaciones: las cantidades salen del plano.', 'error'); return; } editar((d) => { d.partidas = r; d.compras = generarCompras({ ...d, partidas: r } as typeof p); }); avisar('Presupuesto calculado con las medidas del plano.'); };
  const con = (x: Partida, campo: string, fn: (y: Partida) => void) => editar((d) => { const y = d.partidas.find((z) => z.id === x.id); if (y) fn(y); }, `${x.id}-${campo}`);
  const sacar = async (f: () => Promise<void>) => { try { await f(); } catch (e) { if ((e as Error).name !== 'AbortError') { console.error(e); avisar('No se ha podido crear el archivo. Inténtalo de nuevo.', 'error'); } } };
  const nombre = `presupuesto-${nombreArchivo(p.nombre)}`;
  return <div className="pila l">
    <div className="fila envuelve"><button className="btn pri" onClick={() => (p.partidas.some((x) => x.clave) ? setRecalcular(true) : generar())}><Calculator size={18} aria-hidden /> {p.partidas.length ? 'Recalcular con el plano' : 'Calcular el presupuesto'}</button>
      <button className="btn" disabled={!p.partidas.length} onClick={() => setImportar(true)}><FileUp size={18} aria-hidden /> Importar precios</button>
      <button className="btn" disabled={!p.partidas.length} onClick={() => void sacar(async () => { const { presupuestoPDF } = await import('../../datos/pdf'); await entregarArchivo(`${nombre}.pdf`, await presupuestoPDF(p)); })}><FileText size={18} aria-hidden /> PDF</button>
      <button className="btn" disabled={!p.partidas.length} onClick={() => void sacar(() => entregarArchivo(`${nombre}.csv`, new Blob([presupuestoCSV(p)], { type: 'text/csv;charset=utf-8' })))}><Download size={18} aria-hidden /> CSV</button></div>
    <Nota>Los precios son de partida y sin IVA. Los marcados como «estimación propia» no están contrastados: cámbialos o importa una tarifa cuando tengas presupuestos reales.</Nota>
    {!p.partidas.length && <div className="vacio"><p>Aún no hay partidas. Pulsa «Calcular el presupuesto» y saldrán solas con las medidas de tu plano.</p></div>}
    {GREMIOS.map((g) => { const ps = p.partidas.filter((x) => x.gremio === g); return <section key={g} className="pila s">
      <div className="fila entre"><h2>{NOMBRE_GREMIO[g]}</h2><strong className="num">{euros(ps.reduce((s, x) => s + costePartida(x), 0))}</strong></div>
      {DELICADO[g] && ps.some((x) => x.hagoYo) && <Nota tipo="aviso">{DELICADO[g]}</Nota>}
      {ps.length > 0 && <div className="tabla"><table className="apilada"><thead><tr><th style={{ width: '32%' }}>Partida</th><th>Cantidad</th><th>Material €/ud</th><th>Mano de obra €/ud</th><th>Lo hago yo</th><th className="der">Importe</th><th /></tr></thead><tbody>{ps.map((x) => <tr key={x.id}>
        <td className="todo"><input aria-label="Nombre de la partida" value={x.nombre} maxLength={200} onChange={(e) => con(x, 'n', (y) => { y.nombre = e.target.value; })} /><span className="peq tenue">{x.origenPrecio}</span></td>
        <td data-etq={x.unidad}><Numero oculta etiqueta={`Cantidad de ${x.nombre}, ${x.unidad}`} valor={x.cantidad} onCambio={(v) => con(x, 'c', (y) => { y.cantidad = v; })} /><span className="peq tenue soloancho">{x.unidad}</span></td>
        <td data-etq="Material €"><Numero oculta etiqueta={`Material de ${x.nombre}, euros por ${x.unidad}`} valor={x.material} onCambio={(v) => con(x, 'm', (y) => { y.material = v; y.origenPrecio = 'Precio tuyo'; })} /></td>
        <td data-etq="Mano de obra €"><Numero oculta etiqueta={`Mano de obra de ${x.nombre}, euros por ${x.unidad}`} valor={x.manoObra} onCambio={(v) => con(x, 'o', (y) => { y.manoObra = v; y.origenPrecio = 'Precio tuyo'; })} /></td>
        <td data-etq="Lo hago yo"><input type="checkbox" aria-label={`Hago yo: ${x.nombre}`} checked={x.hagoYo} onChange={(e) => con(x, 'y', (y) => { y.hagoYo = e.target.checked; })} /></td>
        <td className="der num" data-etq="Importe">{euros(costePartida(x))}</td>
        <td className="der"><button className="btn plano ico" aria-label={`Borrar ${x.nombre}`} onClick={() => { editar((d) => { d.partidas = d.partidas.filter((y) => y.id !== x.id); }); avisar('Partida borrada.', 'ok', { texto: 'Deshacer', fn: useAlmacen.getState().deshacer }); }}><Trash2 size={18} /></button></td></tr>)}</tbody></table></div>}
      <div><button className="btn plano" onClick={() => editar((d) => { d.partidas.push({ id: nuevoId(), gremio: g, nombre: 'Partida nueva', unidad: 'ud', cantidad: 1, material: 0, manoObra: 0, hagoYo: false, clave: null, origenPrecio: 'Introducido a mano' }); })}><Plus size={18} aria-hidden /> Añadir a {NOMBRE_GREMIO[g].toLowerCase()}</button></div></section>; })}
    <section className="panel rejilla"><Numero etiqueta="Margen para imprevistos" sufijo="%" max={100} valor={p.imprevistosPct} onCambio={(v) => editar((d) => { d.imprevistosPct = v; }, 'imp')} ayuda="En reformas conviene no bajar del 10 %." /><Numero etiqueta="IVA" sufijo="%" max={100} valor={p.ivaPct} onCambio={(v) => editar((d) => { d.ivaPct = v; }, 'iva')} ayuda="21 % general. Algunas obras en vivienda tienen un tipo reducido: pregúntalo." /></section>
    {importar && <ImportarPrecios inicial="partidas" onCerrar={() => setImportar(false)} />}
    {recalcular && <Confirmar titulo="¿Recalcular con el plano?" texto="Se actualizan las cantidades de las partidas automáticas y se añaden las que falten. Se conservan tus precios, lo que haces tú y las partidas añadidas a mano. Puedes deshacerlo." accion="Recalcular" onNo={() => setRecalcular(false)} onSi={() => { setRecalcular(false); generar(); }} />}
  </div>;
}

function Gastos() {
  const p = useAlmacen((s) => s.proyecto)!, editar = useAlmacen((s) => s.editar), t = totales(p), [g, setG] = useState({ fecha: hoy(), concepto: '', gremio: 'acabados' as Gremio, importe: 0 });
  return <div className="rejilla dos">
    <div className="pila l"><form className="panel pila" onSubmit={(e) => { e.preventDefault(); if (!g.concepto.trim() || !g.importe || !g.fecha) return; editar((d) => { d.gastos.push({ id: nuevoId(), ...g, concepto: g.concepto.trim() }); }); setG({ ...g, concepto: '', importe: 0 }); }}><h2>Apuntar un gasto</h2><label className="campo"><span>Concepto</span><input value={g.concepto} maxLength={200} required onChange={(e) => setG({ ...g, concepto: e.target.value })} /></label><div className="rejilla"><Numero etiqueta="Importe con IVA" sufijo="€" valor={g.importe} onCambio={(importe) => setG({ ...g, importe })} /><label className="campo"><span>Fecha</span><input type="date" value={g.fecha} required onChange={(e) => setG({ ...g, fecha: e.target.value })} /></label><Selector etiqueta="Gremio" valor={g.gremio} opciones={opciones(NOMBRE_GREMIO)} onCambio={(gremio) => setG({ ...g, gremio })} /></div><div><button className="btn pri" disabled={!g.concepto.trim() || !g.importe}>Guardar gasto</button></div></form>
      {p.gastos.length > 0 && <section><h2>Gastos</h2><ul className="lista lineas">{[...p.gastos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((x) => <li key={x.id} className="fila"><div className="crece"><strong>{x.concepto}</strong><p className="peq tenue">{fechaCorta(x.fecha)}, {NOMBRE_GREMIO[x.gremio].toLowerCase()}</p></div><span className="num">{euros(x.importe, 2)}</span><button className="btn plano ico" aria-label={`Borrar ${x.concepto}`} onClick={() => editar((d) => { d.gastos = d.gastos.filter((y) => y.id !== x.id); })}><Trash2 size={16} /></button></li>)}</ul></section>}</div>
    <section className="pila"><h2>Gastado frente a previsto</h2><p className="peq tenue">Previsto con imprevistos e IVA incluidos.</p>{t.porGremio.map((x) => { const pct = x.previsto ? (x.gastado / x.previsto) * 100 : x.gastado ? 100 : 0, mal = x.gastado > x.previsto; return <div key={x.gremio} className="pila s"><div className="fila entre"><span>{NOMBRE_GREMIO[x.gremio]}</span><span className="num">{euros(x.gastado)} de {euros(x.previsto)}</span></div><div className="progreso" aria-hidden><div className={mal ? 'mal' : ''} style={{ width: `${Math.min(100, pct)}%` }} /></div>{mal && <span className="peq" style={{ color: 'var(--error)' }}>Pasado en {euros(x.gastado - x.previsto)}</span>}</div>; })}</section>
  </div>;
}
