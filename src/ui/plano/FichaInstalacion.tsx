/** Lo que se sabe de una pieza o de un tramo de la instalación, y de dónde sale cada dato. */
import { MapPin, Ruler, ScanLine, X } from 'lucide-react';
import { Fragment, useId, useMemo, type ReactNode } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { NOMBRE_RED } from '../../dominio/catalogo';
import { cablesDe, hilosDe, mandosDe, medida, NOMBRE_HILO, vecinosDe, type Conducto, type Esquema, type Pieza, type Tramo } from '../../dominio/esquema';
import { redondear } from '../../dominio/geometria';
import { APARATOS, DATOS_CIRCUITO } from '../../dominio/normativa';
import { carasDe } from '../../dominio/rayosx';
import { nuevoId, type Proyecto } from '../../dominio/tipos';

const n = (v: number, dec = 1) => v.toLocaleString('es-ES', { maximumFractionDigits: dec });
const suma = (k: number, uno: string, varios = `${uno}s`) => `${k} ${k === 1 ? uno : varios}`;
const hilos = (c: Conducto) => `${suma(hilosDe(c), 'cable')} de ${n(c.seccion)} mm²`;
const MODELOS: Record<string, string[]> = {
  enchufe: ['Schuko simple 16 A', 'Schuko doble 16 A', 'Schuko con USB-C', 'Schuko estanco IP44'], toma25: ['Base de 25 A para cocina'], interruptor: ['Interruptor simple', 'Interruptor doble', 'Regulador de luz'], conmutador: ['Conmutador simple', 'Conmutador doble'], luz: ['Plafón LED', 'Foco empotrado', 'Lámpara colgante', 'Aplique'],
  lavabo: ['Monomando', 'Monomando empotrado', 'Con sensor'], bide: ['Monomando de bidé'], fregadero: ['Monomando de caño alto', 'Monomando extraíble'], ducha: ['Termostático', 'Monomando', 'Empotrado'], banera: ['Termostático', 'Monomando'], inodoro: ['Cisterna vista', 'Cisterna empotrada'], lavadora: ['Llave de aparato 3/4"'], lavavajillas: ['Llave de aparato 3/4"'], llave: ['Llave de esfera'],
};
const Fila = ({ t, children }: { t: string; children: ReactNode }) => <div><dt>{t}</dt><dd>{children}</dd></div>;
const Titulo = ({ cod, s, t, sub, cerrar }: { cod: string; s: string; t: string; sub?: string; cerrar: () => void }) => <div className="fila entre"><div><h2><b className={`cod ${s}`}>{cod}</b> {t}</h2>{sub && <p className="peq tenue">{sub}</p>}</div><button className="btn plano ico" aria-label="Cerrar panel" onClick={cerrar}><X size={20} /></button></div>;
const Supuesto = ({ agua }: { agua: boolean }) => <p className="peq tenue">{agua ? 'Medidas del dibujo, sin margen. El recorrido real puede ser otro: compruébalo antes de picar o comprar.' : 'Medidas del dibujo, sin margen, con el cable por el techo. El recorrido real puede ser otro: no taladres fiándote solo de esto. El trabajo eléctrico lo hace o lo revisa un instalador autorizado.'}</p>;

function Union({ v, ir, ver, sale }: { v: { t: Tramo; otra: Pieza }; ir: (id: string) => void; ver: (t: Tramo) => void; sale?: string }) {
  const { t, otra } = v, a = t.agua;
  return <li><button className="btn plano codb" onClick={() => ir(otra.id)} aria-label={`${otra.cod}, ${otra.nombre}`}><b className={`cod ${otra.sistema}`}>{otra.cod}</b></button><button className="detalle" onClick={() => ver(t)}><strong>{sale}{medida(t.largo)}</strong> <span>{otra.nombre}</span><small>{a ? `${NOMBRE_RED[a.red]}, ${a.material} ${a.diametro} mm` : `${suma(cablesDe(t), 'cable')} · ${t.conductos!.map((c) => `${c.circuito}: ${hilosDe(c)} × ${n(c.seccion)} mm²`).join(' · ')}`}</small></button></li>;
}

