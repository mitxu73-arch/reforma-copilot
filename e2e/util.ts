import { expect, type Page } from '@playwright/test';

export async function crear(page: Page, ejemplo: boolean) {
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  if (ejemplo) await page.getByRole('radio', { name: /piso de ejemplo/ }).check();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('button', { name: 'Crear proyecto' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /Lo entiendo/ }).check();
  await page.getByRole('button', { name: 'Crear proyecto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: ejemplo ? 'Resumen' : 'Plano' })).toBeAttached();
  return errores;
}
export const ir = async (page: Page, v: string) => { await page.evaluate((x) => { location.hash = `#/${x}`; }, v); };
export const guardado = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeAttached();

/** Lee el proyecto directamente de IndexedDB. */
export const leerProyecto = (page: Page) => page.evaluate(() => new Promise<any>((ok) => { const r = indexedDB.open('reforma-copilot'); r.onsuccess = () => { const q = r.result.transaction('proyectos').objectStore('proyectos').getAll(); q.onsuccess = () => { ok(q.result.at(-1)); r.result.close(); }; }; }));

/** PDF mínimo válido con texto, para no depender de archivos externos. */
export function pdf(lineas: string[]): Buffer {
  const flujo = `BT /F1 12 Tf 50 780 Td 16 TL ${lineas.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`).join(' ')} ET 50 50 495 600 re S`;
  const obj = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>', `<</Length ${flujo.length}>>stream\n${flujo}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'];
  let s = '%PDF-1.4\n'; const pos: number[] = [];
  obj.forEach((o, i) => { pos.push(s.length); s += `${i + 1} 0 obj${o}endobj\n`; });
  const x = s.length; s += `xref\n0 6\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(s, 'latin1');
}
