/**
 * Material necesario para terminar la obra, medido sobre el plano.
 * Cada línea explica su cálculo y se redondea a envases enteros.
 */
import { cadena, puntosDe } from './electricidad';
import { conectados } from './fontaneria';
import { NOMBRE_RED } from './catalogo';
import { cocinasDe, dist, longitud, mediciones, redondear, type Medicion } from './geometria';
import { APARATOS, DATOS_CIRCUITO, FUENTES } from './normativa';
import { CONSUMOS, PRECIOS, SUPUESTOS_OBRA as S, type Referencia } from './referencias';
import { CIRCUITOS, type CodigoCircuito, type Electrico, type Gremio, type Mueble, type Proyecto, type Punto, type Red } from './tipos';

export interface LineaMaterial {
  clave: string; gremio: Gremio; nombre: string;
  /** Cantidad necesaria, con el margen ya incluido, en `unidadNeta`. */
  neto: number; unidadNeta: string;
  /** Forma de venta: «rollo» de `envase` metros. Sin formato, se compra por unidades. */
  formato: string; envase: number;
  detalle: string; fuente?: { titulo: string; url: string }; referencia?: Referencia;
  /** Partidas del presupuesto que paga este material. */
  partidas: string[];
}

/** Rollo de 100 m, o de 25 m si basta: no tiene sentido comprar 100 para usar 15. */
const rollo = (m: number) => (m <= 25 ? 25 : 100);
const nf = (n: number, d = 1) => redondear(n, d).toLocaleString('es-ES');
const pct = (k: number) => `${Math.round((k - 1) * 100)} %`;

/** Paredes que quedan al final de la obra, con sus puertas y ventanas. */
export const huecosFinales = (p: Proyecto) => {
  const fuera = new Set(p.paredes.filter((w) => w.estado === 'demoler').map((w) => w.id));
  return p.huecos.filter((h) => !fuera.has(h.paredId));
};

const ELEC = ['ele-circuitos', 'ele-enchufes', 'ele-luces'], AGUA = ['fon-bano', 'fon-cocina', 'fon-desagues'];
const manhattan = (a: Punto, b: Punto) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export interface MetrosCircuito { codigo: CodigoCircuito; tubo: number; cable: { fase: number; neutro: number; tierra: number }; bajadas: number }

/**
 * Metros por circuito, sin margen: por el techo en ángulo recto, con bajada a cada punto.
 * En C1 se suma la bajada a cada interruptor, que lleva fase y retorno pero no neutro ni tierra.
 */
export function metrosCircuito(p: Proyecto, codigo: CodigoCircuito): MetrosCircuito | null {
  const l = cadena(p, codigo), h = p.vivienda.alturaTecho;
  if (l.length < 2) return null;
  const baja = (e: Electrico) => Math.max(0, h - e.altura);
  const bajadas = l.reduce((s, e) => s + baja(e), 0), tubo = l.slice(1).reduce((s, e, i) => s + manhattan(l[i], e), 0) + bajadas;
  const r = { codigo, tubo, cable: { fase: tubo, neutro: tubo, tierra: tubo }, bajadas };
  if (codigo !== 'C1') return r;
  const luces = puntosDe(p, 'C1');
  for (const m of p.electricos.filter((e) => e.tipo === 'interruptor' || e.tipo === 'conmutador')) {
    const d = Math.min(...luces.map((x) => manhattan(m, x))) + baja(m);
    r.tubo += d; r.bajadas += baja(m); r.cable.fase += d * (m.tipo === 'conmutador' ? 3 : 2);
  }
  return r;
}
export const metrosTubo = (p: Proyecto) => Math.ceil(CIRCUITOS.reduce((s, c) => s + (metrosCircuito(p, c)?.tubo ?? 0), 0) * S.margenCable);

/** Tomas de agua y desagües que necesita cada aparato dibujado. */
const aparatos = (p: Proyecto) => p.muebles.filter((m) => m.tipo in APARATOS);
const redesDe = (m: Mueble): Red[] => [...(APARATOS[m.tipo].fria ? ['fria' as const] : []), ...(APARATOS[m.tipo].caliente ? ['caliente' as const] : []), 'desague'];

/** Cambios de dirección en el dibujo: cada uno es un codo. */
const giros = (pts: Punto[]) => pts.slice(1, -1).filter((b, i) => {
  const a = pts[i], c = pts[i + 2], ang = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)) * (180 / Math.PI);
  return Math.min(ang, 360 - ang) > 20;
}).length;

