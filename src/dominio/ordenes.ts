/**
 * Cambios que se piden con palabras o con un botón: amueblar, instalar, poner, quitar, mover, pintar…
 * Los usan la vista de diseño y el copiloto. Nunca derriban ni mueven paredes.
 */
import { z } from 'zod';
import { CATALOGO, ficha, NOMBRE_SUELO } from './catalogo';
import { amueblar, mejorSitio } from './diseno';
import { aplicarEstilo, ESTILOS, estiloDe, pintarEstancia } from './estilos';
import { area, dist, estanciaEn } from './geometria';
import { proponerElectricidad, proponerFontaneria } from './instalaciones';
import { sinTildes } from './riesgos';
import { SUELOS, type Estancia, type Mueble, type Proyecto } from './tipos';

const TIPOS = CATALOGO.filter((c) => c.grupo).map((c) => c.tipo), hex = z.string().regex(/^#[0-9a-fA-F]{6}$/), donde = z.string().max(80).optional(), tipo = z.enum(TIPOS as [string, ...string[]]), lado = z.number().min(0.1).max(6).optional();
export const esquemaOrden = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('estilo'), estilo: z.enum(ESTILOS.map((e) => e.id) as [string, ...string[]]) }),
  z.object({ accion: z.literal('amueblar'), estancia: donde, variante: z.number().int().min(0).max(50).optional() }),
  z.object({ accion: z.literal('instalar'), que: z.enum(['electricidad', 'fontaneria', 'todo']) }),
  z.object({ accion: z.literal('anadir'), mueble: tipo, estancia: donde, junto: tipo.optional(), ancho: lado, fondo: lado, alto: z.number().min(0.02).max(3).optional(), color: hex.optional() }),
  z.object({ accion: z.literal('quitar'), mueble: z.enum(['todo', ...TIPOS]), estancia: donde }),
  z.object({ accion: z.literal('mover'), mueble: tipo, estancia: donde, junto: tipo.optional(), a: donde }),
  z.object({ accion: z.literal('cambiar'), mueble: tipo, estancia: donde, ancho: lado, fondo: lado, alto: z.number().min(0.02).max(3).optional(), giro: z.number().min(-360).max(360).optional(), color: hex.optional() }),
  z.object({ accion: z.literal('pintar'), estancia: donde, pared: hex.optional(), suelo: z.enum(SUELOS).optional() }),
]);
export type Orden = z.infer<typeof esquemaOrden>;
export interface Hecho { ok: boolean; texto: string }

const norma = (s: string) => sinTildes(s.toLowerCase()).trim();
/** Encuentra una habitación por su nombre, por parte de él o por su tipo. */
export function buscarEstancia(p: Proyecto, nombre?: string): Estancia | undefined {
  if (!nombre) return undefined; const n = norma(nombre), en = (f: (e: Estancia) => boolean) => p.estancias.find(f);
  const t = /bano|aseo|ducha/.test(n) ? 'bano' : /cocina/.test(n) ? 'cocina' : /salon|comedor|estar/.test(n) ? 'salon' : /dormitorio|habitacion|cuarto/.test(n) ? 'dormitorio' : /pasillo/.test(n) ? 'pasillo' : /entrada|recibidor/.test(n) ? 'vestibulo' : null;
  return en((e) => e.id === nombre) ?? en((e) => norma(e.nombre) === n) ?? en((e) => norma(e.nombre).includes(n)) ?? en((e) => n.includes(norma(e.nombre))) ?? (t ? en((e) => e.tipo === t) ?? en((e) => norma(e.nombre).includes(t)) : undefined);
}
/** La habitación donde suele ir un mueble. */
function sitioNatural(p: Proyecto, t: string): Estancia | undefined {
  const g = ficha(t).grupo, por = (...x: string[]) => p.estancias.filter((e) => x.includes(e.tipo)).sort((a, b) => area(b.puntos) - area(a.puntos))[0];
  return (g === 'dormir' ? por('dormitorio') : g === 'bano' ? por('bano') : g === 'cocina' ? por('cocina') ?? buscarEstancia(p, 'cocina') : g === 'guardar' ? por('dormitorio', 'salon') : undefined) ?? por('salon') ?? [...p.estancias].sort((a, b) => area(b.puntos) - area(a.puntos))[0];
}

