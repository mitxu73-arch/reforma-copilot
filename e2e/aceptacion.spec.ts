import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { crear, guardado, ir, leerProyecto, pdf } from './util';

test('subir plano, calibrar, dibujar paredes, habitación, puerta e instalaciones; deshacer y recargar', async ({ page }) => {
  const errores = await crear(page, false);
  await page.getByLabel('Foto o PDF del plano').setInputFiles({ name: 'plano.pdf', mimeType: 'application/pdf', buffer: pdf(['Plano']) });
  await expect(page.getByText('Toca los dos extremos de una medida')).toBeVisible();
  const z = (await page.locator('.zona').boundingBox())!, en = (x: number, y: number) => page.mouse.click(z.x + z.width * x, z.y + z.height * y);
  await en(0.35, 0.5); await en(0.65, 0.5);
  await page.getByLabel('Medida real (m)').fill('6,5');
  await page.getByRole('button', { name: 'Aplicar escala' }).click();
  await expect(page.getByRole('dialog')).toBeHidden(); await guardado(page);
  let p = await leerProyecto(page);
  expect(p.fondo.calibrado).toBe(true);

  await page.getByRole('button', { name: 'Pared', exact: true }).click();
  await en(0.3, 0.3); await en(0.6, 0.3); await en(0.6, 0.7); await en(0.3, 0.7); await en(0.3, 0.3);
  await page.keyboard.press('Escape'); await guardado(page);
  p = await leerProyecto(page); expect(p.paredes).toHaveLength(4);
  // El imán cierra el contorno exactamente en el punto inicial y mantiene ángulos rectos.
  expect(p.paredes[3].b).toEqual(p.paredes[0].a); expect(p.paredes[0].a.y).toBe(p.paredes[0].b.y);

  await page.getByRole('button', { name: 'Habitación', exact: true }).click(); await en(0.3, 0.3); await en(0.6, 0.7);
  await page.getByLabel('Nombre', { exact: true }).fill('Baño nuevo'); await page.getByLabel('Tipo').selectOption('bano');
  await page.getByRole('button', { name: 'Puerta' }).click(); await en(0.45, 0.3);
  await page.getByRole('button', { name: 'Enchufe 16 A' }).click(); await en(0.32, 0.4);
  await page.getByRole('button', { name: 'Agua fría' }).click(); await en(0.35, 0.6); await en(0.5, 0.6); await page.getByRole('button', { name: 'Terminar' }).click();
  await guardado(page); p = await leerProyecto(page);
  expect([p.estancias[0].nombre, p.huecos.length, p.electricos[0].circuito, p.tuberias.length]).toEqual(['Baño nuevo', 1, 'C5', 1]);

  await page.getByRole('button', { name: 'Deshacer', exact: true }).click(); await guardado(page); expect((await leerProyecto(page)).tuberias).toHaveLength(0);
  await page.getByRole('button', { name: 'Rehacer' }).click(); await guardado(page);
  await page.reload(); await expect(page.getByRole('img', { name: /Plano con 4 paredes y 1 habitaciones/ })).toBeAttached();
  expect(errores).toEqual([]);
});

test('arrastrar un mueble desde la paleta y moverlo', async ({ page }) => {
  await crear(page, false); await page.getByText('Dibujar paredes').click(); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sofá' }).dragTo(page.locator('.zona'), { targetPosition: { x: 300, y: 300 } });
  await expect(page.getByRole('heading', { name: 'Mueble' })).toBeVisible(); await guardado(page); const a = (await leerProyecto(page)).muebles[0];
  const z = (await page.locator('.zona').boundingBox())!; await page.mouse.move(z.x + 300, z.y + 300); await page.mouse.down(); await page.mouse.move(z.x + 350, z.y + 330, { steps: 5 }); await page.mouse.move(z.x + 400, z.y + 330, { steps: 5 }); await page.mouse.up(); await guardado(page);
  const b = (await leerProyecto(page)).muebles[0]; expect(b.x).toBeGreaterThan(a.x + 0.3);
  await page.keyboard.press('r'); await page.keyboard.press('ArrowLeft'); await guardado(page); const c = (await leerProyecto(page)).muebles[0]; expect(c.rot).toBe(90); expect(c.x).toBeCloseTo(b.x - 0.05, 3);
});

