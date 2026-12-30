/** Un mueble sobre una foto de la casa. La foto no sale del dispositivo. */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Camera, ImagePlus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useAlmacen } from '../../datos/almacen';
import { alturaDe, CATALOGO, ficha, GRUPOS } from '../../dominio/catalogo';
import type { Estilo } from '../../dominio/estilos';
import { modeloDe, MODELOS } from '../../dominio/modelos';
import type { Mueble } from '../../dominio/tipos';
import { leerFoto, type FotoLeida } from '../foto';
import { Barrera } from '../Barrera';
import { Dialogo, Nota } from '../componentes';
import { construir } from './muebles3d';

type Lugar = { x: number; z: number; giro: number };
/** Solo lo que se apoya en el suelo: lo colgado no se puede situar con una foto. */
const deSuelo = CATALOGO.filter((c) => c.grupo && !c.z && !(c.libre && c.pared));

function Escena({ m, estilo, lugar, mover, altura, inclinacion, guia, lona }: { m: Mueble; estilo: Estilo; lugar: Lugar; mover: (l: Lugar) => void; altura: number; inclinacion: number; guia: boolean; lona: React.RefObject<((ancho: number) => HTMLCanvasElement) | null> }) {
  const { camera, gl, scene, size, invalidate } = useThree(), partes = useMemo(() => construir(m, estilo), [m, estilo]), ahora = useRef({ lugar, mover }); ahora.current = { lugar, mover }; 
  // Para guardar, se dibuja a la resolución de la foto y no a la de la pantalla.
  lona.current = (ancho) => { gl.setPixelRatio(ancho / size.width); gl.render(scene, camera); return gl.domElement; };
  useEffect(() => () => partes.forEach((q) => q.geometria.dispose()), [partes]);
  useEffect(() => { gl.toneMapping = THREE.NeutralToneMapping; const g = new THREE.PMREMGenerator(gl), s = new RoomEnvironment(), t = g.fromScene(s, 0.04); scene.environment = t.texture; scene.environmentIntensity = 0.55; g.dispose(); s.dispose(); invalidate(); return () => { scene.environment = null; t.dispose(); }; }, [gl, scene, invalidate]);
  useFrame(() => {
    // Objetivo principal de un móvil, unos 26 mm: el lado largo de una foto 4:3 abarca 67 grados.
    const c = camera as THREE.PerspectiveCamera, largo = 0.666, a = size.width / size.height, fov = (2 * Math.atan(a < 1 ? largo : largo / a) * 180) / Math.PI;
    if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); } c.position.set(0, altura, 0); c.rotation.set((inclinacion * Math.PI) / 180, 0, 0);
  });
  useEffect(() => {
    const el = gl.domElement, rayo = new THREE.Raycaster(), suelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(); let sep: { x: number; z: number; id: number } | null = null;
    const donde = (e: PointerEvent) => { const r = el.getBoundingClientRect(); camera.updateMatrixWorld(); rayo.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera); const h = rayo.ray.intersectPlane(suelo, hit); return h && h.z > -12 ? { x: h.x, z: h.z } : null; };
    const ab = (e: PointerEvent) => { const q = donde(e), l = ahora.current.lugar; if (sep) return; el.setPointerCapture(e.pointerId); sep = { x: q ? l.x - q.x : 0, z: q ? l.z - q.z : 0, id: e.pointerId }; if (q && Math.hypot(sep.x, sep.z) > 1.6) sep.x = sep.z = 0; };
    const mv = (e: PointerEvent) => { if (sep?.id !== e.pointerId) return; const q = donde(e); if (q) ahora.current.mover({ ...ahora.current.lugar, x: Math.max(-6, Math.min(6, q.x + sep.x)), z: Math.max(-12, Math.min(-0.4, q.z + sep.z)) }); }, ar = (e: PointerEvent) => { if (sep?.id === e.pointerId) sep = null; };
    el.addEventListener('pointerdown', ab); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', ar); el.addEventListener('pointercancel', ar);
    return () => { el.removeEventListener('pointerdown', ab); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', ar); el.removeEventListener('pointercancel', ar); };
  }, [camera, gl]);
  return <>
    <hemisphereLight args={['#ffffff', '#cbbfae', 1.1]} /><directionalLight position={[lugar.x - 1.5, 5, lugar.z + 1.8]} intensity={1.6} color="#fff4e4" castShadow shadow-mapSize={[1024, 1024]} shadow-radius={6} shadow-bias={-0.0008} shadow-normalBias={0.02} target-position={[lugar.x, 0, lugar.z]}><orthographicCamera attach="shadow-camera" args={[-2.6, 2.6, 2.6, -2.6, 0.5, 12]} /></directionalLight>
    <group position={[lugar.x, 0, lugar.z]} rotation={[0, (lugar.giro * Math.PI) / 180, 0]}>{partes.map((q, i) => <mesh key={i} geometry={q.geometria} material={q.material} castShadow={q.sombra} receiveShadow />)}</group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[lugar.x, 0, lugar.z]} receiveShadow><planeGeometry args={[6, 6]} /><shadowMaterial opacity={0.38} /></mesh>
    {guia && <gridHelper args={[12, 12, '#ffb300', '#ffb300']} position={[0, 0.001, -6]} />}
  </>;
}

