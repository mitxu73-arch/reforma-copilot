/** Plano pequeño dentro de una habitación: enseña dónde estás, hacia dónde miras y lleva a otra con un toque. */
import { useEffect, useRef } from 'react';
import { limites } from '../../dominio/geometria';
import type { Proyecto } from '../../dominio/tipos';
import type { Compartido } from './Escena3D';

export function Minimapa({ k, p, est, ir }: { k: Compartido; p: Proyecto; est: string; ir: (id: string) => void }) {
  const yo = useRef<SVGGElement>(null), l = limites({ ...p, fondo: null, muebles: [] });
  useEffect(() => { k.alMover = (q, g) => yo.current?.setAttribute('transform', `translate(${q.x} ${q.y}) rotate(${(-g * 180) / Math.PI})`); k.despertar?.(); return () => { k.alMover = undefined; }; }, [k]);
  if (!l) return null; const w = l.x1 - l.x0 + 0.4, h = l.y1 - l.y0 + 0.4, f = Math.min(96 / w, 128 / h);
  // Es un atajo para el dedo: con teclado se cambia de habitación en los botones de arriba.
  return <svg className="minimapa" width={w * f} height={h * f} viewBox={`${l.x0 - 0.2} ${l.y0 - 0.2} ${w} ${h}`} aria-hidden="true">
    {p.estancias.map((e) => <polygon key={e.id} points={e.puntos.map((q) => `${q.x},${q.y}`).join(' ')} className={e.id === est ? 'aqui' : ''} onClick={() => ir(e.id)} />)}
    {p.paredes.map((x) => <line key={x.id} x1={x.a.x} y1={x.a.y} x2={x.b.x} y2={x.b.y} strokeWidth={Math.max(0.12, x.grosor)} />)}
    <g ref={yo}><path d="M0 0 L-0.95 -1.7 L0.95 -1.7 Z" className="mira" /><circle r="0.34" /></g></svg>;
}
