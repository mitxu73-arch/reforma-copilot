/** Estado de la app: proyecto abierto, historial, autoguardado y ajustes. */
import { produce } from 'immer';
import { create } from 'zustand';
import type { Documento, Mensaje, Proyecto } from '../dominio/tipos';
import { esquemaCompra, nuevoId } from '../dominio/tipos';
import { AJUSTES_IA, type AjustesIA } from '../ia/proveedor';
import { EN_CLAUDE } from '../claude/plataforma';
import { bd, borrarProyecto, ConflictoRevision, guardarProyecto } from './bd';

export type Coleccion = 'paredes' | 'huecos' | 'estancias' | 'electricos' | 'tuberias' | 'muebles' | 'tareas';
export interface Seleccion { col: Coleccion; id: string }
export interface Tostada { id: string; texto: string; tipo: 'ok' | 'error'; accion?: { texto: string; fn: () => void } }
export type Tema = 'sistema' | 'claro' | 'oscuro';
const MAX_HISTORIAL = 100;
const leerSesion = (k: string) => { try { return sessionStorage.getItem(k) ?? ''; } catch { return ''; } };

interface Estado {
  listo: boolean; errorArranque: string | null; proyectos: Proyecto[];
  proyecto: Proyecto | null; pasado: Proyecto[]; futuro: Proyecto[]; seleccion: Seleccion | null;
  guardado: 'ok' | 'pendiente' | 'error' | 'conflicto';
  documentos: Documento[]; mensajes: Mensaje[]; ia: AjustesIA; clave: string; tema: Tema; tostadas: Tostada[]; panelIA: boolean; preguntaIA: string | null;
  iniciar(): Promise<void>; abrir(id: string): Promise<void>; crear(p: Proyecto): Promise<void>; cerrar(): Promise<void>; eliminar(id: string): Promise<void>;
  /** Cambia el proyecto. Con la misma `clave` en menos de 1 s se agrupa en un solo paso de deshacer. */
  editar(fn: (p: Proyecto) => void, clave?: string): void;
  deshacer(): void; rehacer(): void; seleccionar(s: Seleccion | null): void; guardarAhora(): Promise<void>; guardarComoCopia(): Promise<void>;
  avisar(texto: string, tipo?: Tostada['tipo'], accion?: Tostada['accion']): void; quitarTostada(id: string): void;
  ponerDocumentos(d: Documento[]): void; ponerMensajes(m: Mensaje[]): void;
  ajustarIA(a: AjustesIA, clave: string): Promise<void>; ponerTema(t: Tema): void; abrirIA(abierto: boolean, pregunta?: string): void;
}

let temporizador: ReturnType<typeof setTimeout> | undefined;
let ultimaClave: string | undefined, ultimoCambio = 0;
let enCurso: Promise<void> = Promise.resolve();

