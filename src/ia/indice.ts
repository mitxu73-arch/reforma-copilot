/** Troceado de documentos y búsqueda BM25, con vectores opcionales. */
import { nuevoId, type Fragmento } from '../dominio/tipos';
import { gruposConsulta, terminos } from './texto';

const MAX = 900, MIN = 250;
const TITULO = /^\s*((ITC[- ]?BT[- ]?\d+|art[íi]culo\s+\d+|anexo\s+\w+|cap[íi]tulo\s+\w+|secci[óo]n\s+\w+|tabla\s+[\d.]+)\b.{0,90}|\d{1,2}(\.\d{1,2}){0,4}\.?\s+[A-ZÁÉÍÓÚÑ].{2,90}|#{1,6}\s+.{2,100}|[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s,/-]{6,80})\s*$/i;
const esTitulo = (l: string) => {
  const s = l.trim();
  if (s.length < 4 || s.length > 110 || /[.;,]$/.test(s) && !/^\d/.test(s)) return false;
  if (/^[A-ZÁÉÍÓÚÑ\s,/-]+$/i.test(s) && s !== s.toUpperCase()) return /^(anexo|cap[íi]tulo|secci[óo]n)/i.test(s);
  return TITULO.test(s);
};

/** Divide respetando títulos y párrafos, y recuerda página y sección para poder citar. */
export function trocear(paginas: { texto: string; pagina: number | null }[]): Fragmento[] {
  const r: Fragmento[] = [];
  let seccion = 'Inicio';
  for (const { texto, pagina } of paginas) {
    let acc = '';
    const cerrar = () => { if (acc.trim().length > 20) r.push({ id: nuevoId(), texto: acc.trim(), seccion, pagina }); acc = ''; };
    for (const linea of texto.replace(/\r/g, '').split('\n')) {
      if (esTitulo(linea)) { cerrar(); seccion = linea.trim().replace(/^#+\s*/, '').slice(0, 120); continue; }
      if (!linea.trim() && acc.length > MIN) { cerrar(); continue; }
      for (const trozo of linea.length > MAX ? (linea.match(new RegExp(`.{1,${MAX}}(?:\\s|$)|\\S{1,${MAX}}`, 'g')) ?? []) : [linea]) {
        if (acc.length + trozo.length > MAX) cerrar();
        acc += `${trozo}\n`;
      }
    }
    cerrar();
  }
  return r;
}

export interface Fuente { fragmento: Fragmento; documento: string; origen: 'documento' | 'guia' | 'proyecto'; url?: string }
export interface Resultado extends Fuente { puntuacion: number; /** Parte de la pregunta (0..1) que aparece en el fragmento, ponderada por rareza. */ cobertura: number }

const coseno = (a: number[], b: number[]) => {
  let p = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { p += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? p / Math.sqrt(x * y) : 0;
};

export function buscar(consulta: string, fuentes: Fuente[], opciones: { limite?: number; vector?: number[]; modelo?: string } = {}): Resultado[] {
  const grupos = gruposConsulta(consulta), N = fuentes.length;
  if (!grupos.length || !N) return [];
  const docs = fuentes.map((f) => {
    const tf = new Map<string, number>(), cab = terminos(`${f.fragmento.seccion} ${f.documento}`), cuerpo = terminos(f.fragmento.texto);
    for (const t of cuerpo) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of new Set(cab)) tf.set(t, (tf.get(t) ?? 0) + 1.5);
    return { tf, largo: cuerpo.length + 1 };
  });
  const medio = docs.reduce((s, d) => s + d.largo, 0) / N;
  // El término literal pesa más que un sinónimo.
  const frec = (d: (typeof docs)[number], g: string[]) => (d.tf.get(g[0]) ?? 0) + 0.6 * Math.max(0, ...g.slice(1).map((t) => d.tf.get(t) ?? 0));
  const idf = grupos.map((g) => { const n = docs.filter((d) => frec(d, g) > 0).length; return Math.log(1 + (N - n + 0.5) / (n + 0.5)); });
  const total = idf.reduce((a, b) => a + b, 0);
  const res = fuentes.map((f, i): Resultado => {
    const d = docs[i];
    let bm = 0, cub = 0;
    grupos.forEach((g, k) => {
      const t = frec(d, g);
      if (!t) return;
      cub += idf[k];
      bm += (idf[k] * t * 2.2) / (t + 1.2 * (0.25 + (0.75 * d.largo) / medio));
    });
    const v = opciones.vector, w = f.fragmento.vector;
    const sem = v && w && w.length === v.length && f.fragmento.modeloVector === opciones.modelo ? Math.max(0, coseno(v, w)) : 0;
    const cobertura = total ? cub / total : 0;
    // Un fragmento que trata toda la pregunta vale más que otro que repite una sola palabra.
    return { ...f, cobertura, puntuacion: (bm / (total * 2.2 || 1)) * (0.4 + 0.6 * cobertura) + 0.6 * sem };
  });
  return res.filter((r) => r.puntuacion > 0.05).sort((a, b) => b.puntuacion - a.puntuacion).slice(0, opciones.limite ?? 6);
}
