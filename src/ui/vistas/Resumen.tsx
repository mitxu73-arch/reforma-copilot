/** Estado general: qué toca ahora, avisos y dinero. */
import { Armchair, ArrowRight, Check, HardHat, MessageCircleQuestion, PencilRuler, ScanLine, Wallet, Waypoints } from 'lucide-react';
import { useAlmacen } from '../../datos/almacen';
import { revisarElectricidad } from '../../dominio/electricidad';
import { revisarFontaneria } from '../../dominio/fontaneria';
import { estanciasRepetidas, mediciones } from '../../dominio/geometria';
import { programar, progreso } from '../../dominio/planObra';
import { euros, generarCompras, generarPartidas, totales } from '../../dominio/presupuesto';
import { costeMuebles } from '../../dominio/muebles';
import { avisosPlugins } from '../../plugins/registro';
import { fechaCorta, irA, ListaAvisos, Nota, NotaLegal } from '../componentes';

export function Resumen() {
  const p = useAlmacen((s) => s.proyecto)!, docs = useAlmacen((s) => s.documentos), seleccionar = useAlmacen((s) => s.seleccionar);
  const ms = mediciones(p), t = totales(p), { fechas } = programar(p.tareas, p.inicioObra), avance = progreso(p.tareas);
  const avisos = [...revisarElectricidad(p), ...revisarFontaneria(p), ...avisosPlugins(p)], graves = avisos.filter((a) => a.nivel !== 'info');
  const siguientes = p.tareas.filter((x) => x.estado !== 'hecha' && !fechas.get(x.id)?.bloqueada).slice(0, 4);
  const pasos: [boolean, string, string][] = [
    [p.paredes.length > 2, 'Dibuja las paredes de tu casa', 'plano'], [p.estancias.length > 0, 'Marca las habitaciones', 'plano'],
    [p.muebles.length > 0, 'Elige un estilo y amuebla la casa', '3d'], [p.electricos.length > 0 || p.tuberias.length > 0, 'Coloca enchufes, luces y tuberías', '3d'], [p.partidas.length > 0, 'Genera el presupuesto', 'presupuesto'], [docs.length > 0, 'Sube un documento para preguntarle', 'documentos'],
  ];
  const repetidas = estanciasRepetidas(p.estancias), cm = costeMuebles(p), { editar, avisar, deshacer } = useAlmacen.getState();
  const calcular = () => { const r = generarPartidas(p); if (!r.length) { irA('presupuesto'); return; } editar((d) => { d.partidas = r; d.compras = generarCompras({ ...d, partidas: r } as typeof p); }); avisar('Presupuesto calculado con las medidas de tu plano.'); irA('presupuesto'); };
  const quitarSala = (id: string, nombre: string) => { editar((d) => { d.estancias = d.estancias.filter((x) => x.id !== id); }); avisar(`«${nombre}» quitada. Paredes y muebles siguen igual.`, 'ok', { texto: 'Deshacer', fn: deshacer }); };
  const fin = [...fechas.values()].reduce((m, f) => (f.fin > m ? f.fin : m), p.inicioObra);
  return (
    <div className="pagina">
      <h1>Resumen</h1>
      {p.ejemplo && <Nota>Este es un piso de ejemplo inventado. Cuando quieras usar el tuyo, crea otro proyecto en «Mis proyectos».</Nota>}
      {repetidas.map(({ e, en }) => <Nota key={e.id} tipo="aviso"><strong>«{e.nombre}» está dibujada dentro de «{en.nombre}».</strong> Si la hiciste sin querer, quítala: así las medidas y el suelo salen bien.<div className="fila envuelve" style={{ marginTop: 8 }}><button className="btn" onClick={() => quitarSala(e.id, e.nombre)}>Quitar «{e.nombre}»</button></div></Nota>)}
      <section className="pila" aria-labelledby="que-hacer"><h2 id="que-hacer">¿Qué quieres hacer?</h2><div className="grandes">
        <a href="#/3d"><Armchair size={26} aria-hidden /><strong>{p.muebles.length > 3 ? 'Ver y cambiar el diseño' : 'Diseñar mi casa'}</strong><span className="peq tenue">Estilos, muebles, colores y fotos</span></a>
        <a href="#/plano"><PencilRuler size={26} aria-hidden /><strong>Ver el plano</strong><span className="peq tenue">Paredes, enchufes y tuberías</span></a>
        <button onClick={() => (p.partidas.length ? irA('presupuesto') : calcular())}><Wallet size={26} aria-hidden /><strong>Saber cuánto cuesta</strong><span className="peq tenue">Obra, muebles y materiales</span></button>
        <a href="#/obra"><HardHat size={26} aria-hidden /><strong>Qué toca hoy</strong><span className="peq tenue">La obra paso a paso</span></a>
        <a href="#/instalaciones"><Waypoints size={26} aria-hidden /><strong>Ver cables y tuberías</strong><span className="peq tenue">Sin muebles, con códigos y distancias</span></a>
        <a href="#/rayosx"><ScanLine size={26} aria-hidden /><strong>Rayos X de una pared</strong><span className="peq tenue">Cables y tubos, antes de taladrar</span></a>
        <button onClick={() => useAlmacen.getState().abrirIA(true)}><MessageCircleQuestion size={26} aria-hidden /><strong>Pedírselo al copiloto</strong><span className="peq tenue">Haz cambios con palabras</span></button>
      </div></section>
      <div className="panel rejilla">
        <div><p className="peq tenue">Superficie útil</p><p className="cifra">{Math.round(ms.reduce((a, m) => a + m.suelo, 0))} m²</p><p className="peq tenue">{ms.length} estancias</p></div>
        <div><p className="peq tenue">Obra con IVA</p>{p.partidas.length ? <><p className="cifra">{euros(t.total)}</p><p className="peq tenue">{euros(t.gastado)} gastados</p></> : <button className="btn" onClick={calcular}>Calcular</button>}</div>
        {cm.piezas > 0 && <div><p className="peq tenue">Muebles por comprar</p><p className="cifra">Desde {euros(cm.total)}</p><a className="peq" href="#/presupuesto/muebles">Ver la lista</a></div>}
        <div><p className="peq tenue">Obra hecha</p><p className="cifra">{avance} %</p><p className="peq tenue">{p.tareas.length ? `Fin estimado: ${fechaCorta(fin)}` : 'Sin tareas'}</p></div>
      </div>
      <div className="rejilla dos">
        <div className="pila l">
          {pasos.some(([h]) => !h) && <section className="pila"><h2>Primeros pasos</h2><ul className="lista lineas">{pasos.map(([hecho, texto, ruta]) => <li key={texto} className="fila"><span className="fila crece">{hecho ? <Check size={18} color="var(--bien)" aria-label="Hecho" /> : <span className="punto" style={{ border: '2px solid var(--linea-fuerte)', borderRadius: 9, width: 18, height: 18 }} />}<span className={hecho ? 'tenue' : ''}>{texto}</span></span>{!hecho && <a className="btn" href={`#/${ruta}`} aria-label={`Ir: ${texto}`}>Ir</a>}</li>)}</ul></section>}
          <section className="pila"><h2>Lo siguiente en la obra</h2>
            {siguientes.length ? <ul className="lista lineas">{siguientes.map((x) => <li key={x.id}><strong>{x.titulo}</strong><p className="peq tenue">{fechaCorta(fechas.get(x.id)!.inicio)}, {x.dias} {x.dias === 1 ? 'día' : 'días'}{x.profesional && ` · Profesional: ${x.profesional}`}</p></li>)}</ul> : <p className="tenue">{p.tareas.length ? 'No queda nada pendiente.' : 'Aún no hay tareas.'}</p>}
            <a className="fila" href="#/obra">Ver el plan completo <ArrowRight size={16} aria-hidden /></a></section>
        </div>
        <section className="pila"><h2>Avisos del plano</h2>
          <ListaAvisos avisos={graves.length ? graves.slice(0, 6) : avisos.slice(0, 3)} vacio={p.electricos.length || p.tuberias.length ? 'Las comprobaciones automáticas no encuentran problemas. No sustituyen la revisión de un profesional.' : 'Todavía no hay instalaciones que comprobar.'} onIr={(e) => { seleccionar(e); irA('plano'); }} />
          {graves.length > 6 && <p className="peq tenue">Y {graves.length - 6} avisos más en Electricidad y Fontanería.</p>}</section>
      </div>
      <NotaLegal />
    </div>
  );
}
