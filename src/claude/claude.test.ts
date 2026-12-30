import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DATOS_NUEVO, proyectoEjemplo } from '../dominio/plantillas';
import type { Mensaje, Proyecto } from '../dominio/tipos';
import type { Claude, Turno } from './plataforma';
import { avisoTope } from './tope';

/** Cuenta de mentira, compartida por los «dispositivos» de cada prueba. */
function cuenta() {
  const datos = new Map<string, Record<string, unknown>>(), archivos = new Map<string, Blob>();
  let caida = false;
  const copia = (x: unknown) => JSON.parse(JSON.stringify(x));
  const vigila = () => { if (caida) throw { code: 'unavailable', message: '' }; };
  const foto = (ruta: string) => ({ exists: datos.has(ruta), id: ruta.split('/').pop()!, data: () => datos.get(ruta), metadata: { fromCache: false } });
  const use = async (n: string) => ({
    db: { collection: (c: string) => ({
      doc: (id: string) => ({ get: async () => { vigila(); return foto(`${c}/${id}`); }, set: async (d: unknown) => { vigila(); const t = JSON.stringify(d); if (t.length > 256 * 1024) throw { code: 'invalid_argument', message: '' }; datos.set(`${c}/${id}`, copia(d)); }, delete: async () => { vigila(); datos.delete(`${c}/${id}`); } }),
      get: async () => { vigila(); return { docs: [...datos.keys()].filter((k) => k.startsWith(`${c}/`) && !k.slice(c.length + 1).includes('/')).map(foto), metadata: { fromCache: false } }; },
    }) },
    user: { id: async () => 'u1' },
    assets: { upload: async (b: Blob) => { const id = `a${archivos.size}`; archivos.set(id, b); return { id }; }, delete: async (id: string) => archivos.delete(id) },
  })[n] ?? null;
  return { datos, archivos, use, caer: (x: boolean) => { caida = x; } };
}
/** Abre la app como en un dispositivo nuevo, con su propio almacén. */
async function dispositivo(c: ReturnType<typeof cuenta>, almacen = new IDBFactory()) {
  vi.resetModules(); vi.stubGlobal('indexedDB', almacen); vi.stubGlobal('window', { claude: { use: c.use } });
  vi.stubGlobal('document', { addEventListener() {}, visibilityState: 'visible' }); vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('fetch', async (u: string) => new Response(c.archivos.get(u.replace('/_blob/', '')) ?? null, { status: c.archivos.has(u.replace('/_blob/', '')) ? 200 : 404 }));
  const nube = await import('./nube'), bd = await import('../datos/bd');
  await nube.iniciarNube();
  return { ...nube, ...bd, almacen, proyectos: async () => (await bd.bd()).getAll('proyectos') };
}
const msj = (p: Proyecto, id: string): Mensaje => ({ id, proyectoId: p.id, fecha: '2026-12-24T10:00:00Z', autor: 'usuario', texto: id, citas: [], riesgos: [], confianza: null, motivoConfianza: '', modelo: null, avisos: [] });

