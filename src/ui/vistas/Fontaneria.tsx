import { Waypoints } from 'lucide-react';
import { useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { materialesObra } from '../../dominio/materiales';
import { calcularCaudal, calcularDesague, COMPROBACIONES_AGUA, revisarFontaneria } from '../../dominio/fontaneria';
import { APARATOS, FUENTES, VELOCIDAD_MAX } from '../../dominio/normativa';
import { irA, ListaAvisos, Nota, NotaLegal, Numero, Pestanas, Selector } from '../componentes';
import { Comprobaciones } from './Comprobaciones';
import { TablaMateriales } from './Electricidad';

export default function Fontaneria() {
  const p = useAlmacen((s) => s.proyecto)!, seleccionar = useAlmacen((s) => s.seleccionar), [t, setT] = useState<'revision' | 'agua' | 'desague' | 'materiales' | 'seguridad'>('revision');
  return (
    <div className="pagina">
      <h1>Fontanería</h1>
      <p><a className="btn pri" href="#/instalaciones/agua"><Waypoints size={20} aria-hidden /> Ver por dónde van los tubos</a></p>
      <Pestanas etiqueta="Fontanería" valor={t} onCambio={setT} opciones={[['revision', 'Revisión'], ['agua', 'Calcular agua'], ['desague', 'Calcular desagüe'], ['materiales', 'Materiales'], ['seguridad', 'Seguridad']]} />
      {t === 'revision' ? (p.tuberias.length || p.muebles.length ? <ListaAvisos avisos={revisarFontaneria(p)} vacio="Las comprobaciones automáticas no encuentran problemas. Pide a un fontanero que revise el trazado antes de tapar." onIr={(e) => { seleccionar(e); irA('plano'); }} /> : <div className="vacio"><p>Sitúa los aparatos y dibuja las tuberías en el plano para revisar el trazado.</p><a className="btn pri" href="#/plano">Ir al plano</a></div>)
        : t === 'agua' ? <Agua /> : t === 'desague' ? <Desague /> : t === 'materiales' ? <TablaMateriales lista={materialesObra(p).filter((m) => m.gremio === 'fontaneria')} vacio="Dibuja tuberías en el plano para calcular los materiales." /> : <Comprobaciones lista={COMPROBACIONES_AGUA} />}
      <NotaLegal />
    </div>
  );
}

function Aparatos({ sel, onCambio }: { sel: string[]; onCambio: (s: string[]) => void }) {
  return <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend><strong>Aparatos que alimenta este tubo</strong></legend><div className="rejilla">{Object.entries(APARATOS).map(([k, a]) => <label key={k} className="marcable"><input type="checkbox" checked={sel.includes(k)} onChange={(e) => onCambio(e.target.checked ? [...sel, k] : sel.filter((x) => x !== k))} />{a.nombre}</label>)}</div></fieldset>;
}

function Agua() {
  const [sel, setSel] = useState(['lavabo', 'ducha', 'inodoro']), [red, setRed] = useState<'fria' | 'caliente'>('fria'), [mat, setMat] = useState<'PEX' | 'cobre'>('PEX'), [v, setV] = useState(1.5);
  const r = calcularCaudal(sel, red, mat, v);
  return <div className="rejilla dos"><div className="pila"><Aparatos sel={sel} onCambio={setSel} /><div className="rejilla"><Selector etiqueta="Red" valor={red} opciones={[['fria', 'Agua fría'], ['caliente', 'Agua caliente']]} onCambio={setRed} /><Selector etiqueta="Material" valor={mat} opciones={[['PEX', 'PEX'], ['cobre', 'Cobre']]} onCambio={(m) => { setMat(m); setV(Math.min(v, VELOCIDAD_MAX[m])); }} /><Numero etiqueta="Velocidad del agua" sufijo="m/s" min={0.5} max={VELOCIDAD_MAX[mat]} valor={v} onCambio={setV} ayuda={`Más despacio, menos ruido. Máximo: ${VELOCIDAD_MAX[mat].toLocaleString('es-ES')}`} /></div></div>
    <div className="panel pila" aria-live="polite"><div><p className="peq tenue">Tubo recomendado</p><p className="cifra">{r.comercial ? `${mat} de ${r.comercial} mm` : 'Sin resultado'}</p></div><h3>Cómo se ha calculado</h3><ol className="pila s" style={{ paddingLeft: 20 }}>{r.pasos.map((x) => <li key={x}>{x}</li>)}</ol><p className="peq tenue">Caudales y mínimos: <a href={FUENTES.hs4.url} target="_blank" rel="noopener noreferrer">{FUENTES.hs4.titulo}</a>. El coeficiente de simultaneidad 1/√(n−1) y los diámetros interiores son supuestos: compruébalos con el fabricante. No calcula la pérdida de presión.</p></div></div>;
}

function Desague() {
  const [sel, setSel] = useState(['lavabo', 'ducha']), [pte, setPte] = useState(2.5), [L, setL] = useState(2), r = calcularDesague(sel, pte, L);
  return <div className="rejilla dos"><div className="pila"><Aparatos sel={sel} onCambio={setSel} /><div className="rejilla"><Numero etiqueta="Pendiente" sufijo="%" min={0.5} max={10} valor={pte} onCambio={setPte} /><Numero etiqueta="Longitud" sufijo="m" min={0.1} max={30} valor={L} onCambio={setL} /></div></div>
    <div className="panel pila" aria-live="polite"><div className="rejilla"><div><p className="peq tenue">Diámetro mínimo del ramal</p><p className="cifra">{r.diametro ? `${r.diametro} mm` : 'Sin resultado'}</p></div><div><p className="peq tenue">Desnivel necesario</p><p className="cifra">{r.desnivelCm.toLocaleString('es-ES')} cm</p></div></div>
      {r.nota && <Nota tipo="aviso">{r.nota}</Nota>}<p>Estos aparatos suman {r.ud} unidades de desagüe. El extremo del tubo debe quedar {r.desnivelCm.toLocaleString('es-ES')} cm más bajo que el inicio, además del grosor del propio tubo.</p>
      {sel.includes('inodoro') && <Nota tipo="aviso">El inodoro debe ir directo a la bajante o a 1 m como máximo. Mover un inodoro es una decisión para consultar con un fontanero.</Nota>}<p className="peq tenue">Tablas 4.1 y 4.3 de <a href={FUENTES.hs5.url} target="_blank" rel="noopener noreferrer">{FUENTES.hs5.titulo}</a>. Entre el 2 % y el 4 % se usa la columna del 2 %, más exigente.</p></div></div>;
}
