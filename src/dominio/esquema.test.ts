import { describe, expect, it } from 'vitest';
import { cablesDe, enRecta, esquemaDe, mandosDe, medida, recorrido, vecinosDe } from './esquema';
import { proponerElectricidad, proponerFontaneria } from './instalaciones';
import { materialesObra, metrosCircuito } from './materiales';
import { DATOS_NUEVO, proyectoEjemplo, proyectoVacio } from './plantillas';
import { esquemaProyecto, type Electrico, type Mueble, type Proyecto, type Tuberia } from './tipos';

const vacio = () => { const p = proyectoVacio(DATOS_NUEVO); p.vivienda.alturaTecho = 2.5; return p; };
const punto = (id: string, tipo: Electrico['tipo'], x: number, y: number, altura: number, circuito: Electrico['circuito']): Electrico => ({ id, tipo, x, y, altura, circuito });
const mueble = (id: string, tipo: string, x: number, y: number): Mueble => ({ id, tipo, x, y, ancho: 0.3, fondo: 0.3, alto: 0.5, rot: 0 });
const tubo = (id: string, red: Tuberia['red'], puntos: [number, number][], diametro = 16): Tuberia => ({ id, red, puntos: puntos.map(([x, y]) => ({ x, y })), material: red === 'desague' ? 'PVC' : 'PEX', diametro, pendiente: 2, altura: red === 'desague' ? -0.05 : 2.35 });
const cod = (p: Proyecto, s: 'E' | 'F', id: string) => esquemaDe(p, s).piezas.find((q) => q.id === id)!.cod;

describe('electricidad', () => {
  const casa = () => { const p = vacio(); p.electricos = [punto('c', 'cuadro', 0, 0, 1.5, null), punto('i', 'interruptor', 3, 0, 1.1, 'C1'), punto('l', 'luz', 3, 2, 2.5, 'C1'), punto('e', 'enchufe', 5, 0, 0.3, 'C2')]; return p; };
  it('numera el cuadro, la caja y lo que sale de ella', () => {
    const x = esquemaDe(casa(), 'E'); expect(x.piezas.map((q) => `${q.cod} ${q.clase}`)).toEqual(['E1 cuadro', 'E2 caja', 'E3 mecanismo', 'E4 luz', 'E5 mecanismo']); expect(x.piezas[1].supuesta).toBe(true);
  });
  it('cuenta los cables que llegan y salen de la caja', () => {
    const x = esquemaDe(casa(), 'E'), v = vecinosDe(x, x.piezas[1].id); expect(v.filter((o) => o.entra).map((o) => [o.otra.cod, cablesDe(o.t)])).toEqual([['E1', 6]]);
    expect(v.filter((o) => !o.entra).map((o) => [o.otra.cod, cablesDe(o.t)]).sort()).toEqual([['E3', 2], ['E4', 3], ['E5', 3]]);
  });
  it('mide el recorrido a mano: 30 cm al techo, 2 m y 2,2 m de bajada', () => { const x = esquemaDe(casa(), 'E'); expect(x.tramos.find((t) => t.b === 'e')!.largo).toBeCloseTo(4.5); expect(recorrido(x, 'c', 'e')).toBeCloseTo(4.3 + 4.5); });
  it('relaciona la luz con su interruptor', () => { const x = esquemaDe(casa(), 'E'), q = x.piezas.find((z) => z.id === 'l')!; expect(mandosDe(x, q).map((z) => z.id)).toEqual(['i']); });
  it('respeta la caja que pones tú', () => { const p = casa(); p.electricos.push(punto('k', 'caja', 4, 0, 2.2, null)); const x = esquemaDe(p, 'E'); expect(x.piezas.filter((q) => q.clase === 'caja').map((q) => [q.id, q.supuesta])).toEqual([['k', false]]); });
  it('sin cuadro o sin circuito lo dice y no inventa cables', () => { const p = casa(); p.electricos = p.electricos.slice(1); const x = esquemaDe(p, 'E'); expect(x.tramos).toEqual([]); expect(x.faltan[0]).toMatch(/cuadro/); const q = casa(); q.electricos[3].circuito = null; expect(esquemaDe(q, 'E').faltan.join()).toMatch(/1 punto sin circuito/); });
  it('la cocina va sola desde el cuadro', () => { const p = casa(); p.electricos.push(punto('t', 'toma25', 6, 0, 0.5, 'C3')); expect(esquemaDe(p, 'E').tramos.find((t) => t.b === 't')!.a).toBe('c'); });
});

