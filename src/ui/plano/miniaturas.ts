/** Dibujos del catálogo: se hacen en el dispositivo con los mismos modelos 3D. */
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ficha } from '../../dominio/catalogo';
import { modeloDe } from '../../dominio/modelos';
import type { Estilo } from '../../dominio/estilos';
import { construir } from './muebles3d';

const hechas = new Map<string, string>();
/** Cada pieza se nombra «tipo/modelo». */
async function dibujar(tipos: string[], estilo: Estilo, viva: () => boolean, avisar: () => void) {
  const faltan = tipos.filter((t) => !hechas.has(`${estilo.id}/${t}`)); if (!faltan.length) return;
  const N = 168, gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); gl.setSize(N, N, false); gl.toneMapping = THREE.NeutralToneMapping; gl.setClearColor(0, 0);
  const e = new THREE.Scene(), g = new THREE.PMREMGenerator(gl), s = new RoomEnvironment(), env = g.fromScene(s, 0.04), sol = new THREE.DirectionalLight('#fff4e4', 2.2), cam = new THREE.PerspectiveCamera(24, 1, 0.05, 60);
  e.environment = env.texture; e.environmentIntensity = 0.55; e.add(new THREE.HemisphereLight('#fff', '#d9cdbb', 1.1), sol); sol.position.set(-3, 5, -4);
  try {
    for (const k of faltan) {
      const [t, modelo] = k.split('/');
      await new Promise((ok) => setTimeout(ok, 0)); if (!viva()) return;
      const f = { ...ficha(t), ...modeloDe(t, modelo) }, partes = construir({ id: k, tipo: t, modelo, x: 0, y: 0, ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot: 0 }, estilo), grupo = new THREE.Group(); partes.forEach((q) => grupo.add(new THREE.Mesh(q.geometria, q.material))); e.add(grupo);
      const c = new THREE.Box3().setFromObject(grupo), o = c.getCenter(new THREE.Vector3()), r = c.getSize(new THREE.Vector3()).length() / 2, d = (r / Math.sin((12 * Math.PI) / 180)) * 1.02, plano = f.fondo < 0.12;
      cam.position.set(o.x - d * (plano ? 0.25 : 0.5), o.y + d * (t === 'alfombra' ? 0.95 : 0.4), o.z - d * 0.76); cam.lookAt(o); gl.render(e, cam); hechas.set(`${estilo.id}/${k}`, gl.domElement.toDataURL('image/webp', 0.85)); e.remove(grupo); partes.forEach((q) => q.geometria.dispose()); avisar();
    }
  } finally { env.dispose(); g.dispose(); s.dispose(); gl.dispose(); gl.forceContextLoss(); }
}
export function useMiniaturas(tipos: string[], estilo: Estilo) {
  const [, pinta] = useState(0), k = tipos.join();
  useEffect(() => { let viva = true; dibujar(tipos, estilo, () => viva, () => viva && pinta((n) => n + 1)).catch((e) => console.warn('Sin miniaturas', e)); return () => { viva = false; }; }, [k, estilo]);
  return (t: string, modelo = '') => hechas.get(`${estilo.id}/${t}/${modelo}`);
}