export function EnMiFoto({ de, estilo, cerrar }: { /** El mueble elegido, si había uno. */ de?: Mueble; estilo: Estilo; cerrar: () => void }) {
  const avisar = useAlmacen((s) => s.avisar), vale = de && !alturaDe(de) && !(ficha(de.tipo).libre && ficha(de.tipo).pared), [foto, setFoto] = useState<FotoLeida | null>(null), [pieza, setPieza] = useState(vale ? 'mio' : 'sofa/'), [lugar, setLugar] = useState<Lugar>({ x: 0, z: -3, giro: 180 }), [altura, setAltura] = useState(1.4), [inclinacion, setInclinacion] = useState(-15), [guia, setGuia] = useState(true), lona = useRef<(ancho: number) => HTMLCanvasElement>(null), haz = useRef<HTMLInputElement>(null), abre = useRef<HTMLInputElement>(null);
  const m = useMemo((): Mueble => { if (pieza === 'mio' && de) return de; const [tipo, modelo] = pieza.split('/'), f = { ...ficha(tipo), ...modeloDe(tipo, modelo) }; return { id: 'foto', tipo, modelo, x: 0, y: 0, ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot: 0 }; }, [pieza, de]);
  const elegir = async (f?: File) => { if (!f) return; try { setFoto(await leerFoto(f)); setGuia(true); } catch (x) { console.error(x); avisar('No se ha podido abrir esa foto. Prueba con otra.', 'error'); } };
  const guardar = async () => {
    try { setGuia(false); await new Promise((ok) => setTimeout(ok, 150)); const i = new Image(); i.src = foto!.url; await i.decode(); const c = document.createElement('canvas'); c.width = foto!.w; c.height = foto!.h; const x = c.getContext('2d')!; x.drawImage(i, 0, 0); x.drawImage(lona.current!(foto!.w), 0, 0, c.width, c.height); const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9)); if (!b) throw new Error('Sin imagen'); const { entregarArchivo } = await import('../../datos/intercambio'); await entregarArchivo('mueble-en-mi-casa.jpg', b); }
    catch (x) { console.error(x); avisar('No se ha podido guardar. Haz una captura de pantalla.', 'error'); }
  };
  const archivo = (r: React.RefObject<HTMLInputElement | null>, n: string, camara: boolean) => <input ref={r} type="file" accept="image/*" capture={camara ? 'environment' : undefined} hidden aria-label={n} onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ''; }} />;
  const barra = (n: string, v: number, min: number, max: number, paso: number, pon: (x: number) => void, txt: string) => <label className="campo"><span>{n}: {txt}</span><input type="range" min={min} max={max} step={paso} value={v} aria-valuetext={txt} onChange={(e) => pon(+e.target.value)} /></label>;
  return <Dialogo titulo="Verlo en tu casa" ancho onCerrar={cerrar}>
    {archivo(haz, 'Hacer una foto', true)}{archivo(abre, 'Elegir una foto', false)}
    {!foto ? <><p>Haz una foto de la habitación, de pie y con el suelo a la vista. Después colocas el mueble encima, a su tamaño.</p><div className="acciones"><button className="btn pri" onClick={() => haz.current?.click()}><Camera size={20} aria-hidden /> Hacer una foto</button><button className="btn" onClick={() => abre.current?.click()}><ImagePlus size={20} aria-hidden /> Elegir una que ya tengo</button></div><p className="peq tenue">La foto se queda en tu dispositivo y no se guarda en el proyecto.</p></>
      : <><label className="campo"><span>Mueble</span><select value={pieza} onChange={(e) => setPieza(e.target.value)}>{vale && <option value="mio">El que has elegido: {ficha(de!.tipo).nombre}</option>}{Object.entries(GRUPOS).map(([g, n]) => { const l = deSuelo.filter((c) => c.grupo === g); return l.length > 0 && <optgroup key={g} label={n}>{l.flatMap((c) => (MODELOS[c.tipo] ?? [{ id: '', nombre: '' }]).map((x) => <option key={`${c.tipo}/${x.id}`} value={`${c.tipo}/${x.id}`}>{c.nombre}{x.nombre && `: ${x.nombre.toLowerCase()}`}</option>))}</optgroup>; })}</select></label>
        <div className="enfoto" style={{ aspectRatio: `${foto.w} / ${foto.h}`, width: `min(100%, ${(52 * foto.w) / foto.h}dvh)` }}><img src={foto.url} alt="Tu foto" /><div role="img" aria-label={`${ficha(m.tipo).nombre} colocado sobre tu foto`}><Barrera mensaje="Este dispositivo no puede mostrar gráficos 3D."><Canvas gl={{ alpha: true, preserveDrawingBuffer: true }} shadows="percentage" dpr={[1, 2]} frameloop="demand" camera={{ fov: 60, near: 0.05, far: 60 }} style={{ touchAction: 'none' }}><Escena {...{ m, estilo, lugar, altura, inclinacion, guia, lona }} mover={setLugar} /></Canvas></Barrera></div></div>
        <p className="peq tenue">Arrastra el mueble con el dedo. {guia && 'Mueve la inclinación hasta que la cuadrícula quede tumbada sobre tu suelo; cada cuadro mide 1 metro.'}</p>
        {barra('Inclinación del móvil', inclinacion, -60, 5, 1, setInclinacion, `${-inclinacion}°`)}{barra('Girar el mueble', lugar.giro, 0, 360, 5, (giro) => setLugar({ ...lugar, giro }), `${lugar.giro}°`)}{barra('Altura del móvil al hacer la foto', altura, 0.8, 2, 0.05, setAltura, `${altura.toFixed(2).replace('.', ',')} m`)}
        <button className="chipb" aria-pressed={guia} onClick={() => setGuia(!guia)}>Cuadrícula del suelo</button>
        <Nota>El tamaño es aproximado: depende de la altura y la inclinación que pongas. Antes de comprar, mide.</Nota>
        <div className="fila envuelve"><button className="btn pri" onClick={() => void guardar()}>Guardar la imagen</button><button className="btn" onClick={() => setFoto(null)}>Otra foto</button></div></>}
  </Dialogo>;
}
