import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { crear, ir } from './util';

for (const tema of ['light', 'dark'] as const) test(`WCAG 2 A y AA sin fallos automáticos, tema ${tema}`, async ({ page }) => {
  await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' });
  const revisar = async (donde: string) => { const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze(); expect(r.violations.map((v) => `${donde}: ${v.id} → ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]); };
  await page.goto('/'); await page.getByRole('button', { name: 'Siguiente' }).waitFor(); await revisar('portada'); await crear(page, true);
  for (const v of ['resumen', 'plano', '3d', 'electricidad', 'fontaneria', 'presupuesto', 'presupuesto/compras', 'presupuesto/muebles', 'presupuesto/gremios', 'instalaciones/luz', 'instalaciones/agua', 'rayosx', 'obra', 'documentos', 'ajustes']) { await ir(page, v); await page.waitForTimeout(400); await revisar(v); }
  await ir(page, 'presupuesto/compras'); await page.locator('details summary').first().click(); await page.getByRole('button', { name: 'Importar precios' }).click(); await revisar('importar'); await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: 'Preguntar al copiloto' }).click(); await page.getByLabel('Tu pregunta').fill('¿A qué distancia de la ducha puede ir un enchufe?'); await page.getByRole('button', { name: 'Enviar' }).click(); await page.getByRole('article').waitFor(); await revisar('copiloto');
});

// La vista 3D va por software en las pruebas y es lenta: por eso va aparte.
for (const tema of ['light', 'dark'] as const) test(`diseño: WCAG 2 A y AA en todos los paneles, tema ${tema}`, async ({ page }) => {
  test.slow(); await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' });
  const revisar = async (donde: string) => { const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze(); expect(r.violations.map((v) => `${donde}: ${v.id} → ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]); };
  await crear(page, true); await ir(page, '3d'); for (const h of ['Diseñar', 'Estilo', 'Muebles', 'Colores', 'Ajustes', 'Luz']) { if (h === 'Luz') await page.getByRole('button', { name: 'Cerrar panel' }).click(); await page.getByRole('button', { name: h, exact: true }).click(); await page.waitForTimeout(250); await revisar(h); }
  const boton = (n: string) => page.getByRole('button', { name: n, exact: true }); await boton('Muebles').click(); await page.locator('.catalogo button', { hasText: 'Mecedora' }).click(); for (const h of ['Modelo', 'Color', 'Medidas']) { await boton(h).click(); await page.waitForTimeout(250); await revisar(`mueble, ${h}`); }
  await boton('Modelo').click(); await page.getByRole('button', { name: /Verlo sobre una foto/ }).click(); await revisar('foto, inicio'); await page.getByLabel('Elegir una foto').setInputFiles({ name: 'sala.png', mimeType: 'image/png', buffer: await page.locator('.zona').screenshot() }); await expect(page.locator('.enfoto canvas')).toBeVisible(); await revisar('foto, mueble puesto');
});
