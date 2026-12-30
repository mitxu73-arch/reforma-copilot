/** Hacia dónde apunta el móvil dentro de las gafas. */
import * as THREE from 'three';
import { EN_CLAUDE } from '../../claude/plataforma';

type Permiso = { requestPermission?: () => Promise<'granted' | 'denied'> };
const LADEO = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), Z = new THREE.Vector3(0, 0, 1), e = new THREE.Euler(), g = new THREE.Quaternion(), RAD = Math.PI / 180;

/** Pasa los ángulos del sensor a la posición de una cámara. `pantalla` es el giro de la pantalla en grados. */
export function orientar(q: THREE.Quaternion, alfa: number, beta: number, gamma: number, pantalla: number) {
  return q.setFromEuler(e.set(beta * RAD, alfa * RAD, -gamma * RAD, 'YXZ')).multiply(LADEO).multiply(g.setFromAxisAngle(Z, -pantalla * RAD));
}
const giroPantalla = () => (typeof screen !== 'undefined' ? (screen.orientation?.angle ?? 0) : 0);

export class Sensor {
  readonly q = new THREE.Quaternion(); hay = false; private quitar?: () => void;
  empezar() {
    const f = (ev: DeviceOrientationEvent) => { if (ev.beta === null || ev.gamma === null) return; this.hay = true; orientar(this.q, ev.alpha ?? 0, ev.beta, ev.gamma, giroPantalla()); };
    addEventListener('deviceorientation', f); this.quitar = () => removeEventListener('deviceorientation', f);
  }
  parar() { this.quitar?.(); this.quitar = undefined; }
}

/** Pide permiso si hace falta y espera a que llegue el primer dato. Tiene que llamarse desde un toque. */
export async function pedirMovimiento(): Promise<boolean> {
  try {
    if (EN_CLAUDE) {
      const c = (window as { claude?: { use?: (n: string) => Promise<unknown> } }).claude, tope = new Promise<null>((ok) => setTimeout(() => ok(null), 2500));
      const x = (await Promise.race([c?.use?.('permissions') ?? null, tope])) as { request?: (l: string[]) => Promise<unknown> } | null; await x?.request?.(['motion']);
    }
    const D = (window as unknown as { DeviceOrientationEvent?: Permiso }).DeviceOrientationEvent; if (!D) return false; if (D.requestPermission && (await D.requestPermission()) !== 'granted') return false;
  } catch (x) { console.warn('Sin permiso de movimiento', x); return false; }
  const s = new Sensor(); s.empezar(); for (let i = 0; i < 12 && !s.hay; i++) await new Promise((ok) => setTimeout(ok, 100)); s.parar(); return s.hay;
}
/** Gafas independientes (Meta Quest y otras compatibles con WebXR). */
export const hayGafasXR = async () => { try { return (await navigator.xr?.isSessionSupported('immersive-vr')) ?? false; } catch { return false; } };