export function materialesObra(p: Proyecto): LineaMaterial[] {
  const r: LineaMaterial[] = [], tiene = (a: Proyecto['alcance'][number]) => p.alcance.includes(a);
  const pon = (gremio: Gremio, clave: string, nombre: string, neto: number, unidadNeta: string, detalle: string, partidas: string[], x: { formato?: string; envase?: number; ref?: string; fuente?: LineaMaterial['fuente'] } = {}) => {
    if (!(neto > 0)) return;
    const referencia = x.ref ? PRECIOS[x.ref] : undefined, envase = x.envase ?? referencia?.envase ?? 1;
    r.push({ clave, gremio, nombre, neto: redondear(neto, 1) || 0.1, unidadNeta, formato: x.formato ?? (envase > 1 ? 'pack' : ''), envase, detalle, partidas, referencia: referencia && referencia.envase === envase ? referencia : undefined, fuente: x.fuente });
  };
  const ms = mediciones(p), secas = ms.filter((m) => !['bano', 'terraza'].includes(m.tipo)), banos = ms.filter((m) => m.tipo === 'bano');
  const suma = (l: Medicion[], f: (m: Medicion) => number) => l.reduce((s, m) => s + f(m), 0);
  const finales = huecosFinales(p), puertas = finales.filter((h) => h.tipo === 'puerta').length, ventanas = finales.filter((h) => h.tipo === 'ventana').length;
  const paredBano = tiene('bano') ? suma(banos, (m) => m.pared) : 0, sueloBano = tiene('bano') ? suma(banos, (m) => m.suelo) : 0;

  // Demolición
  const volumen = (p.paredes.filter((w) => w.estado === 'demoler').reduce((s, w) => s + dist(w.a, w.b) * w.altura * w.grosor, 0) + paredBano * S.grosorAlicatadoM) * S.esponjamiento;
  pon('demolicion', 'dem-escombro', 'Contenedor o sacas de escombro', volumen, 'm³', `Volumen de tabiques y alicatado que se retiran, más un ${pct(S.esponjamiento)} porque suelto abulta más. Sin contar suelos ni muebles viejos.`, ['dem-escombro'], { formato: 'saca', envase: 1 });

  // Albañilería
  const T = CONSUMOS.tabique, nuevo = p.paredes.filter((w) => w.estado === 'nuevo').reduce((s, w) => s + dist(w.a, w.b) * w.altura, 0), tab = ['alb-tabique'];
  const tq = (k: string, n: string, c: number, u: string, x: Parameters<typeof pon>[7]) => pon('albanileria', `tab-${k}`, n, nuevo * c, u, `${nf(nuevo)} m² de tabique nuevo × ${nf(c, 2)} ${u} por m². Comprueba la altura máxima con el fabricante.`, tab, { fuente: T, ...x });
  tq('placa', 'Placa de yeso laminado 13 mm', T.placa, 'm²', { ref: 'placa', formato: 'placa' }); tq('montante', 'Montante de 46-48 mm', T.montante, 'm', { ref: 'montante', formato: 'barra' });
  tq('canal', 'Canal de 48 mm', T.canal, 'm', { ref: 'canal', formato: 'barra' }); tq('tornillos', 'Tornillo para placa 3,5 × 25 mm', T.tornillos, 'ud', { ref: 'tornillos', formato: 'caja' });
  tq('cinta', 'Cinta de juntas', T.cinta, 'm', { formato: 'rollo', envase: 150 }); tq('pasta', 'Pasta de juntas', T.pasta, 'kg', { ref: 'pasta', formato: 'cubo' });
  tq('banda', 'Banda estanca de 46 mm', T.banda, 'm', { formato: 'rollo', envase: 30 }); tq('lana', 'Lana mineral para el interior del tabique', T.lana, 'm²', {});

  const perBano = suma(banos, (m) => m.perimetro), imper = sueloBano ? sueloBano + 6 * banos.length : 0;
  pon('albanileria', 'imp-membrana', 'Membrana impermeabilizante líquida', imper * CONSUMOS.impermeabilizante.kg, 'kg', `Suelo del baño más 6 m² de pared de ducha por baño: ${nf(imper)} m² × 1,2 kg.`, ['alb-imper'], { formato: 'cubo', envase: 5, fuente: CONSUMOS.impermeabilizante });
  if (sueloBano) pon('albanileria', 'imp-banda', 'Banda de refuerzo para esquinas', perBano * S.margenPieza, 'm', `Perímetro del baño más un ${pct(S.margenPieza)}. Añade las esquinas verticales de la ducha.`, ['alb-imper'], { formato: 'rollo', envase: 10 });

  const z = S.pieza, kgJunta = z.junta * z.grosor * ((z.largo + z.ancho) / (z.largo * z.ancho)) * CONSUMOS.junta.densidad;
  const ceramica = (clave: string, gremio: Gremio, nombre: string, m2: number, partida: string, donde: string) => {
    pon(gremio, clave, nombre, m2 * S.margenPieza, 'm²', `${nf(m2)} m² de ${donde} más un ${pct(S.margenPieza)} para cortes y roturas. Si lo colocas en diagonal, sube al 15 %.`, [partida]);
    pon(gremio, `${clave}-cola`, `Adhesivo para ${donde}`, m2 * CONSUMOS.adhesivo.kg, 'kg', `${nf(m2)} m² × ${CONSUMOS.adhesivo.kg} kg. Con piezas grandes o doble encolado hace falta más.`, [partida], { ref: 'adhesivo', formato: 'saco', fuente: CONSUMOS.adhesivo });
    pon(gremio, `${clave}-junta`, `Mortero de juntas para ${donde}`, m2 * kgJunta * S.margenPieza, 'kg', `Para piezas de 30 × 60 cm, 9 mm de grosor y junta de 2 mm. Con piezas pequeñas hace falta bastante más.`, [partida], { formato: 'bolsa', envase: 2, fuente: CONSUMOS.junta });
  };
  ceramica('ali', 'albanileria', 'Azulejo de baño', paredBano, 'alb-alicatado', 'pared de baño');
  ceramica('sol', 'albanileria', 'Baldosa de suelo de baño', sueloBano, 'alb-solado', 'suelo de baño');

  // Electricidad
  if (tiene('electricidad')) {
    const cs = p.circuitos.flatMap((c) => { const m = metrosCircuito(p, c.codigo); return m ? [{ ...m, seccion: c.seccion, diametro: DATOS_CIRCUITO[c.codigo].tubo }] : []; });
    const M = S.margenCable, nota = `más un ${pct(M)} de margen. Recorrido supuesto por el techo: mídelo antes de comprar.`;
    for (const s of [...new Set(cs.map((c) => c.seccion))].sort((a, b) => a - b)) for (const [hilo, nombre] of [['fase', 'negro o marrón (fase y retornos)'], ['neutro', 'azul (neutro)'], ['tierra', 'amarillo-verde (tierra)']] as const) {
      const de = cs.filter((c) => c.seccion === s), m = de.reduce((x, c) => x + c.cable[hilo], 0);
      pon('electricidad', `cable-${s}-${hilo}`, `Cable H07V-K ${s.toLocaleString('es-ES')} mm² ${nombre}`, m * M, 'm', `${de.map((c) => c.codigo).join(' y ')}: ${nf(m, 0)} m ${nota}`, ELEC, { ref: `cable-${s}`, formato: 'rollo', envase: rollo(m * M) });
    }
    for (const d of [...new Set(cs.map((c) => c.diametro))].sort((a, b) => a - b)) {
      const de = cs.filter((c) => c.diametro === d), m = de.reduce((x, c) => x + c.tubo, 0);
      pon('electricidad', `corrugado-${d}`, `Tubo corrugado ${d} mm`, m * M, 'm', `${de.map((c) => c.codigo).join(' y ')}: ${nf(m, 0)} m ${nota}`, ELEC, { ref: `corrugado-${d}`, formato: 'rollo', envase: d === 25 ? 75 : 100, fuente: FUENTES.bt25 });
    }
    const n = (t: Electrico['tipo']) => p.electricos.filter((e) => e.tipo === t).length, enchufes = n('enchufe'), mec = enchufes + n('toma25') + n('interruptor') + n('conmutador'), dib = 'Los que has colocado en el plano.';
    pon('electricidad', 'mec-enchufe', 'Base de enchufe 16 A con tierra, tapa y marco', enchufes, 'ud', dib, ELEC, { ref: 'enchufe' });
    pon('electricidad', 'mec-toma25', 'Base de 25 A para cocina y horno', n('toma25'), 'ud', dib, ELEC);
    pon('electricidad', 'mec-interruptor', 'Interruptor con tecla y marco', n('interruptor'), 'ud', dib, ELEC, { ref: 'interruptor' });
    pon('electricidad', 'mec-conmutador', 'Conmutador con tecla y marco', n('conmutador'), 'ud', dib, ELEC);
    pon('electricidad', 'mec-cajas', 'Caja de empotrar para mecanismo', mec, 'ud', 'Una por enchufe, interruptor, conmutador y toma de cocina.', ELEC, { ref: 'caja-mecanismo' });
    const cargas = p.electricos.filter((e) => ['luz', 'enchufe', 'toma25'].includes(e.tipo)).length, cajas = Math.max(n('caja'), cs.length ? p.estancias.length : 0);
    pon('electricidad', 'mec-registro', 'Caja de registro con tapa', cajas, 'ud', n('caja') >= p.estancias.length ? dib : 'Supuesto: una por habitación. Coloca las reales en el plano si llevas más.', ELEC);
    pon('electricidad', 'conectores', 'Conector o regleta de empalme', cargas * S.conectoresPorPunto, 'ud', 'Supuesto: tres por punto, uno para cada conductor.', ELEC, { formato: 'caja', envase: 50 });
    pon('electricidad', 'luminarias', 'Lámpara o plafón', n('luz'), 'ud', 'Uno por punto de luz. En el baño, elige una apta para su volumen.', ELEC);
    const roza = cs.reduce((s, c) => s + c.bajadas, 0);
    pon('electricidad', 'yeso-rozas', 'Yeso o mortero para tapar rozas', roza * S.rozaM * S.rozaM * 1000 * S.yesoKgPorLitro, 'kg', `Supuesto: ${nf(roza, 0)} m de bajadas por pared, roza de 4 × 4 cm. No resta el hueco del tubo.`, ELEC, { formato: 'saco', envase: 20 });
    if (cs.length) {
      const cua = ['ele-cuadro'];
      pon('electricidad', 'cuadro', 'Caja de cuadro eléctrico', 1, 'ud', 'Que tenga módulos libres para ampliar. El modelo lo fija tu instalador.', cua, { ref: 'cuadro' });
      pon('electricidad', 'iga', 'Interruptor general automático', 1, 'ud', 'El calibre depende de la potencia contratada: lo decide tu instalador. Precio de uno de 40 A.', cua, { ref: 'iga', fuente: FUENTES.bt25 });
      pon('electricidad', 'diferencial', 'Diferencial de 30 mA', Math.ceil(cs.length / 5), 'ud', 'Uno por cada cinco circuitos como mínimo.', cua, { ref: 'diferencial', fuente: FUENTES.bt25 });
      pon('electricidad', 'sobretensiones', 'Protector contra sobretensiones', 1, 'ud', 'Supuesto: confirma con tu instalador si hace falta en tu vivienda y cuál.', cua, { ref: 'sobretensiones' });
      for (const a of [...new Set(p.circuitos.filter((c) => cs.some((x) => x.codigo === c.codigo)).map((c) => c.automatico))].sort((x, y) => x - y)) {
        const de = p.circuitos.filter((c) => c.automatico === a && cs.some((x) => x.codigo === c.codigo));
        pon('electricidad', `auto-${a}`, `Automático de ${a} A`, de.length, 'ud', `Uno para cada circuito: ${de.map((c) => c.codigo).join(' y ')}.`, cua, { ref: 'automatico', fuente: FUENTES.bt25 });
      }
    }
  }

  // Fontanería
  if (tiene('fontaneria')) {
    const ap = aparatos(p), agua = p.tuberias.filter((t) => t.red !== 'desague'), de = (red: Red) => ap.filter((m) => redesDe(m).includes(red)).length;
    const grupos = new Map<string, { redes: Set<Red>; material: string; diametro: number; m: number; bajadas: number }>();
    for (const t of p.tuberias) {
      // El mismo tubo sirve para fría y caliente: se compra junto.
      const k = `${t.red === 'desague' ? 'desague' : 'agua'}-${t.material}-${t.diametro}`, g = grupos.get(k) ?? { redes: new Set<Red>(), material: t.material, diametro: t.diametro, m: 0, bajadas: 0 };
      g.redes.add(t.red); g.m += longitud(t.puntos); if (t.red !== 'desague') g.bajadas += conectados(t, p).length * Math.abs(t.altura - S.tomaAguaM);
      grupos.set(k, g);
    }
    for (const [k, g] of grupos) {
      const total = (g.m + g.bajadas) * S.margenTubo;
      const f = g.material === 'PVC' ? { formato: 'barra', envase: 3 } : g.material === 'cobre' ? { formato: 'barra', envase: 5 } : { formato: 'rollo', envase: g.diametro === 20 ? 25 : rollo(total) };
      pon('fontaneria', `tubo-${k}`, `Tubo ${g.material} ${g.diametro} mm, ${[...g.redes].map((x) => NOMBRE_RED[x].toLowerCase()).join(' y ')}`, total, 'm', `${nf(g.m)} m dibujados${g.bajadas ? ` y ${nf(g.bajadas)} m de bajadas a los aparatos` : ''}, más un ${pct(S.margenTubo)}.`, AGUA, { ref: `${g.material}-${g.diametro}`, ...f });
    }
    if (agua.length) {
      const tomas = de('fria') + de('caliente'), g = agua.reduce((s, t) => s + giros(t.puntos), 0);
      const mat = [...new Set(agua.map((t) => t.material))].join(' o ');
      pon('fontaneria', 'codos-agua', `Codo de agua para ${mat}`, g + tomas, 'ud', `${g} giros dibujados y uno por cada una de las ${tomas} tomas. Elige el diámetro de cada tramo.`, AGUA);
      pon('fontaneria', 'tes-agua', `Te de derivación para ${mat}`, Math.max(0, tomas - 2), 'ud', 'Supuesto: una por toma menos la última de cada red. Con colectores no hacen falta.', AGUA);
      pon('fontaneria', 'codo-placa', 'Codo con placa para fijar la toma a la pared', tomas, 'ud', 'Uno por toma de agua fría o caliente.', AGUA);
      const humedos = p.estancias.filter((e) => e.tipo === 'bano').length + cocinasDe(p).length;
      pon('fontaneria', 'llave-corte', 'Llave de corte empotrada', humedos * 2, 'ud', 'Una de fría y otra de caliente por baño y cocina.', AGUA);
      const conLlave = ap.filter((m) => ['lavabo', 'bide', 'fregadero', 'inodoro', 'lavavajillas', 'lavadora'].includes(m.tipo)).reduce((s, m) => s + redesDe(m).length - 1, 0);
      pon('fontaneria', 'llaves', 'Llave de escuadra', conLlave, 'ud', 'Una por toma de lavabo, bidé, fregadero, inodoro, lavadora y lavavajillas.', AGUA, { ref: 'escuadra' });
      const lat = ap.filter((m) => ['lavabo', 'bide', 'fregadero', 'inodoro'].includes(m.tipo)).reduce((s, m) => s + redesDe(m).length - 1, 0);
      pon('fontaneria', 'latiguillos', 'Latiguillo flexible', lat, 'ud', 'Uno por llave de lavabo, bidé, fregadero e inodoro. Muchos grifos ya lo traen.', AGUA, { ref: 'latiguillo' });
      const cal = agua.filter((t) => t.red === 'caliente').reduce((s, t) => s + longitud(t.puntos), 0);
      pon('fontaneria', 'coquilla', 'Coquilla aislante para agua caliente', cal * S.margenTubo, 'm', `Longitud de agua caliente dibujada más un ${pct(S.margenTubo)}.`, AGUA, { formato: 'tira', envase: 2 });
      pon('fontaneria', 'teflon', 'Rollo de teflón o sellador de roscas', Math.ceil(tomas / 8), 'ud', 'Supuesto: uno cada ocho tomas.', AGUA);
    }
    const des = p.tuberias.filter((t) => t.red === 'desague');
    if (des.length) {
      pon('fontaneria', 'codos-pvc', 'Codo de PVC para desagüe', des.reduce((s, t) => s + giros(t.puntos), 0) + de('desague'), 'ud', 'Giros dibujados más uno por aparato. Elige el diámetro de cada tramo.', AGUA);
      pon('fontaneria', 'deriv-pvc', 'Derivación de PVC', Math.max(0, de('desague') - 1), 'ud', 'Supuesto: una por aparato menos el último.', AGUA);
      pon('fontaneria', 'sifones', 'Sifón', ap.filter((m) => ['lavabo', 'bide', 'fregadero', 'lavadora', 'lavavajillas'].includes(m.tipo)).length, 'ud', 'Uno por lavabo, bidé, fregadero, lavadora y lavavajillas. No pongas dos sifones seguidos.', AGUA);
      pon('fontaneria', 'cola-pvc', 'Adhesivo para PVC', 1, 'ud', 'Un bote para toda la instalación.', AGUA);
    }
    if (p.tuberias.length) pon('fontaneria', 'abrazaderas', 'Abrazadera para tubo', Math.ceil(p.tuberias.reduce((s, t) => s + longitud(t.puntos), 0) * S.abrazaderasPorM), 'ud', 'Supuesto: una por metro. Elige el diámetro de cada tramo.', AGUA);
  }
  if (tiene('bano')) {
    const c = (...t: string[]) => p.muebles.filter((m) => t.includes(m.tipo)).length, d = 'Según los aparatos del plano.';
    pon('fontaneria', 'san-lavabo', 'Lavabo', c('lavabo'), 'ud', d, ['fon-sanitarios']); pon('fontaneria', 'san-inodoro', 'Inodoro con cisterna', c('inodoro'), 'ud', d, ['fon-sanitarios']); pon('fontaneria', 'san-bide', 'Bidé', c('bide'), 'ud', d, ['fon-sanitarios']);
    pon('fontaneria', 'san-grifo', 'Grifo de lavabo o bidé', c('lavabo', 'bide'), 'ud', d, ['fon-sanitarios']);
    pon('fontaneria', 'san-ducha', 'Plato de ducha con válvula sifónica', c('ducha'), 'ud', d, ['fon-ducha']); pon('fontaneria', 'san-banera', 'Bañera', c('banera'), 'ud', d, ['fon-ducha']);
    pon('fontaneria', 'san-grifo-ducha', 'Grifo de ducha o bañera', c('ducha', 'banera'), 'ud', d, ['fon-ducha']); pon('fontaneria', 'san-mampara', 'Mampara', c('ducha', 'banera'), 'ud', d, ['fon-ducha']);
    pon('fontaneria', 'silicona', 'Silicona para baño', c('lavabo', 'inodoro', 'bide', 'ducha', 'banera') ? banos.length * 2 : 0, 'ud', 'Supuesto: dos cartuchos por baño.', ['fon-ducha']);
  }

  // Acabados
  if (tiene('suelos')) {
    const de = (...t: string[]) => secas.filter((m) => t.includes(p.estancias.find((e) => e.id === m.id)!.suelo));
    const mad = suma(de('madera', 'roble-oscuro'), (m) => m.suelo), gres = suma(de('gres-claro', 'gres-gris', 'hidraulico'), (m) => m.suelo), micro = suma(de('cemento'), (m) => m.suelo), S1 = ['aca-suelo'];
    pon('acabados', 'suelo-madera', 'Suelo laminado o de madera', mad * S.margenPieza, 'm²', `${nf(mad)} m² más un ${pct(S.margenPieza)} para cortes.`, S1);
    pon('acabados', 'suelo-base', 'Lámina base para suelo flotante', mad * 1.05, 'm²', `${nf(mad)} m² más un 5 % de solape. Algunos suelos ya la llevan pegada.`, S1);
    ceramica('suelo-gres', 'acabados', 'Baldosa de suelo', gres, 'aca-suelo', 'suelo de baldosa');
    pon('acabados', 'suelo-micro', 'Microcemento', micro, 'm²', `${nf(micro)} m². Se vende en kits por superficie.`, S1);
    const per = suma(secas, (m) => m.perimetro), pasos = finales.filter((h) => h.tipo === 'puerta').reduce((s, h) => s + h.ancho * 2, 0);
    pon('acabados', 'rodapie', 'Rodapié', Math.max(0, per - pasos) * S.margenPieza, 'm', `Perímetro de las habitaciones menos los pasos de puerta, más un ${pct(S.margenPieza)}. Incluye las zonas detrás de los muebles.`, S1, { formato: 'barra', envase: 2.4 });
  }
  if (tiene('pintura')) {
    const m2 = suma(secas, (m) => m.pared) + suma(ms, (m) => m.suelo);
    pon('acabados', 'pintura', 'Pintura plástica para paredes y techos', (m2 * S.manos) / CONSUMOS.pintura.m2, 'L', `${nf(m2, 0)} m² × ${S.manos} manos ÷ ${CONSUMOS.pintura.m2} m² por litro. Si usas varios colores, repártela.`, ['aca-pintura'], { ref: 'pintura', formato: 'cubo', fuente: CONSUMOS.pintura });
    pon('acabados', 'imprimacion', 'Imprimación fijadora', m2 / CONSUMOS.pintura.m2, 'L', 'Supuesto: una mano con el mismo rendimiento que la pintura. En paredes ya pintadas y en buen estado puede no hacer falta.', ['aca-pintura'], { formato: 'cubo', envase: 5 });
    pon('acabados', 'cinta-pintor', 'Cinta de pintor', suma(secas, (m) => m.perimetro) * 1.5, 'm', 'Supuesto: rodapiés y marcos.', ['aca-pintura'], { formato: 'rollo', envase: 45 });
  }
  if (tiene('carpinteria')) {
    pon('acabados', 'puertas', 'Puerta de paso con marco y manilla', puertas, 'ud', 'Las del plano que quedan al terminar. Si no cambias la de entrada, resta una.', ['aca-puertas']);
    pon('acabados', 'ventanas', 'Ventana con doble acristalamiento', ventanas, 'ud', 'Las del plano. Se fabrican a medida: pide que las midan.', ['aca-ventanas']);
    pon('acabados', 'espuma', 'Espuma de poliuretano', Math.ceil((puertas + ventanas) / 3), 'ud', 'Supuesto: un bote cada tres puertas o ventanas.', ['aca-puertas']);
  }
  const cocinas = cocinasDe(p).length;
  if (tiene('cocina') && cocinas) {
    const largo = p.muebles.filter((m) => ['mueble-bajo', 'fregadero', 'cocina', 'lavavajillas', 'lavadora'].includes(m.tipo)).reduce((s, m) => s + m.ancho, 0), d = largo ? 'Suma de los muebles bajos y electrodomésticos dibujados. Pide medición antes de encargar.' : 'Dibuja los muebles bajos para saber los metros.';
    pon('acabados', 'encimera', 'Encimera', largo || cocinas, largo ? 'm' : 'ud', d, ['aca-encimera']); pon('acabados', 'muebles-cocina', 'Muebles de cocina', largo || cocinas, largo ? 'm' : 'ud', d, ['aca-cocina']);
    pon('acabados', 'grifo-cocina', 'Grifo de fregadero', p.muebles.filter((m) => m.tipo === 'fregadero').length, 'ud', 'Según el plano.', ['aca-cocina']);
  }
  return r;
}

