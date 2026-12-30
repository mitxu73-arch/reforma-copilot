/** Fotos del usuario que solo se usan en pantalla: no salen del dispositivo ni se guardan en el proyecto. */
export interface FotoLeida { url: string; w: number; h: number }
/** Se reduce antes de usarla: las de móvil ocupan demasiada memoria. */
export async function leerFoto(f: File): Promise<FotoLeida> {
  const u = URL.createObjectURL(f);
  try { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); return { url: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height }; } finally { URL.revokeObjectURL(u); }
}