test('diseño: amueblar, estilo, añadir, cambiar, instalaciones y fases', async ({ page }) => {
  test.slow();
  const errores = await crear(page, true); await ir(page, '3d'); const boton = (n: string) => page.getByRole('button', { name: n, exact: true });
  await expect(page.locator('canvas').first()).toBeVisible(); const antes = (await leerProyecto(page)).muebles.length;
  await boton('Estilo').click(); await page.getByRole('button', { name: /^Nórdico/ }).click(); await expect.poll(async () => (await leerProyecto(page)).estilo).toBe('nordico');
  await boton('Muebles').click(); await page.locator('.catalogo button', { hasText: 'Sillón' }).first().click(); await expect.poll(async () => (await leerProyecto(page)).muebles.length).toBe(antes + 1);
  await boton('Color').click(); await boton('azul').click(); await expect.poll(async () => (await leerProyecto(page)).muebles.at(-1).color).toBeTruthy();
  await boton('Duplicar').click(); await expect.poll(async () => (await leerProyecto(page)).muebles.length).toBe(antes + 2);
  await boton('Quitar').click(); await expect.poll(async () => (await leerProyecto(page)).muebles.length).toBe(antes + 1);
  await boton('Muebles').click(); await page.locator('.catalogo button', { hasText: 'Mecedora' }).click(); const ultimo = async () => (await leerProyecto(page)).muebles.at(-1); await expect.poll(async () => (await ultimo()).modelo).toBe('mecedora');
  await boton('Modelo').click(); await page.locator('.catalogo button', { hasText: 'Envolvente' }).click(); await expect.poll(async () => (await ultimo()).modelo).toBe('huevo');
  await boton('Color').click(); await boton('Cojín').click(); await boton('Terciopelo').click(); await boton('azul').click(); await expect.poll(async () => (await ultimo()).partes?.acento).toBeTruthy(); expect((await ultimo()).acabados.acento).toBe('terciopelo');
  await boton('Medidas').click(); await page.getByLabel('Alto, en centímetros').fill('112'); await page.keyboard.press('Enter'); await expect.poll(async () => (await ultimo()).alto).toBe(1.12); await boton('Quitar').click();
  await boton('Estilo').click(); await boton('Guardar este diseño').click(); await expect.poll(async () => (await leerProyecto(page)).disenos?.length).toBe(1);
  await boton('Cerrar panel').click(); await boton('Luz').click(); await expect(page.getByRole('region', { name: 'Qué es cada color' })).toContainText('Luces'); await boton('Agua').click(); await expect(page.getByRole('region', { name: 'Qué es cada color' })).toContainText('Desagüe'); await boton('Ajustes').click();
  await boton('Antes').click(); await expect(page.getByText('Fase de la obra: Estado actual')).toBeVisible();
  expect(errores).toEqual([]);
});

test('arrastrar del catálogo, jardín y mueble sobre una foto', async ({ page }) => {
  const errores = await crear(page, true); await ir(page, '3d'); const boton = (n: string) => page.getByRole('button', { name: n, exact: true }), n = async () => (await leerProyecto(page)).muebles.length, antes = await n();
  await boton('Muebles').click(); const c = page.locator('.catalogo button').first(); await c.scrollIntoViewIfNeeded(); const a = (await c.boundingBox())!, z = (await page.locator('.zona').boundingBox())!;
  await page.mouse.move(a.x + 30, a.y + 30); await page.mouse.down(); await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 8 }); await page.mouse.up(); await expect.poll(n).toBe(antes + 1);
  await boton('Listo').click(); await boton('Muebles').click(); await boton('Terraza y jardín').click(); await page.locator('.catalogo button', { hasText: 'Césped' }).click(); await expect.poll(n).toBe(antes + 2); await boton('Listo').click();
  await boton('Muebles').click(); await page.getByRole('button', { name: /Verlo sobre una foto/ }).click(); await page.getByLabel('Elegir una foto').setInputFiles({ name: 'sala.png', mimeType: 'image/png', buffer: await page.locator('.zona').screenshot() });
  await expect(page.locator('.enfoto canvas')).toBeVisible(); await page.locator('dialog select').selectOption('sillon/orejero'); const d = page.waitForEvent('download'); await boton('Guardar la imagen').click(); expect((await d).suggestedFilename()).toContain('mueble-en-mi-casa'); expect(errores).toEqual([]);
});

