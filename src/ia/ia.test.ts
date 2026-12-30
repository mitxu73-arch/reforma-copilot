import { afterEach, describe, expect, it, vi } from 'vitest';
import { DATOS_NUEVO, proyectoEjemplo } from '../dominio/plantillas';
import type { Documento } from '../dominio/tipos';
import { responder, verificar } from './asistente';
import { trocear } from './indice';
import { AJUSTES_IA, chatear, esLocal } from './proveedor';

const p = proyectoEjemplo(DATOS_NUEVO);
const doc = (nombre: string, texto: string): Documento => ({ id: nombre, proyectoId: p.id, nombre, tipo: 'texto', fecha: '', blobId: null, paginas: null, fragmentos: trocear([{ texto, pagina: 7 }]) });
const manual = doc('manual-termo.pdf', '3.2 Montaje del termo\nEl termo debe fijarse a un muro resistente con dos tacos metálicos. Deje 50 cm libres por debajo para el mantenimiento.\n\n4 Garantía\nLa garantía cubre el calderín durante 5 años.');
const pedir = (pregunta: string, extra = {}) => responder({ pregunta, proyecto: p, documentos: [manual], historial: [], ajustes: AJUSTES_IA, clave: '', ...extra });
const conModelo = { ajustes: { ...AJUSTES_IA, activo: true, modelo: 'm' } };
const respondeModelo = (content: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }))));
vi.stubGlobal('location', { origin: 'http://prueba' });
afterEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('location', { origin: 'http://prueba' }); });

describe('troceado', () => {
  it('recuerda sección y página', () => expect(manual.fragmentos.map((f) => [f.seccion, f.pagina])).toEqual([['3.2 Montaje del termo', 7], ['4 Garantía', 7]]));
  it('no pierde texto en líneas larguísimas', () => expect(trocear([{ texto: 'x'.repeat(5000), pagina: null }]).reduce((s, f) => s + f.texto.length, 0)).toBe(5000));
});

describe('respuestas sin modelo', () => {
  it('no se salta pasos cortos', async () => { const r = await pedir('¿Qué hago primero en la reforma?', { documentos: [] }); for (const x of ['3. Tabiques.', '7. Alicatados.', '8. Pintura.', '9. Suelos.']) expect(r.texto).toContain(x); });
  it('cita el documento y la sección', async () => {
    const r = await pedir('¿Cuántos años dura la garantía del calderín?');
    expect(r.texto).toContain('5 años'); expect(r.citas[0]).toMatchObject({ documento: 'manual-termo.pdf', seccion: '4 Garantía', pagina: 7 }); expect(r.confianza).not.toBe('ninguna');
  });
  it.each(['¿Quién ganó el mundial de fútbol de 1998?', '¿Qué marca de caldera de biomasa me recomiendas?', 'capital de Australia', '???', '¿Cuánto pesa un elefante?'])('dice que no lo sabe: %s', async (q) => {
    const r = await pedir(q); expect(r.texto).toMatch(/^No lo sé/); expect(r.confianza).toBe('ninguna'); expect(r.citas).toEqual([]);
  });
  it.each([['¿Qué cable lleva el horno?', '6 mm²'], ['¿Qué pendiente debe tener el desagüe del lavabo?', '2,5 %'], ['¿A qué distancia de la ducha puedo poner un enchufe?', '0,6 m'], ['¿Cuántos metros tiene el baño?', 'Baño: superficie útil']])('%s', async (q, t) => {
    const r = await pedir(q); expect(r.texto).toContain(t); expect(r.citas.length).toBeGreaterThan(0);
  });
  it('avisa del riesgo aunque no sepa la respuesta', async () => expect((await pedir('¿Puedo derribar el muro de carga con dinamita?')).riesgos.map((r) => r.id)).toContain('estructura'));
  it('la guía sola nunca da confianza alta', async () => expect((await pedir('bote sifónico', { documentos: [] })).confianza).toBe('media'));
});

describe('comprobación del modelo', () => {
  it('acepta una respuesta citada', async () => { respondeModelo('La garantía es de 5 años [1].'); const r = await pedir('¿Cuántos años dura la garantía del calderín?', conModelo); expect(r.modelo).toBe('m'); expect(r.avisos).toEqual([]); expect(r.citas).toHaveLength(1); });
  it('descarta una respuesta sin citas', async () => { respondeModelo('Seguro que son 20 años.'); const r = await pedir('¿Cuántos años dura la garantía del calderín?', conModelo); expect(r.texto).not.toContain('20 años'); expect(r.modelo).toBeNull(); });
  it('señala cifras y citas inventadas', () => {
    const c = [{ n: 1, documento: 'd', seccion: 's', pagina: null, texto: 'Automático de 3.450 W y 16 A', origen: 'documento' as const, url: null }];
    const v = verificar('Usa 25 A [1] con 3450 W [9].', c, ''); expect(v.cifrasDudosas).toBe(true); expect(v.avisos.join()).toContain('25 a'); expect(v.avisos.join()).not.toContain('3450'); expect(v.texto).not.toContain('[9]');
  });
  it('si el servidor falla, responde con las fuentes', async () => { vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('x'); })); const r = await pedir('garantía del calderín', conModelo); expect(r.texto).toContain('5 años'); expect(r.avisos.join()).toContain('No hay conexión'); });
  it('sin fuentes no llega a llamar al modelo', async () => { const f = vi.fn(); vi.stubGlobal('fetch', f); await pedir('capital de Australia', conModelo); expect(f).not.toHaveBeenCalled(); });
  it('no envía la clave sin cifrar a internet', async () => { const f = vi.fn(); vi.stubGlobal('fetch', f); await expect(chatear({ ...AJUSTES_IA, url: 'http://ejemplo.com/v1' }, 'secreta', [])).rejects.toThrow('sin cifrar'); expect(f).not.toHaveBeenCalled(); });
  it('distingue direcciones locales', () => { expect(esLocal('http://192.168.1.5:11434/v1')).toBe(true); expect(esLocal('https://10.evil.com/v1')).toBe(false); });
});
