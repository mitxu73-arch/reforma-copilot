/**
 * Modelo de datos del proyecto. Los esquemas de Zod son la única fuente de verdad:
 * de ellos salen los tipos de TypeScript y la validación al importar un JSON.
 * Unidades: metros (plano), euros sin IVA (dinero), días naturales (duraciones).
 */
import { z } from 'zod';

export const VERSION_ESQUEMA = 1;

const id = z.string().min(1).max(80);
const num = z.number().finite();
const positivo = num.min(0);
const texto = z.string().max(20_000);
const corto = z.string().max(400);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const esquemaPunto = z.object({ x: num, y: num });
export type Punto = z.infer<typeof esquemaPunto>;

export const ESTADOS_OBRA = ['existente', 'nuevo', 'demoler'] as const;
export const TIPOS_PARED = ['desconocida', 'tabique', 'carga'] as const;

export const esquemaPared = z.object({
  id, a: esquemaPunto, b: esquemaPunto,
  grosor: num.min(0.02).max(1.5), altura: num.min(0.2).max(10),
  tipo: z.enum(TIPOS_PARED).default('desconocida'),
  estado: z.enum(ESTADOS_OBRA).default('existente'),
});
export type Pared = z.infer<typeof esquemaPared>;

export const esquemaHueco = z.object({
  id, paredId: id, tipo: z.enum(['puerta', 'ventana']),
  /** Posición del centro a lo largo de la pared, de 0 (extremo a) a 1 (extremo b). */
  pos: num.min(0).max(1),
  ancho: num.min(0.2).max(10), alto: num.min(0.2).max(5), antepecho: positivo.max(4),
});
export type Hueco = z.infer<typeof esquemaHueco>;

export const TIPOS_ESTANCIA = ['salon', 'cocina', 'dormitorio', 'bano', 'pasillo', 'vestibulo', 'terraza', 'otro'] as const;
export type TipoEstancia = (typeof TIPOS_ESTANCIA)[number];
export const SUELOS = ['madera', 'roble-oscuro', 'gres-claro', 'gres-gris', 'cemento', 'hidraulico'] as const;
export type Suelo = (typeof SUELOS)[number];

export const esquemaEstancia = z.object({
  id, nombre: corto, tipo: z.enum(TIPOS_ESTANCIA),
  puntos: z.array(esquemaPunto).min(3).max(200),
  suelo: z.enum(SUELOS).default('madera'),
  colorPared: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#f3efe6'),
  /** Aspecto previo a la reforma, para el antes/después. */
  sueloAntes: z.enum(SUELOS).default('gres-gris'),
  colorParedAntes: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#d9cfb8'),
});
export type Estancia = z.infer<typeof esquemaEstancia>;

export const TIPOS_ELECTRICO = ['enchufe', 'toma25', 'interruptor', 'conmutador', 'luz', 'cuadro', 'caja'] as const;
export type TipoElectrico = (typeof TIPOS_ELECTRICO)[number];
export const CIRCUITOS = ['C1', 'C2', 'C3', 'C4', 'C5'] as const;
export type CodigoCircuito = (typeof CIRCUITOS)[number];

export const esquemaElectrico = z.object({
  id, tipo: z.enum(TIPOS_ELECTRICO), x: num, y: num,
  /** Altura desde el suelo terminado. */
  altura: positivo.max(10),
  circuito: z.enum(CIRCUITOS).nullable().default(null),
  /** Modelo elegido por el usuario. */ equipo: z.string().max(120).optional(),
});
export type Electrico = z.infer<typeof esquemaElectrico>;

export const esquemaCircuito = z.object({
  codigo: z.enum(CIRCUITOS),
  seccion: num.min(0.5).max(50), automatico: num.min(1).max(125),
  /** Longitud manual en metros; null = estimada a partir del plano. */
  longitud: positivo.max(500).nullable().default(null),
});
export type Circuito = z.infer<typeof esquemaCircuito>;

export const REDES = ['fria', 'caliente', 'desague'] as const;
export type Red = (typeof REDES)[number];
export const MATERIALES_TUBO = ['PEX', 'cobre', 'PVC'] as const;

export const esquemaTuberia = z.object({
  id, red: z.enum(REDES), puntos: z.array(esquemaPunto).min(2).max(200),
  material: z.enum(MATERIALES_TUBO),
  /** Diámetro nominal exterior en mm. */
  diametro: num.min(6).max(250),
  /** Pendiente en % (solo desagües). */
  pendiente: positivo.max(100).default(2),
  /** Altura del eje respecto al suelo; negativa si va bajo el pavimento. */
  altura: num.min(-1).max(10),
});
export type Tuberia = z.infer<typeof esquemaTuberia>;

