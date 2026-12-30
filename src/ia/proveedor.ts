import { Capacitor, CapacitorHttp } from '@capacitor/core';

/** Cliente mínimo para cualquier servidor compatible con la API de OpenAI (Ollama incluido). */
export interface AjustesIA {
  activo: boolean; url: string; modelo: string; modeloVectores: string;
  /** La clave solo se conserva si el usuario lo pide; si no, dura lo que la sesión. */
  recordarClave: boolean; usarGuia: boolean;
  /** Preguntas a Claude al día, en la versión que se abre dentro de Claude. */
  topeDiario: number;
}
export const AJUSTES_IA: AjustesIA = { activo: false, url: 'http://localhost:11434/v1', modelo: '', modeloVectores: '', recordarClave: false, usarGuia: true, topeDiario: 15 };

export class ErrorIA extends Error {}

export function esLocal(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^\[|\]$/g, '');
    return h === 'localhost' || h === '::1' || h.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d/.test(h);
  } catch { return false; }
}

/**
 * En el APK, la vista web bloquea http:// por ser contenido mixto. La petición a la red local
 * sale por la capa nativa, sin relajar esa protección para el resto de la app.
 */
async function pedirNativo(url: string, method: string, headers: Record<string, string>, data: unknown, senal?: AbortSignal) {
  const cancelada = new Promise<never>((_, mal) => senal?.addEventListener('abort', () => mal(senal.reason), { once: true }));
  const r = await Promise.race([CapacitorHttp.request({ url, method, headers, data: data ?? undefined, connectTimeout: 10_000, readTimeout: 180_000, disableRedirects: true }), cancelada]);
  return new Response(typeof r.data === 'string' ? r.data : JSON.stringify(r.data), { status: r.status });
}

async function pedir(a: AjustesIA, clave: string, ruta: string, cuerpo: unknown, senal?: AbortSignal) {
  let base: URL;
  try { base = new URL(a.url); } catch { throw new ErrorIA('La dirección del servidor de IA no es válida. Ejemplo: http://localhost:11434/v1'); }
  if (!/^https?:$/.test(base.protocol)) throw new ErrorIA('La dirección del servidor debe empezar por http:// o https://');
  // Ni la clave ni los documentos salen sin cifrar de la red local.
  if (base.protocol === 'http:' && !esLocal(a.url)) throw new ErrorIA('No se envían datos a internet por una conexión sin cifrar. Usa una dirección https://');
  const limite = AbortSignal.timeout(180_000), url = `${a.url.replace(/\/+$/, '')}${ruta}`, method = cuerpo ? 'POST' : 'GET';
  const headers: Record<string, string> = { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(clave ? { Authorization: `Bearer ${clave}` } : {}) };
  let r: Response;
  try {
    r = Capacitor.isNativePlatform() && base.protocol === 'http:'
      ? await pedirNativo(url, method, headers, cuerpo, senal)
      : await fetch(url, { method, headers, signal: senal ? AbortSignal.any([senal, limite]) : limite, credentials: 'omit', referrerPolicy: 'no-referrer', body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  } catch (e) {
    if (senal?.aborted) throw e;
    if ((e as Error).name === 'TimeoutError') throw new ErrorIA('El modelo ha tardado más de 3 minutos. Prueba con uno más pequeño.');
    throw new ErrorIA(`No hay conexión con el servidor de IA. Comprueba que está encendido y que permite el origen ${location.origin} (en Ollama, variable OLLAMA_ORIGINS).`);
  }
  if (r.status === 401 || r.status === 403) throw new ErrorIA('El servidor ha rechazado la clave o el origen. Revisa la clave y los permisos en Ajustes.');
  if (r.status === 404) throw new ErrorIA('El servidor no encuentra esa dirección o ese modelo. Revisa ambos en Ajustes.');
  if (r.status === 429) throw new ErrorIA('El servidor indica que has superado el límite de uso. Espera un poco.');
  if (!r.ok) throw new ErrorIA(`El servidor de IA ha devuelto un error (${r.status}).`);
  try { return await r.json(); } catch { throw new ErrorIA('La respuesta del servidor no es válida. ¿La dirección termina en /v1?'); }
}

export async function chatear(a: AjustesIA, clave: string, mensajes: { role: 'system' | 'user' | 'assistant'; content: string }[], senal?: AbortSignal): Promise<string> {
  // No se envía temperatura: algunos modelos compatibles la rechazan.
  const j = await pedir(a, clave, '/chat/completions', { model: a.modelo, messages: mensajes, stream: false }, senal);
  const t = j?.choices?.[0]?.message?.content;
  if (typeof t !== 'string' || !t.trim()) throw new ErrorIA('El modelo ha devuelto una respuesta vacía.');
  return t.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

export async function vectorizar(a: AjustesIA, clave: string, textos: string[], senal?: AbortSignal): Promise<number[][]> {
  const j = await pedir(a, clave, '/embeddings', { model: a.modeloVectores, input: textos }, senal);
  const v = Array.isArray(j?.data) ? [...j.data].sort((x, y) => x.index - y.index).map((d) => d.embedding) : [];
  if (v.length !== textos.length || !v.every((x) => Array.isArray(x) && x.every((n: unknown) => typeof n === 'number'))) throw new ErrorIA('El servidor no ha devuelto vectores válidos.');
  return v;
}

export async function listarModelos(a: AjustesIA, clave: string): Promise<string[]> {
  const j = await pedir(a, clave, '/models', null);
  return Array.isArray(j?.data) ? j.data.map((m: { id: unknown }) => String(m.id)) : [];
}
