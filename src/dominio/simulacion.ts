/** Qué se ve en el plano y en 3D en cada paso de la obra. */
import type { Proyecto } from './tipos';

export const PASOS = [
  { id: 'actual', nombre: 'Estado actual', efecto: null },
  { id: 'demolicion', nombre: 'Tras la demolición', efecto: 'demolicion' },
  { id: 'tabiqueria', nombre: 'Tabiques nuevos', efecto: 'tabiqueria' },
  { id: 'instalaciones', nombre: 'Instalaciones', efecto: 'instalaciones' },
  { id: 'acabados', nombre: 'Suelos y paredes', efecto: 'acabados' },
  { id: 'equipamiento', nombre: 'Reforma terminada', efecto: 'equipamiento' },
] as const;
export const ULTIMO_PASO = PASOS.length - 1;

export interface Escena { paredes: Proyecto['paredes']; huecos: Proyecto['huecos']; acabadosNuevos: boolean; instalaciones: boolean; muebles: boolean }

export function escenaEnPaso(p: Proyecto, paso: number): Escena {
  const paredes = p.paredes.filter((w) => w.estado === 'existente' || (w.estado === 'demoler' ? paso < 1 : paso >= 2));
  const ids = new Set(paredes.map((w) => w.id));
  return { paredes, huecos: p.huecos.filter((h) => ids.has(h.paredId)), acabadosNuevos: paso >= 4, instalaciones: paso >= 3, muebles: paso >= 5 };
}
