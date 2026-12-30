/** Procesado de texto en español para la búsqueda local. */
import { sinTildes } from '../dominio/riesgos';

const VACIAS = new Set('casa haber hola gracias a al ante bajo con contra de del desde donde durante e el ella ellos en entre era es esa ese eso esta este esto estan estoy fue ha hacer hacia han hasta hay la las le les lo los mas me mi mis muy ni no nos o para pero por porque que quien se sea segun ser si sin sobre son su sus tambien tan te tengo tiene tienen tu tus un una uno unos unas y ya yo como cual cuales cuando cuanto cuanta cuantos cuantas puedo puede pueden debo debe deben necesito necesita quiero hago poner pongo explica explicame dime decir saber sirve llevar lleva usar uso cosa algo va voy vas ir hay hace hagas haga'.split(' '));

/** Sinónimos frecuentes: el usuario dice «luz» y la norma dice «iluminación». */
const SINONIMOS: Record<string, string[]> = {
  enchufe: ['toma', 'base'], luz: ['iluminacion', 'alumbrado'], cable: ['conductor', 'seccion'], grosor: ['seccion', 'diametro'], ducha: ['bano'], vater: ['inodoro'], retrete: ['inodoro'], wc: ['inodoro'],
  tirar: ['carga'], derribar: ['carga'], demoler: ['carga', 'demolicion'], quitar: ['carga', 'demolicion'], primero: ['orden'], empezar: ['orden'], cambio: ['cambiar', 'instalar'], cambiar: ['instalar'], instalo: ['instalar', 'instalacion'], instalar: ['instalacion'],
  tubo: ['tuberia'], tuberia: ['tubo'], magnetotermico: ['automatico', 'interruptor'], automatico: ['interruptor'], desague: ['evacuacion'], tomacorriente: ['toma', 'enchufe'], horno: ['cocina'], metros: ['superficie'],
  tamano: ['superficie'], precio: ['presupuesto', 'importe', 'coste'], cuesta: ['presupuesto', 'importe', 'coste'], costar: ['presupuesto', 'importe', 'coste'], inclinacion: ['pendiente'], distancia: ['separacion', 'volumen'], lejos: ['distancia', 'separacion'],
};

/** Raíz aproximada: quita plurales y género. Suficiente para buscar, no para lingüística. */
export const raiz = (w: string) => {
  if (w.length <= 3 || /\d/.test(w)) return w;
  let r = w;
  if (r.length > 5 && r.endsWith('ces')) r = `${r.slice(0, -3)}z`;
  else if (r.length > 4 && r.endsWith('es') && !/[aeiou]es$/.test(r)) r = r.slice(0, -2);
  else if (r.endsWith('s')) r = r.slice(0, -1);
  return r.length > 4 ? r.replace(/[aoe]$/, '') : r;
};

export const palabras = (s: string) => sinTildes(s).replace(/m²/g, 'm2').match(/[a-z0-9ñ]+(?:[.,]\d+)?/g) ?? [];
export const terminos = (s: string) => palabras(s).filter((w) => !VACIAS.has(w) && (w.length > 1 || /\d/.test(w))).map(raiz);

/** Términos de la consulta agrupados con sus sinónimos: basta con que aparezca uno del grupo. */
export function gruposConsulta(q: string): string[][] {
  const vistos = new Set<string>();
  return palabras(q).filter((w) => !VACIAS.has(w) && (w.length > 1 || /\d/.test(w))).flatMap((w) => {
    const r = raiz(w);
    if (vistos.has(r)) return [];
    vistos.add(r);
    const sin = Object.entries(SINONIMOS).filter(([k]) => raiz(k) === r).flatMap(([, v]) => v.map(raiz));
    return [[r, ...sin]];
  });
}

/** Separa en frases sin perder ninguna: las muy cortas se unen a la anterior. */
export function frases(s: string): string[] {
  const r: string[] = [];
  for (const x of s.replace(/\s+/g, ' ').trim().split(/(?<=[.;:!?])(?<!(?:^|\s)\d{1,2}\.)\s+(?=[A-ZÁÉÍÓÚÑ¿¡\d-])/)) {
    if (x.length <= 15 && !/^\d+\./.test(x) && r.length) r[r.length - 1] += ` ${x}`;
    else if (x) r.push(x);
  }
  return r;
}
