import { describe, expect, it } from 'vitest';
import { ajustar, area, dentro, distSegmentos, medirEstancia, mediciones, trocearPared } from './geometria';
import { calcularCable, caidaPct, longitudMaxima, revisarElectricidad, SUPUESTOS } from './electricidad';
import { calcularCaudal, calcularDesague, revisarFontaneria } from './fontaneria';
import { costePartida, generarCompras, generarPartidas, presupuestoCSV, totales } from './presupuesto';
import { creaCiclo, generarPlan, programar, sumarDias } from './planObra';
import { detectarRiesgos } from './riesgos';
import { escenaEnPaso, ULTIMO_PASO } from './simulacion';
import { DATOS_NUEVO, proyectoEjemplo, proyectoVacio } from './plantillas';
import { esquemaProyecto, type Proyecto, type Tarea } from './tipos';

const ejemplo = () => proyectoEjemplo({ ...DATOS_NUEVO, inicioObra: '2027-01-11' });

describe('geometría', () => {
  const c = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }];
  it('calcula áreas y pertenencia', () => { expect(area(c)).toBe(12); expect(dentro({ x: 1, y: 1 }, c)).toBe(true); expect(dentro({ x: 5, y: 1 }, c)).toBe(false); });
  it('descuenta medio grosor de muro y los huecos', () => {
    const p = proyectoVacio(DATOS_NUEVO);
    c.forEach((a, i) => p.paredes.push({ id: `w${i}`, a, b: c[(i + 1) % 4], grosor: 0.2, altura: 2.5, tipo: 'tabique', estado: 'existente' }));
    p.huecos.push({ id: 'h', paredId: 'w0', tipo: 'puerta', pos: 0.5, ancho: 0.8, alto: 2, antepecho: 0 });
    const e = { id: 'e', nombre: 'E', tipo: 'salon' as const, puntos: c, suelo: 'madera' as const, colorPared: '#ffffff', sueloAntes: 'madera' as const, colorParedAntes: '#ffffff' };
    const m = medirEstancia(e, p);
    expect(m.suelo).toBeCloseTo(12 - 14 * 0.1, 2); expect(m.pared).toBeCloseTo(14 * 2.5 - 1.6, 2);
    // Trazada por la cara interior no se descuenta nada.
    const interior = { ...e, puntos: [{ x: 0.1, y: 0.1 }, { x: 3.9, y: 0.1 }, { x: 3.9, y: 2.9 }, { x: 0.1, y: 2.9 }] };
    expect(medirEstancia(interior, p).suelo).toBeCloseTo(3.8 * 2.8, 2);
  });
  it('trocea una pared con ventana en cuatro piezas', () => {
    const w = { id: 'w', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, grosor: 0.1, altura: 2.5, tipo: 'tabique' as const, estado: 'existente' as const };
    const t = trocearPared(w, [{ id: 'h', paredId: 'w', tipo: 'ventana', pos: 0.5, ancho: 1, alto: 1, antepecho: 1 }]);
    expect(t).toHaveLength(4);
    expect(t.reduce((s, x) => s + (x.f - x.i) * (x.z1 - x.z0), 0)).toBeCloseTo(9);
  });
  it('ajusta a extremos y a la rejilla', () => {
    const w = [{ id: 'w', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, grosor: 0.1, altura: 2.5, tipo: 'tabique' as const, estado: 'existente' as const }];
    expect(ajustar({ x: 3.95, y: 0.06 }, w, { rejilla: 0.05, tolerancia: 0.15 })).toEqual({ x: 4, y: 0 });
    expect(ajustar({ x: 2.02, y: 2.03 }, w, { rejilla: 0.05, tolerancia: 0.15 })).toEqual({ x: 2, y: 2.05 });
  });
  it('mide distancia entre segmentos', () => expect(distSegmentos({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0.03 }, { x: 1, y: 0.03 })).toBeCloseTo(0.03));
});

