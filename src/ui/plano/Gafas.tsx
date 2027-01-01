/** Paseo a tamaño real: en la pantalla del móvil sin gafas, el móvil dentro de un visor (dos imágenes) o gafas independientes con WebXR. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { dist, estanciaEn } from '../../dominio/geometria';
import { hayPaso, paradas, type Parada } from '../../dominio/paseo';
import type { Escena } from '../../dominio/simulacion';
import type { Proyecto, Punto } from '../../dominio/tipos';
import type { Mirada } from '../../dominio/vistas';
import { prepararLuz, type Compartido } from './Escena3D';
import { Sensor } from './movimiento';

export type Modo = 'pantalla' | 'visor' | 'xr';
/** Altura de los ojos de una persona de pie y distancia entre pupilas, en metros. */
const OJOS = 1.6, PUPILAS = 0.063;
/** Visor de cartón habitual: distancia de la lente a la pantalla (mm) y su deformación. */
const LENTE = 39, K1 = 0.34, K2 = 0.55, MM_POR_PX = 0.172, CAMPO = 1.35;
const FIJAR = 1.2, ALCANCE = 5.5;

/** Dibuja la imagen de un ojo deformada al revés que la lente, para que a través de ella se vea recta. */
class Lente {
  readonly rt: THREE.WebGLRenderTarget; private mat: THREE.ShaderMaterial; private escena = new THREE.Scene(); private camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private malla: THREE.Mesh;
  constructor(lado: number, gl: THREE.WebGLRenderer) {
    // Sin texturas de más precisión, algunos móviles dejarían la imagen en negro.
    const fina = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
    this.rt = new THREE.WebGLRenderTarget(lado, lado, { type: fina ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4 });
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { tabla: { value: this.rt.texture }, centro: { value: new THREE.Vector2() }, escala: { value: 1 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tabla; uniform vec2 centro; uniform float escala;
        void main() {
          vec2 p = (gl_FragCoord.xy - centro) * escala; float r = dot(p, p); vec2 u = p * (1.0 + r * (${K1.toFixed(3)} + r * ${K2.toFixed(3)})) / ${CAMPO.toFixed(3)};
          float borde = 1.0 - smoothstep(0.9, 1.0, length(u)); gl_FragColor = vec4(texture2D(tabla, u * 0.5 + 0.5).rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb *= borde;
        }`,
    });
    this.malla = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.malla.frustumCulled = false; this.escena.add(this.malla);
  }
  pintar(gl: THREE.WebGLRenderer, x: number, y: number, pxPorCss: number) { this.mat.uniforms.centro.value.set(x, y); this.mat.uniforms.escala.value = MM_POR_PX / pxPorCss / LENTE; gl.render(this.escena, this.camara); }
  tamano(n: number) { this.rt.setSize(n, n); }
  soltar() { this.rt.dispose(); this.mat.dispose(); this.malla.geometry.dispose(); }
}

/** Marcas del suelo y la que se está mirando. */
function hacerMarcas() {
  const grupo = new THREE.Group(), m = (o: number) => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: o, depthWrite: false }), aro = m(0.75), fondo = m(0.18), lleno = new THREE.MeshBasicMaterial({ color: '#f2b705', transparent: true, opacity: 0.95, depthWrite: false });
  const gAro = new THREE.RingGeometry(0.15, 0.175, 40).rotateX(-Math.PI / 2), gDisco = new THREE.CircleGeometry(0.15, 40).rotateX(-Math.PI / 2), carga = new THREE.Mesh(gDisco, lleno); carga.renderOrder = 6; carga.visible = false; grupo.add(carga);
  return { grupo, carga, aro, fondo, lleno, poner(l: Parada[]) { grupo.children.filter((x) => x !== carga).forEach((x) => grupo.remove(x)); for (const q of l) for (const [g, t] of [[gAro, aro], [gDisco, fondo]] as const) { const x = new THREE.Mesh(g, t); x.position.set(q.x, 0.03, q.y); x.renderOrder = 5; x.userData.parada = q; grupo.add(x); } }, soltar() { [gAro, gDisco, aro, fondo, lleno].forEach((x) => x.dispose()); } };
}

interface Props { k: Compartido; p: Proyecto; e: Escena; modo: Modo; mirada: Mirada; sala: string; /** Entra en otra habitación. */ ir: (id: string) => void; /** Separación de las lentes, en milímetros. */ lentes: number; /** Mientras se mete el móvil en las gafas no se mueve nada. */ listo: boolean }
export function Gafas({ k, p, e, modo, mirada, sala, ir, lentes, listo }: Props) {
  const { gl, scene, invalidate } = useThree(), v = useRef({ sala, listo, ir, lentes }); v.current = { sala, listo, ir, lentes };
  const sitios = useMemo(() => paradas(p, e), [p, e]);
  const t = useMemo(() => {
    const base = new THREE.Group(), ojo = new THREE.PerspectiveCamera(90, 1, 0.05, 200), dcho = new THREE.PerspectiveCamera(90, 1, 0.05, 200), vela = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, opacity: 1 })), punto = new THREE.Mesh(new THREE.RingGeometry(0.006, 0.011, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false }));
    vela.renderOrder = 1000; vela.frustumCulled = false; punto.renderOrder = 900; ojo.add(vela, punto); base.add(ojo); return { base, ojo, dcho, vela, punto, marcas: hacerMarcas() };
  }, []);
  /** Qué está pasando: `sale` y `entra` son los fundidos al cambiar de sitio; `luz` espera a que la habitación nueva esté lista. */
  const est = useRef({ fase: 'luz' as 'quieto' | 'sale' | 'luz' | 'entra', t: 0, destino: null as Parada | null, mira: null as Parada | null, lleva: 0, giro: null as number | null, desde: { x: mirada.q.x, y: mirada.q.y } as Punto, a: { x: 0, y: mirada.giro }, lado: 1024, lento: 0, cuadros: 0, giroMando: false, toque: null as Punto | null });

  useEffect(() => {
    const s = new Sensor(), z = est.current, auto = gl.shadowMap.autoUpdate, lente = modo === 'visor' ? new Lente(z.lado, gl) : null, quitar: (() => void)[] = []; let dedo: Punto | null = null;
    k.ocupado = true; gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; scene.add(t.base, t.marcas.grupo); t.base.position.set(z.desde.x, modo === 'xr' ? 0 : Math.min(OJOS, p.vivienda.alturaTecho - 0.2), z.desde.y); t.base.rotation.set(0, mirada.giro, 0); s.empezar();
    const el = gl.domElement, oye = (n: string, f: (ev: PointerEvent) => void) => { el.addEventListener(n, f as EventListener); quitar.push(() => el.removeEventListener(n, f as EventListener)); };
    // En el visor, tocar la pantalla (o su botón) va directo a la marca que se mira. Sin gafas se toca el suelo, y arrastrar gira la vista aunque haya sensor.
    let movido = 0; oye('pointerdown', (ev) => { if (dedo) return; dedo = { x: ev.clientX, y: ev.clientY }; movido = 0; }); oye('pointerup', () => { if (dedo && movido < 10) { if (modo === 'pantalla') z.toque = dedo; else if (z.mira) z.lleva = FIJAR; } dedo = null; }); oye('pointercancel', () => { dedo = null; });
    oye('pointermove', (ev) => { if (!dedo) return; const dx = ev.clientX - dedo.x, dy = ev.clientY - dedo.y; movido += Math.abs(dx) + Math.abs(dy); if (!s.hay || modo === 'pantalla') { z.a.y += dx * 0.005; z.a.x = Math.max(-1.4, Math.min(1.4, z.a.x + dy * 0.005)); } dedo = { x: ev.clientX, y: ev.clientY }; });
    const mandos = modo === 'xr' ? [0, 1].map((i) => {
      const c = gl.xr.getController(i), g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -4)]), m = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }), r = new THREE.Line(g, m); r.visible = false; c.add(r); t.base.add(c);
      const si = (ev: { data?: XRInputSource }) => { r.visible = ev.data?.targetRayMode === 'tracked-pointer'; c.userData.fuente = ev.data; }, no = () => { r.visible = false; c.userData.fuente = undefined; }, ya = () => { if (z.mira) z.lleva = FIJAR; };
      const o = c as unknown as THREE.EventDispatcher<Record<string, { data?: XRInputSource }>>; o.addEventListener('connected', si); o.addEventListener('disconnected', no); o.addEventListener('select', ya); quitar.push(() => { o.removeEventListener('connected', si); o.removeEventListener('disconnected', no); o.removeEventListener('select', ya); c.remove(r); t.base.remove(c); g.dispose(); m.dispose(); }); return { c, r };
    }) : [];
    vivo.current = { s, lente, mandos }; invalidate();
    return () => { s.parar(); quitar.forEach((f) => f()); lente?.soltar(); vivo.current = null; scene.remove(t.base, t.marcas.grupo); gl.shadowMap.autoUpdate = auto; gl.shadowMap.needsUpdate = true; gl.setRenderTarget(null); const w = gl.getDrawingBufferSize(new THREE.Vector2()), r = gl.getPixelRatio(); gl.setScissorTest(false); gl.setViewport(0, 0, w.x / r, w.y / r); k.ocupado = false; k.version++; k.despertar?.(); };
  }, [gl, scene, modo, t, k]);
  useEffect(() => () => { t.marcas.soltar(); t.vela.geometry.dispose(); (t.vela.material as THREE.Material).dispose(); t.punto.geometry.dispose(); (t.punto.material as THREE.Material).dispose(); }, [t]);
  const vivo = useRef<{ s: Sensor; lente: Lente | null; mandos: { c: THREE.Group; r: THREE.Line }[] } | null>(null), tmp = useMemo(() => ({ o: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), e: new THREE.Euler(), w: new THREE.Vector2(), arriba: new THREE.Vector3() }), []);

  useFrame((_, dt0) => {
    const x = vivo.current, z = est.current, { base, ojo, dcho, vela, punto, marcas } = t; if (!x) return; const dt = Math.min(0.1, dt0), enXR = modo === 'xr' && gl.xr.isPresenting; if (modo === 'xr' && !enXR) return;
    // --- Hacia dónde se mira ---
    if (modo === 'pantalla' && x.s.hay) {
      // El móvil es una ventana: se empieza mirando de frente, lo sujete como lo sujete, y el dedo suma su giro.
      if (z.giro === null) { const d = tmp.d.set(0, 0, -1).applyQuaternion(x.s.q); z.giro = -(Math.hypot(d.x, d.z) > 0.2 ? Math.atan2(-d.x, -d.z) : tmp.e.setFromQuaternion(x.s.q, 'YXZ').y); z.a.x = Math.max(-1.2, Math.min(1.2, z.a.x - Math.asin(Math.max(-1, Math.min(1, d.y))))); ojo.quaternion.copy(x.s.q); }
      base.rotation.y = z.giro + z.a.y; ojo.quaternion.slerp(tmp.q.copy(x.s.q).multiply(tmp.q2.setFromAxisAngle(tmp.arriba.set(1, 0, 0), z.a.x)), 1 - Math.exp(-dt * 30));
    } else if (!enXR) {
      if (x.s.hay) { if (v.current.listo && z.giro === null) { tmp.e.setFromQuaternion(x.s.q, 'YXZ'); const d = tmp.d.set(0, 0, -1).applyQuaternion(x.s.q); z.giro = mirada.giro - (Math.hypot(d.x, d.z) > 0.2 ? Math.atan2(-d.x, -d.z) : tmp.e.y); } base.rotation.y = z.giro ?? mirada.giro; ojo.quaternion.slerp(x.s.q, 1 - Math.exp(-dt * 45)); }
      else { base.rotation.y = 0; ojo.quaternion.setFromEuler(tmp.e.set(z.a.x, z.a.y, 0, 'YXZ')); }
    }
    base.updateMatrixWorld(); ojo.getWorldPosition(tmp.o); const cabeza: Punto = { x: tmp.o.x, y: tmp.o.z };

    // --- Fundidos y cambio de habitación ---
    const velo = vela.material as THREE.MeshBasicMaterial; z.t += dt;
    if (z.fase === 'sale') {
      velo.opacity = Math.min(1, z.t / 0.16); if (z.t >= 0.2) { const d = z.destino!; if (d) { base.position.x += d.x - cabeza.x; base.position.z += d.y - cabeza.y; if (d.sala !== v.current.sala) v.current.ir(d.sala); } z.fase = 'luz'; z.t = 0; }
    } else if (z.fase === 'luz') {
      velo.opacity = 1; const quiere = z.destino?.sala ?? v.current.sala;
      if (v.current.listo && v.current.sala === quiere && k.ilu?.sala === quiere && z.t > 0.05) {
        // La luz se calcula fuera de las gafas: hay que devolver el dibujo a donde estaba.
        const xr = gl.xr.enabled, rt = gl.getRenderTarget(); gl.xr.enabled = false; try { t.marcas.grupo.visible = t.base.visible = false; if (k.ilu) k.ilu.suave = 0.6; const q = z.destino ?? cabeza; prepararLuz(k, new THREE.Vector3(q.x, 1.45, q.y)); } finally { gl.xr.enabled = xr; gl.setRenderTarget(rt); marcas.grupo.visible = base.visible = true; }
        gl.shadowMap.needsUpdate = true; const aqui = z.destino ?? cabeza; marcas.poner(sitios.filter((s) => dist(s, aqui) > 0.45 && dist(s, aqui) < ALCANCE && hayPaso(aqui, s, e))); const claro = 1 / Math.max(0.05, gl.toneMappingExposure); marcas.aro.color.setScalar(claro); marcas.fondo.color.setScalar(claro); marcas.lleno.color.set('#f2b705').multiplyScalar(claro); (punto.material as THREE.MeshBasicMaterial).color.setScalar(claro); z.fase = 'entra'; z.t = 0; z.mira = null; z.lleva = 0;
      }
    } else if (z.fase === 'entra') { velo.opacity = Math.max(0, 1 - z.t / 0.25); if (z.t > 0.25) { z.fase = 'quieto'; z.destino = null; } }
    else if (enXR) { const s = estanciaEn(cabeza, p.estancias); if (s && s.id !== v.current.sala) { z.destino = { ...cabeza, sala: s.id }; z.fase = 'sale'; z.t = 0; } }
    vela.visible = velo.opacity > 0.001;

    // --- La marca que se mira o se señala ---
    const mandos = x.mandos.filter((m) => m.r.visible), mando = mandos.length > 0; let mira: Parada | null = null, mejor = 0.4;
    if (modo === 'pantalla') {
      if (z.toque && z.fase === 'quieto') {
        const c = gl.domElement.getBoundingClientRect(), o = dcho.getWorldPosition(tmp.o), d = tmp.d.set(((z.toque.x - c.left) / c.width) * 2 - 1, 1 - ((z.toque.y - c.top) / c.height) * 2, 0.5).unproject(dcho).sub(o).normalize(); let cerca = 1.5;
        if (d.y < -0.03) { const f = o.y / -d.y, q = { x: o.x + d.x * f, y: o.z + d.z * f }; for (const m of marcas.grupo.children) { const s = m.userData.parada as Parada | undefined, l = s ? dist(s, q) : 9; if (s && l < cerca) { cerca = l; mira = s; } } }
        if (mira) { z.destino = mira; z.fase = 'sale'; z.t = 0; navigator.vibrate?.(15); mira = null; }
      }
      z.toque = null;
    } else if (z.fase === 'quieto') {
      for (const de of mando ? mandos.map((m) => m.c) : [ojo]) {
        const o = de.getWorldPosition(tmp.o), d = tmp.d.set(0, 0, -1).applyQuaternion(de.getWorldQuaternion(tmp.q)); if (d.y > -0.06) continue;
        const f = o.y / -d.y, q = { x: o.x + d.x * f, y: o.z + d.z * f }; for (const m of marcas.grupo.children) { const s = m.userData.parada as Parada | undefined; if (!s) continue; const L = dist(s, q) / Math.max(1, f * 0.4); if (L < mejor) { mejor = L; mira = s; } }
      }
      if (mira !== z.mira) { z.mira = mira; z.lleva = 0; } else if (mira && (!mando || z.lleva >= FIJAR)) z.lleva += dt;
      if (mira && z.lleva >= FIJAR) { z.destino = mira; z.fase = 'sale'; z.t = 0; z.lleva = 0; z.mira = null; navigator.vibrate?.(15); }
    }
    marcas.carga.visible = !!z.mira; if (z.mira) { marcas.carga.position.set(z.mira.x, 0.035, z.mira.y); marcas.carga.scale.setScalar(mando ? 1 : Math.max(0.15, Math.min(1, z.lleva / FIJAR))); }
    // El punto de mira se pone a la distancia de lo que se mira, para no ver doble.
    const lejos = !mando && z.mira ? Math.max(0.8, Math.hypot(z.mira.x - cabeza.x, z.mira.y - cabeza.y, OJOS)) : 2; punto.position.set(0, 0, -lejos); punto.scale.setScalar(lejos); punto.visible = !mando && modo !== 'pantalla';

    // --- Dibujo ---
    if (enXR) {
      // La palanca gira a saltos: girar poco a poco marea.
      const eje = Math.max(-1, Math.min(1, x.mandos.reduce((s, m) => s + ((m.c.userData.fuente as XRInputSource | undefined)?.gamepad?.axes[2] ?? 0), 0)));
      if (Math.abs(eje) > 0.7 && !z.giroMando) { z.giroMando = true; const a = -Math.sign(eje) * (Math.PI / 6), px = base.position.x - cabeza.x, pz = base.position.z - cabeza.y; base.rotation.y += a; base.position.x = cabeza.x + px * Math.cos(a) + pz * Math.sin(a); base.position.z = cabeza.y - px * Math.sin(a) + pz * Math.cos(a); } else if (Math.abs(eje) < 0.3) z.giroMando = false;
      gl.render(scene, ojo); return;
    }
    if (modo === 'pantalla') {
      const c = gl.domElement, a = c.width / Math.max(1, c.height); dcho.aspect = a; dcho.fov = a < 1 ? 78 : 58; dcho.updateProjectionMatrix(); ojo.updateMatrixWorld(); ojo.matrixWorld.decompose(dcho.position, dcho.quaternion, dcho.scale); dcho.updateMatrixWorld(); gl.autoClear = true; gl.setRenderTarget(null); gl.render(scene, dcho); invalidate(); return;
    }
    const L = x.lente!, w = gl.getDrawingBufferSize(tmp.w), r = gl.getPixelRatio(), alto = w.y > w.x; ojo.updateMatrixWorld();
    // Con la pantalla en vertical el móvil va tumbado igual: los ojos se reparten a lo largo, según qué lado quede arriba.
    const sentido = alto && !x.s.hay ? 0 : alto ? (tmp.arriba.set(1, 0, 0).applyQuaternion(ojo.getWorldQuaternion(tmp.q)).y >= 0 ? -1 : 1) : 0;
    const eje = sentido ? tmp.arriba.set(0, sentido, 0) : tmp.arriba.set(1, 0, 0), sep = Math.min(v.current.lentes / 2 / MM_POR_PX, (alto ? w.y : w.x) / r / 4 + 25) * r;
    gl.autoClear = true;
    for (const s of [-1, 1]) {
      dcho.fov = (2 * Math.atan(CAMPO) * 180) / Math.PI; dcho.updateProjectionMatrix(); dcho.position.copy(eje).multiplyScalar((s * PUPILAS) / 2).applyMatrix4(ojo.matrixWorld); ojo.getWorldQuaternion(dcho.quaternion); dcho.updateMatrixWorld();
      gl.setRenderTarget(L.rt); gl.render(scene, dcho); gl.setRenderTarget(null);
      // Mitad de la pantalla de este ojo, en píxeles y desde abajo a la izquierda.
      const par = alto ? ((sentido || -1) * s > 0 ? 1 : 0) : s > 0 ? 1 : 0, X = alto ? 0 : (par * w.x) / 2, Y = alto ? (par * w.y) / 2 : 0, W = alto ? w.x : w.x / 2, H = alto ? w.y / 2 : w.y;
      gl.setViewport(X / r, Y / r, W / r, H / r); gl.setScissor(X / r, Y / r, W / r, H / r); gl.setScissorTest(true);
      const c = par ? 1 : -1; L.pintar(gl, alto ? w.x / 2 : w.x / 2 + c * sep, alto ? w.y / 2 + c * sep : w.y / 2, r);
    }
    gl.setScissorTest(false); gl.setViewport(0, 0, w.x / r, w.y / r);
    // Si el móvil no llega, se baja la nitidez antes que la fluidez.
    if (z.fase === 'quieto') { z.cuadros++; if (dt0 > 1 / 38) z.lento++; if (z.cuadros >= 60) { if (z.lento > 30 && z.lado > 512) { z.lado = Math.round(z.lado * 0.78); L.tamano(z.lado); } z.cuadros = z.lento = 0; } }
    invalidate();
  }, 2);
  return null;
}