export function FichaPieza({ p, x, q, ir, verTramo, medir, cerrar }: { p: Proyecto; x: Esquema; q: Pieza; ir: (id: string) => void; verTramo: (t: Tramo) => void; medir: () => void; cerrar: () => void }) {
  const s = useAlmacen(), id = useId(), v = vecinosDe(x, q.id), entran = v.filter((o) => o.entra), salen = v.filter((o) => !o.entra), tipo = q.e?.tipo ?? q.m?.tipo ?? '', equipo = q.e?.equipo ?? q.m?.equipo ?? '', mandos = mandosDe(x, q), c = entran[0]?.t.conductos?.[0], ap = q.m && APARATOS[q.m.tipo];
  const marca = useMemo(() => { if (q.sistema !== 'E' || q.clase === 'luz') return null; const e = p.estancias.find((z) => z.id === q.salaId); if (!e || !q.e) return null; for (const w of carasDe(p, e)) { const m = w.marcas.find((z) => z.id === q.id && !z.detras); if (m) return { izq: m.x, der: w.L - m.x }; } return null; }, [p, q]);
  const poner = (t: string) => s.editar((d) => { const o = q.e ? d.electricos.find((z) => z.id === q.id) : d.muebles.find((z) => z.id === q.id); if (o) { if (t.trim()) o.equipo = t.slice(0, 120); else delete o.equipo; } }, `equipo-${q.id}`);
  const fijar = () => { const nuevo = nuevoId(); s.editar((d) => { d.electricos.push({ id: nuevo, tipo: 'caja', x: redondear(q.pos.x, 3), y: redondear(q.pos.y, 3), altura: redondear(q.pos.z, 2), circuito: null }); }); s.avisar('La caja ya está en el plano: puedes moverla a su sitio real.', 'ok', { texto: 'Deshacer', fn: s.deshacer }); cerrar(); };
  const caja = q.clase === 'caja', cuadro = q.clase === 'cuadro', union = ['te', 'codo', 'manguito', 'extremo'].includes(q.clase), conModelo = !!MODELOS[tipo], total = v.reduce((k, o) => k + cablesDe(o.t), 0);
  return <><Titulo cod={q.cod} s={q.sistema} t={q.nombre} sub={`${q.sala}${q.supuesta ? '. Sitio supuesto: no está en el plano' : ''}`} cerrar={cerrar} />
    {conModelo && <div className="campo"><label htmlFor={id}>{ap || q.clase === 'llave' ? 'Modelo que llevará' : 'Modelo elegido'}</label><input id={id} value={equipo} maxLength={120} placeholder="Sin elegir: escribe marca y modelo" onChange={(e) => poner(e.target.value)} /><div className="chips envuelve" role="group" aria-label="Tipos habituales">{MODELOS[tipo].map((m) => <button key={m} className="chipb" aria-pressed={equipo === m} onClick={() => poner(equipo === m ? '' : m)}>{m}</button>)}</div></div>}
    <dl className="datos">
      {caja && <><Fila t="Cables que llegan">{suma(entran.reduce((k, o) => k + cablesDe(o.t), 0), 'cable')}</Fila><Fila t="Cables que salen">{suma(salen.reduce((k, o) => k + cablesDe(o.t), 0), 'cable')} por {suma(salen.reduce((k, o) => k + o.t.conductos!.length, 0), 'tubo')}</Fila><Fila t="En total dentro de la caja">{suma(total, 'punta')} de cable y {suma(v.reduce((k, o) => k + o.t.conductos!.length, 0), 'tubo')}</Fila></>}
      {cuadro && p.circuitos.filter((z) => salen.some((o) => o.t.conductos!.some((k) => k.circuito === z.codigo))).map((z) => <Fila key={z.codigo} t={`${z.codigo} ${DATOS_CIRCUITO[z.codigo].nombre}`}>Automático de {z.automatico} A, cable de {n(z.seccion)} mm²</Fila>)}
      {c && !caja && <><Fila t="Circuito">{c.circuito} {DATOS_CIRCUITO[c.circuito].nombre}</Fila><Fila t="Cables que llegan">{hilos(c)}<small>{c.hilos.map((h) => `${h.n} de ${NOMBRE_HILO[h.uso]}`).join('; ')}</small></Fila><Fila t="Tubo corrugado">{c.tubo} mm de diámetro</Fila><Fila t="Protección en el cuadro">Automático de {p.circuitos.find((z) => z.codigo === c.circuito)?.automatico ?? DATOS_CIRCUITO[c.circuito].automatico} A</Fila></>}
      {q.sistema === 'E' && <Fila t="Altura desde el suelo">{medida(q.pos.z)}</Fila>}
      {marca && <Fila t="En la pared, mirándola de frente">{medida(marca.izq)} a la esquina izquierda, {medida(marca.der)} a la derecha</Fila>}
      {mandos.length > 0 && <Fila t={q.clase === 'luz' ? 'Se enciende con' : 'Enciende'}><span className="fila envuelve">{mandos.map((m) => <button key={m.id} className="btn plano codb" onClick={() => ir(m.id)} aria-label={`${m.cod}, ${m.nombre}`}><b className="cod E">{m.cod}</b></button>)}</span><small>Supuesto: los de su misma habitación.</small></Fila>}
      {ap && (ap.fria > 0 || ap.caliente > 0) && <Fila t="Caudal mínimo">{[ap.fria && `fría ${n(ap.fria, 3)} l/s`, ap.caliente && `caliente ${n(ap.caliente, 3)} l/s`].filter(Boolean).join(', ')}</Fila>}
      {(ap || q.clase === 'termo' || q.clase === 'llave') && q.pos.z > 0 && <Fila t="Altura de la toma">{medida(q.pos.z)}<small>Supuesta. Depende del modelo.</small></Fila>}
      {union && <><Fila t="Material">{q.material}{q.red && `, ${NOMBRE_RED[q.red].toLowerCase()}`}</Fila><Fila t={q.diametros!.length > 1 ? 'Diámetros que une' : 'Diámetro'}>{q.diametros!.map((k) => `${k} mm`).join(', ')}</Fila>{q.angulo && <Fila t="Ángulo">{q.angulo}°</Fila>}<Fila t="Altura desde el suelo">{q.pos.z < 0 ? `${medida(-q.pos.z)} por debajo` : medida(q.pos.z)}</Fila></>}
    </dl>
    {v.length > 0 && <>{q.sistema === 'E' ? <>{entran.length > 0 && <><h3>{caja ? 'Llega desde' : 'Viene de'}</h3><ul className="uniones">{entran.map((o) => <Union key={o.t.id} v={o} ir={ir} ver={verTramo} />)}</ul></>}{salen.length > 0 && <><h3>Sale hacia</h3><ul className="uniones">{salen.map((o) => <Union key={o.t.id} v={o} ir={ir} ver={verTramo} />)}</ul></>}</> : <><h3>{union ? 'Distancia a las piezas que une' : 'Tubos que llegan'}</h3><ul className="uniones">{v.map((o) => <Union key={o.t.id} v={o} ir={ir} ver={verTramo} />)}</ul></>}</>}
    {!v.length && <p className="peq">El plano no tiene {q.sistema === 'E' ? 'cable' : 'tuberías'} hasta aquí.</p>}
    {union && <p className="peq tenue">El sistema de unión (prensar, casquillo, pegar…) y la marca los fija tu fontanero.</p>}
    <div className="acciones"><button className="btn" onClick={medir}><Ruler size={18} aria-hidden /> Medir hasta otra pieza</button>{caja && q.supuesta && <button className="btn" onClick={fijar}><MapPin size={18} aria-hidden /> Ponerla en el plano</button>}{q.salaId && <a className="btn" href={`#/rayosx/${q.salaId}`}><ScanLine size={18} aria-hidden /> Ver las paredes de {q.sala}</a>}</div>
    <Supuesto agua={q.sistema === 'F'} /></>;
}

