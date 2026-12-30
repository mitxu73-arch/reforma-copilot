import { FileText, FileUp, Image, NotebookPen, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAlmacen } from '../../datos/almacen';
import { ErrorArchivo } from '../../datos/archivos';
import { EN_CLAUDE } from '../../claude/plataforma';
import { bd, leerBlob } from '../../datos/bd';
import type { Documento } from '../../dominio/tipos';
import { crearDocumento, crearNota } from '../../ia/extraccion';
import { esLocal, vectorizar } from '../../ia/proveedor';
import { Confirmar, Dialogo, fechaCorta, Nota } from '../componentes';

const TIPO = { pdf: 'PDF', texto: 'Texto', foto: 'Foto', nota: 'Nota' };
export default function Documentos() {
  const s = useAlmacen(), p = s.proyecto!, archivo = useRef<HTMLInputElement>(null), [sube, setSube] = useState(''), [foto, setFoto] = useState<{ f: File; d: string } | null>(null), [nota, setNota] = useState<{ t: string; x: string } | null>(null), [borrar, setBorrar] = useState<Documento | null>(null), [ver, setVer] = useState<Documento | null>(null), [vec, setVec] = useState<string | null>(null);
  const anadir = async (hacer: () => Promise<Documento>) => {
    try { const d = await hacer(), g = useAlmacen.getState(); if (g.proyecto?.id === d.proyectoId) g.ponerDocumentos([...g.documentos, d]); return true; } catch (e) { console.error(e); s.avisar(e instanceof ErrorArchivo ? e.message : 'No se ha podido guardar el documento. Puede faltar espacio en el dispositivo.', 'error'); return false; } finally { setSube(''); }
  };
  const subir = async (fs: FileList | File[]) => { for (const f of [...fs]) { if (f.type.startsWith('image/')) { setFoto({ f, d: '' }); continue; } setSube(f.name); await anadir(() => crearDocumento(p.id, f)); } };
  const abrir = async (d: Documento) => { if (d.tipo === 'nota' || !d.blobId) { setVer(d); return; } if (d.tipo !== 'pdf' || EN_CLAUDE) { setVer(d); return; } const b = await leerBlob(d.blobId); if (!b) { setVer(d); return; } const u = URL.createObjectURL(b); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60_000); };
  const faltan = s.documentos.reduce((n, d) => n + d.fragmentos.filter((f) => f.modeloVector !== s.ia.modeloVectores).length, 0);
  const vectores = async () => {
    try {
      let hechos = 0;
      for (const d of useAlmacen.getState().documentos) {
        const fr = [...d.fragmentos];
        for (let i = 0; i < fr.length; i += 32) { const lote = fr.slice(i, i + 32).filter((f) => f.modeloVector !== s.ia.modeloVectores); if (!lote.length) continue; setVec(`${hechos} de ${faltan}`); const v = await vectorizar(s.ia, s.clave, lote.map((f) => `${f.seccion}\n${f.texto}`)); lote.forEach((f, k) => { fr[fr.findIndex((x) => x.id === f.id)] = { ...f, vector: v[k], modeloVector: s.ia.modeloVectores }; }); hechos += lote.length; }
        const n = { ...d, fragmentos: fr }; await (await bd()).put('documentos', n); const g = useAlmacen.getState(); g.ponerDocumentos(g.documentos.map((x) => (x.id === n.id ? n : x)));
      }
      s.avisar('Búsqueda por significado lista.');
    } catch (e) { s.avisar((e as Error).message, 'error'); } finally { setVec(null); }
  };
  return (
    <div className="pagina" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void subir(e.dataTransfer.files); }}>
      <div><h1>Documentos</h1><p className="tenue">El copiloto busca aquí para responderte. {EN_CLAUDE ? 'Los archivos se guardan en tu cuenta de Claude.' : 'Los archivos se leen y se guardan en este dispositivo.'}</p></div>
      <div className="fila envuelve"><button className="btn pri" disabled={!!sube} onClick={() => archivo.current!.click()}><FileUp size={18} aria-hidden /> {sube ? `Leyendo ${sube}…` : 'Subir documento'}</button><button className="btn" onClick={() => setNota({ t: '', x: '' })}><NotebookPen size={18} aria-hidden /> Escribir nota</button><input ref={archivo} type="file" multiple hidden accept=".pdf,.txt,.md,.csv,image/*" aria-label="Documentos" onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; void subir(fs); }} /></div>
      {!s.documentos.length ? <div className="vacio"><p>Sube el REBT, manuales, presupuestos o fotos con una descripción. También puedes arrastrarlos hasta aquí.</p><a href="https://www.boe.es/biblioteca_juridica/codigos/abrir_pdf.php?fich=326_Reglamento_electrotecnico_para_baja_tension_e_ITC.pdf" target="_blank" rel="noopener noreferrer">Descargar el REBT completo del BOE (PDF)</a></div>
        : <ul className="lista lineas">{s.documentos.map((d) => { const I = d.tipo === 'foto' ? Image : d.tipo === 'nota' ? NotebookPen : FileText; return <li key={d.id} className="fila"><I size={20} aria-hidden /><button className="btn plano crece" style={{ justifyContent: 'flex-start', textAlign: 'left', fontWeight: 400 }} onClick={() => void abrir(d)}><span><strong style={{ overflowWrap: 'anywhere' }}>{d.nombre}</strong><br /><span className="peq tenue">{TIPO[d.tipo]}{d.paginas && `, ${d.paginas} ${d.paginas === 1 ? 'página' : 'páginas'}`}, {d.fragmentos.length} {d.fragmentos.length === 1 ? 'fragmento' : 'fragmentos'}, {fechaCorta(d.fecha)}</span></span></button><button className="btn plano ico" aria-label={`Borrar ${d.nombre}`} onClick={() => setBorrar(d)}><Trash2 size={18} /></button></li>; })}</ul>}
      {s.ia.activo && s.ia.modeloVectores && faltan > 0 && <Nota><p>{faltan} fragmentos aún no se pueden buscar por significado.{!esLocal(s.ia.url) && ' Para prepararlos, su texto se enviará al servidor externo que has configurado.'}</p><button className="btn" style={{ marginTop: 8 }} disabled={vec !== null} onClick={() => void vectores()}>{vec ? `Preparando ${vec}…` : 'Preparar búsqueda por significado'}</button></Nota>}
      <p className="peq tenue">La app aún no lee texto dentro de imágenes ni de PDF escaneados.</p>
      {foto && <Dialogo titulo="Describe la foto" onCerrar={() => setFoto(null)}><form className="pila" onSubmit={(e) => { e.preventDefault(); const x = foto; void anadir(() => crearDocumento(p.id, x.f, x.d)).then((ok) => ok && setFoto(null)); }}><label className="campo"><span>Qué se ve y qué datos importan</span><textarea rows={4} required autoFocus value={foto.d} maxLength={5000} onChange={(e) => setFoto({ ...foto, d: e.target.value })} /><small>El copiloto busca en este texto, no en la imagen.</small></label><div><button className="btn pri" disabled={!foto.d.trim()}>Guardar foto</button></div></form></Dialogo>}
      {nota && <Dialogo titulo="Nota nueva" onCerrar={() => setNota(null)}><form className="pila" onSubmit={(e) => { e.preventDefault(); const x = nota; void anadir(() => crearNota(p.id, x.t, x.x)).then((ok) => ok && setNota(null)); }}><label className="campo"><span>Título</span><input value={nota.t} maxLength={200} onChange={(e) => setNota({ ...nota, t: e.target.value })} /></label><label className="campo"><span>Texto</span><textarea rows={8} required value={nota.x} maxLength={50000} onChange={(e) => setNota({ ...nota, x: e.target.value })} /></label><div><button className="btn pri" disabled={!nota.x.trim()}>Guardar nota</button></div></form></Dialogo>}
      {ver && <Dialogo ancho titulo={ver.nombre} onCerrar={() => setVer(null)}>{ver.fragmentos.slice(0, 200).map((f) => <div key={f.id}><h3>{f.seccion}</h3><p style={{ whiteSpace: 'pre-wrap' }}>{f.texto}</p></div>)}</Dialogo>}
      {borrar && <Confirmar titulo={`¿Borrar «${borrar.nombre}»?`} texto="El copiloto dejará de usarlo. No se puede deshacer." accion="Borrar" onNo={() => setBorrar(null)} onSi={() => { const d = borrar; setBorrar(null); void bd().then(async (db) => { await db.delete('documentos', d.id); if (d.blobId) await db.delete('blobs', d.blobId); s.ponerDocumentos(useAlmacen.getState().documentos.filter((x) => x.id !== d.id)); }); }} />}
    </div>
  );
}