describe('electricidad', () => {
  it('calcula la caída de tensión a mano: 16 A, 20 m, 2,5 mm²', () => expect(caidaPct(16, 20, 2.5, SUPUESTOS)).toBeCloseTo((2 * 20 * 16) / (48 * 2.5) / 230 * 100, 6));
  it('longitud máxima de C2', () => expect(longitudMaxima(16, 2.5, SUPUESTOS)).toBeCloseTo(25.875, 3));
  it('aumenta la sección cuando el recorrido es largo', () => {
    expect(calcularCable({ ...SUPUESTOS, longitud: 20 })).toMatchObject({ automatico: 16, seccion: 2.5 });
    expect(calcularCable({ ...SUPUESTOS, longitud: 35 })).toMatchObject({ automatico: 16, seccion: 4 });
  });
  it('nunca propone un automático mayor que lo que admite el cable', () => {
    for (let w = 200; w < 14000; w += 150) { const r = calcularCable({ ...SUPUESTOS, potencia: w, seccionMinima: 1.5 }); if (r.seccion) expect(r.automatico!).toBeLessThanOrEqual(r.admisible!); }
  });
  it('rechaza datos imposibles', () => { expect(calcularCable({ ...SUPUESTOS, tension: 0 }).seccion).toBeNull(); expect(calcularCable({ ...SUPUESTOS, potencia: 50000 }).seccion).toBeNull(); });
  it('avisa de sección, protección, exceso de puntos y mecanismos junto a la ducha', () => {
    const p = ejemplo();
    p.circuitos[1] = { codigo: 'C2', seccion: 1.5, automatico: 25, longitud: null };
    const ducha = p.muebles.find((m) => m.tipo === 'ducha')!;
    p.electricos.push({ id: 'malo', tipo: 'enchufe', x: ducha.x + 0.7, y: ducha.y, altura: 0.5, circuito: 'C5' });
    for (let i = 0; i < 7; i++) p.electricos.push({ id: `x${i}`, tipo: 'enchufe', x: 3, y: 3, altura: 0.3, circuito: 'C5' });
    const ids = revisarElectricidad(p).map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['sec-C2', 'prot-C2', 'cal-C2', 'max-C5', 'vol-malo']));
  });
  it('una pared separa el volumen de la ducha del dormitorio contiguo', () => {
    const p = ejemplo(), d = p.muebles.find((m) => m.tipo === 'ducha')!;
    d.x = 6.3; p.electricos = [{ id: 'dorm', tipo: 'enchufe', x: 6.95, y: d.y, altura: 0.3, circuito: 'C2' }];
    expect(revisarElectricidad(p).some((a) => a.id === 'vol-dorm')).toBe(false);
  });
});

describe('fontanería', () => {
  it('no baja de los mínimos de la norma', () => {
    expect(calcularCaudal(['lavabo'], 'fria', 'cobre', 1).comercial).toBeGreaterThanOrEqual(12);
    expect(calcularCaudal(['lavadora'], 'fria', 'cobre', 2).comercial).toBeGreaterThanOrEqual(20);
    expect(calcularCaudal(['lavabo', 'inodoro'], 'fria', 'PEX', 2).comercial).toBeGreaterThanOrEqual(20);
  });
  it('dimensiona desagües por UD y nunca por debajo del inodoro', () => {
    expect(calcularDesague(['lavabo', 'ducha'], 2, 2)).toMatchObject({ ud: 3, diametro: 50, desnivelCm: 4 });
    expect(calcularDesague(['inodoro'], 2, 1).diametro).toBe(110);
    expect(calcularDesague(['lavabo'], 1, 1).diametro).toBeNull();
  });
  it('detecta choques, separación y distancia del inodoro', () => {
    const p = proyectoVacio(DATOS_NUEVO);
    const t = (id: string, red: 'fria' | 'caliente' | 'desague', a: [number, number], b: [number, number], altura = 0.5, diametro = 20) => p.tuberias.push({ id, red, puntos: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }], material: red === 'desague' ? 'PVC' : 'PEX', diametro, altura, pendiente: 2 });
    t('f', 'fria', [0, 1], [3, 1]); t('c', 'caliente', [0, 1.03], [3, 1.03]); t('v', 'caliente', [1, 0], [1, 2]);
    p.muebles.push({ id: 'i', tipo: 'inodoro', x: 5, y: 5, ancho: 0.4, fondo: 0.6, alto: 0.4, rot: 0 }); t('d', 'desague', [5, 5], [7, 5], 0, 40);
    const ids = revisarFontaneria(p).map((a) => a.id);
    expect(ids.some((i) => i.startsWith('cruce-'))).toBe(true);
    expect(ids).toEqual(expect.arrayContaining(['sep-f-c', 'ino-d', 'dd-d']));
  });
});