test('muebles: precio propio, ya lo tengo y total', async ({ page }) => {
  await crear(page, true); await ir(page, 'presupuesto/muebles'); const cifra = page.getByText(/^Desde [\d.]+/).first(); await expect(cifra).toBeVisible(); const antes = await cifra.textContent();
  await page.getByLabel(/^Precio de Sofá/).first().fill('950'); await page.keyboard.press('Tab'); await expect.poll(async () => (await leerProyecto(page)).muebles.find((m: any) => m.tipo === 'sofa').precio).toBe(950); await expect(cifra).not.toHaveText(antes!);
  await page.getByLabel(/^Ya tengo: Sofá/).first().check(); await expect.poll(async () => (await leerProyecto(page)).muebles.find((m: any) => m.tipo === 'sofa').tengo).toBe(true);
});

test('el copiloto coloca electricidad y agua cuando se le pide, y se puede deshacer', async ({ page }) => {
  await crear(page, true); const n = async () => { const p = await leerProyecto(page); return p.electricos.length + p.tuberias.length; }, antes = await n();
  await page.getByRole('button', { name: 'Preguntar al copiloto' }).click(); const q = page.getByLabel('Tu pregunta');
  await q.fill('Coloca instalación eléctrica y de fontanería'); await q.press('Enter'); await expect(page.getByRole('button', { name: 'Ver cómo queda' })).toBeVisible(); await expect.poll(n).not.toBe(antes);
  await page.getByRole('article').last().getByRole('button', { name: 'Deshacer' }).click(); await expect.poll(n).toBe(antes);
});

test('chat: cita un PDF subido, reconoce lo que no sabe y apunta la consulta', async ({ page }) => {
  await crear(page, true); await ir(page, 'documentos');
  await page.getByLabel('Documentos', { exact: true }).last().setInputFiles({ name: 'manual-termo.pdf', mimeType: 'application/pdf', buffer: pdf(['3.2 Montaje del termo', 'El termo Acme se fija a un muro resistente con cuatro tornillos de acero de 10 mm.', 'La garantia del calderin es de siete anos desde la compra del aparato.']) });
  await expect(page.getByRole('button', { name: /^manual-termo.pdf PDF, 1 página/ })).toBeVisible();
  await page.getByRole('button', { name: 'Preguntar al copiloto' }).click(); const q = page.getByLabel('Tu pregunta');
  await q.fill('¿Con cuántos tornillos se fija el termo Acme?'); await q.press('Enter');
  const r = page.getByRole('article').last(); await expect(r).toContainText('cuatro tornillos de acero'); await expect(r).toContainText('Confianza alta'); await expect(r).toContainText('manual-termo.pdf, 3.2 Montaje del termo, pág. 1');
  await r.getByRole('button', { name: 'Ver fuente 1' }).first().click(); await expect(page.getByRole('dialog')).toContainText('siete anos'); await page.keyboard.press('Escape');
  await q.fill('¿Quién ganó el mundial de 1998?'); await q.press('Enter'); await expect(page.getByRole('article').last()).toContainText('No lo sé');
  await page.getByRole('button', { name: /No lo sé: consultar/ }).click(); await guardado(page); expect((await leerProyecto(page)).tareas.some((t: any) => t.titulo.includes('mundial'))).toBe(true);
  await page.reload(); await page.getByRole('button', { name: 'Preguntar al copiloto' }).click(); await expect(page.getByRole('article')).toHaveCount(2);
});

test('chat con un modelo compatible con OpenAI: envía las fuentes y vigila las cifras', async ({ page }) => {
  let cuerpo: any, cab = '';
  await page.route('http://localhost:11434/v1/**', async (ruta) => {
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (ruta.request().method() === 'OPTIONS') return ruta.fulfill({ headers: h });
    if (ruta.request().url().endsWith('/models')) return ruta.fulfill({ headers: h, json: { data: [{ id: 'llama-prueba' }] } });
    cuerpo = ruta.request().postDataJSON(); cab = ruta.request().headers().authorization; return ruta.fulfill({ headers: h, json: { choices: [{ message: { content: 'El diferencial debe ser de 30 mA [1] y de 63 A [1].' } }] } });
  });
  await crear(page, true); await ir(page, 'ajustes'); await page.getByLabel('Usar un modelo de IA').check(); await page.getByLabel('Clave (si el servidor la pide)').fill('clave-de-prueba');
  await page.getByRole('button', { name: 'Probar conexión' }).click(); await expect(page.getByText('Conectado. 1 modelos')).toBeVisible(); await page.getByLabel('Modelo para responder').fill('llama-prueba'); await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.getByRole('button', { name: 'Preguntar al copiloto' }).click(); await page.getByLabel('Tu pregunta').fill('¿Qué es un diferencial?'); await page.getByLabel('Tu pregunta').press('Enter');
  const r = page.getByRole('article').last(); await expect(r).toContainText('30 mA'); await expect(r).toContainText('63 a'); await expect(r).toContainText('Confianza baja');
  expect(cab).toBe('Bearer clave-de-prueba'); expect(JSON.stringify(cuerpo.messages)).toContain('FUENTES'); await guardado(page);
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar proyecto' }).click()]); expect(readFileSync(await d.path(), 'utf8')).not.toContain('clave-de-prueba');
});

