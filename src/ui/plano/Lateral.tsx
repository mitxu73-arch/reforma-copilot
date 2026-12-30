/** Panel derecho del plano: paleta, capas y propiedades del elemento elegido. */
import { Copy, RotateCw, Trash2, X } from 'lucide-react';
import type { DragEvent } from 'react';
import { useAlmacen, type Seleccion } from '../../datos/almacen';
import { CATALOGO, COLOR_RED, ELECTRICOS, ficha, NOMBRE_ESTANCIA, NOMBRE_RED, NOMBRE_SUELO } from '../../dominio/catalogo';
import { sugerirCircuito } from '../../dominio/electricidad';
import { dist, longitud, medirEstancia, redondear } from '../../dominio/geometria';
import { DATOS_CIRCUITO } from '../../dominio/normativa';
import { CIRCUITOS, MATERIALES_TUBO, nuevoId, REDES, TIPOS_ELECTRICO, type Estancia, type Proyecto } from '../../dominio/tipos';
import { Nota, Numero, Selector } from '../componentes';
import { borrarElemento, CAPAS, type Capas } from './util';

const n2 = (n: number) => redondear(n).toLocaleString('es-ES');
export const opciones = <T extends string>(o: Record<T, string>) => Object.entries(o) as [T, string][];

interface Props { herr: string; elegir: (h: string) => void; capas: Capas; setCapas: (c: Capas) => void; abierto: boolean; cerrar: () => void }

