/** Lo que toca ahora en la obra: una tarea cada vez, con sus pasos, material y fotos. */
import { Camera, Check, HardHat, PartyPopper, ScanLine, ShoppingCart } from 'lucide-react';
import { useRef } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { ayudaDe, diasEntre, tareasDeHoy, type Programada } from '../../dominio/planObra';
import { materialesObra } from '../../dominio/materiales';
import { hoy, type Tarea } from '../../dominio/tipos';
import { fechaCorta, irA, Nota } from '../componentes';
import { useSubirFotos } from './Obra';

const nf = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
export function Hoy({ fechas, abrir }: { fechas: Map<string, Programada>; abrir: (id: string) => void }) {
  const p = useAlmacen((s) => s.proyecto)!, { editar, avisar, deshacer } = useAlmacen.getState(), archivo = useRef<HTMLInputElement>(null), { subir, sube } = useSubirFotos('durante', '');
  const { ahora: t, tambien, despues } = tareasDeHoy(p.tareas, fechas);
  if (!p.tareas.length) return <div className="vacio"><p>Aún no hay tareas. Créalas en «Todas las tareas».</p></div>;
  if (!t) return <div className="vacio"><PartyPopper size={40} aria-hidden /><h2>Obra terminada</h2><p>No queda ninguna tarea. Guarda juntos los certificados, las facturas y las fotos de lo que ha quedado dentro de las paredes.</p><button className="btn pri" onClick={() => irA('3d')}>Hacer la película de mi reforma</button></div>;
  const con = (fn: (x: Tarea) => void, campo: string) => editar((d) => { const x = d.tareas.find((y) => y.id === t.id); if (x) fn(x); }, `${t.id}-${campo}`), faltan = t.checklist.filter((c) => !c.hecho).length, a = ayudaDe(t), f = fechas.get(t.id)!;
  const material = a ? materialesObra(p).filter((m) => m.partidas.some((x) => a.partidas.includes(x))) : [], dias = diasEntre(hoy(), f.inicio);
  const terminar = () => { con((x) => { x.estado = 'hecha'; }, 'fin'); avisar(`«${t.titulo}», terminada.`, 'ok', { texto: 'Deshacer', fn: deshacer }); document.querySelector('.vista')?.scrollTo({ top: 0 }); };
  const fila = (x: Tarea) => <li key={x.id}><button className="btn plano" style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', fontWeight: 400 }} onClick={() => abrir(x.id)}><span><strong>{x.titulo}</strong><br /><span className="peq tenue">{fechaCorta(fechas.get(x.id)!.inicio)}{x.profesional && `, con profesional`}</span></span></button></li>;
  return <div className="pila l">
    <section className="panel pila hoy-tarea" aria-labelledby="toca"><p className="peq tenue">{t.estado === 'en-curso' ? 'Estás con esto' : dias > 0 ? `Previsto para el ${fechaCorta(f.inicio)}` : 'Toca ahora'}{`, ${t.dias} ${t.dias === 1 ? 'día' : 'días'}`}</p><h2 id="toca">{t.titulo}</h2>
      {t.profesional && <Nota tipo="aviso"><strong>Esto no depende solo de ti.</strong> Lo hace o lo revisa: {t.profesional}.</Nota>}
      {a?.cuidado && <Nota tipo="aviso">{a.cuidado}</Nota>}
      {t.checklist.length > 0 && <ol className="pasos">{t.checklist.map((c) => <li key={c.id}><label className={c.hecho ? 'hecho' : ''}><input type="checkbox" checked={c.hecho} onChange={(e) => con((x) => { const y = x.checklist.find((z) => z.id === c.id); if (y) y.hecho = e.target.checked; if (e.target.checked && x.estado === 'pendiente') x.estado = 'en-curso'; }, c.id)} /><span>{c.texto}</span></label></li>)}</ol>}
      {t.notas && <p>{t.notas}</p>}
      <div className="fila envuelve"><button className={faltan ? 'btn' : 'btn pri'} onClick={terminar}><Check size={20} aria-hidden /> {faltan ? `Terminar (${faltan === 1 ? 'falta 1 paso' : `faltan ${faltan} pasos`})` : 'Tarea terminada'}</button><button className="btn" disabled={sube} onClick={() => archivo.current?.click()}><Camera size={20} aria-hidden /> {sube ? 'Guardando…' : 'Foto de cómo va'}</button>{a?.rayosx && <a className="btn" href="#/rayosx"><ScanLine size={20} aria-hidden /> Rayos X</a>}</div>
      <input ref={archivo} type="file" accept="image/*" capture="environment" hidden aria-label="Foto de cómo va la tarea" onChange={(e) => { const x = e.target; void subir(x.files, t.titulo).then((ok) => { x.value = ''; if (ok) avisar('Foto guardada. Está en la pestaña «Fotos».'); }); }} />
      {a && a.herramientas.length > 0 && <div><h3>Ten a mano</h3><p>{a.herramientas.join(', ')}.</p></div>}
      {material.length > 0 && <div className="pila s"><h3>Material según tu plano</h3><ul className="lista lineas">{material.map((m) => { const c = p.compras.find((x) => x.clave === `m:${m.clave}`); return <li key={m.clave} className="fila entre"><span>{m.nombre}{c?.comprado && <> <span className="chip bien">Comprado</span></>}</span><span className="num" style={{ whiteSpace: 'nowrap' }}>{nf(m.neto)} {m.unidadNeta}</span></li>; })}</ul><a className="fila" href="#/presupuesto/compras"><ShoppingCart size={18} aria-hidden /> Ver la lista de la compra</a></div>}</section>
    {tambien.length > 0 && <section className="pila s"><h2>También puedes adelantar</h2><ul className="lista lineas">{tambien.map(fila)}</ul></section>}
    {despues.length > 0 && <section className="pila s"><h2>Después</h2><ul className="lista lineas">{despues.map(fila)}</ul></section>}
    {t.profesional === null && <p className="peq tenue fila"><HardHat size={16} aria-hidden /> Si algo no lo ves claro, para y pregunta a un profesional.</p>}
  </div>;
}
