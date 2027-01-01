import { Armchair, CalendarCheck, Droplets, FileText, FolderOpen, Home, LoaderCircle, Menu, MessageCircleQuestion, Moon, PencilRuler, Redo2, ScanLine, Settings, Sun, Undo2, Wallet, X, Waypoints, Zap } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { EN_CLAUDE } from './claude/plataforma';
import { hayVuelta } from './claude/vuelta';
import { AvisoNube } from './claude/AvisoNube';
import { useAlmacen } from './datos/almacen';
import { Barrera } from './ui/Barrera';
import { Dialogo } from './ui/componentes';
import { PanelIA } from './ui/PanelIA';
import { Portada } from './ui/vistas/Portada';
import { Resumen } from './ui/vistas/Resumen';

const Plano = lazy(() => import('./ui/plano/VistaPlano'));
const Vista3D = lazy(() => import('./ui/plano/Vista3D'));
const Electricidad = lazy(() => import('./ui/vistas/Electricidad'));
const Fontaneria = lazy(() => import('./ui/vistas/Fontaneria'));
const Presupuesto = lazy(() => import('./ui/vistas/Presupuesto'));
const RayosX = lazy(() => import('./ui/vistas/RayosX'));
const Instalaciones = lazy(() => import('./ui/plano/Instalaciones'));
const Obra = lazy(() => import('./ui/vistas/Obra'));
const Documentos = lazy(() => import('./ui/vistas/Documentos'));
const Ajustes = lazy(() => import('./ui/vistas/Ajustes'));

