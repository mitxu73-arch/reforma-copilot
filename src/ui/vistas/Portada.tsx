/** Lista de proyectos y asistente inicial. */
import { FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { EN_CLAUDE } from '../../claude/plataforma';
import { useAlmacen } from '../../datos/almacen';
import { ErrorImportacion, importarProyecto } from '../../datos/intercambio';
import { mediciones } from '../../dominio/geometria';
import { DATOS_NUEVO, proyectoEjemplo, proyectoVacio, type DatosNuevo } from '../../dominio/plantillas';
import { progreso } from '../../dominio/planObra';
import type { Alcance, Proyecto } from '../../dominio/tipos';
import { Confirmar, irA, Nota, Numero } from '../componentes';

export const NOMBRE_ALCANCE: Record<Alcance, string> = { demolicion: 'Tirar tabiques', bano: 'Baño', cocina: 'Cocina', electricidad: 'Electricidad', fontaneria: 'Fontanería', suelos: 'Suelos', pintura: 'Pintura', carpinteria: 'Puertas y ventanas' };

export function Portada() {
  const s = useAlmacen(), archivo = useRef<HTMLInputElement>(null);
  const [asistente, setAsistente] = useState(!s.proyectos.length), [borrar, setBorrar] = useState<Proyecto | null>(null);
  const importar = async (f: File | undefined) => {
    if (!f) return;
    try { const p = await importarProyecto(await f.text()); await s.abrir(p.id); irA('resumen'); s.avisar(`«${p.nombre}» importado.`); } catch (e) {
      console.error(e); s.avisar(e instanceof ErrorImportacion ? e.message : 'No se ha podido importar. Puede faltar espacio en el dispositivo.', 'error');
    }
  };
  return (
    <main className="portada"><div className="pagina">
      <header className="fila" style={{ gap: 16 }}><img src="./icono.svg" width={56} height={56} alt="" /><div><h1>ReformaCopilot</h1><p className="tenue">Planifica tu reforma. {EN_CLAUDE ? 'Tus proyectos se guardan en tu cuenta de Claude.' : 'Todo se guarda en este dispositivo.'}</p></div></header>
      {asistente ? <Asistente onCancelar={s.proyectos.length ? () => setAsistente(false) : undefined} /> : (
        <section className="pila">
          <div className="fila entre envuelve"><h2>Mis proyectos</h2><button className="btn pri" onClick={() => setAsistente(true)}><Plus size={18} aria-hidden /> Nuevo proyecto</button></div>
          <ul className="lista">{s.proyectos.map((p) => (
            <li key={p.id} className="panel fila"><div className="crece"><h3 className="corta">{p.nombre}</h3><p className="tenue peq num">{Math.round(mediciones(p).reduce((a, m) => a + m.suelo, 0))} m² · {progreso(p.tareas)} % de la obra hecha</p></div>
              <button className="btn" onClick={() => void s.abrir(p.id)} aria-label={`Abrir ${p.nombre}`}><FolderOpen size={18} aria-hidden /> Abrir</button><button className="btn plano ico pel" aria-label={`Borrar ${p.nombre}`} onClick={() => setBorrar(p)}><Trash2 size={18} /></button></li>
          ))}</ul>
        </section>
      )}
      <div><button className="btn" onClick={() => archivo.current!.click()}><Upload size={18} aria-hidden /> {EN_CLAUDE ? 'Traer mi proyecto de la app' : 'Importar un proyecto (JSON)'}</button>
        <input ref={archivo} type="file" accept={EN_CLAUDE ? undefined : '.json,application/json'} hidden aria-label="Archivo de proyecto" onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = ''; }} /></div>
      {borrar && <Confirmar titulo={`¿Borrar «${borrar.nombre}»?`} texto="Se borrarán también sus fotos, documentos y conversaciones. No se puede deshacer; si dudas, ábrelo y expórtalo antes." accion="Borrar" onNo={() => setBorrar(null)} onSi={() => { void s.eliminar(borrar.id).then(() => { if (!useAlmacen.getState().proyectos.length) setAsistente(true); }); setBorrar(null); }} />}
    </div></main>
  );
}

