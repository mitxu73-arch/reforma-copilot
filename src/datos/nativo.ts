/** Guardado en Android: escribe en la caché de la app y abre el menú de compartir. */
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export async function guardarNativo(nombre: string, contenido: Blob) {
  const data = await new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => mal(r.error);
    r.readAsDataURL(contenido);
  });
  const { uri } = await Filesystem.writeFile({ path: nombre, data, directory: Directory.Cache });
  await Share.share({ title: nombre, files: [uri] });
}
