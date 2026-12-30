/** Cálculos y revisión orientativa de la instalación eléctrica. Monofásica, cobre. */
import type { Aviso } from './avisos';
import { distPoligono, estanciaEn, hayParedEntre, medirEstancia, rectangulo, redondear } from './geometria';
import { AUTOMATICOS, CAIDA_MAX_PCT, DATOS_CIRCUITO, FUENTES, INTENSIDAD_ADMISIBLE, puntosMinimos, SECCIONES, VOLUMEN2_M, VOLUMEN_ALTURA_M } from './normativa';
import { CIRCUITOS, type Circuito, type CodigoCircuito, type Electrico, type Proyecto } from './tipos';

export interface EntradaCable {
  potencia: number; tension: number; cosfi: number; longitud: number;
  /** Conductividad en m/(Ω·mm²): 48 para cobre a 70 °C. */
  conductividad: number; caidaMax: number; seccionMinima: number;
}
export const SUPUESTOS: EntradaCable = { potencia: 3450, tension: 230, cosfi: 1, longitud: 15, conductividad: 48, caidaMax: CAIDA_MAX_PCT, seccionMinima: 2.5 };

/** Caída de tensión en % en un circuito monofásico (ida y vuelta). */
export const caidaPct = (I: number, L: number, S: number, e: Pick<EntradaCable, 'tension' | 'cosfi' | 'conductividad'>) =>
  ((2 * L * I * e.cosfi) / (e.conductividad * S) / e.tension) * 100;

export interface ResultadoCable {
  intensidad: number; automatico: number | null; seccion: number | null; caida: number | null; admisible: number | null; longitudMax: number | null; pasos: string[];
}

/**
 * Propone protección y sección. Se exige Ib ≤ In ≤ Iz, y la caída se calcula con
 * la intensidad nominal del automático, como pide la ITC-BT-25.
 */
export function calcularCable(e: EntradaCable): ResultadoCable {
  const valido = e.potencia > 0 && e.tension > 0 && e.cosfi > 0 && e.cosfi <= 1 && e.longitud >= 0 && e.conductividad > 0 && e.caidaMax > 0;
  if (!valido) return { intensidad: 0, automatico: null, seccion: null, caida: null, admisible: null, longitudMax: null, pasos: ['Revisa los datos: todos deben ser mayores que cero y el factor de potencia no puede superar 1.'] };
  const Ib = e.potencia / (e.tension * e.cosfi);
  const In = AUTOMATICOS.find((a) => a >= Ib - 1e-9) ?? null;
  const n = (v: number, d = 2) => redondear(v, d).toLocaleString('es-ES');
  const pasos = [`Intensidad que pide la carga: ${n(e.potencia, 0)} W ÷ (${n(e.tension)} V × ${n(e.cosfi)}) = ${n(Ib)} A.`];
  if (!In) return { intensidad: Ib, automatico: null, seccion: null, caida: null, admisible: null, longitudMax: null, pasos: [...pasos, 'Supera el alcance de esta calculadora (63 A). Necesitas un proyecto profesional.'] };
  pasos.push(`Automático inmediatamente superior: ${In} A.`);
  const S = SECCIONES.find((s) => s >= e.seccionMinima && INTENSIDAD_ADMISIBLE[s] >= In && caidaPct(In, e.longitud, s, e) <= e.caidaMax) ?? null;
  if (!S) return { intensidad: Ib, automatico: In, seccion: null, caida: null, admisible: null, longitudMax: null, pasos: [...pasos, 'Ninguna sección hasta 16 mm² cumple con estos datos. Consulta a un instalador.'] };
  const c = caidaPct(In, e.longitud, S, e);
  pasos.push(
    `Sección más pequeña que cumple todo: ${n(S)} mm², que admite ${n(INTENSIDAD_ADMISIBLE[S])} A (debe ser al menos ${In} A).`,
    `Caída de tensión: 2 × ${n(e.longitud)} m × ${In} A × ${n(e.cosfi)} ÷ (${n(e.conductividad)} × ${n(S)} mm²) = ${n((c / 100) * e.tension)} V, es decir ${n(c)} % (límite ${n(e.caidaMax)} %).`,
  );
  return { intensidad: Ib, automatico: In, seccion: S, caida: c, admisible: INTENSIDAD_ADMISIBLE[S], longitudMax: longitudMaxima(In, S, e), pasos };
}

export const longitudMaxima = (I: number, S: number, e: Pick<EntradaCable, 'tension' | 'cosfi' | 'conductividad' | 'caidaMax'>) =>
  ((e.caidaMax / 100) * e.tension * e.conductividad * S) / (2 * I * e.cosfi);

export const circuitosPorDefecto = (): Circuito[] =>
  CIRCUITOS.map((codigo) => ({ codigo, seccion: DATOS_CIRCUITO[codigo].seccion, automatico: DATOS_CIRCUITO[codigo].automatico, longitud: null }));