/** Aplica las órdenes sobre `p` y cuenta qué ha hecho cada una y qué no ha podido hacer. */
export function aplicarOrdenes(p: Proyecto, ordenes: Orden[]): Hecho[] {
  const vestir = (es: Estancia[]) => { if (!p.estilo) { p.estilo = estiloDe(p).id; for (const x of es) pintarEstancia(x, estiloDe(p)); } };
  const r: Hecho[] = [], bien = (texto: string) => r.push({ ok: true, texto }), mal = (texto: string) => r.push({ ok: false, texto });
  for (const o of ordenes) {
    const e = 'estancia' in o ? buscarEstancia(p, o.estancia) : undefined; if ('estancia' in o && o.estancia && !e) { mal(`No encuentro la habitación «${o.estancia}».`); continue; }
    const nom = 'mueble' in o && o.mueble !== 'todo' ? ficha(o.mueble).nombre.toLowerCase() : '', hay = (t: string) => p.muebles.filter((m) => m.tipo === t && (!e || estanciaEn(m, p.estancias)?.id === e.id)), sitio = e ? ` en ${e.nombre}` : '';
    if (!p.estancias.length && o.accion !== 'estilo') { mal('Primero hay que marcar las habitaciones en el plano.'); break; }
    switch (o.accion) {
      case 'estilo': aplicarEstilo(p, o.estilo); bien(`Estilo ${estiloDe(p).nombre.toLowerCase()} en suelos, paredes y muebles.`); break;
      case 'amueblar': {
        const s = estiloDe(p); vestir(e ? [e] : p.estancias);
        const n = amueblar(p, e?.id, o.variante ?? 0); if (n) bien(e ? `${e.nombre}: ${n} muebles colocados, dejando sitio para pasar.` : `Casa amueblada con ${n} piezas en estilo ${s.nombre.toLowerCase()}, dejando libres puertas y pasos.`); else mal(`No he podido colocar muebles${sitio}.`); break;
      }
      case 'instalar': {
        if (!p.muebles.some((m) => ['inodoro', 'fregadero', 'lavabo', 'ducha', 'banera'].includes(m.tipo))) { vestir(p.estancias); bien(`Antes he colocado ${amueblar(p)} muebles y aparatos, porque enchufes y tubos dependen de ellos.`); }
        const antes = (o.que !== 'fontaneria' && p.electricos.length) || (o.que !== 'electricidad' && p.tuberias.length), notas: string[] = [];
        // La fontanería primero: puede colocar la bajante y la llave de paso.
        if (o.que !== 'electricidad') { notas.push(...proponerFontaneria(p)); if (p.tuberias.length) bien(`Fontanería: ${p.tuberias.length} tuberías de agua fría, caliente y desagüe.`); else mal('No he podido trazar las tuberías.'); }
        if (o.que !== 'fontaneria') { notas.push(...proponerElectricidad(p)); bien(`Electricidad: ${p.electricos.filter((x) => x.tipo === 'enchufe' || x.tipo === 'toma25').length} enchufes, ${p.electricos.filter((x) => x.tipo === 'luz').length} luces y ${p.electricos.filter((x) => x.tipo === 'interruptor' || x.tipo === 'conmutador').length} interruptores.`); }
        if (antes) bien('He sustituido la instalación que había dibujada.'); notas.forEach(bien);
        bien('Es una propuesta para hablarla con el electricista y el fontanero: ellos la calculan, la montan y la certifican.'); break;
      }
      case 'anadir': {
        const s = e ?? sitioNatural(p, o.mueble); if (!s) break; const medidas = Object.fromEntries((['ancho', 'fondo', 'alto'] as const).flatMap((k) => (o[k] ? [[k, o[k]]] : []))) as Partial<Mueble>, j = o.junto && p.muebles.find((m) => m.tipo === o.junto && estanciaEn(m, p.estancias)?.id === s.id);
        const m = mejorSitio(p, o.mueble, s, j || undefined, medidas); if (!m) { mal(`No queda hueco para ${nom} en ${s.nombre}.`); break; }
        if (o.color) m.color = o.color; if (m.tipo === 'alfombra') p.muebles.unshift(m); else p.muebles.push(m); bien(`He puesto ${nom} en ${s.nombre}.`); break;
      }
      case 'quitar': {
        const fuera = o.mueble === 'todo' ? p.muebles.filter((m) => (!e || estanciaEn(m, p.estancias)?.id === e.id) && ficha(m.tipo).grupo) : hay(o.mueble); if (!fuera.length) { mal(`No hay ${nom || 'muebles'}${sitio}.`); break; }
        p.muebles = p.muebles.filter((m) => !fuera.includes(m)); bien(o.mueble === 'todo' ? `He quitado los ${fuera.length} muebles${sitio}.` : `He quitado ${nom}${fuera.length > 1 ? ` (${fuera.length})` : ''}${sitio}.`); break;
      }
      case 'mover': {
        const m = hay(o.mueble)[0], s = buscarEstancia(p, o.a) ?? (m && estanciaEn(m, p.estancias)); if (o.a && !buscarEstancia(p, o.a)) { mal(`No encuentro la habitación «${o.a}».`); break; } if (!m || !s) { mal(`No hay ${nom}${sitio}.`); break; }
        const resto = { ...p, muebles: p.muebles.filter((x) => x.id !== m.id) }, j = o.junto && resto.muebles.find((x) => x.tipo === o.junto && estanciaEn(x, p.estancias)?.id === s.id), medidas = { ancho: m.ancho, fondo: m.fondo, alto: m.alto }; let n = mejorSitio(resto, o.mueble, s, j || undefined, medidas);
        // Sin destino concreto, se busca otro sitio lejos del actual.
        if (n && !j && !o.a && dist(n, m) < 0.4) { const lejos = s.puntos.reduce((a, b) => (dist(b, m) > dist(a, m) ? b : a)); n = mejorSitio(resto, o.mueble, s, lejos, medidas); }
        if (!n) { mal(`No hay otro hueco para ${nom} en ${s.nombre}.`); break; } Object.assign(m, { x: n.x, y: n.y, rot: n.rot }); bien(`He movido ${nom}${o.a ? ` a ${s.nombre}` : j ? ` junto a ${ficha(j.tipo).nombre.toLowerCase()}` : ''}.`); break;
      }
      case 'cambiar': {
        const ms = hay(o.mueble); if (!ms.length) { mal(`No hay ${nom}${sitio}.`); break; }
        for (const m of ms) { for (const k of ['ancho', 'fondo', 'alto'] as const) if (o[k]) m[k] = o[k]; if (o.giro) m.rot = (m.rot + o.giro) % 360; if (o.color) m.color = o.color; } bien(`He cambiado ${nom}${sitio}.`); break;
      }
      case 'pintar': { if (!o.pared && !o.suelo) break; const es = e ? [e] : p.estancias; for (const x of es) { if (o.pared) x.colorPared = o.pared; if (o.suelo) x.suelo = o.suelo; } bien(`${o.pared ? 'Paredes pintadas' : ''}${o.pared && o.suelo ? ' y ' : ''}${o.suelo ? `suelo de ${NOMBRE_SUELO[o.suelo].toLowerCase()}` : ''} ${e ? `en ${e.nombre}` : 'en toda la casa'}.`); break; }
    }
  }
  return r;
}

