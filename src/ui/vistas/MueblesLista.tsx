/** Lista de la compra de los muebles del diseño: medidas, precio y lo que ya se tiene. */
import { ExternalLink, Search } from 'lucide-react';
import { useAlmacen } from '../../datos/almacen';
import { costeMuebles, FUENTE_MUEBLES, listaMuebles, type LineaMueble } from '../../dominio/muebles';
import { euros } from '../../dominio/presupuesto';
import type { Mueble } from '../../dominio/tipos';
import { Nota, Numero } from '../componentes';

const cm = (n: number) => Math.round(n * 100);
const buscar = (x: LineaMueble) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(`${x.nombre} ${cm(x.m.ancho)} cm`)}`;

export function MueblesLista() {
  const p = useAlmacen((s) => s.proyecto)!, editar = useAlmacen((s) => s.editar), l = listaMuebles(p), t = costeMuebles(p), salas = [...new Set(l.map((x) => x.sala))];
  const con = (id: string, campo: string, f: (m: Mueble) => void) => editar((d) => { const m = d.muebles.find((x) => x.id === id); if (m) f(m); }, `${id}-${campo}`);
  if (!l.length) return <div className="vacio"><p>Todavía no hay muebles en tu diseño.</p><a className="btn pri" href="#/3d">Amueblar mi casa</a></div>;
  return <div className="pila l">
    <div className="panel pila s"><p className="peq tenue">Te falta por comprar</p><p className="cifra">Desde {euros(t.total)}</p><p className="peq tenue">{t.piezas} piezas{t.sinPrecio > 0 && `, ${t.sinPrecio} aún sin precio`}. No está sumado al presupuesto de la obra.</p></div>
    <Nota>«Desde» es el precio más bajo de una guía, no una oferta: <a href={FUENTE_MUEBLES.url} target="_blank" rel="noreferrer">{FUENTE_MUEBLES.titulo} <ExternalLink size={14} aria-hidden /></a>. Escribe el precio real cuando lo encuentres y marca lo que ya tienes. Los muebles de cocina y los sanitarios van en «Obra».</Nota>
    {salas.map((sala) => <section key={sala} className="pila s"><h2>{sala}</h2><ul className="lista lineas">{l.filter((x) => x.sala === sala).map((x) => <li key={x.m.id} className="mueblel">
      <div className="crece"><strong className={x.m.tengo ? 'tenue' : ''}>{x.nombre}</strong><p className="peq tenue">{cm(x.m.ancho)} × {cm(x.m.fondo)} cm{x.horquilla && !x.m.tengo && x.m.precio === undefined && <>. {x.horquilla.desde ? `Desde ${euros(x.horquilla.desde)}${x.horquilla.hasta ? ` hasta ${euros(x.horquilla.hasta)}` : ''}${x.horquilla.nota ? `, ${x.horquilla.nota}` : ''}` : x.horquilla.nota}</>}</p></div>
      <div className="fila envuelve">{!x.m.tengo && <><span style={{ width: 118 }}><Numero oculta etiqueta={`Precio de ${x.nombre} en ${sala}, euros`} sufijo="€" valor={x.m.precio ?? 0} onCambio={(v) => con(x.m.id, 'precio', (m) => { if (v > 0) m.precio = v; else delete m.precio; })} /></span><a className="btn" href={buscar(x)} target="_blank" rel="noreferrer" aria-label={`Buscar ${x.nombre} de ${cm(x.m.ancho)} cm en tiendas`}><Search size={18} aria-hidden /> Buscar</a></>}
        <label className="fila"><input type="checkbox" checked={!!x.m.tengo} aria-label={`Ya tengo: ${x.nombre} en ${sala}`} onChange={(e) => con(x.m.id, 'tengo', (m) => { if (e.target.checked) m.tengo = true; else delete m.tengo; })} /> Ya lo tengo</label></div></li>)}</ul></section>)}
  </div>;
}
