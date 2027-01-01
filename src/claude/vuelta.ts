/** Claude recarga la página al dar permiso de movimiento. Se apunta para volver a la ventana de las gafas y no empezar de cero. */
import { EN_CLAUDE } from './plataforma';

const CLAVE = 'rc-gafas', SITIOS = ['sessionStorage', 'localStorage'] as const;
export const apuntarVuelta = (v: string | null) => { for (const a of SITIOS) try { if (v) window[a].setItem(CLAVE, v); else window[a].removeItem(CLAVE); } catch { /* sin almacenamiento */ } };
export function hayVuelta(): boolean {
  if (!EN_CLAUDE) return false; let t = 0; for (const a of SITIOS) try { t = Math.max(t, Number(window[a].getItem(CLAVE)) || 0); } catch { /* sin almacenamiento */ }
  return Date.now() - t < 180_000;
}
