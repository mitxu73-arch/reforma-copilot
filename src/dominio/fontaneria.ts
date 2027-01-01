/** Estimaciones y revisión orientativa de fontanería. */
import type { Aviso } from './avisos';
import { ficha, NOMBRE_RED } from './catalogo';
import { dist, distPoligono, distSegmentos, estanciaEn, interseccion, longitud, proyectar, rectangulo, redondear } from './geometria';
import { ALIMENTACION_CUARTO_HUMEDO_MM, APARATOS, FUENTES, RAMAL_COLECTOR, SEPARACION_AGUA_ELECTRICIDAD_M, SEPARACION_FRIA_CALIENTE_M } from './normativa';
import type { Mueble, Proyecto, Punto, Red, Tuberia } from './tipos';

/** Diámetros comerciales: exterior nominal → interior aproximado (mm). Supuesto editable por fabricante. */
export const COMERCIALES = {
  PEX: [[16, 12.4], [20, 16.2], [25, 20.4], [32, 26.2]],
  cobre: [[12, 10], [15, 13], [18, 16], [22, 20], [28, 26]],
  PVC: [[32, 26], [40, 34], [50, 44], [63, 57], [75, 69], [90, 84], [110, 104]],
} as const;

/** Radio de búsqueda para considerar que un tubo llega a un aparato. */
const CONEXION_M = 0.35;

export interface ResultadoCaudal { instalado: number; simultaneo: number; k: number; interiorMinimo: number; comercial: number | null; velocidad: number | null; pasos: string[] }

/**
 * Diámetro por caudal. El coeficiente de simultaneidad 1/√(n−1) es un supuesto
 * de cálculo habitual (no lo fija el DB-HS 4) y por eso es editable.
 */
export function calcularCaudal(tipos: string[], red: 'fria' | 'caliente', material: 'PEX' | 'cobre', velocidad: number, kManual?: number): ResultadoCaudal {
  const caudales = tipos.map((t) => APARATOS[t]?.[red] ?? 0).filter((q) => q > 0);
  const Q = caudales.reduce((a, b) => a + b, 0), n = caudales.length;
  const k = kManual ?? (n > 2 ? Math.max(0.2, 1 / Math.sqrt(n - 1)) : 1);
  const Qs = Math.max(Q * k, caudales.length ? Math.max(...caudales) : 0);
  const d = velocidad > 0 ? Math.sqrt((4 * Qs) / 1000 / (Math.PI * velocidad)) * 1000 : 0;
  // Los mínimos de la tabla se cumplen aunque el cálculo por caudal dé menos.
  const minimo = n > 1 ? ALIMENTACION_CUARTO_HUMEDO_MM : Math.max(0, ...tipos.map((t) => APARATOS[t]?.ramal ?? 0));
  const c = n && velocidad > 0 ? COMERCIALES[material].find(([ext, int]) => int >= d && ext >= minimo) : undefined;
  const f = (v: number, dec = 2) => redondear(v, dec).toLocaleString('es-ES');
  return {
    instalado: Q, simultaneo: Qs, k, interiorMinimo: d, comercial: c?.[0] ?? null,
    velocidad: c ? (4 * Qs) / 1000 / (Math.PI * (c[1] / 1000) ** 2) : null,
    pasos: n ? [
      `Suma de caudales de ${n} aparato(s): ${f(Q)} l/s.`,
      `Con un coeficiente de simultaneidad de ${f(k)}, caudal de cálculo: ${f(Qs)} l/s.`,
      `Diámetro interior necesario a ${f(velocidad)} m/s: ${f(d, 1)} mm.`,
      `Mínimo de la norma para este tramo: ${minimo} mm nominales.`,
      c ? `Tubo comercial que cumple ambas cosas: ${material} de ${c[0]} mm.` : 'Ningún tubo de la tabla cumple: consulta a un fontanero.',
    ] : ['Elige al menos un aparato con toma de esta red.'],
  };
}

export function calcularDesague(tipos: string[], pendiente: number, largo: number) {
  const ud = tipos.reduce((s, t) => s + (APARATOS[t]?.ud ?? 0), 0);
  const minimo = Math.max(0, ...tipos.map((t) => APARATOS[t]?.desague ?? 0));
  const fila = RAMAL_COLECTOR.find(([d, u2, u4]) => d >= minimo && (pendiente >= 4 ? u4 : u2) >= ud);
  return {
    ud, diametro: ud && pendiente >= 2 ? (fila?.[0] ?? null) : null, desnivelCm: redondear(pendiente * largo, 1),
    nota: pendiente < 2 ? 'Con menos del 2 % de pendiente esta tabla no es aplicable y hay riesgo de atascos.' : '',
  };
}

