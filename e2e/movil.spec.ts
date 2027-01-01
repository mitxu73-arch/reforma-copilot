import { expect, test } from '@playwright/test';
import { crear, ir, leerProyecto } from './util';

const VISTAS = ['resumen', 'plano', '3d', 'electricidad', 'fontaneria', 'presupuesto', 'presupuesto/compras', 'presupuesto/muebles', 'presupuesto/gremios', 'instalaciones/luz', 'instalaciones/agua', 'rayosx', 'obra', 'documentos', 'ajustes'];
test('ninguna pantalla se desborda a lo ancho', async ({ page }) => {
  await crear(page, true);
  for (const v of VISTAS) { await ir(page, v); await page.waitForTimeout(300); expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.getElementById('vista')!.scrollWidth) - screen.width), v).toBeLessThanOrEqual(0); expect(await page.evaluate(() => innerWidth), v).toBe(page.viewportSize()!.width); }
});
test('dibujar una pared con el dedo y navegar por el menú', async ({ page }) => {
  await crear(page, false); await page.getByText('Dibujar paredes').click(); const z = (await page.locator('.zona').boundingBox())!;
  await page.touchscreen.tap(z.x + 80, z.y + 250); await page.touchscreen.tap(z.x + 300, z.y + 250); await expect.poll(async () => (await leerProyecto(page)).paredes.length).toBe(1);
  await page.getByRole('button', { name: 'Más' }).click(); await page.getByRole('dialog').getByRole('link', { name: 'Presupuesto' }).click(); await expect(page.getByRole('heading', { level: 1, name: 'Presupuesto' })).toBeVisible(); await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Preguntar al copiloto' }).click(); await page.getByLabel('Tu pregunta').fill('sección del cable del horno'); await page.getByRole('button', { name: 'Enviar' }).click(); await expect(page.getByRole('article')).toContainText('6 mm²');
});