export const COLORES: [string, string][] = [
  ['blanco', '#f7f6f2'], ['crema', '#f3eadb'], ['arena', '#e2d5c0'], ['greige', '#d5cec3'], ['gris claro', '#d9dcdc'], ['gris', '#a9afb1'], ['verde salvia', '#b7c4b1'], ['verde', '#7f9a8c'], ['azul niebla', '#c3d0d6'], ['azul', '#5f86a0'], ['azul marino', '#2f4a5e'], ['terracota', '#c07a5a'], ['mostaza', '#cfa347'], ['rosa palo', '#e3c9c0'], ['negro', '#2b2e30'], ['madera', '#d8b88a'], ['marron', '#8a6243'],
];
const NUM: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4 };
const ALIAS: [RegExp, string][] = [[/cama (doble|grande|de matrimonio)/, 'cama-doble'], [/camas?/, 'cama'], [/mesitas?( de noche)?/, 'mesita'], [/mesa (de centro|baja)/, 'mesa-centro'], [/mesa redonda/, 'mesa-redonda'], [/mesas?( de comedor)?/, 'mesa'], [/lamparas? de pie|lamparas?/, 'lampara-pie'], [/estanterias?|librerias?/, 'estanteria'], [/tele|television|tv|mueble de (la )?tele/, 'tv'], [/nevera|frigo(rifico)?/, 'frigorifico'],
  [/plato de ducha|ducha/, 'ducha'], [/banera/, 'banera'], [/inodoro|vater|water|retrete/, 'inodoro'], [/lavabo/, 'lavabo'], [/fregadero/, 'fregadero'], [/plantas?/, 'planta'], [/cuadros?/, 'cuadro'], [/espejos?/, 'espejo'], [/cortinas?/, 'cortina'], [/alfombras?/, 'alfombra'], [/sofas?/, 'sofa'], [/sillon(es)?|butacas?/, 'sillon'], [/sillas?/, 'silla'], [/armarios?/, 'armario'], [/comodas?/, 'comoda'], [/escritorios?/, 'escritorio'], [/taburetes?/, 'taburete'], [/zapateros?/, 'zapatero'], [/lavadora/, 'lavadora'], [/lavavajillas/, 'lavavajillas']];

