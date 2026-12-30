/** Pedir presupuesto a los gremios con las cantidades del plano y comparar lo que contestan. */
import { NOMBRE_GREMIO } from './catalogo';
import { costePartida, generarPartidas, ofertaSinIva } from './presupuesto';
import type { Gremio, Oferta, Partida, Proyecto } from './tipos';

const n = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 1 });
/** Lo que se encarga: lo que no hace el usuario. Si aún no hay presupuesto, sale del plano. */
export const encargo = (p: Proyecto, g: Gremio): Partida[] => (p.partidas.length ? p.partidas : generarPartidas(p)).filter((x) => x.gremio === g && !x.hagoYo && x.cantidad > 0);
/** Estimación propia del encargo, con IVA y sin el margen de imprevistos: es lo comparable con una oferta. */
export const estimado = (p: Proyecto, g: Gremio) => encargo(p, g).reduce((s, x) => s + costePartida(x), 0) * (1 + p.ivaPct / 100);
export const ofertaConIva = (o: Oferta, p: Proyecto) => ofertaSinIva(o, p) * (1 + p.ivaPct / 100);

const EXTRA: Record<Gremio, string[]> = {
  demolicion: ['¿Incluye bajar los escombros, el contenedor y los permisos de vía pública?', '¿Cómo protegéis el portal, el ascensor y lo que no se toca?'],
  albanileria: ['¿Incluye el material de agarre, el rejuntado y los remates?', '¿Quién compra los azulejos y el suelo?'],
  electricidad: ['¿Sois empresa instaladora habilitada y entregáis el certificado de la instalación?', '¿Incluye abrir y tapar las rozas?'],
  fontaneria: ['¿Incluye la prueba de presión y la de desagües antes de tapar?', '¿Los sanitarios y la grifería los ponéis vosotros o los compro yo?'],
  acabados: ['¿Incluye preparar las paredes y el suelo antes de empezar?', '¿Incluye los rodapiés, los remates y la limpieza?'],
};
/** Mensaje listo para enviar. No lleva nombre, dirección ni nada que identifique al usuario. */
export function peticion(p: Proyecto, g: Gremio): string {
  const ps = encargo(p, g), planta = p.estancias.filter((e) => e.tipo !== 'otro' && e.tipo !== 'pasillo').map((e) => e.nombre.toLowerCase());
  return [`Hola. Voy a reformar mi piso y busco presupuesto de ${NOMBRE_GREMIO[g].toLowerCase()}.`, '', 'Esto es lo que necesito:', ...ps.map((x) => `- ${x.nombre}: ${n(x.cantidad)} ${x.unidad}`), '',
    ...(planta.length ? [`Habitaciones: ${planta.join(', ')}.`] : []), 'Las medidas son aproximadas y salen de mi plano. Podéis venir a comprobarlas.', '',
    '¿Me lo podéis pasar por escrito y separado por partidas, con material y mano de obra aparte? Necesito saber también:', '- Si el precio lleva el IVA.', '- Qué no está incluido.', '- Cuándo podéis empezar y cuántos días tardáis.', '- Cómo se paga.', ...EXTRA[g].map((x) => `- ${x}`), '', 'Gracias.'].join('\n');
}

export interface Comparada { oferta: Oferta; total: number; /** Diferencia con la estimación, en tanto por uno. */ dif: number | null; barata: boolean; aviso: string | null }
/** De menor a mayor precio, con IVA. No dice cuál es mejor: solo qué conviene preguntar. */
export function comparar(p: Proyecto, g: Gremio): Comparada[] {
  const os = (p.ofertas ?? []).filter((o) => o.gremio === g).map((oferta) => ({ oferta, total: ofertaConIva(oferta, p) })).sort((a, b) => a.total - b.total), est = estimado(p, g);
  // Con tres o más, la del medio: así una muy barata no hace parecer caras a las demás.
  const medio = os.length < 2 ? null : os.length === 2 ? os[1].total : os[Math.floor(os.length / 2)].total;
  return os.map(({ oferta, total }, i) => ({ oferta, total, dif: est ? total / est - 1 : null, barata: i === 0 && os.length > 1, aviso: medio === null ? null : total < medio * 0.7 ? 'Es mucho más barato que los demás. Pregunta qué no incluye antes de aceptar.' : total > medio * 1.4 ? 'Es bastante más caro que los demás. Pregunta si incluye algo que los otros no.' : null }));
}
export const ANTES_DE_ACEPTAR = ['Lo tienes por escrito, con las partidas separadas', 'Sabes qué no está incluido y si el precio lleva IVA', 'La empresa tiene seguro de responsabilidad civil', 'Hay fecha de inicio y de final', 'No pagas toda la obra por adelantado: se paga según avanza', 'Te darán factura y garantía'];