export function Lateral({ herr, elegir, capas, setCapas, abierto, cerrar }: Props) {
  const p = useAlmacen((s) => s.proyecto)!, sel = useAlmacen((s) => s.seleccion), seleccionar = useAlmacen((s) => s.seleccionar);
  const arrastra = (h: string) => ({ draggable: true, onDragStart: (e: DragEvent) => { e.dataTransfer.setData('text/plain', h); e.dataTransfer.effectAllowed = 'copy'; } });
  const boton = (h: string, nombre: string, color?: string, arrastrable = true) => <button key={h} className="btn" aria-pressed={herr === h} onClick={() => elegir(h)} {...(arrastrable ? arrastra(h) : {})}>{color && <span className="punto" style={{ background: color }} />}{nombre}</button>;
  return (
    <aside className={`lateral ${abierto || sel ? '' : 'cerrado'}`} aria-label={sel ? 'Propiedades' : 'Añadir al plano'}>
      {sel ? <Propiedades key={sel.id} s={sel} /> : <>
        <div className="fila entre solomovil"><strong>Añadir y capas</strong><button className="btn plano ico" onClick={cerrar} aria-label="Cerrar panel"><X size={20} /></button></div>
        <section className="pila s"><h2>Capas</h2>{CAPAS.map(([c, nombre]) => <label key={c} className="fila" style={{ minHeight: 32 }}><input type="checkbox" checked={capas[c]} onChange={(e) => setCapas({ ...capas, [c]: e.target.checked })} />{nombre}</label>)}</section>
        <p className="peq tenue">Elige y toca en el plano, o arrastra hasta su sitio.</p>
        <section className="pila s"><h2>Electricidad</h2><div className="paleta">{TIPOS_ELECTRICO.map((t) => boton(`e:${t}`, ELECTRICOS[t].nombre))}</div></section>
        <section className="pila s"><h2>Fontanería</h2><div className="paleta">{REDES.map((r) => boton(`t:${r}`, NOMBRE_RED[r], COLOR_RED[r], false))}{CATALOGO.filter((c) => c.capa === 'fontaneria').map((c) => boton(`m:${c.tipo}`, c.nombre))}</div></section>
        <section className="pila s"><h2>Muebles</h2><div className="paleta">{CATALOGO.filter((c) => c.capa === 'mobiliario').map((c) => boton(`m:${c.tipo}`, c.nombre))}</div></section>
        {p.tareas.length > 0 && <section className="pila s"><h2>Tareas en el plano</h2><Selector etiqueta="Situar una tarea" valor={herr.startsWith('k:') ? herr.slice(2) : ''} opciones={[['', 'Elige una tarea'], ...p.tareas.filter((t) => t.estado !== 'hecha').map((t) => [t.id, t.titulo] as const)]} onCambio={(id) => elegir(id ? `k:${id}` : 'sel')} /></section>}
        <details><summary>Lista de elementos</summary><ul className="lista" style={{ marginTop: 8, gap: 4 }}>{elementos(p).map((e) => <li key={e.id}><button className="btn plano" style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', minHeight: 36, fontWeight: 400 }} onClick={() => seleccionar({ col: e.col, id: e.id })}>{e.nombre}</button></li>)}</ul></details>
      </>}
    </aside>
  );
}

const elementos = (p: Proyecto): (Seleccion & { nombre: string })[] => [
  ...p.estancias.map((e) => ({ col: 'estancias' as const, id: e.id, nombre: e.nombre })),
  ...p.paredes.map((w, i) => ({ col: 'paredes' as const, id: w.id, nombre: `Pared ${i + 1}, ${n2(dist(w.a, w.b))} m` })),
  ...p.huecos.map((h) => ({ col: 'huecos' as const, id: h.id, nombre: `${h.tipo === 'puerta' ? 'Puerta' : 'Ventana'} de ${n2(h.ancho)} m` })),
  ...p.electricos.map((e) => ({ col: 'electricos' as const, id: e.id, nombre: `${ELECTRICOS[e.tipo].nombre}${e.circuito ? `, ${e.circuito}` : ''}` })),
  ...p.tuberias.map((t) => ({ col: 'tuberias' as const, id: t.id, nombre: `${NOMBRE_RED[t.red]}, ${n2(longitud(t.puntos))} m` })),
  ...p.muebles.map((m) => ({ col: 'muebles' as const, id: m.id, nombre: ficha(m.tipo).nombre })),
];

const TITULO: Record<Seleccion['col'], string> = { paredes: 'Pared', huecos: 'Hueco', estancias: 'Habitación', electricos: 'Electricidad', tuberias: 'Tubería', muebles: 'Mueble', tareas: 'Tarea' };

function Propiedades({ s }: { s: Seleccion }) {
  const { proyecto, editar, seleccionar, avisar, deshacer } = useAlmacen(), p = proyecto!;
  const borrar = () => { editar((d) => borrarElemento(d, s)); seleccionar(null); avisar(s.col === 'tareas' ? 'Tarea quitada del plano.' : 'Elemento borrado.', 'ok', { texto: 'Deshacer', fn: deshacer }); };
  /** Cambia el elemento elegido, agrupando la escritura en un paso de deshacer. */
  const con = <K extends 'paredes' | 'huecos' | 'estancias' | 'electricos' | 'tuberias' | 'muebles'>(col: K, campo: string, fn: (x: Proyecto[K][number]) => void) => editar((d) => { const x = (d[col] as Proyecto[K][number][]).find((y) => y.id === s.id); if (x) fn(x); }, `${s.id}-${campo}`);
  let cuerpo = null;
  if (s.col === 'paredes') {
    const w = p.paredes.find((x) => x.id === s.id); if (!w) return null;
    const L = dist(w.a, w.b), xy = (k: 'a' | 'b', e: 'x' | 'y', t: string) => <Numero etiqueta={t} sufijo="m" min={-1000} max={1000} valor={w[k][e]} onCambio={(v) => con('paredes', k + e, (x) => { x[k][e] = v; })} />;
    cuerpo = <>
      <Numero etiqueta="Longitud" sufijo="m" min={0.05} max={100} valor={L} onCambio={(v) => con('paredes', 'largo', (x) => { x.b = { x: x.a.x + ((w.b.x - w.a.x) / L) * v, y: x.a.y + ((w.b.y - w.a.y) / L) * v }; })} ayuda="Se mueve el extremo final." />
      <div className="rejilla" style={{ gridTemplateColumns: '1fr 1fr' }}><Numero etiqueta="Grosor" sufijo="m" min={0.02} max={1.5} valor={w.grosor} onCambio={(v) => con('paredes', 'g', (x) => { x.grosor = v; })} /><Numero etiqueta="Altura" sufijo="m" min={0.2} max={10} valor={w.altura} onCambio={(v) => con('paredes', 'h', (x) => { x.altura = v; })} /></div>
      <Selector etiqueta="En la reforma" valor={w.estado} opciones={[['existente', 'Se queda'], ['demoler', 'Se derriba'], ['nuevo', 'Es nueva']]} onCambio={(v) => con('paredes', 'e', (x) => { x.estado = v; })} />
      <Selector etiqueta="Tipo" valor={w.tipo} opciones={[['desconocida', 'No lo sé'], ['tabique', 'Tabique'], ['carga', 'De carga o fachada']]} onCambio={(v) => con('paredes', 't', (x) => { x.tipo = v; })} />
      {w.estado === 'demoler' && <Nota tipo={w.tipo === 'carga' ? 'error' : 'aviso'}>{w.tipo === 'carga' ? 'Es un muro de carga o fachada: no lo derribes. Necesitas proyecto y dirección de un arquitecto.' : 'Antes de derribarla, un arquitecto o aparejador debe confirmar que no es estructural.'}</Nota>}
      <details><summary>Coordenadas</summary><div className="rejilla" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 8 }}>{xy('a', 'x', 'Inicio X')}{xy('a', 'y', 'Inicio Y')}{xy('b', 'x', 'Final X')}{xy('b', 'y', 'Final Y')}</div></details></>;
  } else if (s.col === 'huecos') {
    const h = p.huecos.find((x) => x.id === s.id); if (!h) return null;
    cuerpo = <>
      <Selector etiqueta="Tipo" valor={h.tipo} opciones={[['puerta', 'Puerta'], ['ventana', 'Ventana']]} onCambio={(v) => con('huecos', 't', (x) => { x.tipo = v; if (v === 'puerta') x.antepecho = 0; })} />
      <Numero etiqueta="Ancho" sufijo="m" min={0.2} max={10} valor={h.ancho} onCambio={(v) => con('huecos', 'a', (x) => { x.ancho = v; })} /><Numero etiqueta="Alto" sufijo="m" min={0.2} max={5} valor={h.alto} onCambio={(v) => con('huecos', 'h', (x) => { x.alto = v; })} />
      {h.tipo === 'ventana' && <Numero etiqueta="Altura desde el suelo" sufijo="m" max={4} valor={h.antepecho} onCambio={(v) => con('huecos', 'p', (x) => { x.antepecho = v; })} />}
      <Numero etiqueta="Posición en la pared" sufijo="%" max={100} valor={h.pos * 100} onCambio={(v) => con('huecos', 'pos', (x) => { x.pos = v / 100; })} /></>;
  } else if (s.col === 'estancias') {
    const e = p.estancias.find((x) => x.id === s.id); if (!e) return null;
    const m = medirEstancia(e, p);
    cuerpo = <>
      <div className="rejilla" style={{ gridTemplateColumns: '1fr 1fr' }}><div><p className="peq tenue">Suelo útil</p><strong className="num">{n2(m.suelo)} m²</strong></div><div><p className="peq tenue">Paredes</p><strong className="num">{n2(m.pared)} m²</strong></div></div>
      <label className="campo"><span>Nombre</span><input value={e.nombre} maxLength={80} onChange={(v) => con('estancias', 'n', (x) => { x.nombre = v.target.value; })} /></label>
      <Selector etiqueta="Tipo" valor={e.tipo} opciones={opciones(NOMBRE_ESTANCIA)} onCambio={(v) => con('estancias', 't', (x) => { x.tipo = v; })} />
      <Materiales id={e.id} /></>;
  } else if (s.col === 'electricos') {
    const e = p.electricos.find((x) => x.id === s.id); if (!e) return null;
    const usa = e.tipo !== 'cuadro' && e.tipo !== 'caja', sug = sugerirCircuito(p, e);
    cuerpo = <>
      <Selector etiqueta="Tipo" valor={e.tipo} opciones={TIPOS_ELECTRICO.map((t) => [t, ELECTRICOS[t].nombre] as const)} onCambio={(v) => con('electricos', 't', (x) => { x.tipo = v; x.altura = v === 'luz' ? p.vivienda.alturaTecho - 0.05 : ELECTRICOS[v].altura; x.circuito = sugerirCircuito(p, x); })} />
      <Numero etiqueta="Altura desde el suelo" sufijo="m" max={10} valor={e.altura} onCambio={(v) => con('electricos', 'h', (x) => { x.altura = v; })} />
      {usa && <Selector etiqueta="Circuito" valor={e.circuito ?? ''} opciones={[['', 'Sin asignar'], ...CIRCUITOS.map((c) => [c, `${c}: ${DATOS_CIRCUITO[c].nombre}`] as const)]} onCambio={(v) => con('electricos', 'c', (x) => { x.circuito = v === '' ? null : v; })} />}
      {usa && sug && sug !== e.circuito && <button className="btn" onClick={() => con('electricos', 'c', (x) => { x.circuito = sug; })}>Usar el circuito sugerido: {sug}</button>}</>;
  } else if (s.col === 'tuberias') {
    const t = p.tuberias.find((x) => x.id === s.id); if (!t) return null;
    const L = longitud(t.puntos);
    cuerpo = <>
      <p className="num">Longitud en planta: <strong>{n2(L)} m</strong></p>
      <Selector etiqueta="Red" valor={t.red} opciones={opciones(NOMBRE_RED)} onCambio={(v) => con('tuberias', 'r', (x) => { x.red = v; x.material = v === 'desague' ? 'PVC' : x.material === 'PVC' ? 'PEX' : x.material; })} />
      <Selector etiqueta="Material" valor={t.material} opciones={MATERIALES_TUBO.map((m) => [m, m] as const)} onCambio={(v) => con('tuberias', 'm', (x) => { x.material = v; })} />
      <Numero etiqueta="Diámetro nominal" sufijo="mm" min={6} max={250} valor={t.diametro} onCambio={(v) => con('tuberias', 'd', (x) => { x.diametro = v; })} />
      <Numero etiqueta="Altura del tubo" sufijo="m" min={-1} max={10} valor={t.altura} ayuda="Negativa si va bajo el suelo." onCambio={(v) => con('tuberias', 'h', (x) => { x.altura = v; })} />
      {t.red === 'desague' && <Numero etiqueta="Pendiente" sufijo="%" max={100} valor={t.pendiente} ayuda={`Baja ${n2(t.pendiente * L)} cm en total.`} onCambio={(v) => con('tuberias', 'p', (x) => { x.pendiente = v; })} />}</>;
  } else if (s.col === 'muebles') {
    const m = p.muebles.find((x) => x.id === s.id); if (!m) return null;
    const c = (k: 'ancho' | 'fondo' | 'alto', t: string) => <Numero etiqueta={t} sufijo="m" min={k === 'alto' ? 0.01 : 0.05} max={k === 'alto' ? 5 : 10} valor={m[k]} onCambio={(v) => con('muebles', k, (x) => { x[k] = v; })} />;
    cuerpo = <><strong>{ficha(m.tipo).nombre}</strong><div className="rejilla" style={{ gridTemplateColumns: '1fr 1fr' }}>{c('ancho', 'Ancho')}{c('fondo', 'Fondo')}{c('alto', 'Alto')}<Numero etiqueta="Giro" sufijo="°" min={-360} max={360} valor={m.rot} onCambio={(v) => con('muebles', 'rot', (x) => { x.rot = v; })} /></div>
      <div className="fila envuelve"><button className="btn" onClick={() => con('muebles', 'giro', (x) => { x.rot = (x.rot + 90) % 360; })}><RotateCw size={18} aria-hidden /> Girar 90°</button><button className="btn" onClick={() => { const id = nuevoId(); editar((d) => { d.muebles.push({ ...m, id, x: m.x + 0.3, y: m.y + 0.3 }); }); seleccionar({ col: 'muebles', id }); }}><Copy size={18} aria-hidden /> Duplicar</button></div></>;
  } else {
    const t = p.tareas.find((x) => x.id === s.id); if (!t) return null;
    cuerpo = <><strong>{t.titulo}</strong>{t.profesional && <p className="peq">Profesional: {t.profesional}</p>}<a href="#/obra">Abrir en el plan de obra</a></>;
  }
  return <><div className="fila entre"><h2>{TITULO[s.col]}</h2><button className="btn plano ico" onClick={() => seleccionar(null)} aria-label="Cerrar propiedades"><X size={20} /></button></div>{cuerpo}<button className="btn pel" onClick={borrar}><Trash2 size={18} aria-hidden /> {s.col === 'tareas' ? 'Quitar del plano' : 'Borrar'}</button></>;
}

export function Materiales({ id }: { id: string }) {
  const p = useAlmacen((s) => s.proyecto)!, editar = useAlmacen((s) => s.editar), e = p.estancias.find((x) => x.id === id);
  if (!e) return null;
  const poner = (fn: (x: Estancia) => void) => editar((d) => { const x = d.estancias.find((y) => y.id === id); if (x) fn(x); }, `mat-${id}`);
  return (
    <div className="rejilla" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <Selector etiqueta="Suelo nuevo" valor={e.suelo} opciones={opciones(NOMBRE_SUELO)} onCambio={(v) => poner((x) => { x.suelo = v; })} />
      <label className="campo"><span>Pared nueva</span><input type="color" value={e.colorPared} onChange={(v) => poner((x) => { x.colorPared = v.target.value; })} /></label>
      <Selector etiqueta="Suelo actual" valor={e.sueloAntes} opciones={opciones(NOMBRE_SUELO)} onCambio={(v) => poner((x) => { x.sueloAntes = v; })} />
      <label className="campo"><span>Pared actual</span><input type="color" value={e.colorParedAntes} onChange={(v) => poner((x) => { x.colorParedAntes = v.target.value; })} /></label>
    </div>
  );
}
