import { describe, expect, it } from 'vitest';
import { carasDe, cuadroValido, mirarPunto, perspectiva } from './rayosx';
import { comparar, encargo, estimado, peticion } from './ofertas';
import { generarPartidas, presupuestoCSV, totales } from './presupuesto';
import { ayudaDe, generarPlan, programar, tareasDeHoy } from './planObra';
import { esquemaProyecto, type Oferta, type Proyecto } from './tipos';
import { DATOS_NUEVO, proyectoEjemplo } from './plantillas';

const piso = () => proyectoEjemplo({ ...DATOS_NUEVO, alcance: [...DATOS_NUEVO.alcance] });

const oferta = (id: string, importe: number, x: Partial<Oferta> = {}): Oferta => ({ id, gremio: 'electricidad', empresa: id, importe, conIva: true, fecha: '2026-12-28', notas: '', elegida: false, ...x });
const conPrecio = (): Proyecto => { const p = piso(); return { ...p, partidas: generarPartidas(p) }; };

describe('rayos X', () => {
  it('cada pared mide lo que su lado y no inventa nada fuera de ella', () => {
    const p = piso(); expect(p.estancias.length).toBeGreaterThan(0);
    for (const e of p.estancias) for (const c of carasDe(p, e)) {
      expect(c.L).toBeCloseTo(Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y), 1);
      for (const m of c.marcas) { expect(m.x).toBeGreaterThanOrEqual(-0.01); expect(m.x).toBeLessThanOrEqual(c.L + 0.01); expect(m.y).toBeLessThanOrEqual(c.H + 0.01); }
    }
  });
  it('avisa encima y cerca de un cable, y nunca da permiso', () => {
    const p = piso(), c = p.estancias.flatMap((e) => carasDe(p, e)).find((x) => x.lineas.length)!; expect(c).toBeTruthy();
    const l = c.lineas[0], m = { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 };
    expect(mirarPunto(c, m).nivel).toBe('no');
    const limpia = { ...c, lineas: [l], marcas: [], huecos: [] }, dx = Math.abs(l.b.x - l.a.x) < 0.01;
    expect(mirarPunto(limpia, dx ? { x: m.x + 0.1, y: m.y } : { x: m.x, y: m.y + 0.1 }).nivel).toBe('cerca');
    const lejos = mirarPunto(limpia, dx ? { x: m.x + 0.5, y: m.y } : { x: m.x, y: m.y + 0.5 }); expect(lejos.nivel).toBe('nada'); expect(lejos.texto.toLowerCase()).not.toMatch(/segur|puedes taladrar/);
  });
  it('ningún cable cruza una ventana: la rodea', () => {
    const p = piso(); let rodeos = 0;
    for (const e of p.estancias) for (const c of carasDe(p, e)) for (const l of c.lineas.filter((x) => x.clase === 'cable')) {
      if (l.a.y === l.b.y) { rodeos++; continue; }
      expect(c.huecos.some((h) => l.a.x > h.x0 && l.a.x < h.x1 && h.y1 > l.a.y)).toBe(false);
    }
    expect(rodeos).toBeGreaterThan(0);
  });
  it('la perspectiva lleva las esquinas a su sitio y vuelve', () => {
    const q = [{ x: 100, y: 80 }, { x: 900, y: 40 }, { x: 860, y: 700 }, { x: 60, y: 640 }], h = perspectiva(0, 4, 2.5, q)!;
    [[0, 2.5], [4, 2.5], [4, 0], [0, 0]].forEach(([x, y], i) => { const r = h.ida({ x, y }); expect(r.x).toBeCloseTo(q[i].x, 3); expect(r.y).toBeCloseTo(q[i].y, 3); });
    const r = h.vuelta(h.ida({ x: 1.3, y: 0.9 })); expect(r.x).toBeCloseTo(1.3, 5); expect(r.y).toBeCloseTo(0.9, 5);
    expect(cuadroValido(q)).toBe(true); expect(cuadroValido([q[1], q[0], q[2], q[3]])).toBe(false);
  });
});

describe('presupuestos de empresas', () => {
  it('el mensaje lleva las cantidades del plano y nada personal', () => {
    const p = conPrecio(); p.nombre = 'Casa de Prueba 42'; const t = peticion(p, 'electricidad');
    for (const x of encargo(p, 'electricidad')) expect(t).toContain(x.nombre);
    expect(t).toMatch(/habilitada/); expect(t).not.toContain(p.nombre);
    p.partidas = p.partidas.map((x) => (x.clave === 'ele-enchufes' ? { ...x, hagoYo: true } : x)); expect(peticion(p, 'electricidad')).not.toContain('Bases de enchufe');
  });
  it('compara con IVA y señala el sospechosamente barato, no a los demás', () => {
    const p = conPrecio(); p.ofertas = [oferta('b', 2100), oferta('a', 900, { conIva: false }), oferta('c', 2300)]; const r = comparar(p, 'electricidad');
    expect(r.map((x) => x.oferta.id)).toEqual(['a', 'b', 'c']); expect(r[0].total).toBeCloseTo(900 * (1 + p.ivaPct / 100)); expect(r[0].aviso).toMatch(/barato/); expect(r[1].aviso).toBeNull(); expect(r[2].aviso).toBeNull();
    expect(r[1].dif).toBeCloseTo(2100 / estimado(p, 'electricidad') - 1);
  });
  it('el elegido sustituye a la estimación en el total y se conserva al guardar', () => {
    const p = conPrecio(), antes = totales(p); p.ofertas = [oferta('a', 1210, { elegida: true })]; p.ivaPct = 21;
    const t = totales(p), ele = p.partidas.filter((x) => x.gremio === 'electricidad').reduce((s, x) => s + x.cantidad * (x.material + x.manoObra), 0);
    expect(t.base).toBeCloseTo(antes.base - ele + 1000); expect(t.partidas + t.ajuste).toBeCloseTo(t.base); expect(presupuestoCSV(p)).toContain('Diferencia por presupuestos aceptados');
    expect(esquemaProyecto.parse(JSON.parse(JSON.stringify(p))).ofertas).toHaveLength(1);
  });
});

describe('qué toca hoy', () => {
  it('propone primero lo empezado, nunca algo bloqueado, y acaba en nada', () => {
    const p = piso(), { tareas } = generarPlan(p); let vueltas = 0;
    for (;;) { const { fechas } = programar(tareas, p.inicioObra), { ahora, tambien } = tareasDeHoy(tareas, fechas); if (!ahora) break; expect(fechas.get(ahora.id)!.bloqueada).toBe(false); if (tambien[0]) { tambien[0].estado = 'en-curso'; expect(tareasDeHoy(tareas, fechas).ahora).toBe(tambien[0]); tambien[0].estado = 'pendiente'; } ahora.estado = 'hecha'; if (++vueltas > 50) throw new Error('No acaba'); }
    expect(tareas.every((t) => t.estado === 'hecha')).toBe(true);
  });
  it('las partidas de ayuda existen de verdad', () => {
    const p = conPrecio(), claves = new Set(p.partidas.map((x) => x.clave)), usadas = generarPlan(p).tareas.flatMap((t) => ayudaDe(t)?.partidas ?? []); expect(usadas.length).toBeGreaterThan(8);
    expect(usadas.filter((x) => !claves.has(x) && !['alb-tabique', 'aca-ventanas', 'aca-puertas'].includes(x))).toEqual([]);
  });
});