const esAparato = (m: Mueble) => m.tipo in APARATOS;
const esPunto = (m: Mueble) => esAparato(m) || m.tipo === 'bajante' || m.tipo === 'llave' || m.tipo === 'termo';
const sirveA = (m: Mueble, red: Red) => (esAparato(m) ? !!APARATOS[m.tipo][red] : red === 'desague' ? m.tipo === 'bajante' : m.tipo === 'llave' || m.tipo === 'termo');
/** A qué puede llegar el extremo de un tubo de esa red, de más cerca a más lejos. */
export const enExtremo = (q: Punto, red: Red, p: Proyecto): Mueble[] =>
  p.muebles.filter((m) => esPunto(m) && sirveA(m, red)).map((m) => ({ m, d: distPoligono(q, rectangulo(m)), c: dist(q, m) })).filter((x) => x.d <= CONEXION_M).sort((a, b) => a.d - b.d || a.c - b.c).map((x) => x.m);
/** Aparatos a los que llega una tubería. Cada extremo conecta solo con el elemento más cercano. */
export const conectados = (t: Tuberia, p: Proyecto): Mueble[] => {
  const cercano = (q: Punto) => p.muebles.filter(esPunto).map((m) => ({ m, d: distPoligono(q, rectangulo(m)), c: dist(q, m) })).filter((x) => x.d <= CONEXION_M).sort((a, b) => a.d - b.d || a.c - b.c)[0]?.m;
  return [...new Set([cercano(t.puntos[0]), cercano(t.puntos[t.puntos.length - 1])])].filter((m): m is Mueble => !!m && esAparato(m));
};

export const diametroSugerido = (red: Red, m?: Mueble): number =>
  red === 'desague' ? (m?.tipo === 'inodoro' ? 110 : (m && APARATOS[m.tipo]?.desague) || 40) : m && APARATOS[m.tipo]?.ramal === 12 ? 16 : 20;

const segmentos = (t: Tuberia) => t.puntos.slice(1).map((b, i) => [t.puntos[i], b] as const);

export function cruces(p: Proyecto): { a: Tuberia; b: Tuberia; punto: Punto }[] {
  const r: { a: Tuberia; b: Tuberia; punto: Punto }[] = [];
  p.tuberias.forEach((a, i) => p.tuberias.slice(i + 1).forEach((b) => {
    if (a.red === b.red) return;
    for (const [q, w] of segmentos(a)) for (const [c, d] of segmentos(b)) {
      const x = interseccion(q, w, c, d);
      if (x) r.push({ a, b, punto: x });
    }
  }));
  return r;
}

