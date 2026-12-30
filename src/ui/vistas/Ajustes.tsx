import { Download } from 'lucide-react';
import { EN_CLAUDE } from '../../claude/plataforma';
import { useEffect, useState } from 'react';
import { useAlmacen, type Tema } from '../../datos/almacen';
import { entregarArchivo, exportarProyecto, nombreArchivo } from '../../datos/intercambio';
import { ALCANCES, hoy } from '../../dominio/tipos';
import { esLocal, listarModelos } from '../../ia/proveedor';
import { PLUGINS } from '../../plugins/registro';
import { instalacion } from '../../datos/instalacion';
import { Nota, Numero, Selector } from '../componentes';
import { NOMBRE_ALCANCE } from './Portada';

export default function Ajustes() {
  const s = useAlmacen(), p = s.proyecto!, [ia, setIa] = useState(s.ia), [clave, setClave] = useState(s.clave), [prueba, setPrueba] = useState<{ ok: boolean; texto: string } | null>(null), [modelos, setModelos] = useState<string[]>([]), [probando, setProbando] = useState(false), [puede, setPuede] = useState(!!instalacion.evento), [uso, setUso] = useState('');
  useEffect(() => { const f = () => setPuede(true); addEventListener('rc-instalable', f); void navigator.storage?.estimate?.().then((e) => setUso(`${((e.usage ?? 0) / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB usados en este dispositivo.`)); return () => removeEventListener('rc-instalable', f); }, []);
  const probar = async () => { setProbando(true); setPrueba(null); try { const m = await listarModelos(ia, clave); setModelos(m); setPrueba({ ok: true, texto: m.length ? `Conectado. ${m.length} modelos disponibles.` : 'Conectado, pero no hay modelos. En Ollama, descarga uno con «ollama pull».' }); } catch (e) { setPrueba({ ok: false, texto: (e as Error).message }); } finally { setProbando(false); } };
  const externo = ia.activo && !esLocal(ia.url), cambiado = JSON.stringify(ia) !== JSON.stringify(s.ia) || clave !== s.clave;
  return (
    <div className="pagina" style={{ maxWidth: 820 }}>
      <h1>Ajustes</h1>
      <section className="panel pila"><h2>Copia de seguridad</h2><p>Exporta el proyecto completo en un archivo JSON: plano, fotos, documentos y conversaciones. Guárdalo fuera de {EN_CLAUDE ? 'Claude' : 'este dispositivo'}.</p><div className="fila envuelve"><button className="btn pri" onClick={() => void exportarProyecto(p).then((j) => entregarArchivo(`${nombreArchivo(p.nombre)}-${hoy()}.json`, new Blob([j], { type: 'application/json' }))).catch((e) => { if ((e as Error).name !== 'AbortError') { console.error(e); s.avisar('No se ha podido exportar. Inténtalo de nuevo.', 'error'); } })}><Download size={18} aria-hidden /> Exportar proyecto</button>{!EN_CLAUDE && <span className="peq tenue">{uso}</span>}</div></section>
      <form className="panel pila" onSubmit={(e) => { e.preventDefault(); void s.ajustarIA(ia, clave).then(() => s.avisar('Ajustes de IA guardados.')).catch(() => s.avisar('No se han podido guardar los ajustes.', 'error')); }}>
        {EN_CLAUDE ? <><h2>Claude</h2><p>El copiloto es Claude y usa el plan que ya tienes. No hace falta clave ni pago aparte, pero cada pregunta cuenta para el límite de uso de tu plan.</p><p className="peq tenue">Con cada pregunta se envían a Claude los datos del proyecto, los fragmentos de documentos que hagan falta, los últimos mensajes y la foto que adjuntes. Los proyectos se guardan en tu cuenta de Claude, en una zona que solo ves tú.</p>
          <Numero etiqueta="Tope de preguntas a Claude al día" min={1} max={200} valor={ia.topeDiario} onCambio={(v) => setIa({ ...ia, topeDiario: Math.round(v) })} ayuda="Te aviso cuando te acerques y, al llegar, no consulto a Claude hasta el día siguiente. Cuenta en este navegador." />
          <Nota>Esta página no puede ver cuánto te queda del plan. Míralo en <a href="https://claude.ai/settings/usage" target="_blank" rel="noopener noreferrer">Claude, Ajustes, Uso</a>. Para que nunca te cobren de más, comprueba ahí que el uso extra de pago está desactivado.</Nota></> : <>
        <h2>Modelo de IA</h2><p>El copiloto funciona sin modelo: busca y muestra frases literales. Con un modelo, además, redacta y explica. Puedes usar Ollama en tu ordenador o cualquier servicio compatible con la API de OpenAI.</p>
        <label className="marcable"><input type="checkbox" checked={ia.activo} onChange={(e) => setIa({ ...ia, activo: e.target.checked })} />Usar un modelo de IA</label>
        {ia.activo && <><label className="campo"><span>Dirección del servidor</span><input type="url" value={ia.url} required onChange={(e) => setIa({ ...ia, url: e.target.value })} /><small>Ollama: http://localhost:11434/v1. Hay que permitir este origen con OLLAMA_ORIGINS={location.origin}</small></label>
          {externo && <Nota tipo="aviso">Es un servidor externo. Cada pregunta le envía el texto de la pregunta, tus últimos mensajes y los fragmentos de documentos y del proyecto que se usen como fuente.</Nota>}
          <label className="campo"><span>Clave (si el servidor la pide)</span><input type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} /></label><label className="marcable"><input type="checkbox" checked={ia.recordarClave} onChange={(e) => setIa({ ...ia, recordarClave: e.target.checked })} /><span>Recordar la clave en este dispositivo<br /><span className="peq tenue">Se guarda sin cifrar. Si no lo marcas, se olvida al cerrar la app. Nunca se incluye al exportar.</span></span></label>
          <div className="rejilla"><label className="campo"><span>Modelo para responder</span><input list="modelos" value={ia.modelo} required onChange={(e) => setIa({ ...ia, modelo: e.target.value })} /></label><label className="campo"><span>Modelo de búsqueda (opcional)</span><input list="modelos" value={ia.modeloVectores} onChange={(e) => setIa({ ...ia, modeloVectores: e.target.value })} /><small>De «embeddings», para buscar por significado.</small></label></div><datalist id="modelos">{modelos.map((m) => <option key={m} value={m} />)}</datalist>
          <div><button type="button" className="btn" disabled={probando} onClick={() => void probar()}>{probando ? 'Probando…' : 'Probar conexión'}</button></div>{prueba && <Nota tipo={prueba.ok ? 'bien' : 'error'}>{prueba.texto}</Nota>}</>}</>}
        <label className="marcable"><input type="checkbox" checked={ia.usarGuia} onChange={(e) => setIa({ ...ia, usarGuia: e.target.checked })} /><span>Usar también la guía básica incluida<br /><span className="peq tenue">Resúmenes propios del REBT y el CTE, siempre identificados como tales.</span></span></label>
        <div><button className="btn pri" disabled={!cambiado}>Guardar</button></div>
      </form>
      <section className="panel pila"><h2>Vivienda y alcance</h2><div className="rejilla"><label className="campo"><span>Año del edificio</span><input inputMode="numeric" defaultValue={p.vivienda.anio ?? ''} onBlur={(e) => { const n = parseInt(e.target.value), v = n >= 1700 && n <= 2200 ? n : null; s.editar((d) => { d.vivienda.anio = v; }); }} /></label><Numero etiqueta="Altura del techo" sufijo="m" min={1.8} max={6} valor={p.vivienda.alturaTecho} onCambio={(v) => s.editar((d) => { d.vivienda.alturaTecho = v; }, 'techo')} ayuda="Se aplica a las paredes nuevas." /></div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend><strong>Qué se reforma</strong></legend><div className="rejilla">{ALCANCES.map((a) => <label key={a} className="marcable"><input type="checkbox" checked={p.alcance.includes(a)} onChange={(e) => s.editar((d) => { d.alcance = e.target.checked ? [...d.alcance, a] : d.alcance.filter((x) => x !== a); })} />{NOMBRE_ALCANCE[a]}</label>)}</div></fieldset>
        <label className="campo"><span>Notas de la vivienda</span><textarea rows={3} value={p.vivienda.notas} maxLength={10000} onChange={(e) => s.editar((d) => { d.vivienda.notas = e.target.value; }, 'notas')} /><small>El copiloto también las usa como fuente.</small></label></section>
      <section className="panel pila"><h2>La app</h2><Selector etiqueta="Tema" valor={s.tema} opciones={[['sistema', 'Como el dispositivo'], ['claro', 'Claro'], ['oscuro', 'Oscuro']] as const} onCambio={(t: Tema) => s.ponerTema(t)} />
        {puede && <div><button className="btn" onClick={() => { void instalacion.evento?.prompt(); instalacion.evento = null; setPuede(false); }}>Instalar en este dispositivo</button></div>}
        <p className="peq tenue">ReformaCopilot {__VERSION__}, licencia MIT. Sin telemetría. Extensiones activas: {PLUGINS.map((x) => x.nombre).join(', ')}.</p></section>
    </div>
  );
}