test('presupuesto editable, CSV, PDF y gastos', async ({ page }) => {
  await crear(page, true); await ir(page, 'presupuesto'); const total = page.locator('.cifra').first(), antes = await total.textContent();
  await page.getByLabel(/^Material de Suelo laminado/).fill('45,5'); await expect(total).not.toHaveText(antes!); await page.getByLabel('Hago yo: Alicatado de baño').check(); await expect(page.locator('.cifra').nth(2)).not.toHaveText('0 €');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]), t = readFileSync(await csv.path(), 'utf8'); expect(t).toContain('Suelo laminado con rodapié;m²;'); expect(t).toContain(';45,5;');
  const [doc] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF' }).click()]); expect(readFileSync(await doc.path()).subarray(0, 5).toString()).toBe('%PDF-');
  await page.getByRole('tab', { name: 'Gastos reales' }).click(); await page.getByLabel('Concepto').fill('Pintura'); await page.getByLabel('Importe con IVA').fill('120,50'); await page.getByRole('button', { name: 'Guardar gasto' }).click(); await expect(page.getByText('120,50 €')).toBeVisible();
});

test('plan de obra: completar, calendario, fotos y comparador', async ({ page }) => {
  await crear(page, true); await ir(page, 'obra'); await page.getByRole('tab', { name: 'Todas las tareas' }).click(); await page.getByLabel(/^Hecha: Medir la vivienda/).check(); await expect(page.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('button', { name: /^Demoler tabiques/ }).click(); await page.getByLabel('Duración (días)').fill('5'); await page.getByRole('checkbox', { name: /Gafas, mascarilla/ }).check(); await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('tab', { name: 'Calendario' }).click(); await expect(page.locator('.gantt .barrita').first()).toBeVisible(); await page.getByRole('tab', { name: 'Fotos' }).click();
  const img = await page.screenshot({ type: 'png' }), f = page.getByLabel('Fotos de la obra'); await page.getByLabel('Momento').selectOption('antes'); await f.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: img }); await expect(page.locator('figure img')).toHaveCount(1);
  await page.getByLabel('Momento').selectOption('despues'); await f.setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: img }); await expect(page.getByRole('heading', { name: 'Comparar antes y después' })).toBeVisible();
});

test('exportar, borrar e importar deja el mismo proyecto', async ({ page }) => {
  await crear(page, true); await ir(page, 'ajustes'); await guardado(page); const a = await leerProyecto(page);
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar proyecto' }).click()]), ruta = await d.path();
  await page.getByRole('button', { name: 'Mis proyectos' }).first().click(); await page.getByRole('button', { name: /^Borrar/ }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Borrar' }).click(); await expect(page.getByText('Paso 1 de 4')).toBeVisible();
  await page.getByLabel('Archivo de proyecto').setInputFiles({ name: 'malo.json', mimeType: 'application/json', buffer: Buffer.from('{}') }); await expect(page.getByRole('alert')).toContainText('no es un proyecto');
  await page.getByLabel('Archivo de proyecto').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: readFileSync(ruta) }); await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible();
  const b = await leerProyecto(page); expect({ ...b, id: 0, revision: 0 }).toEqual({ ...a, id: 0, revision: 0 });
});

test('es instalable y abre sin conexión', async ({ page, context }) => {
  await crear(page, true); const m = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json()); expect(m).toMatchObject({ display: 'standalone', lang: 'es' }); expect(m.icons.some((i: any) => i.sizes === '512x512')).toBe(true);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await guardado(page); await page.waitForTimeout(1500); await context.setOffline(true); await page.reload(); await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible(); await ir(page, 'plano'); await expect(page.getByRole('img', { name: /Plano con/ })).toBeAttached();
});