export function FichaTramo({ x, t, ir, cerrar }: { x: Esquema; t: Tramo; ir: (id: string) => void; cerrar: () => void }) {
  const a = x.piezas.find((q) => q.id === t.a)!, b = x.piezas.find((q) => q.id === t.b)!, g = t.agua;
  return <><Titulo cod={`${a.cod} a ${b.cod}`} s={t.sistema} t={medida(t.largo)} sub={`${a.nombre}, ${a.sala}. ${b.nombre}, ${b.sala}.`} cerrar={cerrar} />
    <div className="fila envuelve">{[a, b].map((q) => <button key={q.id} className="btn" onClick={() => ir(q.id)}><b className={`cod ${q.sistema}`}>{q.cod}</b> {q.nombre}</button>)}</div>
    <dl className="datos">
      <Fila t="Distancia entre las dos piezas">{medida(t.largo)}{t.vertical > 0.01 && t.largo - t.vertical > 0.01 && <small>{medida(t.largo - t.vertical)} en horizontal y {medida(t.vertical)} en vertical</small>}</Fila>
      {g && <><Fila t="Red">{NOMBRE_RED[g.red]}</Fila><Fila t="Material">{g.material}</Fila><Fila t="Diámetro exterior">{g.diametro} mm{g.dibujado && <small>En el plano hay tubos de {g.dibujado} mm. Aquí va agua de varios aparatos y el cálculo pide {g.diametro} mm.</small>}</Fila>{g.interior !== null && <><Fila t="Espesor de la pared del tubo">{n(g.espesor!, 2)} mm<small>Habitual en esta medida. Mira el de tu marca.</small></Fila><Fila t="Diámetro interior">{n(g.interior)} mm</Fila></>}
        {t.vertical < 0.01 && <Fila t="Altura desde el suelo">{g.altura < 0 ? `${medida(-g.altura)} por debajo` : medida(g.altura)}</Fila>}{g.red === 'desague' && <Fila t="Pendiente">{n(g.pendiente)} %<small>Baja {n((g.pendiente * (t.largo - t.vertical)))} cm en este tramo</small></Fila>}
        {g.sirve.length > 0 && <Fila t="Da servicio a">{[...new Set(g.sirve)].flatMap((m) => x.piezas.find((q) => q.id === m) ?? []).map((q) => `${q.cod} ${q.nombre}`).join(', ')}</Fila>}</>}
      {t.conductos && <Fila t="Cables que pasan">{suma(cablesDe(t), 'cable')} en {suma(t.conductos.length, 'tubo')}</Fila>}
      {t.conductos?.map((c) => <Fragment key={c.circuito}><Fila t={`${c.circuito} ${DATOS_CIRCUITO[c.circuito].nombre}`}>{hilos(c)}, tubo de {c.tubo} mm<small>{c.hilos.map((h) => `${h.n} de ${NOMBRE_HILO[h.uso]}`).join('; ')}</small></Fila></Fragment>)}
    </dl>
    <Supuesto agua={!!g} /></>;
}