const VISTAS = [
  { id: 'resumen', nombre: 'Resumen', icono: Home, C: Resumen }, { id: 'plano', nombre: 'Plano', icono: PencilRuler, C: Plano }, { id: '3d', nombre: 'Diseño', icono: Armchair, C: Vista3D },
  { id: 'electricidad', nombre: 'Electricidad', icono: Zap, C: Electricidad }, { id: 'fontaneria', nombre: 'Fontanería', icono: Droplets, C: Fontaneria },
  { id: 'instalaciones', nombre: 'Instalaciones', icono: Waypoints, C: Instalaciones }, { id: 'rayosx', nombre: 'Rayos X', icono: ScanLine, C: RayosX }, { id: 'presupuesto', nombre: 'Presupuesto', icono: Wallet, C: Presupuesto }, { id: 'obra', nombre: 'Obra', icono: CalendarCheck, C: Obra },
  { id: 'documentos', nombre: 'Documentos', icono: FileText, C: Documentos }, { id: 'ajustes', nombre: 'Ajustes', icono: Settings, C: Ajustes },
] as const;
const MOVIL = ['resumen', 'plano', '3d', 'obra'];
if (hayVuelta()) location.hash = '#/3d';
const leerRuta = () => location.hash.replace(/^#\/?/, '').split('/')[0] || 'resumen';

const GUARDADO = { ok: 'Guardado', pendiente: 'Guardando…', error: 'No se ha podido guardar', conflicto: 'Abierto en otra pestaña' };

export function App() {
  const s = useAlmacen();
  const [ruta, setRuta] = useState(leerRuta), [menu, setMenu] = useState(false);
  const oscuro = useOscuro();
  const { needRefresh: [nueva], updateServiceWorker } = useRegisterSW();

  useEffect(() => { void useAlmacen.getState().iniciar(); }, []);
  useEffect(() => { const f = () => { setRuta(leerRuta()); setMenu(false); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useEffect(() => {
    const guardar = () => { if (document.visibilityState === 'hidden') void useAlmacen.getState().guardarAhora(); };
    const salir = (e: BeforeUnloadEvent) => { const g = useAlmacen.getState(); if (g.proyecto && g.guardado !== 'ok') { void g.guardarAhora(); e.preventDefault(); } };
    document.addEventListener('visibilitychange', guardar); addEventListener('beforeunload', salir);
    return () => { document.removeEventListener('visibilitychange', guardar); removeEventListener('beforeunload', salir); };
  }, []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const enCampo = (e.target as HTMLElement).closest?.('input, textarea, select, dialog');
      if (!(e.ctrlKey || e.metaKey) || enCampo) return;
      const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) useAlmacen.getState().rehacer(); else useAlmacen.getState().deshacer(); }
      else if (k === 'y') { e.preventDefault(); useAlmacen.getState().rehacer(); }
      else if (k === 'i' && !e.shiftKey) { e.preventDefault(); const g = useAlmacen.getState(); g.abrirIA(!g.panelIA); }
    };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []);

  const actual = VISTAS.find((v) => v.id === ruta) ?? VISTAS[0];
  useEffect(() => { document.title = s.proyecto ? `${actual.nombre} · ${s.proyecto.nombre} · ReformaCopilot` : 'ReformaCopilot'; }, [actual, s.proyecto]);

  const tostadas = (
    <div className="tostadas" aria-live="polite">
      {nueva && <div className="tostada"><span className="crece">Hay una versión nueva de la app.</span><button onClick={() => void s.guardarAhora().then(() => updateServiceWorker(true))}>Actualizar</button></div>}
      {s.tostadas.map((t) => (
        <div key={t.id} className="tostada" role={t.tipo === 'error' ? 'alert' : undefined}><span className="crece">{t.texto}</span>
          {t.accion && <button onClick={() => { t.accion!.fn(); s.quitarTostada(t.id); }}>{t.accion.texto}</button>}
          <button onClick={() => s.quitarTostada(t.id)} aria-label="Cerrar aviso"><X size={16} /></button></div>
      ))}
    </div>
  );

  if (!s.listo) return <div className="fila" style={{ justifyContent: 'center', height: '100%' }}><LoaderCircle className="gira" aria-hidden /> {EN_CLAUDE ? 'Buscando tus proyectos…' : 'Abriendo…'}</div>;
  if (s.errorArranque) return <div className="pagina" role="alert"><h1>No se puede abrir la app</h1><p>{s.errorArranque}</p><div><button className="btn pri" onClick={() => location.reload()}>Reintentar</button></div></div>;
  if (!s.proyecto) return <>{EN_CLAUDE && <AvisoNube />}<Portada />{tostadas}</>;
  const enlace = (v: (typeof VISTAS)[number], tam = 20) => { const I = v.icono; return <a key={v.id} href={`#/${v.id}`} aria-current={v.id === actual.id ? 'page' : undefined}><I size={tam} aria-hidden /> {v.nombre}</a>; };
  const Vista = actual.C;

  return (
    <div className="app">
      <a className="salto" href="#vista" onClick={(e) => { e.preventDefault(); document.getElementById('vista')?.focus(); }}>Saltar al contenido</a>
      <header className="barra">
        <input className="nombre crece" aria-label="Nombre del proyecto" value={s.proyecto.nombre} maxLength={120} onChange={(e) => s.editar((p) => { p.nombre = e.target.value; }, 'nombre')} />
        <span className={`peq soloancho ${s.guardado === 'error' || s.guardado === 'conflicto' ? '' : 'tenue'}`} role="status">{GUARDADO[s.guardado]}</span>
        <span className="crece soloancho" />
        <button className="btn plano ico" onClick={s.deshacer} disabled={!s.pasado.length} aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 size={20} /></button>
        <button className="btn plano ico" onClick={s.rehacer} disabled={!s.futuro.length} aria-label="Rehacer" title="Rehacer (Ctrl+Mayús+Z)"><Redo2 size={20} /></button>
        <button className="btn plano ico soloancho" onClick={() => s.ponerTema(oscuro ? 'claro' : 'oscuro')} aria-label={oscuro ? 'Usar tema claro' : 'Usar tema oscuro'} title={oscuro ? 'Tema claro' : 'Tema oscuro'}>{oscuro ? <Sun size={20} /> : <Moon size={20} />}</button>
        <button className="btn marca" aria-expanded={s.panelIA} aria-label="Preguntar al copiloto" title="Copiloto (Ctrl+I)" onClick={() => s.abrirIA(!s.panelIA)}><MessageCircleQuestion size={20} aria-hidden /><span className="soloancho">Preguntar</span></button>
      </header>
      <nav className="nav" aria-label="Secciones">{VISTAS.map((v) => enlace(v))}<span className="crece" /><button className="btn plano" style={{ justifyContent: 'flex-start' }} onClick={() => void s.cerrar()}><FolderOpen size={20} aria-hidden /> Mis proyectos</button></nav>
      <main id="vista" tabIndex={-1} className={`vista ${['plano', '3d', 'instalaciones'].includes(actual.id) ? 'llena' : ''}`}>
        {EN_CLAUDE && <AvisoNube />}
        {(s.guardado === 'error' || s.guardado === 'conflicto') && <Atasco />}
        <Barrera key={actual.id}><Suspense fallback={<div className="pagina"><p className="fila"><LoaderCircle className="gira" aria-hidden /> Cargando…</p></div>}><Vista /></Suspense></Barrera>
      </main>
      {s.panelIA && <PanelIA />}
      <nav className="navmovil" aria-label="Secciones principales">
        {VISTAS.filter((v) => MOVIL.includes(v.id)).map((v) => enlace(v, 22))}
        <button onClick={() => setMenu(true)} aria-haspopup="dialog" aria-current={MOVIL.includes(actual.id) ? undefined : 'page'}><Menu size={22} aria-hidden /> Más</button>
      </nav>
      {menu && <Dialogo titulo="Más secciones" onCerrar={() => setMenu(false)}><div className="hoja">{VISTAS.filter((v) => !MOVIL.includes(v.id)).map((v) => enlace(v))}</div><button className="btn" onClick={() => { setMenu(false); void s.cerrar(); }}>Mis proyectos</button></Dialogo>}
      {tostadas}
    </div>
  );
}

function Atasco() {
  const s = useAlmacen(), conflicto = s.guardado === 'conflicto';
  const exportar = async () => { const { exportarProyecto, entregarArchivo, nombreArchivo } = await import('./datos/intercambio'); await entregarArchivo(`${nombreArchivo(s.proyecto!.nombre)}.json`, new Blob([await exportarProyecto(s.proyecto!)], { type: 'application/json' })); };
  const intentar = (f: () => Promise<void>) => void f().catch((e) => { console.error(e); s.avisar('No ha funcionado. Libera espacio en el dispositivo y vuelve a intentarlo.', 'error'); });
  return (
    <div className="nota error" role="alert" style={{ borderRadius: 0 }}><div className="crece">
      <strong>{conflicto ? 'Este proyecto se ha cambiado en otra pestaña.' : 'Tus últimos cambios no están guardados.'}</strong>
      <p className="peq">{conflicto ? 'Para no perder nada, el guardado está en pausa aquí.' : 'Puede faltar espacio en el dispositivo. Exporta el proyecto para no perder los cambios.'}</p>
      <div className="fila envuelve" style={{ marginTop: 8 }}>
        {conflicto ? <><button className="btn" onClick={() => intentar(s.guardarComoCopia)}>Guardar lo mío como copia</button><button className="btn" onClick={() => intentar(() => s.abrir(s.proyecto!.id))}>Cargar la otra versión</button></>
          : <><button className="btn" onClick={() => intentar(s.guardarAhora)}>Reintentar</button><button className="btn" onClick={() => intentar(exportar)}>Exportar</button></>}
      </div>
    </div></div>
  );
}

function useOscuro() {
  const tema = useAlmacen((s) => s.tema), [sis, setSis] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => setSis(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  // Dentro de Claude manda el tema del visor, que lo indica en la página.
  const [visor, setVisor] = useState(() => document.documentElement.dataset.theme);
  useEffect(() => { const o = new MutationObserver(() => setVisor(document.documentElement.dataset.theme)); o.observe(document.documentElement, { attributeFilter: ['data-theme'] }); return () => o.disconnect(); }, []);
  const oscuro = tema === 'oscuro' || (tema === 'sistema' && (visor ? visor === 'dark' : sis));
  useEffect(() => { document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro'; dispatchEvent(new Event('rc-tema')); }, [oscuro]);
  return oscuro;
}