const PASOS = ['Tu vivienda', 'Qué vas a reformar', 'El plano', 'Seguridad'];
function Asistente({ onCancelar }: { onCancelar?: () => void }) {
  const s = useAlmacen(), [paso, setPaso] = useState(0), [d, setD] = useState<DatosNuevo>(DATOS_NUEVO);
  const [origen, setOrigen] = useState<'propio' | 'ejemplo'>('propio'), [acepta, setAcepta] = useState(false), [ocupado, setOcupado] = useState(false);
  const cambiar = (x: Partial<DatosNuevo>) => setD({ ...d, ...x });
  const crear = async () => {
    setOcupado(true);
    try { await s.crear(origen === 'ejemplo' ? proyectoEjemplo(d) : proyectoVacio(d)); irA(origen === 'ejemplo' ? 'resumen' : 'plano'); } catch (e) { console.error(e); setOcupado(false); s.avisar('No se ha podido crear el proyecto. Puede faltar espacio en el dispositivo.', 'error'); }
  };
  const valido = paso === 0 ? !!d.nombre.trim() && !!d.inicioObra : paso === 1 ? d.alcance.length > 0 : paso === 3 ? acepta : true;
  return (
    <form className="panel pila l" onSubmit={(e) => { e.preventDefault(); if (!valido || ocupado) return; if (paso < 3) setPaso(paso + 1); else void crear(); }}>
      <div className="pila s"><p className="peq tenue">Paso {paso + 1} de 4</p><h2 tabIndex={-1} key={paso} ref={(h) => { if (paso) h?.focus(); }}>{PASOS[paso]}</h2><div className="progreso" aria-hidden><div style={{ width: `${(paso + 1) * 25}%` }} /></div></div>
      {paso === 0 && <div className="pila">
        <label className="campo"><span>Nombre del proyecto</span><input value={d.nombre} maxLength={120} onChange={(e) => cambiar({ nombre: e.target.value })} required /></label>
        <div className="rejilla">
          <label className="campo"><span>Año del edificio</span><input inputMode="numeric" value={d.anio ?? ''} placeholder="Si lo sabes" onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, '').slice(0, 4)); cambiar({ anio: Number.isNaN(n) ? null : n }); }} /><small>Hasta 2002 puede haber amianto.</small></label>
          <Numero etiqueta="Altura del techo" sufijo="m" valor={d.alturaTecho} min={1.8} max={6} onCambio={(alturaTecho) => cambiar({ alturaTecho })} />
          <label className="campo"><span>Inicio de la obra</span><input type="date" value={d.inicioObra} onChange={(e) => cambiar({ inicioObra: e.target.value })} required /></label>
        </div></div>}
      {paso === 1 && <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="tenue">De aquí salen el plan de obra y el presupuesto. Podrás cambiarlos.</legend>
        <div className="rejilla" style={{ marginTop: 8 }}>{(Object.keys(NOMBRE_ALCANCE) as Alcance[]).map((a) => <label key={a} className="marcable"><input type="checkbox" checked={d.alcance.includes(a)} onChange={(e) => cambiar({ alcance: e.target.checked ? [...d.alcance, a] : d.alcance.filter((x) => x !== a) })} />{NOMBRE_ALCANCE[a]}</label>)}</div></fieldset>}
      {paso === 2 && <fieldset className="pila" style={{ border: 0, padding: 0, margin: 0 }}><legend className="oculto">Origen del plano</legend>
        <label className="marcable"><input type="radio" name="o" checked={origen === 'propio'} onChange={() => setOrigen('propio')} /><span><strong>Usar mi plano</strong><br /><span className="tenue">Sube una foto o un PDF, marca una medida conocida y calca las paredes.</span></span></label>
        <label className="marcable"><input type="radio" name="o" checked={origen === 'ejemplo'} onChange={() => setOrigen('ejemplo')} /><span><strong>Empezar con el piso de ejemplo</strong><br /><span className="tenue">Un piso inventado de unos 61 m² con dos dormitorios, baño y cocina abierta, para probar la app.</span></span></label></fieldset>}
      {paso === 3 && <div className="pila">
        <Nota tipo="aviso"><strong>Hay trabajos que no debes hacer por tu cuenta.</strong><p>El gas, el cuadro eléctrico y los muros de carga necesitan un profesional habilitado. Un error puede matar a alguien o dañar el edificio.</p></Nota>
        <p>La app te ayuda a entender, planificar y hablar con profesionales. Sus cálculos son orientativos y no sustituyen a un proyecto ni a un certificado.</p>
        <label className="marcable"><input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />Lo entiendo y consultaré a un profesional en esos trabajos.</label></div>}
      <div className="fila entre"><div>{paso > 0 ? <button type="button" className="btn" onClick={() => setPaso(paso - 1)}>Atrás</button> : onCancelar && <button type="button" className="btn" onClick={onCancelar}>Cancelar</button>}</div><button className="btn pri" disabled={!valido || ocupado}>{paso < 3 ? 'Siguiente' : 'Crear proyecto'}</button></div>
    </form>
  );
}