/** Entiende las peticiones claras sin gastar uso de Claude. Si duda, devuelve null y contesta el copiloto. */
export function leerOrden(frase: string, p: Proyecto): Orden[] | null {
  const t = norma(frase).replace(/[.,;!¡]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!p.estancias.length || /[?¿]/.test(frase) || t.length > 160 || /^(que|como|cuanto|cual|donde|por que|puedo|se puede|explica|dime|cuando|quien)\b/.test(t) || /\b(no quiero|no pongas|sin que)\b/.test(t)) return null;
  const nombradas = p.estancias.filter((x) => new RegExp(`\\b${norma(x.nombre).replace(/[^a-z0-9 ]/g, '.')}\\b`).test(t)), habla = /\b(?:en|de|del|al|a) (?:el |la |mi |los )?((?:bano|aseo|cocina|salon|comedor|dormitorio|habitacion|cuarto|pasillo|recibidor|entrada)(?: (?:\d|principal|pequeno))?)\b/.exec(t)?.[1];
  const e = nombradas[0] ?? buscarEstancia(p, habla); if (habla && !e) return null; const estancia = e?.nombre, est = ESTILOS.find((x) => new RegExp(`\\b${norma(x.nombre)}\\b`).test(t));
  const elec = /electric|enchufe|luces|cables|circuito/.test(t), agua = /fontaner|tuberia|desague|tubos|agua/.test(t), manda = /^(?:por favor |quiero que |quisiera que |ahora |vale )*(?:pon|ponme|poner|coloca|colocar|colocame|instala|instalar|haz|hazme|az|as|prepara|preparame|disena|diseña|disename|anade|anadir|agrega|mete|quiero|quisiera|decora|amuebla|genera|crea|dibuja|traza|monta|proponme|propon)\b/.test(t) || /apart(e|ar)? de lo que hay/.test(t);
  const color = COLORES.filter(([n]) => new RegExp(`\\b${n.replace('claro', 'claro')}\\b`).test(t)).sort((a, b) => b[0].length - a[0].length)[0]?.[1];
  const pieza = ALIAS.map(([r, x]) => ({ x, m: new RegExp(`\\b(?:${r.source})\\b`).exec(t) })).filter((x) => x.m).sort((a, b) => a.m!.index - b.m!.index || b.m![0].length - a.m![0].length)[0];
  if (manda && (elec || agua) && !/quita|borra/.test(t) && !(pieza && /^(?:pon|coloca|anade|quiero) (?:un|una)\b/.test(t))) return [...(est ? [{ accion: 'estilo' as const, estilo: est.id }] : []), ...(/\b(amuebla|muebles)\b/.test(t) ? [{ accion: 'amueblar' as const, estancia }] : []), { accion: 'instalar', que: elec && agua ? 'todo' : elec ? 'electricidad' : 'fontaneria' }];
  const conMuebles = p.muebles.filter((m) => ficha(m.tipo).capa === 'mobiliario').length > 3;
  if (est && (t.split(' ').length <= 4 || manda || /estilo/.test(t))) return [{ accion: 'estilo', estilo: est.id }, ...(!conMuebles || /amuebla|disena|decora/.test(t) ? [{ accion: 'amueblar' as const, estancia }] : [])];
  if (/otra distribucion|cambia la distribucion|distribuye(lo)? de otra|muebles de otra (forma|manera)/.test(t)) return [{ accion: 'amueblar', estancia, variante: 1 + Math.floor(Math.random() * 40) }];
  if (/^(?:h?a[zs]|prepara|genera|crea)(?:me)? (?:el|un|mi) (?:proyecto|diseno)|^disen(?:a|ado|alo|ame|o)?\b.*(?:a tu gusto|casa|piso|apartamento|vivienda|todo)|^(?:amuebla|decora)(?:la|lo|me)?\b|como quedaria$/.test(t)) return [{ accion: 'amueblar', estancia }, ...(/proyecto/.test(t) ? [{ accion: 'instalar' as const, que: 'todo' as const }] : [])];
  if (/^pinta/.test(t) && color && !pieza) return [{ accion: 'pintar', estancia, pared: color }];
  if (!pieza) return null; const mueble = pieza.x, tras = ALIAS.map(([r, x]) => ({ x, m: new RegExp(`(?:junto|al lado|cerca|debajo|enfrente|frente)\\b.*\\b(?:${r.source})\\b`).exec(t) })).find((x) => x.m && x.x !== mueble)?.x;
  if (/^(?:quita|quitame|borra|elimina|saca)\b/.test(t)) return [{ accion: 'quitar', mueble, estancia }];
  if (/^(?:mueve|cambia de sitio|lleva)\b/.test(t)) { const a = /\b(?:al|a la|a el) /.test(t) ? estancia : undefined; return [{ accion: 'mover', mueble, junto: tras, a, estancia: a ? undefined : estancia }]; }
  if (/^(?:pinta|cambia|pon)\b.*\b(?:de color|en|de|color)\b/.test(t) && color && !/^(?:pon|cambia) (?:un|una|dos|tres)\b/.test(t) && p.muebles.some((m) => m.tipo === mueble)) return [{ accion: 'cambiar', mueble, estancia, color }];
  const n = /^(?:pon|ponme|coloca|colocame|anade|agrega|mete|quiero|quisiera)(?: tambien)? (un|una|dos|tres|cuatro|otra|otro|el|la)\b/.exec(t); if (!n) return null;
  if ((n[1] === 'el' || n[1] === 'la') && p.muebles.some((m) => m.tipo === mueble)) return [{ accion: 'mover', mueble, junto: tras, a: estancia }];
  return Array.from({ length: NUM[n[1]] ?? 1 }, () => ({ accion: 'anadir' as const, mueble, estancia, junto: tras, ...(color ? { color } : {}) }));
}