export const esquemaMueble = z.object({
  id, tipo: corto, x: num, y: num,
  ancho: num.min(0.05).max(10), fondo: num.min(0.05).max(10), alto: num.min(0.01).max(5),
  rot: num.default(0),
  /** Color propio; si falta, lo pone el estilo de la vivienda. */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  /** Precio que ha puesto el usuario, con IVA. */ precio: positivo.optional(),
  /** Otro modelo del mismo mueble (ver MODELOS). */ modelo: z.string().max(30).optional(),
  /** Color y acabado de las partes que no son la principal. */ partes: z.record(z.string(), z.string().max(20)).optional(), acabados: z.record(z.string(), z.string().max(20)).optional(),
  /** Altura desde el suelo, si no es la habitual. */ z: z.number().optional(),
  /** Grifo o aparato elegido por el usuario, para la instalación. */ equipo: z.string().max(120).optional(),
  /** Ya lo tiene: no suma en la lista de la compra. */ tengo: z.boolean().optional(),
});
export type Mueble = z.infer<typeof esquemaMueble>;

export const esquemaFondo = z.object({
  blobId: id, anchoPx: num.positive(), altoPx: num.positive(),
  x: num, y: num, metrosPorPx: num.positive(), opacidad: num.min(0).max(1), calibrado: z.boolean(),
});

export const GREMIOS = ['demolicion', 'albanileria', 'electricidad', 'fontaneria', 'acabados'] as const;
export type Gremio = (typeof GREMIOS)[number];

export const esquemaPartida = z.object({
  id, gremio: z.enum(GREMIOS), nombre: corto, unidad: z.string().max(20),
  cantidad: positivo, material: positivo, manoObra: positivo,
  /** Si es true, la mano de obra no suma: la hace el propio usuario. */
  hagoYo: z.boolean().default(false),
  /** Clave de la partida automática, para poder recalcular cantidades. */
  clave: corto.nullable().default(null),
  origenPrecio: corto.default('Introducido a mano'),
});
export type Partida = z.infer<typeof esquemaPartida>;

export const esquemaCompra = z.object({
  id, nombre: corto, cantidad: positivo, unidad: z.string().max(40),
  gremio: z.enum(GREMIOS), comprado: z.boolean().default(false),
  clave: corto.nullable().default(null),
  /** Cantidad que pide la obra; `cantidad` son los envases enteros que hay que comprar. */
  neto: positivo.default(0), unidadNeta: z.string().max(20).default(''),
  formato: z.string().max(20).default(''), envase: positivo.default(1),
  /** Precio de un envase con IVA; null si no se conoce. */
  precio: positivo.nullable().default(null), origenPrecio: corto.default(''), urlPrecio: z.string().max(1000).default(''),
  /** El usuario ha puesto el precio o el envase: no se cambia al recalcular. */
  precioPropio: z.boolean().default(false),
  detalle: texto.default(''), fuente: z.object({ titulo: corto, url: z.string().max(1000) }).nullable().default(null),
});
export type Compra = z.infer<typeof esquemaCompra>;

export const esquemaGasto = z.object({
  id, fecha, concepto: corto, gremio: z.enum(GREMIOS), importe: num,
});
export type Gasto = z.infer<typeof esquemaGasto>;

/** Presupuesto que ha dado una empresa. */
export const esquemaOferta = z.object({ id, gremio: z.enum(GREMIOS), empresa: corto, importe: positivo, /** El importe ya lleva el IVA. */ conIva: z.boolean(), fecha, notas: z.string().max(2000).default(''), elegida: z.boolean().default(false) });
export type Oferta = z.infer<typeof esquemaOferta>;

export const EFECTOS = ['ninguno', 'demolicion', 'tabiqueria', 'instalaciones', 'acabados', 'equipamiento'] as const;
export type Efecto = (typeof EFECTOS)[number];

export const esquemaFase = z.object({ id, nombre: corto, efecto: z.enum(EFECTOS).default('ninguno') });
export type Fase = z.infer<typeof esquemaFase>;

export const esquemaTarea = z.object({
  id, faseId: id, titulo: corto, notas: texto.default(''),
  estado: z.enum(['pendiente', 'en-curso', 'hecha']).default('pendiente'),
  dias: num.min(1).max(365), dependeDe: z.array(id).max(50).default([]),
  /** No empezar antes de esta fecha, aunque las dependencias lo permitan. */
  desde: fecha.nullable().default(null),
  checklist: z.array(z.object({ id, texto: corto, hecho: z.boolean() })).max(100).default([]),
  /** Tarea que debe hacer o supervisar un profesional. */
  profesional: corto.nullable().default(null),
  pos: esquemaPunto.nullable().default(null),
});
export type Tarea = z.infer<typeof esquemaTarea>;

export const esquemaFoto = z.object({
  id, blobId: id, fecha, titulo: corto, momento: z.enum(['antes', 'durante', 'despues']),
  estanciaId: id.nullable().default(null),
});
export type Foto = z.infer<typeof esquemaFoto>;

