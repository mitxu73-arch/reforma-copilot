/** Importa una tarifa de tienda o un presupuesto y propone a qué corresponde cada precio. */
import { useMemo, useState } from 'react';
import { comprobarTamano, ErrorArchivo } from '../../datos/archivos';
import { useAlmacen } from '../../datos/almacen';
import { emparejar, envaseEn, leerTarifas, parecido, type Tarifa } from '../../datos/tarifas';
import { enEnvases, euros } from '../../dominio/presupuesto';
import { redondear } from '../../dominio/geometria';
import { Dialogo, Nota, Selector } from '../componentes';

type Destino = 'compras' | 'partidas';
export function ImportarPrecios({ inicial, onCerrar }: { inicial: Destino; onCerrar: () => void }) {
  const p = useAlmacen((s) => s.proyecto)!, { editar, avisar } = useAlmacen();
  const [destino, setDestino] = useState<Destino>(inicial), [texto, setTexto] = useState(''), [origen, setOrigen] = useState(''), [conIva, setConIva] = useState(inicial === 'compras');
  const [a, setA] = useState<'todo' | 'material' | 'manoObra'>('todo'), [ts, setTs] = useState<Tarifa[] | null>(null), [error, setError] = useState(''), [elegido, setElegido] = useState<Record<string, number | null>>({});
  const items = destino === 'compras' ? p.compras : p.partidas;
  const candidatas = useMemo(() => new Map(ts ? items.map((it) => [it.id, ts.map((t, i) => ({ i, p: parecido(it.nombre, t.nombre) })).filter((x) => x.p > 0.12).sort((x, y) => y.p - x.p).slice(0, 8).map((x) => x.i)]) : []), [ts, items]);
  const parejas = useMemo(() => new Map(ts ? emparejar(items, ts).map((x) => [x.id, x]) : []), [ts, items]);
  const usar = (id: string) => (id in elegido ? elegido[id] : parejas.get(id)?.tarifa ?? null);
  const visibles = items.filter((it) => candidatas.get(it.id)?.length), elegidos = visibles.filter((it) => usar(it.id) !== null);

  const leer = (s: string) => { try { setTs(leerTarifas(s)); setElegido({}); setError(''); } catch (e) { setError(e instanceof ErrorArchivo ? e.message : 'No se ha podido leer. Guarda la hoja como CSV e inténtalo otra vez.'); } };
  const archivo = async (f?: File) => {
    if (!f) return;
    try {
      comprobarTamano(f);
      if (/\.(xlsx?|ods|pdf)$/i.test(f.name)) throw new ErrorArchivo('Ese formato no se puede leer aquí. Abre el archivo, copia las celdas y pégalas abajo, o guárdalo como CSV.');
      const b = await f.arrayBuffer();
      let s: string; try { s = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { s = new TextDecoder('windows-1252').decode(b); }
      setOrigen(f.name.replace(/\.\w+$/, '').slice(0, 80)); leer(s);
    } catch (e) { setError(e instanceof ErrorArchivo ? e.message : 'No se ha podido leer el archivo.'); }
  };
  const aplicar = () => {
    const de = `Importado: ${origen.trim() || 'tarifa pegada'}`;
    editar((d) => {
      for (const it of elegidos) {
        const t = ts![usar(it.id)!];
        if (destino === 'compras') {
          const c = d.compras.find((x) => x.id === it.id); if (!c) continue;
          const env = c.neto ? envaseEn(t, c.unidadNeta) : null;
          if (env && env !== c.envase) { c.envase = env; c.formato = env === 1 ? '' : c.formato || 'pack'; Object.assign(c, enEnvases(c)); }
          c.precio = redondear(conIva ? t.precio : t.precio * 1.21); c.precioPropio = true; c.origenPrecio = de; c.urlPrecio = '';
        } else {
          const x = d.partidas.find((y) => y.id === it.id); if (!x) continue;
          const n = redondear(conIva ? t.precio / (1 + p.ivaPct / 100) : t.precio);
          if (a === 'todo') { x.material = n; x.manoObra = 0; } else x[a] = n;
          x.origenPrecio = de;
        }
      }
    });
    avisar(`${elegidos.length} ${elegidos.length === 1 ? 'precio importado' : 'precios importados'}.`, 'ok', { texto: 'Deshacer', fn: useAlmacen.getState().deshacer }); onCerrar();
  };

  return <Dialogo titulo="Importar precios" ancho onCerrar={onCerrar}>
    {!ts ? <>
      <p>Sirve la tarifa de una tienda o el presupuesto de un profesional. Necesita una columna con el nombre y otra con el precio por unidad. También puedes descargar «CSV para pedir precio», rellenarlo y traerlo de vuelta.</p>
      <Selector etiqueta="Los precios son para" valor={destino} opciones={[['compras', 'Los materiales de la lista de la compra'], ['partidas', 'Las partidas del presupuesto']]} onCambio={(d) => { setDestino(d); setConIva(d === 'compras'); }} />
      {destino === 'partidas' && <Selector etiqueta="Cada precio incluye" valor={a} opciones={[['todo', 'Material y mano de obra'], ['material', 'Solo material'], ['manoObra', 'Solo mano de obra']]} onCambio={setA} />}
      <label className="marcable"><input type="checkbox" checked={conIva} onChange={(e) => setConIva(e.target.checked)} /><span>Los precios llevan IVA</span></label>
      <label className="campo"><span>Archivo CSV</span><input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" onChange={(e) => { void archivo(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="campo"><span>O pega aquí las celdas copiadas de una hoja de cálculo</span><textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
      <label className="campo"><span>De quién es la tarifa</span><input value={origen} maxLength={80} placeholder="Nombre de la tienda o profesional" onChange={(e) => setOrigen(e.target.value)} /></label>
      {!items.length && <Nota tipo="aviso">{destino === 'compras' ? 'Calcula antes el material.' : 'Genera antes el presupuesto.'}</Nota>}
      {error && <div role="alert"><Nota tipo="error">{error}</Nota></div>}
      <div><button className="btn pri" disabled={!texto.trim() || !items.length} onClick={() => leer(texto)}>Buscar coincidencias</button></div>
    </> : <>
      <p>He leído {ts.length} precios. Revisa cada pareja: que sea el mismo producto y la misma medida.</p>
      {!visibles.length && <Nota tipo="aviso">Ningún nombre se parece a los de tu lista. Usa el «CSV para pedir precio» para que coincidan.</Nota>}
      <ul className="lista lineas">{visibles.map((it) => { const u = usar(it.id), t = u === null ? null : ts[u], env = t && 'neto' in it && it.neto ? envaseEn(t, it.unidadNeta) ?? it.envase : null, dudoso = t && !(it.id in elegido) && !parejas.get(it.id)?.seguro;
        return <li key={it.id} className="pila s"><Selector etiqueta={it.nombre} valor={u === null ? '' : String(u)} opciones={[['', 'No cambiar'], ...[...new Set([...(u === null ? [] : [u]), ...candidatas.get(it.id)!])].map((i) => [String(i), `${ts[i].nombre}: ${euros(ts[i].precio, 2)}`] as const)]} onCambio={(v) => setElegido({ ...elegido, [it.id]: v === '' ? null : +v })} />
          {t && <p className="peq tenue">{euros(t.precio, 2)} {destino === 'compras' && 'neto' in it && it.neto ? env === 1 ? `por ${it.unidadNeta}` : `por envase de ${env!.toLocaleString('es-ES')} ${it.unidadNeta}` : `por ${it.unidad}`}{dudoso && <strong>. Coincidencia dudosa: compruébala</strong>}</p>}</li>; })}</ul>
      <div className="fila envuelve" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setTs(null)}>Volver</button><button className="btn pri" disabled={!elegidos.length} onClick={aplicar}>Aplicar {elegidos.length} {elegidos.length === 1 ? 'precio' : 'precios'}</button></div>
    </>}
  </Dialogo>;
}
