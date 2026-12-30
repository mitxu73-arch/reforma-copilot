/**
 * Detección de riesgos por reglas. Es determinista a propósito: un aviso de
 * seguridad no puede depender de que un modelo de lenguaje se acuerde de darlo.
 */
import type { Riesgo } from './tipos';

export const sinTildes = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

interface Regla extends Riesgo { patron: RegExp }
const REGLAS: Regla[] = [
  { id: 'gas', nivel: 'alto', titulo: 'Gas', profesional: 'Empresa instaladora de gas habilitada', detalle: 'No manipules la instalación de gas. Si hueles a gas: no toques interruptores, ventila, cierra la llave, sal y llama a la distribuidora o al 112.', patron: /\b(gas|butano|propano|caldera|calentador de gas)\b/ },
  { id: 'estructura', nivel: 'alto', titulo: 'Estructura', profesional: 'Arquitecto o aparejador', detalle: 'No tires ni abras huecos en una pared hasta que un técnico confirme por escrito que no es estructural.', patron: /\b(muros?|pared(es)?|pilar(es)?|vigas?|forjados?|tabiques?)\b.{0,60}\b(carga|estructural|tirar|derribar|demoler|quitar|abrir|romper|eliminar)|\b(tirar|derribar|demoler|quitar|abrir|romper|eliminar|picar)\b.{0,40}\b(muros?|pared(es)?|pilar(es)?|vigas?|forjados?|tabiques?)\b|\bmuros? (de carga|maestros?)\b/ },
  { id: 'electricidad', nivel: 'alto', titulo: 'Electricidad', profesional: 'Empresa instaladora de baja tensión habilitada', detalle: 'Riesgo de electrocución e incendio. Corta el general, comprueba con un detector que no hay tensión y deja las conexiones y el cuadro en manos de un instalador habilitado.', patron: /\b(cuadros?|enchufes?|cables?|cablead\w*|circuitos?|diferencial(es)?|magnetotermicos?|automaticos?|electric\w*|interruptor(es)?|conmutador(es)?|toma de tierra|derivacion individual|punto de luz|contador|voltios?|c[1-5])\b/ },
  { id: 'amianto', nivel: 'alto', titulo: 'Posible amianto', profesional: 'Empresa inscrita en el RERA', detalle: 'En edificios de 2002 o anteriores puede haber amianto en bajantes, conductos y placas. No lo cortes, perfores ni rompas; encarga un análisis.', patron: /\b(amianto|uralita|fibrocemento|asbesto)\b/ },
  { id: 'agua', nivel: 'medio', titulo: 'Agua y desagües', profesional: 'Fontanero', detalle: 'Una fuga puede dañar tu vivienda y la de abajo. Cierra la llave general, haz prueba de presión antes de tapar y no toques la bajante comunitaria sin avisar.', patron: /\b(bajantes?|desagues?|tuberias?|fontaner\w*|inodoros?|llave de paso|pex|soldar|soldadura|impermeabili\w*|sifon(es)?)\b/ },
  { id: 'altura', nivel: 'medio', titulo: 'Trabajo en altura', profesional: 'Profesional con medios adecuados', detalle: 'No trabajes en fachada, cubierta o huecos sin protección colectiva y medios adecuados.', patron: /\b(fachada|tejado|cubierta|andamio|balcon|cornisa)\b/ },
];

export function detectarRiesgos(texto: string): Riesgo[] {
  const t = sinTildes(texto);
  return REGLAS.filter((r) => r.patron.test(t)).map(({ patron: _p, ...r }) => r);
}
