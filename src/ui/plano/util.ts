import { useEffect, useState } from 'react';
import type { Seleccion } from '../../datos/almacen';
import type { Proyecto } from '../../dominio/tipos';

const VARS = ['tinta', 'tenue', 'superficie', 'plano', 'rejilla', 'rejilla-fuerte', 'muro', 'marca', 'error', 'bien', 'primario'] as const;
export type Colores = Record<(typeof VARS)[number], string>;
const leer = (): Colores => { const c = getComputedStyle(document.documentElement); return Object.fromEntries(VARS.map((v) => [v, c.getPropertyValue(`--${v}`).trim()])) as Colores; };

/** Los lienzos no heredan CSS: se leen las variables al cambiar de tema. */
export function useColores() {
  const [c, setC] = useState(leer);
  useEffect(() => { const f = () => setC(leer()); f(); addEventListener('rc-tema', f); return () => removeEventListener('rc-tema', f); }, []);
  return c;
}

export function useImagen(url: string | null) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => { setImg(null); if (!url) return; let viva = true; const i = new Image(); i.onload = () => viva && setImg(i); i.src = url; return () => { viva = false; }; }, [url]);
  return img;
}

export const CAPAS = [['arquitectura', 'Arquitectura'], ['electricidad', 'Electricidad'], ['fontaneria', 'Fontanería'], ['mobiliario', 'Mobiliario'], ['tareas', 'Tareas']] as const;
export type Capas = Record<(typeof CAPAS)[number][0], boolean>;
export const TODAS: Capas = { arquitectura: true, electricidad: true, fontaneria: true, mobiliario: true, tareas: true };

/** Borra un elemento y lo que dependa de él. */
export function borrarElemento(p: Proyecto, s: Seleccion) {
  if (s.col === 'tareas') { const t = p.tareas.find((x) => x.id === s.id); if (t) t.pos = null; return; }
  const lista = p[s.col] as { id: string }[], i = lista.findIndex((x) => x.id === s.id);
  if (i >= 0) lista.splice(i, 1);
  if (s.col === 'paredes') p.huecos = p.huecos.filter((h) => h.paredId !== s.id);
}