/** Lo que falta en el plano para que la lista esté completa. */
export function faltaParaMateriales(p: Proyecto): string[] {
  const tiene = (a: Proyecto['alcance'][number]) => p.alcance.includes(a), r: string[] = [];
  if (!p.estancias.length) r.push('Marca las habitaciones: de ellas salen suelos, pintura y azulejos.');
  if (tiene('electricidad')) {
    if (!p.electricos.some((e) => e.tipo === 'cuadro')) r.push('Coloca el cuadro eléctrico para calcular cable, tubo y protecciones.');
    if (!p.electricos.some((e) => ['enchufe', 'luz', 'toma25'].includes(e.tipo))) r.push('Coloca enchufes y luces.');
    const sin = p.electricos.filter((e) => ['enchufe', 'luz', 'toma25'].includes(e.tipo) && !e.circuito).length;
    if (sin) r.push(`Asigna circuito a ${sin} ${sin === 1 ? 'punto' : 'puntos'}: su cable no está contado.`);
  }
  if (tiene('fontaneria')) for (const red of ['fria', 'caliente', 'desague'] as const) if (!p.tuberias.some((t) => t.red === red)) r.push(`Dibuja las tuberías de ${NOMBRE_RED[red].toLowerCase()}.`);
  if (tiene('bano') && p.estancias.length && !p.estancias.some((e) => e.tipo === 'bano')) r.push('Marca qué habitación es el baño.');
  if (p.fondo && !p.fondo.calibrado) r.push('Calibra el plano: sin escala, todas las cantidades son falsas.');
  return r;
}
export const NO_INCLUYE = 'No incluye herramientas, electrodomésticos, termo, muebles sueltos, falsos techos ni nivelación de suelos.';