export function revisarFontaneria(p: Proyecto): Aviso[] {
  const r: Aviso[] = [];
  const tubos = p.tuberias, bajantes = p.muebles.filter((m) => m.tipo === 'bajante');

  for (const c of cruces(p)) {
    const radio = (c.a.diametro + c.b.diametro) / 2000;
    const libre = Math.abs(c.a.altura - c.b.altura) - radio;
    if (libre <= 0) r.push({ id: `cruce-${c.a.id}-${c.b.id}-${r.length}`, nivel: 'error', texto: `${NOMBRE_RED[c.a.red]} y ${NOMBRE_RED[c.b.red].toLowerCase()} chocan: se cruzan a la misma altura.`, consejo: 'Cambia la altura de una de las dos o modifica el recorrido.', elemento: { col: 'tuberias', id: c.a.id } });
  }

  tubos.forEach((a, i) => tubos.slice(i + 1).forEach((b) => {
    const par = [a.red, b.red].sort().join();
    if (par !== 'caliente,fria') return;
    let plana = Infinity;
    for (const [q, w] of segmentos(a)) for (const [c, d] of segmentos(b)) if (!interseccion(q, w, c, d)) plana = Math.min(plana, distSegmentos(q, w, c, d));
    const sep = Math.hypot(plana, a.altura - b.altura) - (a.diametro + b.diametro) / 2000;
    if (sep < SEPARACION_FRIA_CALIENTE_M - 1e-6) r.push({ id: `sep-${a.id}-${b.id}`, nivel: 'aviso', texto: 'Hay un tramo de agua fría a menos de 4 cm del agua caliente.', consejo: 'Sepáralos al menos 4 cm; si van uno sobre otro, el agua fría debajo.', fuente: FUENTES.hs4, elemento: { col: 'tuberias', id: a.id } });
  }));

  for (const t of tubos) {
    const L = longitud(t.puntos), ap = conectados(t, p), extremos = [t.puntos[0], t.puntos[t.puntos.length - 1]];
    const el = { col: 'tuberias' as const, id: t.id };
    if (t.red === 'desague') {
      if (t.material !== 'PVC') r.push({ id: `mat-${t.id}`, nivel: 'aviso', texto: `Un desagüe figura en ${t.material}.`, consejo: 'Los desagües domésticos suelen ser de PVC para evacuación; revisa el material.', elemento: el });
      const min = Math.max(0, ...ap.map((m) => APARATOS[m.tipo].desague));
      if (t.diametro < min) r.push({ id: `dd-${t.id}`, nivel: 'error', texto: `Desagüe de ${t.diametro} mm: el mínimo para ${ap.map((m) => ficha(m.tipo).nombre.toLowerCase()).join(' y ')} es ${min} mm.`, consejo: `Usa un diámetro comercial de ${COMERCIALES.PVC.find(([d]) => d >= min)?.[0]} mm o más.`, fuente: FUENTES.hs5, elemento: el });
      const sifonIndividual = ap.some((m) => ['lavabo', 'bide', 'fregadero'].includes(m.tipo));
      const [pMin, pMax] = sifonIndividual ? [2.5, 5] : [2, 10];
      if (t.pendiente < pMin || t.pendiente > pMax)
        r.push({ id: `pte-${t.id}`, nivel: 'aviso', texto: `Desagüe con pendiente del ${t.pendiente.toLocaleString('es-ES')} %, fuera del rango ${pMin.toLocaleString('es-ES')}–${pMax} %.`, consejo: sifonIndividual ? 'Rango para lavabos, bidés y fregaderos con sifón individual.' : 'El máximo del 10 % es el de duchas y bañeras; el mínimo del 2 % es el de las tablas de ramales.', fuente: FUENTES.hs5, elemento: el });
      if (sifonIndividual && L > 4) r.push({ id: `largo-${t.id}`, nivel: 'aviso', texto: `Desagüe de ${redondear(L, 1).toLocaleString('es-ES')} m: con sifón individual el máximo hasta la bajante es 4 m.`, consejo: 'Acerca el aparato a la bajante o consulta otra solución con un fontanero.', fuente: FUENTES.hs5, elemento: el });
      if (ap.some((m) => m.tipo === 'inodoro') && L > 1) r.push({ id: `ino-${t.id}`, nivel: 'aviso', texto: `El inodoro queda a ${redondear(L, 1).toLocaleString('es-ES')} m de la bajante.`, consejo: 'La norma pide conexión directa, o un manguetón de 1 m como máximo si no se puede dar pendiente. Mover un inodoro es de lo más delicado de una reforma: consulta antes.', fuente: FUENTES.hs5, elemento: el });
      const caida = redondear((t.pendiente * L), 1);
      if (caida > 8) r.push({ id: `alt-${t.id}`, nivel: 'info', texto: `Este desagüe necesita bajar ${caida.toLocaleString('es-ES')} cm, más el grosor del tubo.`, consejo: 'Comprueba que cabe bajo el pavimento sin tocar el forjado.', elemento: el });
      if (bajantes.length && !extremos.some((q) => bajantes.some((b) => dist(q, b) < CONEXION_M)) && !tubos.some((o) => o !== t && o.red === 'desague' && extremos.some((q) => segmentos(o).some(([c, d]) => proyectar(q, c, d).d < 0.1))))
        r.push({ id: `baj-${t.id}`, nivel: 'aviso', texto: 'Hay un desagüe que no llega a ninguna bajante ni a otro desagüe.', consejo: 'Prolóngalo hasta la bajante.', elemento: el });
    } else {
      const min = Math.max(0, ...ap.map((m) => APARATOS[m.tipo].ramal));
      if (t.diametro < min) r.push({ id: `da-${t.id}`, nivel: 'error', texto: `Tubo de ${t.diametro} mm: el mínimo para ${ap.map((m) => ficha(m.tipo).nombre.toLowerCase()).join(' y ')} es ${min} mm.`, consejo: 'Aumenta el diámetro del ramal.', fuente: FUENTES.hs4, elemento: el });
      if (t.material === 'PVC') r.push({ id: `mat-${t.id}`, nivel: 'aviso', texto: 'Un tubo de agua a presión figura en PVC de evacuación.', consejo: 'Para agua de consumo usa PEX, multicapa o cobre.', elemento: el });
    }
    if (t.red !== 'desague' || t.altura > 0.1)
      for (const e of p.electricos) {
        if (e.tipo === 'luz') continue;
        const d = Math.min(...segmentos(t).map(([a, b]) => Math.hypot(proyectar(e, a, b).d, e.altura - t.altura)));
        if (d < SEPARACION_AGUA_ELECTRICIDAD_M) r.push({ id: `elec-${t.id}-${e.id}`, nivel: 'aviso', texto: `${NOMBRE_RED[t.red]} a ${Math.round(d * 100)} cm de un mecanismo eléctrico.`, consejo: 'Como referencia, el agua debe ir por debajo y a 30 cm o más de lo eléctrico.', fuente: FUENTES.hs4, elemento: el });
      }
  }

  if (tubos.length) for (const m of p.muebles.filter(esAparato)) {
    const d = APARATOS[m.tipo], faltan: string[] = [];
    // También vale un tubo que pasa por el aparato, como en una línea con varias tomas.
    const tiene = (red: Red) => tubos.some((t) => t.red === red && (conectados(t, p).includes(m) || t.puntos.some((q) => distPoligono(q, rectangulo(m)) <= 0.1)));
    if (d.fria && !tiene('fria')) faltan.push('agua fría');
    if (d.caliente && !tiene('caliente')) faltan.push('agua caliente');
    if (!tiene('desague')) faltan.push('desagüe');
    if (faltan.length) r.push({ id: `con-${m.id}`, nivel: 'info', texto: `${ficha(m.tipo).nombre}: falta conectar ${faltan.join(', ')}.`, consejo: 'Dibuja la tubería terminando junto al aparato.', elemento: { col: 'muebles', id: m.id } });
    const est = estanciaEn(m, p.estancias);
    if (est && !['bano', 'cocina', 'terraza'].includes(est.tipo) && ['ducha', 'banera', 'inodoro', 'bide'].includes(m.tipo))
      r.push({ id: `hum-${m.id}`, nivel: 'aviso', texto: `${ficha(m.tipo).nombre} fuera de una zona húmeda (${est.nombre}).`, consejo: 'Necesitará impermeabilización y ventilación. Consulta con un técnico.', elemento: { col: 'muebles', id: m.id } });
  }
  if (tubos.length && !bajantes.length) r.push({ id: 'sin-bajante', nivel: 'aviso', texto: 'No has situado la bajante.', consejo: 'Es el punto fijo que condiciona baño y cocina. Localízala antes de decidir la distribución.' });
  if (tubos.length && !p.muebles.some((m) => m.tipo === 'llave')) r.push({ id: 'sin-llave', nivel: 'aviso', texto: 'No has situado la llave general de agua.', consejo: 'Localízala y comprueba que cierra antes de tocar nada.' });
  return r;
}

export const COMPROBACIONES_AGUA = [
  { id: 'a-corte', texto: 'La llave general cierra del todo (lo he comprobado abriendo un grifo)', critica: true },
  { id: 'a-comunidad', texto: 'He avisado a la comunidad si hay que tocar la bajante o cortar el agua', critica: true },
  { id: 'a-fibro', texto: 'He comprobado que la bajante o los tubos viejos no son de fibrocemento (posible amianto)', critica: true },
  { id: 'a-presion', texto: 'Haré la prueba de presión antes de cerrar las rozas', critica: true },
  { id: 'a-pendiente', texto: 'He medido con nivel la pendiente de cada desagüe', critica: false },
  { id: 'a-imper', texto: 'La zona de ducha lleva impermeabilización continua bajo el revestimiento', critica: false },
  { id: 'a-fotos', texto: 'He fotografiado y acotado los tubos antes de taparlos', critica: false },
];
