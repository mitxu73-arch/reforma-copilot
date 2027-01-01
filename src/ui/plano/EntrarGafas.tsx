/** Ventana previa al paseo con gafas: qué gafas se tienen y cómo prepararlas. */
import { Copy, Eye, Glasses, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { apuntarVuelta, hayVuelta } from '../../claude/vuelta';
import { Dialogo, Nota } from '../componentes';
import type { Modo } from './Gafas';
import { hayGafasXR, pedirMovimiento } from './movimiento';

const CLAVE = 'rc-lentes', ENLACE = import.meta.env.VITE_ENLACE as string | undefined;
export const lentesGuardadas = () => { try { const n = Number(localStorage.getItem(CLAVE)); return n >= 54 && n <= 72 ? n : 62; } catch { return 62; } };

export function EntrarGafas({ cerrar, entrar }: { cerrar: () => void; entrar: (m: Modo, o: { lentes: number; sinSensor: boolean; sesion?: XRSession }) => void }) {
  const avisar = useAlmacen((s) => s.avisar), [xr, setXr] = useState(false), [lentes, setLentes] = useState(lentesGuardadas), [estado, setEstado] = useState<'' | 'mirando' | 'no'>('');
  useEffect(() => { let vivo = true; const ua = navigator.userAgent, movil = /Mobile/.test(ua) && !/Quest|Pico|VR/.test(ua); if (!movil) void hayGafasXR().then((x) => { if (vivo) setXr(x); }); return () => { vivo = false; }; }, []);
  const [vuelto] = useState(hayVuelta); useEffect(() => { if (vuelto) apuntarVuelta(null); }, [vuelto]);
  const poner = (n: number) => { setLentes(n); try { localStorage.setItem(CLAVE, String(n)); } catch { /* sin almacenamiento, vale para esta vez */ } };
  const conMovil = async () => { setEstado('mirando'); if (await pedirMovimiento()) entrar('visor', { lentes, sinSensor: false }); else setEstado('no'); };
  const conGafas = async () => { try { entrar('xr', { lentes, sinSensor: false, sesion: await navigator.xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] }) }); } catch (x) { console.error(x); avisar('Las gafas no han dado permiso. Acéptalo cuando lo pregunten y prueba otra vez.', 'error'); } };
  const copiar = async () => { try { await navigator.clipboard.writeText(ENLACE!); avisar('Dirección copiada. Pégala en Chrome.'); } catch { avisar('No se ha podido copiar. Mantén pulsada la dirección para copiarla.', 'error'); } };
  return <Dialogo titulo="Pasear con gafas 3D" onCerrar={cerrar}>
    {vuelto && estado === '' && <Nota><p>Ya tienes el permiso. Toca otra vez «Con el móvil dentro de unas gafas».</p></Nota>}
    <p>Entra en tu reforma a tamaño real. Gira la cabeza para mirar y, para moverte, mira un círculo del suelo hasta que se llene.</p>
    <div className="grandes una">
      {xr && <button onClick={() => void conGafas()}><Glasses size={26} aria-hidden /><strong>Con las gafas que llevo puestas</strong><span className="peq tenue">Meta Quest y otras gafas con navegador. También puedes señalar el círculo con el mando.</span></button>}
      <button disabled={estado === 'mirando'} onClick={() => void conMovil()}><Smartphone size={26} aria-hidden /><strong>{estado === 'mirando' ? 'Buscando el sensor…' : 'Con el móvil dentro de unas gafas'}</strong><span className="peq tenue">Las de cartón o plástico en las que se mete el teléfono.</span></button>
      <button onClick={() => entrar('visor', { lentes, sinSensor: true })}><Eye size={26} aria-hidden /><strong>Probar sin gafas</strong><span className="peq tenue">Verás las dos imágenes. Arrastra con el dedo para mirar.</span></button>
    </div>
    {estado === 'no' && <Nota tipo="aviso"><p>Aquí no llega el movimiento del móvil, así que la imagen no giraría contigo.{ENLACE ? ' Pasa en la aplicación de Claude. Copia esta dirección, pégala en la barra de arriba de Chrome, en el mismo móvil, y vuelve a entrar en Diseño:' : ' Prueba a abrir esta página en Chrome, en un móvil con giroscopio.'}</p>{ENLACE && <><p style={{ wordBreak: 'break-all', userSelect: 'all' }}><a href={ENLACE} target="_blank" rel="noreferrer">{ENLACE}</a></p><button className="btn" onClick={() => void copiar()}><Copy size={18} aria-hidden /> Copiar la dirección</button></>}</Nota>}
    <details><summary>Si ves doble o borroso</summary><label className="campo"><span>Separación de las lentes: {lentes} mm</span><input type="range" min={54} max={72} value={lentes} aria-valuetext={`${lentes} milímetros`} onChange={(ev) => poner(+ev.target.value)} /></label><p className="peq tenue">Mide la distancia entre los centros de las dos lentes y ponla aquí.</p></details>
    <p className="peq tenue">Hazlo sentado o en un sitio despejado, y quítatelas si te mareas. No se recomiendan a niños pequeños: mira la edad que indica el fabricante.</p>
  </Dialogo>;
}
