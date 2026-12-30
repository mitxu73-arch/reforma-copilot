/**
 * Propuesta de electricidad y fontanería a partir de los muebles colocados.
 * Es un borrador para hablar con los profesionales: el cuadro, la llave, el termo y la bajante se suponen si no están.
 */
import { ficha, ELECTRICOS } from './catalogo';
import { tramos, type Tramo } from './diseno';
import { diametroSugerido } from './fontaneria';
import { area, centroide, dentro, dist, distPoligono, estanciaEn, hayParedEntre, medirEstancia, proyectar, rectangulo, redondear } from './geometria';
import { APARATOS, DATOS_CIRCUITO, puntosMinimos, VOLUMEN2_M } from './normativa';
import { nuevoId, type CodigoCircuito, type Electrico, type Estancia, type Mueble, type Proyecto, type Punto, type Red } from './tipos';

const en = (s: Tramo, t: number, d = 0.04): Punto => ({ x: redondear(s.a.x + s.u.x * t + s.n.x * d, 3), y: redondear(s.a.y + s.u.y * t + s.n.y * d, 3) });
const detras = (m: Mueble, x = 0, d = 0.04): Punto => { const r = (m.rot * Math.PI) / 180, y = m.fondo / 2 - d; return { x: redondear(m.x + x * Math.cos(r) - y * Math.sin(r), 3), y: redondear(m.y + x * Math.sin(r) + y * Math.cos(r), 3) }; };

