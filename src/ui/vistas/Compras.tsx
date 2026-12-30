/** Lista de la compra: todo el material de la obra, con envases y precios. */
import { Calculator, Download, FileUp, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { entregarArchivo, nombreArchivo } from '../../datos/intercambio';
import { NOMBRE_GREMIO } from '../../dominio/catalogo';
import { faltaParaMateriales, NO_INCLUYE } from '../../dominio/materiales';
import { comprasCSV, costeCompras, enEnvases, euros, generarCompras, llevarPreciosAPartidas } from '../../dominio/presupuesto';
import { esquemaCompra, GREMIOS, nuevoId, type Compra } from '../../dominio/tipos';
import { Nota, Numero } from '../componentes';
import { ImportarPrecios } from './ImportarPrecios';

const n2 = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

export function Compras() {
  const p = useAlmacen((s) => s.proyecto)!, { editar, avisar } = useAlmacen(), [nuevo, setNuevo] = useState(''), [importar, setImportar] = useState(false);
  const al = useMemo(() => generarCompras(p), [p]), falta = useMemo(() => faltaParaMateriales(p), [p]);
  const huella = (cs: Compra[]) => cs.filter((c) => c.clave).map((c) => `${c.clave}:${c.neto}`).sort().join();
  const desfasada = huella(al) !== huella(p.compras), hechas = p.compras.filter((c) => c.comprado).length, t = costeCompras(p.compras);
  const con = (c: Compra, campo: string, fn: (x: Compra) => void) => editar((d) => { const x = d.compras.find((y) => y.id === c.id); if (x) fn(x); }, `${c.id}-${campo}`);
  const actualizar = () => {
    if (!al.length) { avisar('No hay nada que calcular todavía: dibuja las habitaciones y las instalaciones.', 'error'); return; }
    const antes = p.compras.filter((c) => c.comprado).length, ahora = al.filter((c) => c.comprado).length;
    editar((d) => { d.compras = al; }); avisar(ahora < antes ? `Lista actualizada. ${antes - ahora} de los comprados ya no están o necesitan más cantidad.` : 'Lista actualizada con el plano.');
  };
  const pasar = () => {
    const r = llevarPreciosAPartidas(p);
    if (!r.cambiadas.length) { avisar(p.partidas.length ? 'Faltan precios: una partida solo cambia cuando todo su material tiene precio.' : 'Genera antes el presupuesto en Partidas.', 'error'); return; }
    editar((d) => { d.partidas = r.partidas; });
    avisar(`${r.cambiadas.length === 1 ? 'Una partida usa' : `${r.cambiadas.length} partidas usan`} ya estos precios.${r.faltan.length ? ` Quedan ${r.faltan.length} materiales sin precio.` : ''}`, 'ok', { texto: 'Deshacer', fn: useAlmacen.getState().deshacer });
  };
  const csv = async () => { try { await entregarArchivo(`materiales-${nombreArchivo(p.nombre)}.csv`, new Blob([comprasCSV(p)], { type: 'text/csv;charset=utf-8' })); } catch (e) { if ((e as Error).name !== 'AbortError') { console.error(e); avisar('No se ha podido crear el archivo. Inténtalo de nuevo.', 'error'); } } };

  return <div className="pila l">
    {falta.length > 0 && <Nota tipo="aviso"><strong>La lista aún no está completa.</strong><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{falta.map((x) => <li key={x}>{x}</li>)}</ul></Nota>}
    <div className="fila envuelve"><button className={`btn ${desfasada ? 'pri' : ''}`} onClick={actualizar}><Calculator size={18} aria-hidden /> {p.compras.length ? 'Actualizar con el plano' : 'Calcular material'}</button>
      <button className="btn" onClick={() => setImportar(true)}><FileUp size={18} aria-hidden /> Importar precios</button>
      <button className="btn" disabled={!p.compras.length} onClick={() => void csv()}><Download size={18} aria-hidden /> CSV para pedir precio</button></div>
    {desfasada && p.compras.length > 0 && <Nota>El plano o el alcance han cambiado desde que calculaste esta lista.</Nota>}
    {!p.compras.length ? <div className="vacio"><p>La lista está vacía. Calcula el material con el plano o escribe lo que necesites.</p></div>
      : <div className="panel pila s"><div className="rejilla"><div><p className="peq tenue">Suma de lo que tiene precio, con IVA</p><p className="cifra">{euros(t.total)}</p></div><div><p className="peq tenue">Pendiente de comprar</p><p className="cifra">{euros(t.pendiente)}</p></div><div><p className="peq tenue">Comprados</p><p className="cifra num">{hechas} de {p.compras.length}</p></div></div>
        {t.sin > 0 && <p className="peq"><strong>{t.sin} de {p.compras.length} materiales no tienen precio</strong> y no están sumados. El coste real será mayor.</p>}
        <div><button className="btn" onClick={pasar}>Usar estos precios en el presupuesto</button></div></div>}
    {GREMIOS.map((g) => { const cs = p.compras.filter((c) => c.gremio === g), s = costeCompras(cs); return cs.length > 0 && <section key={g} className="pila s">
      <div className="fila entre"><h2>{NOMBRE_GREMIO[g]}</h2><span className="num tenue">{euros(s.total)}{s.sin > 0 && `, ${s.sin} sin precio`}</span></div>
      <div className="tabla"><table className="apilada compra"><thead><tr><th style={{ width: '46%' }}>Material</th><th>Comprar</th><th>Precio con IVA</th><th className="der">Importe</th><th /></tr></thead><tbody>{cs.map((c) => <tr key={c.id}>
        <td className="todo"><label className="marcable"><input type="checkbox" checked={c.comprado} onChange={(e) => con(c, 'c', (x) => { x.comprado = e.target.checked; })} /><span style={c.comprado ? { textDecoration: 'line-through', color: 'var(--tenue)' } : undefined}>{c.nombre}</span></label>
          {c.detalle && <details className="peq tenue"><summary>Necesitas {n2(c.neto)} {c.unidadNeta}</summary><p>{c.detalle}</p>{c.fuente && <p>Fuente: <a href={c.fuente.url} target="_blank" rel="noopener noreferrer">{c.fuente.titulo}</a></p>}
            {c.formato && <div style={{ maxWidth: 220 }}><Numero etiqueta={`Cada ${c.formato} trae`} sufijo={c.unidadNeta} min={0.01} valor={c.envase} onCambio={(v) => con(c, 'e', (x) => { x.envase = v; x.precioPropio = true; Object.assign(x, enEnvases(x)); })} /></div>}</details>}</td>
        <td data-etq="Comprar"><span className="num"><strong>{n2(c.cantidad)}</strong> {c.unidad}</span></td>
        <td data-etq="Precio con IVA"><Numero oculta etiqueta={`Precio de ${c.nombre}, euros por ${c.unidad}`} valor={c.precio ?? NaN} onCambio={(v) => con(c, 'p', (x) => { x.precio = v || null; x.precioPropio = true; x.origenPrecio = 'Precio tuyo'; x.urlPrecio = ''; })} />
          <span className="peq tenue">{c.precio === null ? 'Sin precio' : /^https:/.test(c.urlPrecio) ? <a href={c.urlPrecio} target="_blank" rel="noopener noreferrer">{c.origenPrecio}</a> : c.origenPrecio}</span></td>
        <td className="der num" data-etq="Importe">{c.precio === null ? '' : euros(c.cantidad * c.precio, 2)}</td>
        <td className="der"><button className="btn plano ico" aria-label={`Quitar ${c.nombre}`} onClick={() => { editar((d) => { d.compras = d.compras.filter((x) => x.id !== c.id); }); avisar('Material quitado.', 'ok', { texto: 'Deshacer', fn: useAlmacen.getState().deshacer }); }}><Trash2 size={18} /></button></td></tr>)}</tbody></table></div></section>; })}
    <form className="fila" onSubmit={(e) => { e.preventDefault(); if (!nuevo.trim()) return; editar((d) => { d.compras.push(esquemaCompra.parse({ id: nuevoId(), nombre: nuevo.trim(), cantidad: 1, unidad: 'ud', gremio: 'acabados' })); }); setNuevo(''); }}><label className="crece"><span className="oculto">Añadir a la lista</span><input value={nuevo} maxLength={200} placeholder="Añadir otra cosa" onChange={(e) => setNuevo(e.target.value)} /></label><button className="btn"><Plus size={18} aria-hidden /> Añadir</button></form>
    <Nota>Es una estimación para pedir precio, no una medición de obra. Antes de comprar cable, tubo y accesorios, repásala con tu instalador. {NO_INCLUYE}</Nota>
    {importar && <ImportarPrecios inicial="compras" onCerrar={() => setImportar(false)} />}
  </div>;
}
