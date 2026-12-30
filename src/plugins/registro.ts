/**
 * Extensiones. Se registran al compilar (no se descarga ni ejecuta código externo):
 * así ampliar la app no abre una puerta de seguridad. Ver docs/PLUGINS.md.
 */
import type { Aviso } from '../dominio/avisos';
import type { Proyecto } from '../dominio/tipos';
import type { Fuente } from '../ia/indice';
import { accesibilidad } from './accesibilidad';

export interface Plugin {
  id: string; nombre: string;
  /** Comprobaciones adicionales sobre el proyecto. */
  revisar?: (p: Proyecto) => Aviso[];
  /** Fuentes adicionales para el asistente. Cada una debe indicar su procedencia. */
  conocimiento?: Fuente[];
}
export const PLUGINS: Plugin[] = [accesibilidad];

export const avisosPlugins = (p: Proyecto) => PLUGINS.flatMap((x) => x.revisar?.(p) ?? []);
export const conocimientoPlugins = () => PLUGINS.flatMap((x) => x.conocimiento ?? []);