export function proponerElectricidad(p: Proyecto): string[] {
  p.electricos = [];
  const notas: string[] = [], techo = p.vivienda.alturaTecho - 0.05, mojado = p.muebles.filter((m) => m.tipo === 'ducha' || m.tipo === 'banera');
  const seguro = (q: Punto) => !mojado.some((m) => distPoligono(q, rectangulo(m)) < VOLUMEN2_M + 0.05 && !hayParedEntre(q, m, p.paredes));
  const total = (c: CodigoCircuito) => p.electricos.filter((e) => e.circuito === c && e.tipo !== 'interruptor' && e.tipo !== 'conmutador').length;
  const pon = (tipo: Electrico['tipo'], q: Punto, circuito: CodigoCircuito | null, altura = ELECTRICOS[tipo].altura) => {
    if (tipo !== 'luz' && !seguro(q)) return false;
    if (circuito && tipo !== 'interruptor' && tipo !== 'conmutador' && total(circuito) >= DATOS_CIRCUITO[circuito].maxPuntos) return false;
    if (tipo !== 'luz' && p.electricos.some((e) => dist(e, q) < 0.12 && Math.abs(e.altura - altura) < 0.15)) return false;
    p.electricos.push({ id: nuevoId(), tipo, x: q.x, y: q.y, altura, circuito }); return true;
  };
  /** Punto junto a una puerta, por dentro de la habitación. */
  const juntoPuerta = (s: Tramo, [i, f]: [number, number], sep: number): Punto | null => { const c = [f + sep, i - sep].filter((t) => t > 0.05 && t < s.L - 0.05 && s.macizo(t)); const t = c.find((x) => !p.muebles.some((m) => m.alto > 1.2 && !ficha(m.tipo).libre && distPoligono(en(s, x), rectangulo(m)) < 0.02)) ?? c[0]; return t === undefined ? null : en(s, t); };

  /** Interruptor dentro de la habitación: junto a la puerta o, si ahí no queda pared, en el trozo libre más cercano. */
  const paraInterruptor = (e: Estancia, s: Tramo, v: [number, number]): Punto | null => {
    const q = juntoPuerta(s, v, 0.15); if (q) return q;
    const jambas = [en(s, v[0]), en(s, v[1])]; let mejor: { q: Punto; d: number } | null = null;
    for (const l of tramos(e, p)) for (let t = 0.06; t < l.L - 0.05; t += 0.05) {
      if (!l.macizo(t) || l.puertas.some(([a, b]) => t > a - 0.1 && t < b + 0.1)) continue;
      const x = en(l, t), d = Math.min(...jambas.map((j) => dist(j, x)));
      if (d < 0.12 || d > 1.2 || !seguro(x) || p.muebles.some((m) => m.alto > 1.05 && !ficha(m.tipo).libre && distPoligono(x, rectangulo(m)) < 0.05)) continue;
      if (!mejor || d < mejor.d) mejor = { q: x, d };
    }
    return (mejor as { q: Punto } | null)?.q ?? null;
  };

  // Entrada de la vivienda: una puerta con habitación solo a un lado.
  const puertas = p.estancias.flatMap((e) => tramos(e, p).flatMap((s) => s.puertas.map((v) => ({ e, s, v, c: en(s, (v[0] + v[1]) / 2, 0) })))).filter((d) => !p.huecos.some((h) => { const w = p.paredes.find((x) => x.id === h.paredId); return h.tipo === 'ventana' && w && dist(d.c, { x: w.a.x + (w.b.x - w.a.x) * h.pos, y: w.a.y + (w.b.y - w.a.y) * h.pos }) < 0.3; }));
  const deEntrada = puertas.find((d) => d.e.tipo !== 'bano' && !puertas.some((o) => o.e !== d.e && dist(o.c, d.c) < 0.45));
  const cuadro = deEntrada && juntoPuerta(deEntrada.s, deEntrada.v, 0.35);
  if (cuadro) { pon('cuadro', cuadro, null); notas.push('He supuesto el cuadro eléctrico junto a la puerta de entrada. Si ya tienes uno, muévelo a su sitio.'); } else if (p.estancias.length) { pon('cuadro', centroide(p.estancias[0].puntos), null); notas.push('No sé dónde está la entrada: mueve el cuadro eléctrico a su sitio.'); }

  // Lo imprescindible primero, por si algún circuito se llena.
  for (const m of p.muebles) {
    if (m.tipo === 'lavadora' || m.tipo === 'lavavajillas') pon('enchufe', detras(m), 'C4', 0.5);
    else if (m.tipo === 'termo') pon('enchufe', detras(m, m.ancho / 2 + 0.08), 'C4', 1.8);
    else if (m.tipo === 'cocina') { pon('toma25', detras(m), 'C3'); pon('enchufe', detras(m), 'C2', 1.95); }
    else if (m.tipo === 'frigorifico') pon('enchufe', detras(m), 'C2', 0.6);
    else if (m.tipo === 'lavabo') { const lado = [m.ancho / 2 - 0.08, -m.ancho / 2 + 0.08].map((x) => detras(m, x)).sort((a, b) => Math.min(...mojado.map((d) => dist(b, d)), 9) - Math.min(...mojado.map((d) => dist(a, d)), 9)); if (!lado.some((q) => pon('enchufe', q, 'C5', 1.15))) notas.push('No he puesto enchufe en el baño: junto al lavabo queda demasiado cerca de la ducha.'); }
  }
  let encimera = 0;
  for (const m of p.muebles) if (encimera < 3 && (m.tipo === 'mueble-bajo' || m.tipo === 'lavavajillas')) for (const x of m.tipo === 'mueble-bajo' && m.ancho > 0.8 ? [-m.ancho / 4, m.ancho / 4] : [0]) if (encimera < 3 && pon('enchufe', detras(m, x), 'C5', 1.15)) encimera++;
  for (const m of p.muebles) {
    if (m.tipo === 'cama-doble') for (const l of [-1, 1]) { const q = detras(m, l * (m.ancho / 2 + 0.2)); if (estanciaEn(q, p.estancias)) { pon('enchufe', q, 'C2', 0.65); pon('conmutador', detras(m, l * (m.ancho / 2 + 0.08)), 'C1', 0.85); } }
    else if (m.tipo === 'cama') { const q = [1, -1].map((l) => detras(m, l * (m.ancho / 2 + 0.15))).find((x) => estanciaEn(x, p.estancias)); if (q) pon('enchufe', q, 'C2', 0.65); }
    else if (m.tipo === 'tv') { pon('enchufe', detras(m, -0.2), 'C2'); pon('enchufe', detras(m, 0.2), 'C2'); }
    else if (m.tipo === 'escritorio') pon('enchufe', detras(m, 0.3), 'C2', 0.9);
    else if (m.tipo === 'sofa') pon('enchufe', detras(m, m.ancho / 2 + 0.12), 'C2');
  }

  for (const e of p.estancias) {
    const m2 = medirEstancia(e, p).suelo, ls = tramos(e, p), xs = e.puntos.map((q) => q.x), ys = e.puntos.map((q) => q.y);
    const abierta = e.tipo === 'salon' && p.muebles.some((m) => m.tipo === 'fregadero' && dentro(m, e.puntos)), min = puntosMinimos(e.tipo, m2, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
    const nl = Math.max(min.C1 ?? (e.tipo === 'otro' ? 0 : 1), abierta ? 3 : 0);
    for (const q of repartir(e, nl)) pon('luz', q, 'C1', techo);
    // Interruptor al lado de cada puerta. El del baño va por fuera.
    for (const s of ls) for (const v of s.puertas) {
      const c = en(s, (v[0] + v[1]) / 2, 0), otra = puertas.find((d) => d.e !== e && dist(d.c, c) < 0.45)?.e;
      if (e.tipo === 'bano' || !puertas.some((d) => d.e === e && dist(d.c, c) < 0.05)) continue;
      if (otra?.tipo === 'bano') { const q = paraInterruptor(e, s, v); if (q) pon('interruptor', q, 'C1'); }
      if (otra?.tipo !== 'bano' && (e.tipo === 'dormitorio' || !otra || otra.tipo !== 'dormitorio')) { const q = paraInterruptor(e, s, v); if (q) pon(e.tipo === 'dormitorio' ? 'conmutador' : 'interruptor', q, 'C1'); }
    }
    // Enchufes que falten hasta el mínimo, lejos de los que ya hay.
    const falta = () => (min.C2 ?? 0) - p.electricos.filter((x) => x.circuito === 'C2' && dentro(x, e.puntos)).length;
    for (let k = 0; k < 8 && falta() > 0; k++) {
      let mejor: { q: Punto; v: number } | null = null;
      for (const s of ls) for (let t = 0.2; t < s.L - 0.2; t += 0.1) {
        const q = en(s, t);
        if (!s.macizo(t) || s.puertas.some(([x, y]) => t > x - 0.2 && t < y + 0.2) || !seguro(q) || !dentro(q, e.puntos)) continue;
        if (p.muebles.some((m) => ['armario', 'frigorifico', 'fregadero', 'cocina', 'mueble-bajo', 'lavadora', 'lavavajillas'].includes(m.tipo) && distPoligono(q, rectangulo(m)) < 0.05)) continue;
        const v = Math.min(...p.electricos.filter((x) => x.tipo === 'enchufe').map((x) => dist(x, q)), 9); if (!mejor || v > mejor.v) mejor = { q, v };
      }
      const g = mejor as { q: Punto } | null; if (!g || !pon('enchufe', g.q, 'C2')) break;
    }
  }
  for (const d of puertas) if (d.e.tipo === 'dormitorio' && !p.electricos.some((x) => (x.tipo === 'conmutador' || x.tipo === 'interruptor') && dentro(x, d.e.puntos) && dist(x, d.c) < 1.7)) notas.push(`En ${d.e.nombre} no he encontrado pared libre para el interruptor de la puerta. Colócalo tú.`);
  return notas;
}

/** Reparte n puntos por el centro de la habitación. */
function repartir(e: Estancia, n: number): Punto[] {
  if (n <= 0) return [];
  const xs = e.puntos.map((q) => q.x), ys = e.puntos.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), vertical = y1 - y0 > x1 - x0;
  const r: Punto[] = [];
  for (let i = 0; i < n; i++) {
    // Se busca el centro del trozo i, medido por superficie.
    let sx = 0, sy = 0, c = 0; const total: Punto[] = [];
    for (let x = x0; x <= x1; x += 0.1) for (let y = y0; y <= y1; y += 0.1) if (dentro({ x, y }, e.puntos)) total.push({ x, y });
    total.sort((a, b) => (vertical ? a.y - b.y : a.x - b.x));
    for (const q of total.slice(Math.floor((total.length * i) / n), Math.floor((total.length * (i + 1)) / n))) { sx += q.x; sy += q.y; c++; }
    if (c) r.push({ x: redondear(sx / c), y: redondear(sy / c) });
  }
  return r.map((q) => (dentro(q, e.puntos) ? q : centroide(e.puntos)));
}