test('dos pestañas: avisa del conflicto en vez de pisar los cambios', async ({ page, context }) => {
  await crear(page, true); await guardado(page); const otra = await context.newPage(); await otra.goto('/'); await otra.getByLabel('Nombre del proyecto').fill('Desde la otra'); await guardado(otra);
  await page.getByLabel('Nombre del proyecto').fill('Desde esta'); await expect(page.getByRole('alert')).toContainText('otra pestaña'); expect((await leerProyecto(page)).nombre).toBe('Desde la otra');
  await page.getByRole('button', { name: 'Guardar lo mío como copia' }).click(); await expect(page.getByLabel('Nombre del proyecto')).toHaveValue('Desde esta (copia)');
});

test('materiales: lista completa, precio importado y paso al presupuesto', async ({ page }) => {
  const errores = await crear(page, true); await ir(page, 'presupuesto/compras');
  await expect(page.getByText('Base de enchufe 16 A con tierra, tapa y marco', { exact: true })).toBeVisible(); await expect(page.getByText(/materiales no tienen precio/)).toBeVisible();
  const precio = page.getByLabel(/^Precio de Lavabo/); await page.getByRole('button', { name: 'Importar precios' }).click();
  await page.getByLabel(/^O pega aquí/).fill('Producto\tPrecio\nLavabo\t89,90 €\nInodoro con cisterna\t150'); await page.getByLabel('De quién es la tarifa').fill('Tienda de prueba');
  await page.getByRole('button', { name: 'Buscar coincidencias' }).click(); await page.getByRole('button', { name: /^Aplicar 2 precios/ }).click();
  await expect(precio).toHaveValue('89,9'); await expect(page.getByText('Importado: Tienda de prueba').first()).toBeVisible();
  const [f] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV para pedir precio' }).click()]); expect(readFileSync(await f.path(), 'utf8')).toContain('Lavabo;1;ud;1;ud;89,9;Importado: Tienda de prueba');
  await page.getByLabel(/^Precio de Contenedor/).fill('60'); await page.getByRole('button', { name: 'Usar estos precios en el presupuesto' }).click(); await page.getByRole('tab', { name: 'Obra' }).click(); await expect(page.getByText('Material según tu lista de la compra').first()).toBeVisible();
  await guardado(page); await page.reload(); await page.getByRole('tab', { name: 'Materiales' }).click(); await expect(precio).toHaveValue('89,9'); expect(errores).toEqual([]);
});

test('hoy: pasos, foto y siguiente tarea', async ({ page }) => {
  await crear(page, true); await ir(page, 'obra'); await expect(page.getByRole('heading', { name: 'Medir la vivienda y cerrar el plano' })).toBeVisible();
  for (const x of ['Medir cada estancia dos veces', 'Localizar bajante, llave de agua y cuadro', 'Fotografiar todas las paredes']) await page.getByLabel(x).check();
  await page.getByLabel('Foto de cómo va la tarea').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await page.screenshot() }); await expect(page.getByText(/^Foto guardada/)).toBeVisible();
  await page.getByRole('button', { name: 'Tarea terminada' }).click(); await expect(page.getByRole('heading', { name: 'Tramitar permiso municipal y avisar a la comunidad' })).toBeVisible();
  await guardado(page); const p = await leerProyecto(page); expect(p.fotos[0].titulo).toBe('Medir la vivienda y cerrar el plano'); expect(p.tareas.filter((t: any) => t.estado === 'hecha')).toHaveLength(1);
});

test('pedir precio: mensaje, comparar y elegir', async ({ page }) => {
  await crear(page, true); await ir(page, 'presupuesto/gremios'); const s = page.locator('section', { has: page.getByRole('heading', { name: 'Electricidad', exact: true }) });
  await s.getByRole('button', { name: 'Pedir presupuesto' }).click(); await expect(page.getByLabel(/^Mensaje/)).toHaveValue(/Bases de enchufe: \d+/); await page.keyboard.press('Escape');
  for (const [n, e] of [['Luz Uno', '900'], ['Luz Dos', '3000']]) { await s.getByRole('button', { name: 'Apuntar un precio' }).click(); await page.getByLabel('Empresa o persona').fill(n); await page.getByLabel('Precio total').fill(e); await page.getByRole('button', { name: 'Guardar', exact: true }).click(); }
  await expect(s.getByText(/Es mucho más barato/)).toBeVisible(); await s.getByRole('button', { name: 'Elegir este' }).last().click(); await expect(s.getByText('Elegido', { exact: true })).toBeVisible();
  await guardado(page); expect((await leerProyecto(page)).ofertas.find((o: any) => o.elegida).empresa).toBe('Luz Dos');
});

