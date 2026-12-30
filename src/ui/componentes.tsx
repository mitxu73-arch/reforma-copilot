/** Piezas comunes de la interfaz. */
import { AlertTriangle, CheckCircle2, ExternalLink, Info, OctagonAlert, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Aviso } from '../dominio/avisos';
import { AVISO } from '../dominio/normativa';
import { leerBlob } from '../datos/bd';

export const ICONO = { error: OctagonAlert, aviso: AlertTriangle, info: Info, bien: CheckCircle2 };

export function Nota({ tipo = 'info', children }: { tipo?: keyof typeof ICONO; children: ReactNode }) {
  const I = ICONO[tipo];
  return <div className={`nota ${tipo}`}><I size={20} aria-hidden /><div className="crece">{children}</div></div>;
}
export const NotaLegal = () => <p className="peq tenue">{AVISO}</p>;

const aTexto = (n: number) => (Number.isFinite(n) ? String(Math.round(n * 1000) / 1000).replace('.', ',') : '');
const aNumero = (s: string) => { const t = s.trim().replace(/\s/g, ''); return t === '' ? NaN : Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); };

/** Número con coma decimal. Solo confirma valores válidos; al salir recupera el último bueno. */
export function Numero({ etiqueta, valor, onCambio, min = 0, max = 1e6, sufijo, oculta, ayuda, disabled }: {
  etiqueta: string; valor: number; onCambio: (n: number) => void; min?: number; max?: number; sufijo?: string; oculta?: boolean; ayuda?: string; disabled?: boolean;
}) {
  const [texto, setTexto] = useState<string | null>(null), id = useId();
  const n = texto === null ? valor : aNumero(texto), mal = texto !== null && !(n >= min && n <= max);
  return (
    <div className="campo">
      <label htmlFor={id} className={oculta ? 'oculto' : ''}>{etiqueta}{sufijo && ` (${sufijo})`}</label>
      <input id={id} type="text" inputMode="decimal" className="num" disabled={disabled} value={texto ?? aTexto(valor)} aria-invalid={mal} aria-describedby={mal || ayuda ? `${id}-a` : undefined}
        onFocus={(e) => e.target.select()} onChange={(e) => { setTexto(e.target.value); const v = aNumero(e.target.value); if (v >= min && v <= max) onCambio(v); }} onBlur={() => setTexto(null)} />
      {mal ? <small id={`${id}-a`} style={{ color: 'var(--error)' }}>Entre {aTexto(min)} y {aTexto(max)}</small> : ayuda && <small id={`${id}-a`}>{ayuda}</small>}
    </div>
  );
}

export function Selector<T extends string>({ etiqueta, valor, opciones, onCambio, oculta }: { etiqueta: string; valor: T; opciones: readonly (readonly [T, string])[]; onCambio: (v: T) => void; oculta?: boolean }) {
  return <label className="campo"><span className={oculta ? 'oculto' : ''}>{etiqueta}</span><select value={valor} onChange={(e) => onCambio(e.target.value as T)}>{opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
}

export function Dialogo({ titulo, onCerrar, children, ancho }: { titulo: string; onCerrar: () => void; children: ReactNode; ancho?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className={ancho ? 'ancho' : ''} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onCerrar(); }} onKeyDown={(e) => e.stopPropagation()}>
      <div className="cuerpo">
        <div className="fila entre"><h2 id={id}>{titulo}</h2><button className="btn plano ico" onClick={onCerrar} aria-label="Cerrar"><X size={20} /></button></div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirmar({ titulo, texto, accion, onSi, onNo }: { titulo: string; texto: string; accion: string; onSi: () => void; onNo: () => void }) {
  return <Dialogo titulo={titulo} onCerrar={onNo}><p>{texto}</p><div className="fila envuelve" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onNo}>Cancelar</button><button className="btn pri" onClick={onSi}>{accion}</button></div></Dialogo>;
}

export function Pestanas<T extends string>({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: T; opciones: readonly (readonly [T, string])[]; onCambio: (v: T) => void }) {
  return (
    <div className="pestanas" role="tablist" aria-label={etiqueta} onKeyDown={(e) => {
      const i = opciones.findIndex(([v]) => v === valor), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      onCambio(opciones[(i + d + opciones.length) % opciones.length][0]);
      (e.currentTarget.children[(i + d + opciones.length) % opciones.length] as HTMLElement).focus();
    }}>
      {opciones.map(([v, t]) => <button key={v} role="tab" aria-selected={v === valor} tabIndex={v === valor ? 0 : -1} onClick={() => onCambio(v)}>{t}</button>)}
    </div>
  );
}

const ORDEN = { error: 0, aviso: 1, info: 2 };
export function ListaAvisos({ avisos, onIr, vacio }: { avisos: Aviso[]; onIr?: (e: NonNullable<Aviso['elemento']>) => void; vacio: string }) {
  if (!avisos.length) return <Nota tipo="bien">{vacio}</Nota>;
  return (
    <ul className="lista">
      {[...avisos].sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel]).map((a) => (
        <li key={a.id}><Nota tipo={a.nivel}>
          <strong>{a.nivel === 'error' ? 'Corrige: ' : a.nivel === 'aviso' ? 'Revisa: ' : ''}{a.texto}</strong>
          {a.consejo && <p className="peq">{a.consejo}</p>}
          <div className="fila envuelve peq" style={{ marginTop: 4 }}>
            {a.fuente && <a href={a.fuente.url} target="_blank" rel="noopener noreferrer">{a.fuente.titulo} <ExternalLink size={12} aria-hidden /></a>}
            {a.elemento && onIr && <button className="btn plano" style={{ minHeight: 32, padding: '2px 8px' }} onClick={() => onIr(a.elemento!)}>Ver en el plano</button>}
          </div>
        </Nota></li>
      ))}
    </ul>
  );
}

/** URL temporal de un archivo guardado en el dispositivo. */
export function useBlob(id: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let viva = true, u: string | null = null;
    setUrl(null);
    if (id) leerBlob(id).then((b) => { if (b && viva) { u = URL.createObjectURL(b); setUrl(u); } }).catch(console.error);
    return () => { viva = false; if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url;
}

export const irA = (vista: string) => { location.hash = `#/${vista}`; };
export const fechaCorta = (f: string) => new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