export function proponerFontaneria(p: Proyecto): string[] {
  const notas: string[] = [], bano = [...p.estancias].filter((e) => e.tipo === 'bano').sort((a, b) => area(b.puntos) - area(a.puntos))[0], techo = p.vivienda.alturaTecho;
  const aparatos = () => p.muebles.filter((m) => m.tipo in APARATOS);
  if (!aparatos().length) return ['Coloca antes el baño y la cocina: pulsa «Amueblar».'];
  const nuevo = (tipo: string, q: Punto, rot = 0): Mueble => { const f = ficha(tipo), m = { id: nuevoId(), tipo, x: redondear(q.x, 3), y: redondear(q.y, 3), ancho: f.ancho, fondo: f.fondo, alto: tipo === 'bajante' ? techo : f.alto, rot }; p.muebles.push(m); return m; };
  if (!p.muebles.some((m) => m.tipo === 'bajante')) {
    const wc = p.muebles.find((m) => m.tipo === 'inodoro'), sala = (wc && estanciaEn(wc, p.estancias)) ?? bano;
    const c = sala ? tramos(sala, p).flatMap((s) => [0.09, s.L - 0.09].filter((t) => s.macizo(t)).map((t) => ({ q: en(s, t, 0.085), s }))).filter((x) => !p.muebles.some((m) => distPoligono(x.q, rectangulo(m)) < 0.08)).sort((a, b) => (wc ? dist(a.q, wc) - dist(b.q, wc) : 0))[0] : undefined;
    if (c) { nuevo('bajante', c.q, c.s.rot); notas.push('He supuesto la bajante en una esquina del baño. Localiza la de verdad: condiciona los desagües.'); }
  }
  const bajante = p.muebles.find((m) => m.tipo === 'bajante');
  let llave = p.muebles.find((m) => m.tipo === 'llave');
  if (!llave) {
    const cerca = p.muebles.find((m) => m.tipo === 'fregadero') ?? aparatos()[0], q = detras(cerca, -cerca.ancho / 2 + 0.1, 0.08);
    llave = nuevo('llave', q, cerca.rot); notas.push('He supuesto la llave de paso bajo el fregadero. Comprueba dónde entra el agua en tu casa.');
  }
  const termo = p.muebles.find((m) => m.tipo === 'termo'); if (!termo) notas.push('No hay termo ni caldera en el plano: el agua caliente sale de la llave de paso. Añádelo y repite.');
  p.tuberias = [];
  /** En ángulo recto y sin salir de la vivienda, si se puede. */
  const ruta = (a: Punto, b: Punto): Punto[] => {
    const op = [[a, { x: b.x, y: a.y }, b], [a, { x: a.x, y: b.y }, b]].map((r) => ({ r, fuera: Array.from({ length: 40 }, (_, i) => { const t = i / 20, [q, w] = t < 1 ? [r[0], r[1]] : [r[1], r[2]], k = t % 1; return { x: q.x + (w.x - q.x) * k, y: q.y + (w.y - q.y) * k }; }).filter((q) => !p.estancias.some((e) => dentro(q, e.puntos)) && !p.paredes.some((w) => proyectar(q, w.a, w.b).d < w.grosor / 2 + 0.02)).length })).sort((x, y) => x.fuera - y.fuera)[0].r;
    return op.filter((q, i) => i === 0 || dist(q, op[i - 1]) > 0.02).map((q) => ({ x: redondear(q.x, 3), y: redondear(q.y, 3) }));
  };
  const tubo = (red: Red, puntos: Punto[], altura: number, m?: Mueble, diametro?: number) => { if (puntos.length > 1) p.tuberias.push({ id: nuevoId(), red, puntos, material: red === 'desague' ? 'PVC' : 'PEX', diametro: diametro ?? diametroSugerido(red, m), altura, pendiente: m?.tipo === 'inodoro' ? 2 : 3 }); };
  const hF = redondear(techo - 0.15), hC = redondear(techo - 0.25);
  if (termo) { tubo('fria', ruta(llave, termo), hF, undefined, 20); }
  for (const m of aparatos()) {
    const d = APARATOS[m.tipo], q = detras(m, 0.06, 0.1), c = detras(m, -0.06, 0.1), s = detras(m, 0, Math.min(0.2, m.fondo / 3));
    if (d.fria) tubo('fria', ruta(llave, q), hF, m);
    if (d.caliente) tubo('caliente', ruta(termo ?? llave, c), hC, m);
    if (bajante) tubo('desague', m.tipo === 'inodoro' || dist(s, bajante) < 1 ? [s, { x: bajante.x, y: bajante.y }] : ruta(s, bajante), m.tipo === 'inodoro' ? -0.12 : -0.05, m);
  }
  const lejos = bajante ? aparatos().filter((m) => ['fregadero', 'lavadora', 'lavavajillas'].includes(m.tipo) && dist(m, bajante) > 3) : [];
  if (lejos.length) notas.push('La cocina queda lejos de la bajante. Pregunta al fontanero si hay otra bajante en la cocina.');
  return notas;
}
