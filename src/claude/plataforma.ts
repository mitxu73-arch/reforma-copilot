/**
 * Versión que se abre dentro de Claude (`vite build --mode claude`).
 * La página que la contiene ofrece `window.claude.use(nombre)`; devuelve null si esa función no está disponible.
 */
export const EN_CLAUDE = import.meta.env.MODE === 'claude';

export interface ErrorPlataforma { code: string; message: string; text?: string; reason?: string }
export interface Turno { role: 'user' | 'assistant'; content: string }
export interface OpcionesClaude { onText?: (x: { text: string }) => void; signal?: AbortSignal; images?: Blob[]; cache?: false }
export interface Claude {
  (entrada: Turno[], opciones?: OpcionesClaude): Promise<{ text: string; truncated: boolean }>;
  limits(): Promise<{ images?: { maxCount: number; mediaTypes: string[] } }>;
}
export interface FotoFija { exists: boolean; id: string; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
export interface RefDoc { get(): Promise<FotoFija>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
export interface Coleccion { doc(id: string): RefDoc; get(): Promise<{ docs: FotoFija[]; metadata: { fromCache: boolean } }> }
interface Funciones {
  sample: Claude;
  db: { collection(ruta: string): Coleccion };
  assets: { upload(b: Blob): Promise<{ id: string }>; delete(id: string): Promise<unknown> };
  user: { id(): Promise<string | null> };
  downloads: { save(x: { filename: string; data: Blob }): Promise<unknown> };
}
export async function usar<K extends keyof Funciones>(nombre: K): Promise<Funciones[K] | null> {
  const c = (window as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  try { return ((await c?.use?.(nombre)) as Funciones[K] | undefined) ?? null; } catch { return null; }
}
export const codigo = (e: unknown) => String((e as ErrorPlataforma | null)?.code ?? '');

/** Mensajes para la persona, según el código. Nunca se reintenta solo. */
export function textoErrorClaude(e: unknown): string {
  const x = e as ErrorPlataforma;
  switch (codigo(e)) {
    case 'not_granted': return 'No has dado permiso para usar Claude en esta página. Recárgala y acepta cuando lo pida.';
    case 'rate_limited': return x.reason === 'usage_limit' ? 'Has llegado al límite de uso de tu plan de Claude. No lo vuelvo a intentar solo: pregunta otra vez cuando se renueve. Si Claude te ofrece uso extra de pago, no hace falta que lo aceptes.' : 'Claude no admite más preguntas por ahora: puede ser el límite de tu plan o que haya muchas seguidas. No lo vuelvo a intentar solo; prueba más tarde.';
    case 'session_expired': return 'Tu sesión de Claude ha caducado. Vuelve a entrar en Claude.';
    case 'refused': return 'Claude no ha querido responder a esta pregunta. Prueba a plantearla de otra forma.';
    case 'prompt_too_large': return 'La pregunta lleva demasiado texto. Acórtala.';
    case 'image_rejected': case 'images_unavailable': return 'Claude no ha podido ver la foto. Prueba con otra o pregunta sin ella.';
    case 'sampling_disabled': case 'not_declared': case 'capability_disabled': case 'capability_removed': return 'Claude no está disponible aquí con tu cuenta.';
    default: return 'No se ha podido hablar con Claude. Comprueba la conexión y vuelve a intentarlo.';
  }
}
