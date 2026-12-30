/** Película de la reforma: una cámara recorre la casa y se graba en el propio dispositivo. */
import type * as THREE from 'three';
import { EXPOSICION, Revelado, type Luz } from './revelado';

export interface Plano { segundos: number; titulo: string; /** Prepara la escena antes de rodar (fase, habitación…). */ antes: () => void; /** Coloca la cámara; t va de 0 a 1. */ camara: (c: THREE.PerspectiveCamera, t: number) => void; /** Baja el encuadre sin inclinar la cámara: las paredes salen rectas. */ baja?: (c: THREE.PerspectiveCamera) => number }
interface Opciones { gl: THREE.WebGLRenderer; escena: THREE.Scene; camara: THREE.PerspectiveCamera; planos: Plano[]; nombre: string; musica: boolean; avance: (x: number, titulo: string, /** Segundos que faltan. */ falta?: number) => void; seguir: () => boolean; luz: Luz; /** Calcula la luz de la habitación y devuelve su exposición; sin ella, es la vista de la casa. */ preparar: () => number | undefined; apaisada: boolean }
export interface Rodada { blob: Blob; ext: 'mp4' | 'webm' }

const FORMATOS: [string, Rodada['ext']][] = [['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm', 'webm']];
/** Cuadro a cuadro: tarda lo que haga falta y sale fluida y con luz realista. */
const porCuadros = () => typeof VideoEncoder !== 'undefined' && typeof OfflineAudioContext !== 'undefined';
export const puedeRodar = () => porCuadros() || puedeGrabar();
const puedeGrabar = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && FORMATOS.some(([f]) => MediaRecorder.isTypeSupported(f));
export const suave = (t: number) => t * t * (3 - 2 * t);

/** Música sencilla hecha con osciladores: no hay canciones de nadie que licenciar. */
function ponerMusica(ac: BaseAudioContext, salida: AudioNode, segundos: number) {
  const g = ac.createGain(), f = ac.createBiquadFilter(), t0 = ac.currentTime + 0.05; f.type = 'lowpass'; f.frequency.value = 1500; g.connect(f); f.connect(salida);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.5, t0 + 1.5); g.gain.setValueAtTime(0.5, t0 + segundos - 2.2); g.gain.linearRampToValueAtTime(0, t0 + segundos);
  const nota = (hz: number, t: number, dur: number, vol: number, tipo: OscillatorType) => { const o = ac.createOscillator(), v = ac.createGain(); o.type = tipo; o.frequency.value = hz; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + Math.min(0.5, dur * 0.2)); v.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(v); v.connect(g); o.start(t); o.stop(t + dur + 0.05); };
  const ACORDES = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [130.81, 196, 261.63, 329.63], [196, 246.94, 293.66, 392]];
  for (let i = 0, t = 0; t < segundos; i++, t += 3.2) { const a = ACORDES[i % 4]; for (const h of a) nota(h, t0 + t, 3.9, 0.07, 'triangle'); nota(a[0] / 2, t0 + t, 3.6, 0.13, 'sine'); for (let k = 0; k < 8; k++) nota(a[[0, 2, 1, 3, 2, 3, 1, 2][k]] * 2, t0 + t + k * 0.4, 1.1, 0.045, 'sine'); }
}