test('instalaciones: códigos, fichas, medidas y modelo elegido', async ({ page }) => {
  await crear(page, true); await ir(page, 'instalaciones/luz'); const b = (n: string | RegExp) => page.getByRole('button', { name: n }).first(), ficha = page.getByRole('region', { name: 'Información' });
  await b(/^E2, Caja/).click(); await expect(ficha.getByText('Cables que llegan')).toBeVisible(); await expect(ficha.getByText(/No está en el plano|no está en el plano/)).toBeVisible(); await ficha.locator('.uniones .detalle').last().click(); await expect(ficha.getByText('Cables que pasan')).toBeVisible();
  await ficha.getByRole('button', { name: 'Cerrar panel' }).click(); await b('Lista').click(); await ficha.getByRole('button', { name: /^E6\s*Enchufe/ }).click(); await ficha.getByRole('button', { name: 'Schuko doble 16 A' }).click(); await expect(ficha.getByLabel('Modelo elegido')).toHaveValue('Schuko doble 16 A');
  await guardado(page); expect((await leerProyecto(page)).electricos.some((e: any) => e.equipo === 'Schuko doble 16 A')).toBe(true);
  await ficha.getByRole('button', { name: 'Medir hasta otra pieza' }).click(); await b(/^E2, Caja/).click(); await expect(ficha.getByText('En línea recta')).toBeVisible();
  await b('Agua').click(); await b('Lista').click(); await ficha.getByRole('button', { name: /Codo/ }).first().click(); await expect(ficha.getByText('Material', { exact: true })).toBeVisible(); await expect(ficha.getByText('90°')).toBeVisible();
});

test('rayos X: tocar un cable avisa y se puede poner sobre una foto', async ({ page }) => {
  await crear(page, true); await ir(page, 'rayosx'); const z = page.locator('.pared svg'), l = z.locator('polyline').first(); await expect(l).toBeAttached();
  const q = await l.evaluate((e) => { const g = e as SVGPolylineElement, a = g.points[0], b = g.points[1], m = g.getScreenCTM()!; return new DOMPoint((a.x + b.x) / 2, (a.y + b.y) / 2).matrixTransform(m).toJSON(); });
  await page.mouse.click(q.x, q.y); await expect(page.getByText(/^Punto a \d+ cm de la esquina/)).toBeVisible(); await expect(page.locator('.nota.error')).toBeVisible();
  await page.getByLabel('Elegir una foto de la pared').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: await page.screenshot() }); await page.getByRole('button', { name: 'Ya están en su sitio' }).click();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Guardar la imagen' }).click()]); expect(d.suggestedFilename()).toBe('rayos-x-pared.jpg');
});

test('película: se graba, se ve y se guarda', async ({ page }) => {
  test.slow(); await crear(page, true); await ir(page, '3d'); await page.locator('.barrab').getByRole('button', { name: 'Foto' }).click({ timeout: 40_000 }); await page.getByRole('button', { name: /^Película de mi reforma/ }).click(); await expect(page.locator('dialog video')).toBeVisible({ timeout: 120_000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Guardar la película' }).click()]); expect(d.suggestedFilename()).toMatch(/-reforma\.(mp4|webm)$/); expect(readFileSync(await d.path()).length).toBeGreaterThan(100_000);
});

test('gafas: aviso sin sensor; paseo sin gafas y salir', async ({ page }) => {
  test.slow(); await crear(page, true); await ir(page, '3d'); await page.getByRole('button', { name: 'Pasear con gafas 3D' }).click({ timeout: 40_000 }); await page.getByRole('button', { name: /^Con el móvil/ }).click(); await expect(page.getByText('Aquí no llega el movimiento del móvil')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /^Pasear sin gafas/ }).click(); await expect(page.locator('.engafas')).toBeVisible(); await expect(page.locator('.barrab')).toHaveCount(0); await page.waitForTimeout(4000);
  await page.getByRole('button', { name: 'Salir' }).click(); await expect(page.locator('.engafas')).toHaveCount(0); await expect(page.locator('.barrab')).toBeVisible();
});
