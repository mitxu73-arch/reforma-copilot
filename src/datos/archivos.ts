/** Lectura de imágenes y PDF. El trabajo se hace en el dispositivo. */
import type { PDFDocumentProxy } from 'pdfjs-dist';

export class ErrorArchivo extends Error {}
const MAX_MB = 60;

export async function abrirPDF(datos: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  try { return await pdfjs.getDocument({ data: datos, wasmUrl: new URL('pdfjs/wasm/', document.baseURI).href, standardFontDataUrl: new URL('pdfjs/standard_fonts/', document.baseURI).href }).promise; } catch (e) {
    if ((e as Error).name === 'PasswordException') throw new ErrorArchivo('El PDF está protegido con contraseña. Guárdalo sin contraseña y vuelve a subirlo.');
    throw new ErrorArchivo('No se ha podido abrir el PDF. Puede estar dañado; prueba con una captura del plano en imagen.');
  }
}

export const comprobarTamano = (f: File) => {
  if (f.size > MAX_MB * 1024 * 1024) throw new ErrorArchivo(`El archivo supera ${MAX_MB} MB. Redúcelo o divídelo.`);
};

const aBlob = (c: HTMLCanvasElement, tipo: string) => new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new ErrorArchivo('No se ha podido procesar la imagen.'))), tipo, 0.85));

/** Reduce una foto a un tamaño razonable para guardarla en el dispositivo. */
export async function prepararImagen(f: Blob, maximo = 1800, tipo = 'image/jpeg') {
  let img: ImageBitmap;
  try { img = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw new ErrorArchivo('Formato de imagen no compatible. Usa JPG, PNG o WebP.'); }
  const k = Math.min(1, maximo / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return { blob: await aBlob(c, tipo), ancho: c.width, alto: c.height };
}

/** Convierte una foto o una página de PDF en la imagen de fondo del plano. */
export async function prepararPlano(f: File, pagina = 1) {
  comprobarTamano(f);
  if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return { ...(await prepararImagen(f, 2600)), paginas: 1 };
  const pdf = await abrirPDF(await f.arrayBuffer());
  try {
    const pag = await pdf.getPage(Math.min(pagina, pdf.numPages)), v1 = pag.getViewport({ scale: 1 });
    const viewport = pag.getViewport({ scale: 2600 / Math.max(v1.width, v1.height) });
    const c = document.createElement('canvas');
    c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
    await pag.render({ canvas: c, viewport }).promise;
    return { blob: await aBlob(c, 'image/jpeg'), ancho: c.width, alto: c.height, paginas: pdf.numPages };
  } finally { await pdf.loadingTask.destroy(); }
}