describe('fontanería', () => {
  const casa = () => { const p = vacio(); p.muebles = [mueble('ll', 'llave', 0, 0), mueble('la', 'lavabo', 4, 0), mueble('wc', 'inodoro', 2, 3)]; p.tuberias = [tubo('a', 'fria', [[0, 0], [4, 0]]), tubo('b', 'fria', [[0, 0], [2, 0], [2, 3]])]; return p; };
  it('dos tubos que van juntos se separan en una te', () => {
    const x = esquemaDe(casa(), 'F'), te = x.piezas.filter((q) => q.clase === 'te'); expect(te).toHaveLength(1); expect(te[0].pos).toMatchObject({ x: 2, y: 0 }); expect(vecinosDe(x, te[0].id).map((v) => Number(v.t.largo.toFixed(2))).sort()).toEqual([2, 2, 3]);
    expect(x.piezas.filter((q) => q.clase === 'codo').map((q) => q.angulo)).toEqual([90, 90, 90]);
  });
  it('el tramo común da servicio a los dos y engorda', () => { const x = esquemaDe(casa(), 'F'), te = x.piezas.find((q) => q.clase === 'te')!, t = vecinosDe(x, te.id).find((v) => v.t.agua!.sirve.length === 2)!.t; expect(t.agua).toMatchObject({ diametro: 20, dibujado: 16, interior: 16.2, espesor: 1.9 }); });
  it('baja hasta la toma y avisa de lo que falta', () => { const x = esquemaDe(casa(), 'F'); expect(vecinosDe(x, 'la')[0].t.largo).toBeCloseTo(1.85); expect(x.faltan.join()).toMatch(/Grifo de lavabo.*agua caliente y desagüe/); });
  it('un tubo recto con puntos de más no tiene codos', () => { const p = casa(); p.tuberias = [tubo('a', 'fria', [[0, 0], [1, 0], [2.5, 0], [4, 0]])]; const x = esquemaDe(p, 'F'); expect(x.piezas.filter((q) => q.clase === 'codo')).toHaveLength(2); expect(x.tramos.map((t) => t.largo).sort()).toEqual([1.85, 1.85, 4].map((n) => expect.closeTo(n))); });
});

describe('con una casa entera', () => {
  const casas = [proyectoEjemplo(DATOS_NUEVO), (() => { const p = proyectoEjemplo(DATOS_NUEVO); proponerElectricidad(p); proponerFontaneria(p); return p; })()];
  it.each([0, 1])('cada tramo une dos piezas que existen y los códigos no se repiten (%i)', (i) => {
    for (const s of ['E', 'F'] as const) { const x = esquemaDe(casas[i], s), ids = new Set(x.piezas.map((q) => q.id)); expect(ids.size).toBe(x.piezas.length); expect(new Set(x.piezas.map((q) => q.cod)).size).toBe(x.piezas.length); expect(new Set(x.tramos.map((t) => t.id)).size).toBe(x.tramos.length);
      for (const t of x.tramos) { expect(ids.has(t.a) && ids.has(t.b), t.id).toBe(true); expect(t.largo, t.id).toBeGreaterThan(0); } }
  });
  it('la lista de materiales y el esquema cuentan lo mismo', () => {
    const p = casas[1], x = esquemaDe(p, 'E'), f = esquemaDe(p, 'F'), de = (k: string) => materialesObra(p).find((m) => m.clave === k)?.neto;
    expect(metrosCircuito(p, 'C2')!.tubo).toBeCloseTo(x.tramos.reduce((s, t) => s + (t.conductos!.some((c) => c.circuito === 'C2') ? t.largo : 0), 0)); expect(de('mec-registro')).toBe(x.piezas.filter((q) => q.clase === 'caja').length); expect(de('codos-agua')).toBe(f.piezas.filter((q) => q.clase === 'codo' && q.red !== 'desague').length);
  });
  it('todo punto con circuito recibe cable', () => { const p = casas[1], x = esquemaDe(p, 'E'); for (const e of p.electricos.filter((q) => q.circuito)) expect(x.tramos.some((t) => t.b === e.id), e.id).toBe(true); expect(cod(p, 'E', p.electricos.find((e) => e.tipo === 'cuadro')!.id)).toBe('E1'); });
});
it('guarda el modelo elegido', () => { const p = proyectoEjemplo(DATOS_NUEVO); p.electricos[1].equipo = 'Schuko doble'; expect(esquemaProyecto.parse(JSON.parse(JSON.stringify(p))).electricos[1].equipo).toBe('Schuko doble'); });
it('escribe las medidas', () => { expect(medida(0.854)).toBe('85 cm'); expect(medida(2.346)).toBe('2,35 m'); expect(enRecta({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 })).toBe(5); });
