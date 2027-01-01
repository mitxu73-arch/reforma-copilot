import { describe, expect, it } from 'vitest';
import { emparejar, envaseEn, leerNumero, leerTabla, leerTarifas } from '../datos/tarifas';
import { COLOR_RED } from './catalogo';
import { mediciones } from './geometria';
import { faltaParaMateriales, materialesObra, metrosCircuito } from './materiales';
import { DATOS_CIRCUITO } from './normativa';
import { DATOS_NUEVO, proyectoEjemplo, proyectoVacio } from './plantillas';
import { comprasCSV, costeCompras, enEnvases, generarCompras, llevarPreciosAPartidas } from './presupuesto';
import { ALCANCES, type Electrico } from './tipos';

const ejemplo = () => proyectoEjemplo(DATOS_NUEVO);
const de = (p: ReturnType<typeof ejemplo>, k: string) => materialesObra(p).find((m) => m.clave === k);
const punto = (id: string, tipo: Electrico['tipo'], x: number, altura: number, circuito: Electrico['circuito']): Electrico => ({ id, tipo, x, y: 0, altura, circuito });

describe('materiales de la obra', () => {
  it('mide cable y tubo a mano: 3 m por el techo y dos bajadas', () => {
    const p = proyectoVacio(DATOS_NUEVO); p.vivienda.alturaTecho = 2.5;
    p.electricos = [punto('c', 'cuadro', 0, 1.5, null), punto('e', 'enchufe', 3, 0.5, 'C2')];
    expect(metrosCircuito(p, 'C2')).toMatchObject({ tubo: 6, cable: { fase: 6, neutro: 6, tierra: 6 } });
    expect(de(p, 'cable-2.5-neutro')!.neto).toBe(6.9); expect(de(p, 'corrugado-20')!.neto).toBe(6.9);
  });
  it('cuenta la bajada al interruptor con fase y retorno, sin neutro', () => {
    // La caja va sobre el interruptor, 30 cm bajo el techo: 4,3 m desde el cuadro, 0,7 al interruptor y 1,3 a la luz.
    const p = proyectoVacio(DATOS_NUEVO); p.vivienda.alturaTecho = 2.5;
    p.electricos = [punto('c', 'cuadro', 0, 1.5, null), punto('l', 'luz', 2, 2.5, 'C1'), punto('i', 'interruptor', 3, 1.5, 'C1')];
    expect(metrosCircuito(p, 'C1')).toMatchObject({ tubo: 6.3, cable: { fase: 7, neutro: 5.6, tierra: 5.6 } });
  });
  it('cuenta lo colocado en el plano', () => {
    const p = ejemplo(), n = (t: string) => p.electricos.filter((e) => e.tipo === t).length;
    expect(de(p, 'mec-enchufe')!.neto).toBe(n('enchufe')); expect(de(p, 'mec-cajas')!.neto).toBe(n('enchufe') + n('toma25') + n('interruptor')); expect(de(p, 'luminarias')!.neto).toBe(n('luz'));
    expect(materialesObra(p).filter((m) => m.clave.startsWith('auto-')).reduce((s, m) => s + m.neto, 0)).toBe(5);
  });
  it('no pide puerta para un hueco en un tabique que se derriba', () => {
    const p = ejemplo(); expect(de(p, 'puertas')!.neto).toBe(p.huecos.filter((h) => h.tipo === 'puerta').length - 1);
  });
  it('el azulejo sale de la pared del baño con un 10 % de margen', () => {
    const p = ejemplo(), m2 = mediciones(p).find((m) => m.tipo === 'bano')!.pared; expect(de(p, 'ali')!.neto).toBeCloseTo(m2 * 1.1, 0);
  });
  it('cubre todos los gremios y respeta el alcance', () => {
    const p = ejemplo(); expect(new Set(materialesObra(p).map((m) => m.gremio)).size).toBe(5);
    p.alcance = ALCANCES.filter((a) => a !== 'electricidad'); expect(materialesObra(p).some((m) => m.gremio === 'electricidad')).toBe(false);
  });
  it('sin claves repetidas ni cantidades imposibles', () => {
    const ms = materialesObra(ejemplo()); expect(new Set(ms.map((m) => m.clave)).size).toBe(ms.length);
    for (const m of ms) { expect(Number.isFinite(m.neto) && m.neto > 0 && m.envase > 0, m.clave).toBe(true); expect(m.detalle, m.clave).not.toBe(''); }
  });
  it('dice qué falta por dibujar', () => {
    expect(faltaParaMateriales(ejemplo())).toEqual([]); expect(faltaParaMateriales(proyectoVacio(DATOS_NUEVO)).join()).toMatch(/cuadro.*tuberías de agua fría/s);
    expect(materialesObra(proyectoVacio(DATOS_NUEVO))).toEqual([]);
  });
});

