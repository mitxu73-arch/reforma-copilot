import { describe, expect, test } from 'vitest';
import { revisarDiseno } from './diseno';
import { estanciaEn } from './geometria';
import { aplicarOrdenes, esquemaOrden, leerOrden } from './ordenes';
import { piso } from './piso.prueba';
import { esquemaProyecto } from './tipos';

const acc = (f: string, p = piso()) => leerOrden(f, p)?.map((o) => (o.accion === 'instalar' ? `instalar:${o.que}` : 'mueble' in o ? `${o.accion}:${o.mueble}${o.estancia ? `@${o.estancia}` : ''}` : o.accion === 'estilo' ? `estilo:${o.estilo}` : `${o.accion}${'estancia' in o && o.estancia ? `@${o.estancia}` : ''}`)) ?? null;

describe('órdenes con palabras', () => {
  test.each([
    ['Coloca instalación eléctrica y de fontanería', ['instalar:todo']], ['Az el proyecto', ['amueblar', 'instalar:todo']], ['Prepara el diseño como quedaría', ['amueblar']], ['Diseñado a tu gusto', ['amueblar']],
    ['Apartar de lo que hay instala electricidad y fontanería diseñado a tu gusto después si hay que cambiar algo te digo', ['instalar:todo']], ['Nórdico', ['estilo:nordico', 'amueblar']], ['Pon enchufes en toda la casa', ['instalar:electricidad']],
    ['Pon una planta en el salón', ['anadir:planta@Salón y cocina']], ['Quiero dos sillas', ['anadir:silla', 'anadir:silla']], ['Pinta el dormitorio 1 de verde salvia', ['pintar@Dormitorio 1']], ['Amuebla el baño', ['amueblar@Baño']], ['Añade un escritorio en el dormitorio 2', ['anadir:escritorio@Dormitorio 2']],
  ])('%s', (f, r) => expect(acc(f)).toEqual(r));
  test.each(['¿Puedo poner un enchufe en el baño?', '¿Cómo coloco la ducha?', 'Ducha', 'A ras del suelo', 'Al lado de la puerta', 'Cuánto cuesta el sofá', 'No quiero cama', 'Tira la pared de la cocina', 'Dime cómo instalar un enchufe', 'Se me ha roto un tubo de agua'])('no actúa con «%s»', (f) => expect(acc(f)).toBeNull());
  test('con muebles: quitar, mover y pintar uno', () => {
    const p = piso(); aplicarOrdenes(p, [{ accion: 'amueblar' }]);
    expect(acc('Quita la lámpara', p)).toEqual(['quitar:lampara-pie']); expect(acc('Mueve el sofá', p)).toEqual(['mover:sofa']); expect(acc('Pinta el sofá de azul', p)).toEqual(['cambiar:sofa']);
  });
});
test('aplica todo, deja un proyecto válido y no toca las paredes', () => {
  const p = piso(), antes = JSON.stringify(p.paredes);
  const r = aplicarOrdenes(p, [{ accion: 'estilo', estilo: 'nordico' }, { accion: 'amueblar' }, { accion: 'instalar', que: 'todo' }, { accion: 'mover', mueble: 'planta', estancia: 'Dormitorio 1' }, { accion: 'anadir', mueble: 'planta', estancia: 'Dormitorio 2', color: '#112233' }, { accion: 'cambiar', mueble: 'sofa', color: '#445566' }, { accion: 'pintar', estancia: 'Baño', suelo: 'cemento' }, { accion: 'quitar', mueble: 'banera' }, { accion: 'anadir', mueble: 'sofa', estancia: 'Garaje' }]);
  expect(r.filter((x) => !x.ok).map((x) => x.texto)).toEqual(['No hay bañera.', 'No encuentro la habitación «Garaje».']);
  expect(JSON.stringify(p.paredes)).toBe(antes); expect(p.muebles.find((m) => m.tipo === 'sofa')!.color).toBe('#445566'); expect(p.electricos.length).toBeGreaterThan(20); expect(esquemaProyecto.safeParse(p).success).toBe(true); expect(revisarDiseno(p)).toEqual([]);
  expect(p.muebles.filter((m) => estanciaEn(m, p.estancias)?.nombre === 'Dormitorio 2' && m.tipo === 'planta').length).toBeGreaterThan(0);
});
test('una orden desconocida no pasa la validación', () => { expect(esquemaOrden.safeParse({ accion: 'demoler', pared: 1 }).success).toBe(false); expect(esquemaOrden.safeParse({ accion: 'anadir', mueble: 'bajante' }).success).toBe(false); });