describe('presupuesto', () => {
  it('suma imprevistos e IVA, y descuenta lo que hace el usuario', () => {
    const p = proyectoVacio(DATOS_NUEVO);
    p.partidas = [{ id: 'a', gremio: 'acabados', nombre: 'A', unidad: 'ud', cantidad: 2, material: 100, manoObra: 50, hagoYo: true, clave: null, origenPrecio: '' }];
    p.imprevistosPct = 10; p.ivaPct = 21;
    const t = totales(p);
    expect(t.base).toBe(200); expect(t.total).toBeCloseTo(200 * 1.1 * 1.21); expect(t.ahorro).toBe(100);
    expect(t.porGremio.reduce((s, g) => s + g.previsto, 0)).toBeCloseTo(t.total);
  });
  it('al recalcular conserva precios editados y partidas manuales', () => {
    const p = ejemplo();
    const x = p.partidas.find((q) => q.clave === 'aca-suelo')!; x.material = 99; x.hagoYo = true; x.cantidad = 1;
    p.partidas.push({ ...x, id: 'manual', clave: null, nombre: 'Mía' });
    const r = generarPartidas(p);
    expect(r.find((q) => q.clave === 'aca-suelo')).toMatchObject({ material: 99, hagoYo: true }); expect(r.find((q) => q.clave === 'aca-suelo')!.cantidad).toBeGreaterThan(20);
    expect(r.some((q) => q.id === 'manual')).toBe(true);
  });
  it('conserva lo ya comprado', () => { const p = ejemplo(); p.compras[0].comprado = true; expect(generarCompras(p).find((c) => c.clave === p.compras[0].clave)!.comprado).toBe(true); });
  it('el CSV usa ; y coma, y neutraliza fórmulas', () => {
    const p = proyectoVacio(DATOS_NUEVO);
    p.partidas = [{ id: 'a', gremio: 'acabados', nombre: '=1+1;"x"', unidad: 'm²', cantidad: 1.5, material: 2, manoObra: 0, hagoYo: false, clave: null, origenPrecio: '' }];
    const s = presupuestoCSV(p);
    expect(s).toContain(`"'=1+1;""x"""`); expect(s).toContain(';1,5;'); expect(costePartida(p.partidas[0])).toBe(3);
  });
});

describe('plan de obra', () => {
  const t = (id: string, dias: number, dependeDe: string[] = []): Tarea => ({ id, faseId: 'f', titulo: id, notas: '', estado: 'pendiente', dias, dependeDe, desde: null, checklist: [], profesional: null, pos: null });
  it('encadena dependencias', () => {
    const { fechas } = programar([t('c', 1, ['a', 'b']), t('a', 2), t('b', 5)], '2027-03-26');
    expect(fechas.get('b')).toMatchObject({ inicio: '2027-03-26', fin: '2027-03-30' }); expect(fechas.get('c')!.inicio).toBe('2027-03-31');
  });
  it('soporta el cambio de hora', () => expect(sumarDias('2027-03-27', 2)).toBe('2027-03-29'));
  it('detecta ciclos sin colgarse', () => {
    expect(programar([t('a', 1, ['b']), t('b', 1, ['a'])], '2027-01-01').ciclo.length).toBeGreaterThan(0);
    expect(creaCiclo([t('a', 1), t('b', 1, ['a'])], 'a', 'b')).toBe(true); expect(creaCiclo([t('a', 1), t('b', 1)], 'a', 'b')).toBe(false);
  });
  it('sin demolición no pide revisar la estructura, y no deja dependencias colgando', () => {
    const { tareas } = generarPlan(proyectoVacio({ ...DATOS_NUEVO, alcance: ['pintura', 'suelos'] }));
    expect(tareas.some((x) => /estructural/.test(x.titulo))).toBe(false);
    const ids = new Set(tareas.map((x) => x.id)); expect(tareas.every((x) => x.dependeDe.every((d) => ids.has(d)))).toBe(true);
  });
  it('un edificio posterior a 2002 no incluye la tarea de amianto', () => {
    expect(generarPlan(proyectoVacio({ ...DATOS_NUEVO, anio: 2010 })).tareas.some((x) => /amianto/i.test(x.titulo))).toBe(false);
    expect(generarPlan(proyectoVacio({ ...DATOS_NUEVO, anio: null })).tareas.some((x) => /amianto/i.test(x.titulo))).toBe(true);
  });
});

describe('riesgos y simulación', () => {
  it.each([['¿Puedo tirar esta pared del salón?', 'estructura'], ['cómo cambio un enchufe', 'electricidad'], ['mover la caldera', 'gas'], ['la bajante es de uralita', 'amianto'], ['cambiar el desagüe', 'agua']])('%s → %s', (q, id) => expect(detectarRiesgos(q).map((r) => r.id)).toContain(id));
  it('no alarma con decoración', () => expect(detectarRiesgos('¿qué color combina con un sofá azul?')).toEqual([]));
  it('antes hay tabique; después, cocina abierta', () => {
    const p: Proyecto = ejemplo(), a = escenaEnPaso(p, 0), z = escenaEnPaso(p, ULTIMO_PASO);
    expect(a.paredes.length - z.paredes.length).toBe(1); expect(a.muebles).toBe(false); expect(z.acabadosNuevos).toBe(true);
    expect(a.huecos.length).toBeGreaterThan(z.huecos.length);
  });
});

describe('piso de ejemplo', () => {
  it('es válido, mide unos 60-67 m² y no trae errores graves', () => {
    const p = ejemplo();
    expect(esquemaProyecto.safeParse(p).success).toBe(true);
    const m2 = mediciones(p).reduce((s, m) => s + m.suelo, 0); expect(m2).toBeGreaterThan(58); expect(m2).toBeLessThan(67);
    expect([...revisarElectricidad(p), ...revisarFontaneria(p)].filter((a) => a.nivel === 'error').map((a) => a.texto)).toEqual([]);
  });
});