/** Rótulo de cada plano y título de entrada. */
const rotular = (x: CanvasRenderingContext2D, w: number, h: number, nombre: string) => (titulo: string, s: number, dura: number, primero: boolean) => {
  const u = Math.min(w, h * 1.2) / 100, a = Math.min(1, s / 0.35, (dura - s) / 0.35 + 0.02), W = w, y = h - u * 15;
  if (a > 0) { x.globalAlpha = a; x.font = `700 ${u * 5}px system-ui, sans-serif`; const t = x.measureText(titulo).width; x.fillStyle = 'rgba(20,37,43,.82)'; x.beginPath(); x.roundRect(u * 4, y, t + u * 8, u * 10, u * 2.4); x.fill(); x.fillStyle = '#f2b705'; x.fillRect(u * 4, y + u * 2.4, u * 0.9, u * 5.2); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(titulo, u * 8, y + u * 5.2); }
  if (primero && s < 1.4) { x.globalAlpha = Math.max(0, Math.min(1, (1.4 - s) / 0.6)); x.fillStyle = '#14252b'; x.fillRect(0, 0, W, h); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${u * 9}px system-ui, sans-serif`; x.fillText(nombre, W / 2, h / 2 - u * 4, W * 0.88); x.fillStyle = '#f2b705'; x.font = `600 ${u * 4.6}px system-ui, sans-serif`; x.fillText('Así va a quedar', W / 2, h / 2 + u * 6); x.textAlign = 'left'; }
  x.globalAlpha = 1;
};

export async function rodar(o: Opciones): Promise<Rodada | null> {
  if (porCuadros()) try { return await cuadroACuadro(o); } catch (e) { if (!puedeGrabar() || o.gl.getContext().isContextLost()) throw e; console.warn('Se graba en directo', e); }
  return grabar(o);
}

/** Si el codificador del dispositivo deja de responder, se avisa en vez de esperar para siempre. */
const aTiempo = <T,>(p: Promise<T>) => { let r = 0; return Promise.race([p, new Promise<never>((_, mal) => { r = window.setTimeout(() => mal(new Error('El codificador de vídeo no responde')), 30_000); })]).finally(() => clearTimeout(r)); };
const montar = async (p: Plano) => { p.antes(); for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); await new Promise((ok) => setTimeout(ok, 80)); };
async function cuadroACuadro({ gl, escena, camara, planos, nombre, musica, avance, seguir, luz, preparar, apaisada }: Opciones): Promise<Rodada | null> {
  const M = await import('mediabunny'), lienzo = gl.domElement, antes = { w: lienzo.width, h: lienzo.height, ratio: gl.getPixelRatio(), aspecto: camara.aspect, fov: camara.fov, encaje: lienzo.style.objectFit }, k = Math.min(1, 1280 / Math.max(antes.w, antes.h)), par = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const [tope, FPS] = import.meta.env.DEV ? [Number(localStorage.getItem('rc-peli') ?? 1280), 24] : [1280, 24]; let [W, H] = apaisada ? [par(tope), par((tope * 9) / 16)] : [par(antes.w * k * (tope / 1280)), par(antes.h * k * (tope / 1280))];
  const total = planos.reduce((s, p) => s + p.segundos, 0), cuadros = Math.round(total * FPS), r = new Revelado(gl);
  const medida = () => { gl.setPixelRatio(1); gl.setSize(W, H, false); lienzo.style.objectFit = 'contain'; camara.aspect = W / H; camara.updateProjectionMatrix(); r.tamano(W, H); };
  const pinta = (p: Plano, t: number, N: number, exp: number | undefined) => { p.camara(camara, t); camara.updateProjectionMatrix(); camara.updateMatrixWorld(); r.n = 0; r.foto = exp !== undefined; r.exposicion = exp ?? EXPOSICION; const v = { baja: exp !== undefined ? (p.baja?.(camara) ?? 0) : 0 }; while (r.n < N) r.pasada(escena, camara, luz, v); r.mostrar(); };
  const pausa = () => new Promise((ok) => setTimeout(ok, 0));
  let salida: InstanceType<typeof M.Output> | undefined;
  try {
    // Se prueba con una habitación para saber cuánto detalle aguanta el dispositivo.
    const prueba = planos[planos.length - 2] ?? planos[0]; await montar(prueba); medida(); prueba.camara(camara, 0.5); camara.updateMatrixWorld(); let exp = preparar(); pinta(prueba, 0.5, 8, exp); r.esperar(); await pausa();
    const mide = () => { const t = performance.now(); pinta(prueba, 0.5, 8, exp); r.esperar(); return (performance.now() - t) / 1000; }; let coste = mide(); if (coste * cuadros > 200 && !import.meta.env.DEV) { W = par(W * 0.67); H = par(H * 0.67); medida(); mide(); coste = mide(); }
    if (coste * cuadros > 420 && !import.meta.env.DEV) throw new Error('Demasiado lento para hacerla cuadro a cuadro'); const N = Math.max(8, Math.min(24, Math.round(170 / (coste * cuadros)) * 8));
    const codec = await M.getFirstEncodableVideoCodec(['avc', 'vp9', 'av1', 'vp8'], { width: W, height: H, bitrate: 6e6 }); if (!codec) throw new Error('Sin codificador de vídeo');
    const l = document.createElement('canvas'); l.width = W; l.height = H; const x = l.getContext('2d', { alpha: false })!, texto = rotular(x, W, H, nombre), destino = new M.BufferTarget(); salida = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: destino });
    const video = new M.CanvasSource(l, { codec, bitrate: 6e6 }); salida.addVideoTrack(video, { frameRate: FPS });
    const ca = musica ? await M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000, bitrate: 128e3 }) : null, audio = ca ? new M.AudioBufferSource({ codec: ca, bitrate: 128e3 }) : null; if (audio) salida.addAudioTrack(audio);
    await salida.start(); if (audio) { const ac = new OfflineAudioContext(2, Math.ceil(total * 48000), 48000); ponerMusica(ac, ac.destination, total); await audio.add(await ac.startRendering()); audio.close(); }
    const t0 = performance.now(); let f = 0, inicio = 0;
    for (const [i, p] of planos.entries()) {
      await montar(p); medida(); p.camara(camara, 0.5); camara.updateMatrixWorld(); exp = preparar(); const fin = Math.round((inicio + p.segundos) * FPS);
      for (; f < fin; f++) {
        if (!seguir()) { await salida.cancel(); salida = undefined; return null; } const s = f / FPS - inicio; pinta(p, Math.max(0, Math.min(1, s / p.segundos)), N, exp); x.drawImage(lienzo, 0, 0, W, H); texto(p.titulo, s, p.segundos, i === 0);
        if (gl.getContext().isContextLost()) throw new Error('El dispositivo se ha quedado sin memoria gráfica'); await aTiempo(video.add(f / FPS, 1 / FPS)); await pausa(); avance((f + 1) / cuadros, p.titulo, f > 20 ? (((performance.now() - t0) / (f + 1)) * (cuadros - f)) / 1000 : undefined);
      } inicio += p.segundos;
    }
    video.close(); await aTiempo(salida.finalize()); salida = undefined; return { blob: new Blob([destino.buffer!], { type: 'video/mp4' }), ext: 'mp4' };
  } finally { if (salida && salida.state !== 'finalized') void salida.cancel().catch(() => {}); r.fin(); gl.setPixelRatio(1); gl.setSize(antes.w, antes.h, false); gl.setPixelRatio(antes.ratio); lienzo.width = antes.w; lienzo.height = antes.h; lienzo.style.objectFit = antes.encaje; gl.setViewport(0, 0, antes.w / antes.ratio, antes.h / antes.ratio); camara.aspect = antes.aspecto; camara.fov = antes.fov; camara.updateProjectionMatrix(); luz(null); }
}

/** Alternativa para navegadores sin codificador: graba la pantalla en directo. */
async function grabar({ gl, escena, camara, planos, nombre, musica, avance, seguir }: Opciones): Promise<Rodada | null> {
  const [formato, ext] = FORMATOS.find(([f]) => MediaRecorder.isTypeSupported(f))!, o = gl.domElement, k = Math.min(1, 1280 / Math.max(o.width, o.height)), par = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
  // Se graba una copia de la imagen, con el rótulo encima. No se pone en la página.
  const l = document.createElement('canvas'); l.width = par(o.width); l.height = par(o.height); const x = l.getContext('2d', { alpha: false })!, flujo = l.captureStream(30), total = planos.reduce((s, p) => s + p.segundos, 0);
  let ac: AudioContext | undefined; if (musica) try { ac = new AudioContext(); await ac.resume(); const d = ac.createMediaStreamDestination(); flujo.addTrack(d.stream.getAudioTracks()[0]); const mezcla = ac.createGain(); mezcla.connect(d); mezcla.connect(ac.destination); ponerMusica(ac, mezcla, total); } catch (e) { console.warn('Sin música', e); }
  const fov = camara.fov, auto = gl.shadowMap.autoUpdate, trozos: Blob[] = [], g = new MediaRecorder(flujo, { mimeType: formato, videoBitsPerSecond: 5_000_000 }), fin = new Promise<void>((ok, mal) => { g.onstop = () => ok(); g.onerror = () => mal(new Error('No se ha podido grabar')); }); g.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
  const cuadro = () => new Promise<number>((ok) => requestAnimationFrame(ok)); let hecho = 0, cortada = false;
  const texto = rotular(x, l.width, l.height, nombre);
  try {
    for (const [i, p] of planos.entries()) {
      // Mientras se monta la escena nueva se para la grabación: así no se ve el cambio.
      if (i) g.pause(); p.antes(); await cuadro(); await cuadro(); await new Promise((ok) => setTimeout(ok, 60)); await cuadro();
      gl.shadowMap.autoUpdate = true; const pinta = (t: number) => { p.camara(camara, t); camara.updateProjectionMatrix(); camara.updateMatrixWorld(); gl.render(escena, camara); x.drawImage(o, 0, 0, l.width, l.height); texto(p.titulo, t * p.segundos, p.segundos, !i); };
      pinta(0); gl.shadowMap.autoUpdate = false; if (i) g.resume(); else g.start(1000);
      for (const t0 = performance.now(); ;) { const s = ((await cuadro()) - t0) / 1000; if (!seguir() || document.visibilityState !== 'visible') { cortada = true; break; } const t = Math.max(0, Math.min(1, s / p.segundos)); pinta(t); avance((hecho + t * p.segundos) / total, p.titulo); if (t >= 1) break; }
      hecho += p.segundos; if (cortada) break;
    }
    if (g.state === 'paused') g.resume(); g.stop(); await fin; return cortada ? null : { blob: new Blob(trozos, { type: formato.split(';')[0] }), ext };
  } finally { gl.shadowMap.autoUpdate = auto; gl.shadowMap.needsUpdate = true; if (g.state !== 'inactive') g.stop(); flujo.getTracks().forEach((t) => t.stop()); void ac?.close(); camara.fov = fov; camara.updateProjectionMatrix(); }
}