/** Copia de los muebles y colores para volver a ella cuando se quiera. */
export const esquemaDiseno = z.object({
  id, nombre: corto, fecha: z.string().max(40), estilo: z.string().max(40),
  estancias: z.array(z.object({ id, suelo: z.enum(SUELOS), colorPared: z.string().max(20) })).max(500), muebles: z.array(esquemaMueble).max(2000),
  /** Miniatura en JPEG, muy pequeña. */ mini: z.string().max(40_000).startsWith('data:image/jpeg;base64,').optional(),
});
export type DisenoGuardado = z.infer<typeof esquemaDiseno>;

export const ALCANCES = ['demolicion', 'bano', 'cocina', 'electricidad', 'fontaneria', 'suelos', 'pintura', 'carpinteria'] as const;
export type Alcance = (typeof ALCANCES)[number];

export const esquemaProyecto = z.object({
  version: z.literal(VERSION_ESQUEMA), id, nombre: corto, creado: z.string().max(40),
  revision: z.number().int().min(0).default(0),
  ejemplo: z.boolean().default(false),
  vivienda: z.object({ anio: z.number().int().min(1700).max(2200).nullable(), alturaTecho: num.min(1.8).max(6), notas: texto }),
  alcance: z.array(z.enum(ALCANCES)),
  /** Estilo de decoración (ver dominio/estilos.ts). */
  estilo: z.string().max(40).optional(),
  disenos: z.array(esquemaDiseno).max(20).optional(),
  fondo: esquemaFondo.nullable().default(null),
  paredes: z.array(esquemaPared).max(3000), huecos: z.array(esquemaHueco).max(3000),
  estancias: z.array(esquemaEstancia).max(500), electricos: z.array(esquemaElectrico).max(3000),
  circuitos: z.array(esquemaCircuito).max(20), tuberias: z.array(esquemaTuberia).max(2000),
  muebles: z.array(esquemaMueble).max(2000),
  partidas: z.array(esquemaPartida).max(3000), compras: z.array(esquemaCompra).max(3000), gastos: z.array(esquemaGasto).max(5000),
  ofertas: z.array(esquemaOferta).max(300).optional(),
  imprevistosPct: positivo.max(100), ivaPct: positivo.max(100),
  inicioObra: fecha, fases: z.array(esquemaFase).max(100), tareas: z.array(esquemaTarea).max(2000), fotos: z.array(esquemaFoto).max(2000),
  /** Comprobaciones de seguridad marcadas por el usuario. */
  comprobaciones: z.record(z.string(), z.boolean()).default({}),
});
export type Proyecto = z.infer<typeof esquemaProyecto>;

/** Fragmento indexable de un documento. */
export const esquemaFragmento = z.object({
  id, texto, seccion: corto, pagina: z.number().int().min(1).nullable(),
  vector: z.array(num).max(8192).optional(), modeloVector: corto.optional(),
});
export type Fragmento = z.infer<typeof esquemaFragmento>;

export const esquemaDocumento = z.object({
  id, proyectoId: id, nombre: corto, tipo: z.enum(['pdf', 'texto', 'foto', 'nota']),
  fecha: z.string().max(40), blobId: id.nullable(), paginas: z.number().int().nullable(),
  fragmentos: z.array(esquemaFragmento).max(20_000),
});
export type Documento = z.infer<typeof esquemaDocumento>;

export const esquemaCita = z.object({
  n: z.number().int(), documento: corto, seccion: corto, pagina: z.number().int().nullable(),
  texto, origen: z.enum(['documento', 'guia', 'proyecto']), url: z.string().max(1000).nullable().default(null),
});
export type Cita = z.infer<typeof esquemaCita>;
export const esquemaRiesgo = z.object({
  id: corto, titulo: corto, detalle: texto, profesional: corto, nivel: z.enum(['alto', 'medio']),
});
export type Riesgo = z.infer<typeof esquemaRiesgo>;

export const esquemaMensaje = z.object({
  id, proyectoId: id, fecha: z.string().max(40), autor: z.enum(['usuario', 'copiloto']), texto: z.string().max(60_000),
  citas: z.array(esquemaCita).default([]), riesgos: z.array(esquemaRiesgo).default([]),
  confianza: z.enum(['alta', 'media', 'baja', 'ninguna']).nullable().default(null),
  motivoConfianza: corto.default(''), modelo: corto.nullable().default(null), avisos: z.array(corto).default([]),
});
export type Mensaje = z.infer<typeof esquemaMensaje>;

export const nuevoId = () => crypto.randomUUID();
export const hoy = () => aFecha(new Date());
/** Fecha local AAAA-MM-DD (toISOString daría la fecha en UTC). */
export const aFecha = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