export const useAlmacen = create<Estado>((set, get) => {
  const programar = () => { set({ guardado: 'pendiente' }); clearTimeout(temporizador); temporizador = setTimeout(() => void get().guardarAhora(), 500); };
  const instalar = (p: Proyecto, documentos: Documento[], mensajes: Mensaje[]) => {
    ultimaClave = undefined;
    revisionGuardada.set(p.id, p.revision);
    set({ proyecto: p, pasado: [], futuro: [], seleccion: null, guardado: 'ok', documentos, mensajes });
    try { localStorage.setItem('rc-ultimo', p.id); } catch { /* almacenamiento bloqueado: no es imprescindible */ }
  };
  return {
    listo: false, errorArranque: null, proyectos: [], proyecto: null, pasado: [], futuro: [], seleccion: null, guardado: 'ok', documentos: [], mensajes: [],
    ia: AJUSTES_IA, clave: '', tema: 'sistema', tostadas: [], panelIA: false, preguntaIA: null,

    async iniciar() {
      try {
        const db = await bd();
        if (EN_CLAUDE) await (await import('../claude/nube')).iniciarNube();
        const [proyectos, ia, clave, tema] = await Promise.all([db.getAll('proyectos'), db.get('ajustes', 'ia'), db.get('ajustes', 'clave'), db.get('ajustes', 'tema')]);
        set({ proyectos, ia: { ...AJUSTES_IA, ...(ia as Partial<AjustesIA> | undefined) }, clave: typeof clave === 'string' ? clave : leerSesion('rc-clave'), tema: (tema as Tema) ?? 'sistema' });
        let ultimo: string | null = null; try { ultimo = localStorage.getItem('rc-ultimo'); } catch { /* almacenamiento bloqueado */ }
        if (ultimo && proyectos.some((p) => p.id === ultimo)) await get().abrir(ultimo);
        // Pide al navegador que no borre los datos si falta espacio.
        void navigator.storage?.persist?.();
      } catch (e) {
        console.error(e);
        set({ errorArranque: 'No se puede acceder al almacenamiento del navegador. Suele pasar en modo privado o con las cookies bloqueadas. Abre la app en una ventana normal e inténtalo de nuevo.' });
      }
      set({ listo: true });
    },
    async abrir(id) {
      const db = await bd(), p = await db.get('proyectos', id);
      if (!p) { get().avisar('Ese proyecto ya no existe.', 'error'); return; }
      // Proyectos guardados antes de que las compras tuvieran precio y envase.
      p.compras = p.compras.map((c) => esquemaCompra.parse(c));
      const [d, m] = await Promise.all([db.getAllFromIndex('documentos', 'proyecto', id), db.getAllFromIndex('mensajes', 'proyecto', id)]);
      instalar(p, d, m.sort((a, b) => a.fecha.localeCompare(b.fecha)));
    },
    async crear(p) {
      await guardarProyecto(p, p.revision);
      set({ proyectos: await (await bd()).getAll('proyectos') });
      await get().abrir(p.id);
    },
    async cerrar() {
      await get().guardarAhora();
      if (get().guardado !== 'ok') { get().avisar('Hay cambios sin guardar. Exporta el proyecto antes de salir.', 'error'); return; }
      try { localStorage.removeItem('rc-ultimo'); } catch { /* no imprescindible */ }
      set({ proyecto: null, pasado: [], futuro: [], seleccion: null, documentos: [], mensajes: [], proyectos: await (await bd()).getAll('proyectos') });
    },
    async eliminar(id) { await borrarProyecto(id); set({ proyectos: get().proyectos.filter((p) => p.id !== id) }); },

    editar(fn, clave) {
      const { proyecto, pasado } = get();
      if (!proyecto) return;
      const nuevo = produce(proyecto, (d) => { fn(d as Proyecto); });
      if (nuevo === proyecto) return;
      const ahora = Date.now(), agrupar = clave !== undefined && clave === ultimaClave && ahora - ultimoCambio < 1000 && pasado.length > 0;
      ultimaClave = clave; ultimoCambio = ahora;
      set({ proyecto: nuevo, pasado: agrupar ? pasado : [...pasado.slice(-MAX_HISTORIAL + 1), proyecto], futuro: [] });
      programar();
    },
    deshacer() {
      const { pasado, proyecto, futuro } = get();
      if (!pasado.length || !proyecto) return;
      ultimaClave = undefined;
      set({ proyecto: pasado[pasado.length - 1], pasado: pasado.slice(0, -1), futuro: [proyecto, ...futuro], seleccion: null });
      programar();
    },
    rehacer() {
      const { pasado, proyecto, futuro } = get();
      if (!futuro.length || !proyecto) return;
      ultimaClave = undefined;
      set({ proyecto: futuro[0], pasado: [...pasado, proyecto], futuro: futuro.slice(1), seleccion: null });
      programar();
    },
    seleccionar: (seleccion) => set({ seleccion }),

    guardarAhora() {
      clearTimeout(temporizador);
      // En serie: dos guardados simultáneos se tomarían por un conflicto entre pestañas.
      enCurso = enCurso.then(async () => {
        const { proyecto, guardado } = get();
        if (!proyecto || guardado === 'ok' || guardado === 'conflicto') return;
        try {
          revisionGuardada.set(proyecto.id, await guardarProyecto(proyecto, revisionGuardada.get(proyecto.id) ?? proyecto.revision));
          if (get().proyecto === proyecto) set({ guardado: 'ok' });
        } catch (e) {
          if (e instanceof ConflictoRevision) set({ guardado: 'conflicto' });
          else { console.error(e); set({ guardado: 'error' }); }
        }
      });
      return enCurso;
    },
    async guardarComoCopia() {
      const p = get().proyecto;
      if (!p) return;
      const { importarProyecto, exportarProyecto } = await import('./intercambio');
      const copia = await importarProyecto(await exportarProyecto({ ...p, nombre: `${p.nombre} (copia)` }));
      set({ proyectos: await (await bd()).getAll('proyectos') });
      await get().abrir(copia.id);
    },
    avisar(texto, tipo = 'ok', accion) {
      const id = nuevoId();
      set({ /* Un aviso nuevo sustituye al anterior: apilados tapan media pantalla del móvil. Los errores se quedan. */ tostadas: [...get().tostadas.filter((t) => t.tipo === 'error').slice(-1), { id, texto, tipo, accion }] });
      setTimeout(() => get().quitarTostada(id), tipo === 'error' ? 10_000 : 5000);
    },
    quitarTostada: (id) => set({ tostadas: get().tostadas.filter((t) => t.id !== id) }),
    ponerDocumentos: (documentos) => set({ documentos }), ponerMensajes: (mensajes) => set({ mensajes }),
    async ajustarIA(ia, clave) {
      const db = await bd();
      await db.put('ajustes', ia, 'ia');
      if (ia.recordarClave && clave) { await db.put('ajustes', clave, 'clave'); sessionStorage.removeItem('rc-clave'); }
      else { await db.delete('ajustes', 'clave'); if (clave) sessionStorage.setItem('rc-clave', clave); else sessionStorage.removeItem('rc-clave'); }
      set({ ia, clave });
    },
    ponerTema(tema) { set({ tema }); void bd().then((db) => db.put('ajustes', tema, 'tema')); },
    abrirIA: (panelIA, pregunta) => set({ panelIA, preguntaIA: pregunta ?? null }),
  };
});

/** Última revisión guardada por esta pestaña. Va aparte porque deshacer restaura versiones antiguas. */
const revisionGuardada = new Map<string, number>();
