import { useAlmacen } from '../../datos/almacen';

export function Comprobaciones({ lista }: { lista: { id: string; texto: string; critica: boolean }[] }) {
  const p = useAlmacen((s) => s.proyecto)!, editar = useAlmacen((s) => s.editar), hechas = lista.filter((x) => p.comprobaciones[x.id]).length;
  return (
    <section className="pila"><div className="fila entre"><h2>Antes de empezar y al terminar</h2><span className="tenue num">{hechas} de {lista.length}</span></div>
      <div>{lista.map((x) => <label key={x.id} className="marcable"><input type="checkbox" checked={!!p.comprobaciones[x.id]} onChange={(e) => editar((d) => { d.comprobaciones[x.id] = e.target.checked; })} /><span>{x.texto} {x.critica && <span className="chip error">Imprescindible</span>}</span></label>)}</div></section>
  );
}