describe('compras y precios', () => {
  it('redondea a envases enteros sin comprar uno de más', () => {
    const e = (neto: number) => enEnvases({ neto, unidadNeta: 'm', formato: 'rollo', envase: 100 });
    expect(e(200).cantidad).toBe(2); expect(e(200.1).cantidad).toBe(3); expect(e(5)).toEqual({ cantidad: 1, unidad: 'rollo de 100 m' });
  });
  it('conserva tu precio y tu envase, y reabre lo comprado si falta', () => {
    const p = ejemplo(), c = p.compras.find((x) => x.clave === 'm:mec-enchufe')!; Object.assign(c, { precio: 3, precioPropio: true, comprado: true });
    expect(generarCompras(p).find((x) => x.id === c.id)).toMatchObject({ precio: 3, comprado: true });
    p.electricos.push(punto('n', 'enchufe', 1, 0.3, 'C2')); expect(generarCompras(p).find((x) => x.id === c.id)).toMatchObject({ precio: 3, comprado: false });
  });
  it('avisa de lo que no tiene precio en vez de contarlo como cero', () => { const t = costeCompras(ejemplo().compras); expect(t.sin).toBeGreaterThan(0); expect(t.con + t.sin).toBe(ejemplo().compras.length); });
  it('solo cambia una partida si todo su material tiene precio', () => {
    const p = ejemplo(), x = () => llevarPreciosAPartidas(p).partidas.find((q) => q.clave === 'alb-alicatado')!, antes = p.partidas.find((q) => q.clave === 'alb-alicatado')!;
    expect(x().material).toBe(antes.material);
    const cs = p.compras.filter((c) => c.clave!.startsWith('m:ali')); for (const c of cs) c.precio = 12.1;
    expect(x().material * antes.cantidad).toBeCloseTo(cs.reduce((s, c) => s + c.cantidad * 10, 0), 0);
  });
});

describe('importar tarifas', () => {
  it.each([['1.234,56 €', 1234.56], ['1,234.56', 1234.56], ['12.5', 12.5], ['0.125', 0.125], ['1.200', 1200], ['39,95 €', 39.95], ['7', 7]])('lee %s', (a, b) => expect(leerNumero(a)).toBe(b));
  it('entiende comillas, tabuladores y comas', () => {
    expect(leerTabla('a;"b;""c"""\n1;2')).toEqual([['a', 'b;"c"'], ['1', '2']]); expect(leerTabla('x\t1,5')).toEqual([['x', '1,5']]);
    expect(leerTarifas('Rollo cable azul\t39,95 €')).toEqual([{ nombre: 'Rollo cable azul', precio: 39.95, unidad: '' }]);
  });
  it('elige la columna del precio unitario, no la del total', () => expect(leerTarifas('Ref;Descripción;Uds;Precio;Total\n1;Enchufe;10;3,5;35')[0]).toMatchObject({ nombre: 'Enchufe', precio: 3.5 }));
  it('sin precios lo dice', () => expect(() => leerTarifas('hola\nadiós')).toThrow('No encuentro precios'));
  it('empareja por medida y color, y nunca con otra sección', () => {
    const ts = leerTarifas(['Producto;Precio', 'Cable H07V-K 1x1,5mm azul rollo 100m;25', 'Cable H07V-K 1x2,5mm azul rollo 100m;39,95', 'Cable H07V-K 1x2,5mm negro rollo 100m;38', 'Tubo corrugado 20mm 100 m;15,75', 'Sofá cama;300'].join('\n'));
    const r = emparejar([{ id: 'n', nombre: 'Cable H07V-K 2,5 mm² azul (neutro)' }, { id: 'f', nombre: 'Cable H07V-K 2,5 mm² negro o marrón (fase y retornos)' }, { id: 's', nombre: 'Cable H07V-K 6 mm² azul (neutro)' }, { id: 't', nombre: 'Tubo corrugado 20 mm' }, { id: 'x', nombre: 'Inodoro con cisterna' }], ts);
    expect(r.map((x) => x.tarifa)).toEqual([1, 2, null, 3, null]); expect(envaseEn(ts[1], 'm')).toBe(100); expect(envaseEn(ts[4], 'm')).toBeNull();
  });
  it('no pone a un grifo el precio de un lavabo', () => expect(emparejar([{ id: 'g', nombre: 'Grifo de lavabo o bidé' }, { id: 'l', nombre: 'Lavabo' }], leerTarifas('Producto;Precio\nLavabo;90')).map((x) => x.tarifa)).toEqual([null, 0]));
  it('la lista exportada vuelve a entrar con todos sus precios', () => {
    const p = ejemplo(); for (const c of p.compras) c.precio = 5;
    const ts = leerTarifas(comprasCSV(p)); expect(ts).toHaveLength(p.compras.length);
    expect(emparejar(p.compras, ts).every((x, i) => x.tarifa === i && x.seguro)).toBe(true);
  });
});

it('los colores de agua y circuitos no se confunden', () => {
  const lab = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const cs = [...Object.values(COLOR_RED), ...Object.values(DATOS_CIRCUITO).map((d) => d.color)];
  cs.forEach((a, i) => cs.slice(i + 1).forEach((b) => { const [p, q] = [lab(a), lab(b)]; expect(Math.hypot(...p.map((v, k) => v - q[k])), `${a} y ${b}`).toBeGreaterThan(30); }));
});
