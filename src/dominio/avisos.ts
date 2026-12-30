export interface Aviso {
  id: string;
  nivel: 'error' | 'aviso' | 'info';
  texto: string;
  /** Qué hacer para resolverlo. */
  consejo?: string;
  fuente?: { titulo: string; url: string };
  /** Elemento del plano afectado, para poder ir a él. */
  elemento?: { col: 'electricos' | 'tuberias' | 'muebles' | 'estancias' | 'paredes'; id: string };
}
