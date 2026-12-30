/** Convierte los archivos del usuario en documentos indexables. */
import { abrirPDF, comprobarTamano, ErrorArchivo, prepararImagen } from '../datos/archivos';
import { bd, guardarBlob } from '../datos/bd';
import { nuevoId, type Documento } from '../dominio/tipos';
import { trocear } from './indice';

async function textoPDF(datos: ArrayBuffer) {
  const pdf = await abrirPDF(datos);
  try {
    const paginas: { texto: string; pagina: number }[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const pag = await pdf.getPage(i), c = await pag.getTextContent();
      let s = '', y: number | null = null;
      for (const it of c.items) {
        if (!('str' in it)) continue;
        const ny = it.transform[5] as number;
        // Un salto vertical grande separa párrafos aunque el PDF no lo indique.
        if (y !== null && Math.abs(ny - y) > (it.height || 10) * 1.8 && !s.endsWith('\n\n')) s += s.endsWith('\n') ? '\n' : '\n\n';
        s += it.str + (it.hasEOL ? '\n' : '');
        if (it.str.trim()) y = ny;
      }
      paginas.push({ texto: s, pagina: i });
      pag.cleanup();
    }
    return paginas;
  } finally { await pdf.loadingTask.destroy(); }
}

export async function crearDocumento(proyectoId: string, f: File, descripcion = ''): Promise<Documento> {
  comprobarTamano(f);
  const base = { id: nuevoId(), proyectoId, nombre: f.name.slice(0, 200), fecha: new Date().toISOString(), blobId: nuevoId() as string | null, paginas: null as number | null };
  let d: Documento, blob: Blob = f;
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
    const pags = await textoPDF(await f.arrayBuffer()), fragmentos = trocear(pags);
    if (!fragmentos.length) throw new ErrorArchivo('Este PDF no contiene texto: parece escaneado. La app aún no reconoce texto en imágenes; pásale antes un OCR o copia lo importante en una nota.');
    blob = new Blob([f], { type: 'application/pdf' });
    d = { ...base, tipo: 'pdf', paginas: pags.length, fragmentos };
  } else if (f.type.startsWith('image/')) {
    if (!descripcion.trim()) throw new ErrorArchivo('Describe qué se ve en la foto: la búsqueda usa ese texto, no la imagen.');
    blob = (await prepararImagen(f)).blob;
    d = { ...base, tipo: 'foto', fragmentos: [{ id: nuevoId(), texto: descripcion, seccion: 'Descripción de la foto', pagina: null }] };
  } else if (/^text\/|json/.test(f.type) || /\.(txt|md|csv)$/i.test(f.name)) {
    const texto = await f.text();
    if (texto.includes('\u0000')) throw new ErrorArchivo('El archivo no es de texto. Usa PDF, TXT, MD o CSV.');
    const fragmentos = trocear([{ texto, pagina: null }]);
    if (!fragmentos.length) throw new ErrorArchivo('El archivo está vacío o casi vacío.');
    blob = new Blob([texto], { type: 'text/plain' });
    d = { ...base, tipo: 'texto', fragmentos };
  } else throw new ErrorArchivo('Formato no compatible. Usa PDF, TXT, MD, CSV o una foto con descripción.');
  await guardarBlob(proyectoId, base.blobId!, blob);
  await (await bd()).put('documentos', d);
  return d;
}

export async function crearNota(proyectoId: string, titulo: string, texto: string): Promise<Documento> {
  const fragmentos = trocear([{ texto, pagina: null }]);
  if (!fragmentos.length) throw new ErrorArchivo('Escribe al menos una frase en la nota.');
  const d: Documento = { id: nuevoId(), proyectoId, nombre: titulo.trim() || 'Nota sin título', tipo: 'nota', fecha: new Date().toISOString(), blobId: null, paginas: null, fragmentos };
  await (await bd()).put('documentos', d);
  return d;
}
