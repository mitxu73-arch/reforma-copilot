/**
 * Tope propio de preguntas al día. La página no puede leer cuánto queda del plan de Claude,
 * así que este contador es la forma de avisar antes de gastar de más. Cuenta solo en este navegador.
 */
import { create } from 'zustand';
import { bd } from '../datos/bd';
import { hoy } from '../dominio/tipos';

export const useTope = create<{ dia: string; n: number }>(() => ({ dia: hoy(), n: 0 }));
export async function leerTope() {
  const t = (await (await bd()).get('ajustes', 'tope')) as { dia: string; n: number } | undefined;
  useTope.setState(t?.dia === hoy() ? t : { dia: hoy(), n: 0 });
}
export async function contarPregunta() {
  await leerTope();
  const t = { dia: hoy(), n: useTope.getState().n + 1 };
  useTope.setState(t); await (await bd()).put('ajustes', t, 'tope');
}
/** Texto del aviso, o null si aún queda margen. */
export function avisoTope(n: number, tope: number): string | null {
  const q = tope - n;
  if (q <= 0) return `Has llegado a tu tope de ${tope} preguntas a Claude por hoy. No gasto más de tu plan hasta mañana. Mientras tanto respondo con frases literales de tus fuentes.`;
  return q <= Math.max(3, Math.ceil(tope * 0.2)) ? `Te ${q === 1 ? 'queda 1 pregunta' : `quedan ${q} preguntas`} de tu tope de ${tope} por hoy.` : null;
}