describe('copia en la cuenta de Claude', () => {
  let c: ReturnType<typeof cuenta>, p: Proyecto;
  beforeEach(() => { c = cuenta(); p = proyectoEjemplo(DATOS_NUEVO); vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it('recupera proyecto, mensajes y fotos en otro dispositivo', async () => {
    const a = await dispositivo(c); await a.guardarProyecto(p, 0); await a.guardarBlob(p.id, 'f', new Blob([new Uint8Array([1, 2, 250])], { type: 'image/png' })); await (await a.bd()).put('mensajes', msj(p, 'hola')); await a.reintentar();
    expect(a.useNube.getState().fase).toBe('ok');
    const b = await dispositivo(c); expect((await b.proyectos())[0]).toEqual({ ...p, revision: 1 }); expect(await (await b.bd()).getAll('mensajes')).toHaveLength(1);
    await b.traerArchivo('f'); expect([...new Uint8Array(await (await b.leerBlob('f'))!.arrayBuffer())]).toEqual([1, 2, 250]);
  });
  it('parte lo que no cabe en un registro y no deja partes viejas', async () => {
    const a = await dispositivo(c), ruido = () => Array.from({ length: 9 }, () => { const u = new Uint8Array(30_000); crypto.getRandomValues(u); return Array.from(u, (x) => String.fromCharCode(33 + (x % 90))).join(''); }).join('');
    const grande = ruido(); await a.guardarProyecto({ ...p, vivienda: { ...p.vivienda, notas: grande } }, 0); await a.reintentar();
    const n = [...c.datos.keys()].filter((k) => k.includes('/partes/')).length; expect(n).toBeGreaterThan(1);
    const b = await dispositivo(c); expect((await b.proyectos())[0].vivienda.notas).toBe(grande);
    await b.guardarProyecto({ ...p, vivienda: { ...p.vivienda, notas: '' } }, 1); await b.reintentar(); expect([...c.datos.keys()].some((k) => k.includes('/partes/'))).toBe(false);
  });
  it('un borrado llega al otro dispositivo; una lectura fallida no borra nada', async () => {
    const a = await dispositivo(c); await a.guardarProyecto(p, 0); await a.guardarBlob(p.id, 'f', new Blob(['x'], { type: 'image/png' })); await a.reintentar();
    const b = await dispositivo(c), almB = b.almacen;
    c.caer(true); const b2 = await dispositivo(c, almB); expect(await b2.proyectos()).toHaveLength(1); expect(b2.useNube.getState().fase).toBe('error'); c.caer(false);
    const a2 = await dispositivo(c, a.almacen); await a2.borrarProyecto(p.id); await a2.reintentar(); expect(c.archivos.size).toBe(0);
    const b3 = await dispositivo(c, almB); expect(await b3.proyectos()).toHaveLength(0);
  });
  it('si la cuenta aparece vacía, conserva lo local', async () => { const a = await dispositivo(c); await a.guardarProyecto(p, 0); await a.reintentar(); c.datos.clear(); const a2 = await dispositivo(c, a.almacen); expect(await a2.proyectos()).toHaveLength(1); });
  it('con cambios en dos dispositivos conserva los dos', async () => {
    const a = await dispositivo(c); await a.guardarProyecto(p, 0); await a.reintentar();
    const b = await dispositivo(c); await b.guardarProyecto({ ...p, nombre: 'Desde B' }, 1); await b.reintentar();
    const a2 = await dispositivo(c, a.almacen); expect((await a2.proyectos())[0].nombre).toBe('Desde B');
    // B sigue abierto y A cambia también, sin haberse visto.
    await a2.guardarProyecto({ ...p, nombre: 'Desde A' }, 2); await a2.reintentar();
    const almB = b.almacen; vi.stubGlobal('indexedDB', almB); vi.resetModules(); const { guardarProyecto } = await import('../datos/bd'); await guardarProyecto({ ...p, nombre: 'B otra vez' }, 2);
    const b2 = await dispositivo(c, almB); expect((await b2.proyectos()).map((x) => x.nombre).sort()).toEqual(['B otra vez (copia)', 'Desde A']);
  });
});

describe('Claude como copiloto', () => {
  const p = proyectoEjemplo(DATOS_NUEVO);
  const pedir = async (pregunta: string, responde: (t: Turno[]) => string, extra = {}) => {
    const { responder } = await import('../ia/asistente'), { AJUSTES_IA } = await import('../ia/proveedor');
    const claude = vi.fn(async (t: Turno[]) => ({ text: responde(t), truncated: false })) as unknown as Claude;
    return { claude: claude as unknown as ReturnType<typeof vi.fn>, m: await responder({ pregunta, proyecto: p, documentos: [], historial: [], ajustes: AJUSTES_IA, clave: '', claude, ...extra }) };
  };
  const fuente = (t: Turno[], s: string) => new RegExp(`\\[(\\d+)\\] [^\\n]*${s}`).exec(t.at(-1)!.content)![1];

  it('recibe el proyecto entero y sus citas se conservan', async () => {
    const { m, claude } = await pedir('¿Qué me falta en el baño?', (t) => `Revisa los avisos [${fuente(t, 'Revisión automática')}].`);
    const t = claude.mock.calls[0][0] as Turno[]; expect(t[0].role).toBe('user'); expect(t.at(-1)!.role).toBe('user'); expect(t.at(-1)!.content).toContain('Qué hay en cada estancia'); expect(JSON.stringify(t).length).toBeLessThan(120_000);
    expect(m).toMatchObject({ modelo: 'Claude', confianza: 'alta' }); expect(m.citas).toHaveLength(1);
  });
  it('avisa de cifras que no están en las fuentes', async () => { const { m } = await pedir('¿Qué cable pongo en el horno?', () => 'Pon cable de 77 mm² [1].'); expect(m.confianza).toBe('baja'); expect(m.avisos.join()).toContain('77 mm²'); });
  it('las acciones se separan del texto y las que no entiende se avisan', async () => {
    const { m } = await pedir('Pon una lámpara de pie en el salón y tira el tabique', () => 'Te pongo la lámpara.\n```acciones\n[{"accion":"anadir","mueble":"lampara-pie","estancia":"salón"},{"accion":"demoler","pared":"x"}]\n```');
    const r = m as unknown as { ordenes?: { accion: string }[] }; expect(m.texto).toBe('Te pongo la lámpara.'); expect(r.ordenes).toHaveLength(1); expect(r.ordenes![0].accion).toBe('anadir'); expect(m.avisos.join(' ')).toContain('No he podido aplicar una parte');
  });
  it('un bloque roto o cortado no se enseña ni se aplica', async () => {
    const { separarAcciones } = await import('../ia/asistente'); const r = separarAcciones('Voy.\n```acciones\n[{"accion":"insta'); expect(r).toEqual({ texto: 'Voy.', ordenes: [], malas: 1 });
  });
  it('sin ninguna cita, la confianza es baja', async () => { const { m } = await pedir('¿Cómo lijo una pared?', () => '**Orientación general, sin fuente:** lija en círculos.'); expect(m.confianza).toBe('baja'); expect(m.motivoConfianza).toContain('sin ninguna fuente'); });
  it('al llegar al límite del plan lo dice, no insiste y responde con las fuentes', async () => {
    const f = vi.fn(async () => { throw { code: 'rate_limited', reason: 'usage_limit', message: '' }; }), { m } = await pedir('¿A qué distancia de la ducha puede ir un enchufe?', () => '', { claude: f });
    expect(f).toHaveBeenCalledTimes(1); expect(m.modelo).toBeNull(); expect(m.avisos[0]).toContain('límite de uso de tu plan'); expect(m.citas.length).toBeGreaterThan(0);
  });
  it('avisa antes del tope diario', () => { expect(avisoTope(5, 15)).toBeNull(); expect(avisoTope(12, 15)).toContain('quedan 3'); expect(avisoTope(14, 15)).toContain('queda 1 pregunta'); expect(avisoTope(15, 15)).toContain('hasta mañana'); });
});