/** Circuito que corresponde por defecto a un mecanismo según dónde está. */
export function sugerirCircuito(p: Proyecto, e: Pick<Electrico, 'tipo' | 'x' | 'y' | 'altura'>): CodigoCircuito | null {
  if (e.tipo === 'luz' || e.tipo === 'interruptor' || e.tipo === 'conmutador') return 'C1';
  if (e.tipo === 'toma25') return 'C3';
  if (e.tipo !== 'enchufe') return null;
  const est = estanciaEn(e, p.estancias);
  if (est?.tipo === 'bano') return 'C5';
  if (est?.tipo === 'cocina') {
    const cerca = p.muebles.some((m) => ['lavadora', 'lavavajillas', 'termo'].includes(m.tipo) && distPoligono(e, rectangulo(m)) < 0.4);
    if (cerca) return 'C4';
    if (e.altura >= 0.9) return 'C5';
  }
  return 'C2';
}

/** Puntos que computan en el máximo del circuito: los interruptores no cuentan. */
export const puntosDe = (p: Proyecto, c: CodigoCircuito) =>
  p.electricos.filter((e) => e.circuito === c && (e.tipo === 'luz' || e.tipo === 'enchufe' || e.tipo === 'toma25'));

/** Recorrido supuesto: sube del cuadro al techo, va en ángulo recto y baja al punto. */
export function longitudEstimada(p: Proyecto, c: CodigoCircuito): number | null {
  const cuadro = p.electricos.find((e) => e.tipo === 'cuadro');
  const pts = puntosDe(p, c);
  if (!cuadro || !pts.length) return null;
  const h = p.vivienda.alturaTecho;
  return redondear(Math.max(...pts.map((e) => Math.abs(e.x - cuadro.x) + Math.abs(e.y - cuadro.y) + Math.max(0, h - cuadro.altura) + Math.max(0, h - e.altura))), 1);
}

export function resumenCircuito(p: Proyecto, c: Circuito) {
  const d = DATOS_CIRCUITO[c.codigo];
  const estimada = longitudEstimada(p, c.codigo);
  const L = c.longitud ?? estimada;
  const caida = L === null ? null : caidaPct(c.automatico, L, c.seccion, SUPUESTOS);
  return { datos: d, puntos: puntosDe(p, c.codigo).length, estimada, longitud: L, caida, longitudMax: longitudMaxima(c.automatico, c.seccion, SUPUESTOS) };
}

