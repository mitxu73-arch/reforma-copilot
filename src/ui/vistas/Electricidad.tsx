import { Waypoints } from 'lucide-react';
import { useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { materialesObra, type LineaMaterial } from '../../dominio/materiales';
import { calcularCable, COMPROBACIONES_ELECTRICAS, resumenCircuito, revisarElectricidad, SUPUESTOS, type EntradaCable } from '../../dominio/electricidad';
import { DATOS_CIRCUITO, FUENTES, SECCIONES } from '../../dominio/normativa';
import type { Circuito } from '../../dominio/tipos';
import { irA, ListaAvisos, Nota, NotaLegal, Numero, Pestanas } from '../componentes';
import { Comprobaciones } from './Comprobaciones';

const n1 = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
export default function Electricidad() {
  const [t, setT] = useState<'circuitos' | 'calculo' | 'materiales' | 'seguridad'>('circuitos');
  return (
    <div className="pagina">
      <h1>Electricidad</h1>
      <Nota tipo="aviso"><strong>La instalación debe ejecutarla y certificarla una empresa habilitada.</strong> Usa esta pantalla para entenderla, planificarla y hablar con tu instalador.</Nota>
      <p><a className="btn pri" href="#/instalaciones/luz"><Waypoints size={20} aria-hidden /> Ver por dónde van los cables</a></p>
      <Pestanas etiqueta="Electricidad" valor={t} onCambio={setT} opciones={[['circuitos', 'Circuitos'], ['calculo', 'Calcular un cable'], ['materiales', 'Materiales'], ['seguridad', 'Seguridad']]} />
      {t === 'circuitos' ? <Circuitos /> : t === 'calculo' ? <Calculadora /> : t === 'materiales' ? <Materiales /> : <Comprobaciones lista={COMPROBACIONES_ELECTRICAS} />}
      <NotaLegal />
    </div>
  );
}

function Circuitos() {
  const p = useAlmacen((s) => s.proyecto)!, { editar, seleccionar } = useAlmacen();
  const con = (c: Circuito, campo: string, fn: (x: Circuito) => void) => editar((d) => { const x = d.circuitos.find((y) => y.codigo === c.codigo); if (x) fn(x); }, `${c.codigo}-${campo}`);
  return <div className="pila l">
    <div className="tabla"><table className="apilada"><thead><tr><th>Circuito</th><th className="der">Puntos</th><th>Cable (mm²)</th><th>Automático (A)</th><th>Recorrido (m)</th><th className="der">Caída</th></tr></thead><tbody>
      {p.circuitos.map((c) => { const r = resumenCircuito(p, c); return <tr key={c.codigo}>
        <td className="todo"><span className="fila"><span className="punto" style={{ background: r.datos.color }} /><strong>{c.codigo}</strong> {r.datos.nombre}</span><span className="peq tenue">{r.datos.uso}</span></td>
        <td className="der num" data-etq="Puntos">{r.puntos} de {r.datos.maxPuntos}</td>
        <td><select aria-label={`Sección de ${c.codigo}`} value={c.seccion} onChange={(e) => con(c, 's', (x) => { x.seccion = +e.target.value; })}>{SECCIONES.map((s) => <option key={s} value={s}>{s.toLocaleString('es-ES')}</option>)}</select></td>
        <td><Numero oculta etiqueta={`Automático de ${c.codigo}`} min={1} max={125} valor={c.automatico} onCambio={(v) => con(c, 'a', (x) => { x.automatico = v; })} /></td>
        <td><input className="num" aria-label={`Recorrido de ${c.codigo} en metros`} inputMode="decimal" key={`${c.longitud}`} defaultValue={c.longitud ?? ''} placeholder={r.estimada === null ? 'Sin datos' : `≈ ${n1(r.estimada)}`} onBlur={(e) => { const t = e.target.value.trim(), v = Number(t.replace(',', '.')); if (t === '') { if (c.longitud !== null) con(c, 'l', (x) => { x.longitud = null; }); } else if (v >= 0 && v <= 500) { if (v !== c.longitud) con(c, 'l', (x) => { x.longitud = v; }); } else e.target.value = c.longitud === null ? '' : String(c.longitud); }} /></td>
        <td className="der num" data-etq="Caída">{r.caida === null ? 'Sin datos' : `${n1(r.caida)} %`}</td></tr>; })}</tbody></table></div>
    <p className="peq tenue">Valores iniciales según <a href={FUENTES.bt25.url} target="_blank" rel="noopener noreferrer">{FUENTES.bt25.titulo}</a>. El recorrido con ≈ se estima desde el cuadro, por el techo y en ángulo recto; escribe el real cuando lo midas. Supuestos: 230 V, cobre a 70 °C y factor de potencia 1.</p>
    <section className="pila"><h2>Revisión del plano</h2>{p.electricos.length ? <ListaAvisos avisos={revisarElectricidad(p)} vacio="Las comprobaciones automáticas no encuentran problemas. No sustituyen la revisión de tu instalador." onIr={(e) => { seleccionar(e); irA('plano'); }} /> : <div className="vacio"><p>Coloca el cuadro, los enchufes y las luces en el plano para revisar los circuitos.</p><a className="btn pri" href="#/plano">Ir al plano</a></div>}</section>
  </div>;
}

function Calculadora() {
  const [e, setE] = useState<EntradaCable>(SUPUESTOS), r = calcularCable(e), pon = (k: keyof EntradaCable) => (v: number) => setE({ ...e, [k]: v });
  return <div className="rejilla dos">
    <div className="pila">
      <div className="rejilla"><Numero etiqueta="Potencia de los aparatos" sufijo="W" min={1} max={15000} valor={e.potencia} onCambio={pon('potencia')} /><Numero etiqueta="Longitud del cable" sufijo="m" max={300} valor={e.longitud} onCambio={pon('longitud')} ayuda="Hasta el punto más alejado." /></div>
      <label className="campo"><span>Tipo de circuito</span><select value={e.seccionMinima} onChange={(x) => pon('seccionMinima')(+x.target.value)}>{Object.entries(DATOS_CIRCUITO).filter(([, d], i, l) => l.findIndex(([, o]) => o.seccion === d.seccion) === i).map(([c, d]) => <option key={c} value={d.seccion}>{c === 'C2' ? 'C2 o C5: enchufes' : `${c}: ${d.nombre}`} (mínimo {d.seccion.toLocaleString('es-ES')} mm²)</option>)}</select></label>
      <details><summary>Cambiar los supuestos</summary><div className="rejilla" style={{ marginTop: 12 }}><Numero etiqueta="Tensión" sufijo="V" min={100} max={400} valor={e.tension} onCambio={pon('tension')} /><Numero etiqueta="Factor de potencia" min={0.1} max={1} valor={e.cosfi} onCambio={pon('cosfi')} /><Numero etiqueta="Conductividad" sufijo="m/Ω·mm²" min={20} max={60} valor={e.conductividad} onCambio={pon('conductividad')} ayuda="48: cobre a 70 °C." /><Numero etiqueta="Caída máxima" sufijo="%" min={0.5} max={5} valor={e.caidaMax} onCambio={pon('caidaMax')} /></div></details>
    </div>
    <div className="panel pila" aria-live="polite">
      {r.seccion ? <div className="rejilla"><div><p className="peq tenue">Cable de cobre</p><p className="cifra">{r.seccion.toLocaleString('es-ES')} mm²</p></div><div><p className="peq tenue">Automático</p><p className="cifra">{r.automatico} A</p></div><div><p className="peq tenue">Caída</p><p className="cifra">{n1(r.caida!)} %</p></div></div> : <Nota tipo="error"><strong>No hay una solución segura con estos datos.</strong></Nota>}
      <h3>Cómo se ha calculado</h3><ol className="pila s" style={{ paddingLeft: 20 }}>{r.pasos.map((x) => <li key={x}>{x}</li>)}</ol>
      {r.longitudMax && <p>Con este cable podrías llegar hasta {Math.floor(r.longitudMax)} m.</p>}
      <p className="peq tenue">La intensidad admisible usa una columna conservadora: PVC bajo tubo empotrado, tres conductores cargados, 40 °C (<a href={FUENTES.bt19.url} target="_blank" rel="noopener noreferrer">{FUENTES.bt19.titulo}</a>). No tiene en cuenta varios circuitos en el mismo tubo.</p>
    </div></div>;
}

export function TablaMateriales({ lista, vacio }: { lista: LineaMaterial[]; vacio: string }) {
  if (!lista.length) return <div className="vacio"><p>{vacio}</p><a className="btn pri" href="#/plano">Ir al plano</a></div>;
  return <div className="pila"><div className="tabla"><table><thead><tr><th>Material</th><th className="der">Cantidad</th></tr></thead><tbody>{lista.map((m) => <tr key={m.clave}><td>{m.nombre}<p className="peq tenue">{m.detalle}</p></td><td className="der num" style={{ whiteSpace: 'nowrap' }}>{m.neto.toLocaleString('es-ES')} {m.unidadNeta}</td></tr>)}</tbody></table></div><div><a className="btn" href="#/presupuesto/compras">Ver toda la lista de la compra</a></div></div>;
}
function Materiales() {
  const p = useAlmacen((s) => s.proyecto)!;
  return <TablaMateriales lista={materialesObra(p).filter((m) => m.gremio === 'electricidad')} vacio="Coloca enchufes y luces en el plano para calcular los materiales." />;
}
