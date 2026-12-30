/** Preguntas como las haría una persona, con el dato que debe aparecer en la respuesta. */
import { describe, expect, it, vi } from 'vitest';
import { DATOS_NUEVO, proyectoVacio } from '../dominio/plantillas';
import { NO_LO_SE, responder } from './asistente';
import { AJUSTES_IA } from './proveedor';

vi.stubGlobal('location', { origin: 'http://prueba' });
const pedir = (pregunta: string) => responder({ pregunta, proyecto: proyectoVacio(DATOS_NUEVO), documentos: [], historial: [], ajustes: AJUSTES_IA, clave: '' });

describe('preguntas habituales con la guía incluida', () => {
  it.each([
    ['sección del cable del horno', '6 mm²'],
    ['¿Qué cable pongo para los enchufes?', '2,5 mm²'],
    ['¿Qué automático lleva la lavadora?', '20 A'],
    ['¿Cuántos puntos de luz caben en un circuito?', '30 puntos'],
    ['¿A qué distancia de la ducha puedo poner un enchufe?', '0,6 m'],
    ['¿Cuántos enchufes necesito en el salón?', '6 m²'],
    ['¿Qué diámetro tiene el desagüe del inodoro?', '100 mm'],
    ['pendiente del desagüe del lavabo', '2,5 %'],
    ['¿Qué tubería de agua necesita la ducha?', '12 mm'],
    ['¿Es mejor PEX o cobre?', 'PEX'],
    ['¿Cómo sé si un muro es de carga?', 'planos'],
    ['¿Puedo mover la caldera de gas?', 'habilitada'],
    ['¿Necesito licencia para tirar un tabique?', 'ayuntamiento'],
    ['¿Puede haber amianto en mi casa?', 'RERA'],
  ])('%s', async (p, dato) => expect((await pedir(p)).texto).toContain(dato));

  it.each(['¿Qué tiempo hará mañana?', '¿Cuánto pesa un piano?', '¿Quién ganó la liga?'])('no inventa: %s', async (p) => expect((await pedir(p)).texto).toContain(NO_LO_SE));
});