export function revisarElectricidad(p: Proyecto): Aviso[] {
  const r: Aviso[] = [];
  if (!p.electricos.length) return r;
  if (!p.electricos.some((e) => e.tipo === 'cuadro'))
    r.push({ id: 'sin-cuadro', nivel: 'aviso', texto: 'No has situado el cuadro eléctrico.', consejo: 'Colócalo en el plano para poder estimar longitudes de cable.' });

  for (const c of p.circuitos) {
    const s = resumenCircuito(p, c);
    if (s.puntos > s.datos.maxPuntos)
      r.push({ id: `max-${c.codigo}`, nivel: 'error', texto: `${c.codigo} tiene ${s.puntos} puntos y el máximo es ${s.datos.maxPuntos}.`, consejo: 'Hay que repartirlos en un circuito adicional; pide a tu instalador que lo dimensione.', fuente: FUENTES.bt25 });
    if (c.seccion < s.datos.seccion)
      r.push({ id: `sec-${c.codigo}`, nivel: 'error', texto: `${c.codigo}: ${c.seccion} mm² está por debajo del mínimo de ${s.datos.seccion} mm².`, consejo: 'Aumenta la sección del conductor.', fuente: FUENTES.bt25 });
    const Iz = INTENSIDAD_ADMISIBLE[c.seccion];
    if (Iz === undefined || c.automatico > Iz)
      r.push({ id: `prot-${c.codigo}`, nivel: 'error', texto: `${c.codigo}: un automático de ${c.automatico} A no protege un cable de ${c.seccion} mm²${Iz ? ` (admite ${Iz} A)` : ''}.`, consejo: 'El cable se calentaría antes de que salte la protección: riesgo de incendio. Reduce el automático o aumenta la sección.', fuente: FUENTES.bt19 });
    if (c.automatico > s.datos.automatico)
      r.push({ id: `cal-${c.codigo}`, nivel: 'error', texto: `${c.codigo}: el automático previsto por la norma es de ${s.datos.automatico} A y has puesto ${c.automatico} A.`, consejo: 'No subas el calibre para evitar que salte: revisa la causa.', fuente: FUENTES.bt25 });
    if (s.caida !== null && s.caida > CAIDA_MAX_PCT)
      r.push({ id: `caida-${c.codigo}`, nivel: 'aviso', texto: `${c.codigo}: la caída de tensión estimada es del ${redondear(s.caida, 1).toLocaleString('es-ES')} %, por encima del ${CAIDA_MAX_PCT} %.`, consejo: `Con esta sección el recorrido no debería pasar de ${Math.floor(s.longitudMax)} m. Acorta el trazado o aumenta la sección.`, fuente: FUENTES.bt25 });
  }

  for (const e of p.electricos) {
    if ((e.tipo === 'enchufe' || e.tipo === 'toma25' || e.tipo === 'luz') && !e.circuito)
      r.push({ id: `cir-${e.id}`, nivel: 'aviso', texto: 'Hay un punto sin circuito asignado.', consejo: 'Selecciónalo en el plano y elige su circuito.', elemento: { col: 'electricos', id: e.id } });
    if (e.tipo === 'enchufe' && (e.circuito === 'C1' || e.circuito === 'C3'))
      r.push({ id: `mal-${e.id}`, nivel: 'error', texto: `Un enchufe está asignado a ${e.circuito}, que no es para enchufes de uso general.`, consejo: 'Cámbialo a C2, C4 o C5 según su uso.', fuente: FUENTES.bt25, elemento: { col: 'electricos', id: e.id } });
    if (e.tipo !== 'luz' && e.altura < VOLUMEN_ALTURA_M) {
      const zona = p.muebles.find((m) => (m.tipo === 'ducha' || m.tipo === 'banera') && distPoligono(e, rectangulo(m)) < VOLUMEN2_M - 1e-6 && !hayParedEntre(e, m, p.paredes));
      if (zona) r.push({ id: `vol-${e.id}`, nivel: 'error', texto: `Hay un mecanismo a menos de ${VOLUMEN2_M.toLocaleString('es-ES')} m de la ${zona.tipo === 'ducha' ? 'ducha' : 'bañera'}.`, consejo: 'Riesgo de electrocución. Sepáralo y confirma los volúmenes con tu instalador; las duchas sin plato necesitan más distancia.', fuente: FUENTES.bt27, elemento: { col: 'electricos', id: e.id } });
    }
  }

  for (const est of p.estancias) {
    const m = medirEstancia(est, p);
    const xs = est.puntos.map((q) => q.x), ys = est.puntos.map((q) => q.y);
    const min = puntosMinimos(est.tipo, m.suelo, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
    const propios = p.electricos.filter((e) => estanciaEn(e, p.estancias)?.id === est.id);
    const faltan = Object.entries(min).flatMap(([c, n]) => {
      const hay = propios.filter((e) => e.circuito === c && e.tipo !== 'interruptor' && e.tipo !== 'conmutador').length;
      return hay < n ? [`${n - hay} de ${c}`] : [];
    });
    if (faltan.length) r.push({ id: `min-${est.id}`, nivel: 'info', texto: `${est.nombre}: faltan puntos respecto al mínimo (${faltan.join(', ')}).`, consejo: 'Son los mínimos para una instalación nueva. Si solo reformas una parte, pregunta a tu instalador qué se aplica.', fuente: FUENTES.bt25, elemento: { col: 'estancias', id: est.id } });
  }
  return r;
}

/** Orden de los puntos encadenados por cercanía desde el cuadro. */
export function cadena(p: Proyecto, c: CodigoCircuito): Electrico[] {
  const cuadro = p.electricos.find((e) => e.tipo === 'cuadro');
  if (!cuadro) return [];
  const r = [cuadro], resto = [...puntosDe(p, c)];
  while (resto.length) {
    const a = r[r.length - 1];
    resto.sort((x, y) => Math.abs(x.x - a.x) + Math.abs(x.y - a.y) - Math.abs(y.x - a.x) - Math.abs(y.y - a.y));
    r.push(resto.shift()!);
  }
  return r;
}

export const COMPROBACIONES_ELECTRICAS = [
  { id: 'e-instalador', texto: 'He hablado con una empresa instaladora habilitada antes de empezar', critica: true },
  { id: 'e-corte', texto: 'El interruptor general está bajado y bloqueado, y nadie puede subirlo', critica: true },
  { id: 'e-tension', texto: 'He comprobado con un detector bipolar que no hay tensión, probándolo antes y después', critica: true },
  { id: 'e-tierra', texto: 'Todas las bases y luminarias metálicas llevan conductor de tierra', critica: true },
  { id: 'e-diferencial', texto: 'El diferencial de 30 mA salta al pulsar su botón de prueba', critica: true },
  { id: 'e-bano', texto: 'No hay mecanismos dentro de los volúmenes de seguridad del baño', critica: false },
  { id: 'e-rozas', texto: 'Las rozas no atraviesan muros de carga ni zonas con tuberías', critica: false },
  { id: 'e-certificado', texto: 'El instalador medirá la instalación y emitirá el certificado cuando corresponda', critica: true },
];
