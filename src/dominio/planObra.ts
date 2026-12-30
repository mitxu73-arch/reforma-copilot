/** Fases, tareas y calendario por dependencias. */
import { aFecha, nuevoId, type Fase, type Proyecto, type Tarea } from './tipos';

export const sumarDias = (f: string, n: number) => { const d = new Date(`${f}T12:00:00`); d.setDate(d.getDate() + n); return aFecha(d); };
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export interface Programada { inicio: string; /** Último día, incluido. */ fin: string; bloqueada: boolean }

/** Fecha más temprana posible de cada tarea. Las tareas en un ciclo se devuelven aparte. */
export function programar(tareas: Tarea[], inicioObra: string): { fechas: Map<string, Programada>; ciclo: string[] } {
  const porId = new Map(tareas.map((t) => [t.id, t]));
  const fechas = new Map<string, Programada>(), ciclo = new Set<string>(), pila = new Set<string>();
  const visitar = (t: Tarea): Programada => {
    const ya = fechas.get(t.id);
    if (ya) return ya;
    pila.add(t.id);
    let inicio = t.desde && t.desde > inicioObra ? t.desde : inicioObra, bloqueada = false;
    for (const d of t.dependeDe) {
      const dep = porId.get(d);
      if (!dep) continue;
      if (dep.estado !== 'hecha') bloqueada = true;
      if (pila.has(d)) { ciclo.add(t.id); continue; }
      const despues = sumarDias(visitar(dep).fin, 1);
      if (despues > inicio) inicio = despues;
    }
    pila.delete(t.id);
    const r = { inicio, fin: sumarDias(inicio, t.dias - 1), bloqueada };
    fechas.set(t.id, r);
    return r;
  };
  tareas.forEach(visitar);
  return { fechas, ciclo: [...ciclo] };
}

/** ¿Hacer que `id` dependa de `dep` crearía un círculo? */
export function creaCiclo(tareas: Tarea[], id: string, dep: string): boolean {
  if (id === dep) return true;
  const vistos = new Set<string>(), cola = [dep];
  while (cola.length) {
    const x = cola.pop()!;
    if (x === id) return true;
    if (vistos.has(x)) continue;
    vistos.add(x);
    cola.push(...(tareas.find((t) => t.id === x)?.dependeDe ?? []));
  }
  return false;
}

export const progreso = (tareas: Tarea[]) => (tareas.length ? Math.round((tareas.filter((t) => t.estado === 'hecha').length / tareas.length) * 100) : 0);

interface Modelo { clave: string; fase: string; titulo: string; dias: number; dep?: string[]; pro?: string; pasos: string[]; si?: (p: Proyecto) => boolean }
const con = (...a: Proyecto['alcance']) => (p: Proyecto) => a.some((x) => p.alcance.includes(x));

const FASES: [clave: string, nombre: string, efecto: Fase['efecto']][] = [
  ['pre', 'Preparación y permisos', 'ninguno'], ['dem', 'Demolición', 'demolicion'], ['alb', 'Tabiques y albañilería', 'tabiqueria'],
  ['ins', 'Instalaciones', 'instalaciones'], ['aca', 'Revestimientos y acabados', 'acabados'], ['equ', 'Montaje y remates', 'equipamiento'],
];

const MODELOS: Modelo[] = [
  { clave: 'medir', fase: 'pre', titulo: 'Medir la vivienda y cerrar el plano', dias: 2, pasos: ['Medir cada estancia dos veces', 'Localizar bajante, llave de agua y cuadro', 'Fotografiar todas las paredes'] },
  { clave: 'permiso', fase: 'pre', titulo: 'Tramitar permiso municipal y avisar a la comunidad', dias: 15, dep: ['medir'], pro: 'Ayuntamiento o arquitecto técnico', pasos: ['Preguntar en el ayuntamiento qué trámite corresponde', 'Comunicarlo por escrito a la comunidad', 'Consultar horarios de ruido', 'Revisar si el seguro cubre la obra'] },
  { clave: 'estructura', fase: 'pre', titulo: 'Confirmar qué paredes no son estructurales', dias: 3, dep: ['medir'], pro: 'Arquitecto o aparejador', pasos: ['Pedir planos del edificio', 'Visita del técnico', 'Guardar su confirmación por escrito'], si: con('demolicion') },
  { clave: 'amianto', fase: 'pre', titulo: 'Descartar amianto antes de romper', dias: 3, dep: ['medir'], pro: 'Empresa inscrita en el RERA', pasos: ['Revisar bajantes, conductos y falsos techos', 'Si hay dudas, no tocar y encargar un análisis'], si: (p) => (p.vivienda.anio === null || p.vivienda.anio <= 2002) && con('demolicion', 'bano', 'fontaneria')(p) },
  { clave: 'cortes', fase: 'dem', titulo: 'Cortar agua, luz y gas en la zona', dias: 1, dep: ['permiso'], pasos: ['Cerrar y comprobar la llave de agua', 'Bajar el general y comprobar ausencia de tensión', 'No manipular el gas: avisar a la empresa instaladora'], si: con('demolicion', 'bano', 'cocina', 'electricidad', 'fontaneria') },
  { clave: 'demoler', fase: 'dem', titulo: 'Demoler tabiques no estructurales', dias: 2, dep: ['cortes', 'estructura', 'amianto'], pasos: ['Gafas, mascarilla, guantes y casco', 'Comprobar que no hay cables ni tubos dentro', 'Demoler de arriba abajo', 'No acumular escombros en un punto'], si: con('demolicion') },
  { clave: 'picar', fase: 'dem', titulo: 'Retirar sanitarios, alicatado y suelo del baño', dias: 3, dep: ['cortes', 'amianto'], pasos: ['Desmontar sanitarios', 'Tapar los desagües', 'Picar alicatado', 'Retirar escombros al contenedor'], si: con('bano') },
  { clave: 'tabiques', fase: 'alb', titulo: 'Levantar tabiques nuevos', dias: 3, dep: ['demoler'], pasos: ['Replantear en el suelo', 'Montar la estructura', 'Cerrar una cara y dejar la otra para instalaciones'], si: (p) => p.paredes.some((w) => w.estado === 'nuevo') },
  { clave: 'rozas', fase: 'ins', titulo: 'Marcar y abrir rozas', dias: 2, dep: ['tabiques', 'demoler', 'picar'], pasos: ['Marcar recorridos según el plano', 'Confirmar el trazado con el instalador', 'Abrir rozas sin tocar muros de carga'], si: con('electricidad', 'fontaneria') },
  { clave: 'agua', fase: 'ins', titulo: 'Instalar agua y desagües', dias: 4, dep: ['rozas'], pro: 'Fontanero, al menos para la revisión', pasos: ['Colocar desagües con su pendiente', 'Tender agua fría y caliente', 'Prueba de presión', 'Fotografiar antes de tapar'], si: con('fontaneria') },
  { clave: 'luz', fase: 'ins', titulo: 'Instalar circuitos y cuadro', dias: 4, dep: ['rozas'], pro: 'Empresa instaladora habilitada', pasos: ['Colocar tubos y cajas', 'Cableado por el instalador o bajo su dirección', 'Montar el cuadro', 'Mediciones y certificado'], si: con('electricidad') },
  { clave: 'cerrar', fase: 'alb', titulo: 'Tapar rozas y regularizar paredes', dias: 2, dep: ['agua', 'luz'], pasos: ['Comprobar que hay fotos de todo', 'Tapar rozas', 'Dejar secar'], si: con('electricidad', 'fontaneria') },
  { clave: 'imper', fase: 'aca', titulo: 'Impermeabilizar y alicatar el baño', dias: 6, dep: ['cerrar', 'picar'], pasos: ['Impermeabilizar suelo y ducha', 'Prueba de estanqueidad', 'Alicatar paredes', 'Solar con pendiente a desagüe', 'Rejuntar'], si: con('bano') },
  { clave: 'pintar', fase: 'aca', titulo: 'Pintar techos y paredes', dias: 4, dep: ['cerrar', 'imper'], pasos: ['Reparar y lijar', 'Imprimación', 'Primera mano', 'Segunda mano'], si: con('pintura') },
  { clave: 'suelo', fase: 'aca', titulo: 'Colocar el suelo', dias: 4, dep: ['pintar', 'cerrar'], pasos: ['Comprobar nivel y humedad', 'Aclimatar el material', 'Colocar dejando junta perimetral', 'Rodapiés'], si: con('suelos') },
  { clave: 'puertas', fase: 'equ', titulo: 'Montar puertas y ventanas', dias: 3, dep: ['suelo'], pasos: ['Comprobar medidas', 'Montar', 'Sellar'], si: con('carpinteria') },
  { clave: 'cocina', fase: 'equ', titulo: 'Montar la cocina', dias: 4, dep: ['suelo', 'pintar'], pasos: ['Nivelar muebles', 'Medir y montar la encimera', 'Conectar fregadero y electrodomésticos', 'Gas: solo empresa habilitada'], si: con('cocina') },
  { clave: 'sanitarios', fase: 'equ', titulo: 'Montar sanitarios y grifería', dias: 2, dep: ['imper', 'pintar'], pasos: ['Colocar inodoro y lavabo', 'Montar mampara', 'Comprobar fugas durante 24 horas'], si: con('bano') },
  { clave: 'repaso', fase: 'equ', titulo: 'Repaso final y limpieza', dias: 2, dep: ['puertas', 'cocina', 'sanitarios', 'suelo'], pasos: ['Probar todos los enchufes y luces', 'Probar todos los desagües', 'Lista de remates', 'Archivar certificados y facturas'] },
];

/** Plan inicial según el alcance. Las duraciones son supuestos para una sola persona. */
export function generarPlan(p: Proyecto): { fases: Fase[]; tareas: Tarea[] } {
  const activos = MODELOS.filter((m) => !m.si || m.si(p));
  const ids = new Map(activos.map((m) => [m.clave, nuevoId()]));
  /** Si una tarea previa no aplica, se heredan sus propias dependencias para no romper el orden. */
  const resolver = (clave: string): string[] => {
    const i = ids.get(clave);
    return i ? [i] : (MODELOS.find((m) => m.clave === clave)?.dep ?? []).flatMap(resolver);
  };
  const idFase = new Map(FASES.map(([c]) => [c, nuevoId()]));
  return {
    fases: FASES.filter(([c]) => activos.some((m) => m.fase === c)).map(([c, nombre, efecto]) => ({ id: idFase.get(c)!, nombre, efecto })),
    tareas: activos.map((m) => ({
      id: ids.get(m.clave)!, faseId: idFase.get(m.fase)!, titulo: m.titulo, notas: '', estado: 'pendiente', dias: m.dias,
      dependeDe: [...new Set((m.dep ?? []).flatMap(resolver))], desde: null, profesional: m.pro ?? null, pos: null,
      checklist: m.pasos.map((texto) => ({ id: nuevoId(), texto, hecho: false })),
    })),
  };
}

/** La tarea del momento, las que se pueden adelantar y las que vienen detrás. */
export function tareasDeHoy(tareas: Tarea[], fechas: Map<string, Programada>) {
  const ord = tareas.filter((t) => t.estado !== 'hecha').sort((a, b) => (fechas.get(a.id)?.inicio ?? '').localeCompare(fechas.get(b.id)?.inicio ?? '')), libres = ord.filter((t) => !fechas.get(t.id)?.bloqueada);
  // Si todo está bloqueado (dependencias en círculo) se enseña igualmente la primera.
  const ahora = libres.find((t) => t.estado === 'en-curso') ?? libres[0] ?? ord[0] ?? null;
  return { ahora, tambien: libres.filter((t) => t !== ahora).slice(0, 4), despues: ord.filter((t) => t !== ahora && !libres.includes(t)).slice(0, 3) };
}

interface Ayuda { /** Partidas cuyo material se usa en la tarea. */ partidas: string[]; herramientas: string[]; cuidado?: string; rayosx?: true }
const AYUDA: Record<string, Ayuda> = {
  medir: { partidas: [], herramientas: ['Metro o medidor láser', 'Papel y lápiz', 'Móvil para las fotos'] },
  cortes: { partidas: [], herramientas: ['Comprobador de tensión', 'Linterna', 'Cinta para señalizar'], cuidado: 'Comprueba siempre que no hay tensión, aunque hayas bajado el general.' },
  demoler: { partidas: [], herramientas: ['Gafas', 'Mascarilla', 'Guantes', 'Casco', 'Maza y cincel', 'Sacos de escombro'], cuidado: 'No toques una pared sin la confirmación escrita de que no es estructural.', rayosx: true },
  picar: { partidas: [], herramientas: ['Gafas', 'Mascarilla', 'Guantes', 'Martillo y cincel', 'Sacos de escombro'], cuidado: 'Con el agua cortada y los desagües tapados.', rayosx: true },
  tabiques: { partidas: ['alb-tabique'], herramientas: ['Nivel', 'Metro', 'Atornillador', 'Cúter', 'Tijera de chapa'] },
  rozas: { partidas: [], herramientas: ['Gafas', 'Mascarilla', 'Protección para los oídos', 'Nivel', 'Lápiz', 'Detector de cables y tubos', 'Rozadora o cincel'], cuidado: 'Pasa el detector antes de abrir. Nunca hagas rozas en un muro de carga.', rayosx: true },
  agua: { partidas: ['fon-bano', 'fon-cocina', 'fon-desagues'], herramientas: [], cuidado: 'No tapes nada hasta pasar la prueba de presión y hacer fotos.', rayosx: true },
  luz: { partidas: ['ele-circuitos', 'ele-enchufes', 'ele-luces', 'ele-cuadro'], herramientas: [], cuidado: 'Haz fotos de los cables antes de tapar.', rayosx: true },
  imper: { partidas: ['alb-imper', 'alb-alicatado', 'alb-solado'], herramientas: ['Llana dentada', 'Cortadora de azulejos', 'Crucetas', 'Nivel', 'Cubo y mezclador'] },
  pintar: { partidas: ['aca-pintura'], herramientas: ['Rodillo y brocha', 'Cinta de carrocero', 'Plástico para cubrir', 'Lija', 'Escalera'] },
  suelo: { partidas: ['aca-suelo'], herramientas: ['Sierra', 'Metro', 'Cuñas', 'Taco y martillo', 'Rodilleras'] },
  puertas: { partidas: ['aca-puertas', 'aca-ventanas'], herramientas: ['Nivel', 'Cuñas', 'Atornillador', 'Espuma y sellador'] },
  cocina: { partidas: ['aca-cocina', 'aca-encimera'], herramientas: ['Nivel', 'Taladro', 'Atornillador', 'Detector de cables y tubos'], cuidado: 'Mira qué pasa por dentro de la pared antes de colgar los muebles altos.', rayosx: true },
  sanitarios: { partidas: ['fon-sanitarios', 'fon-ducha'], herramientas: ['Nivel', 'Llaves', 'Taladro con broca para azulejo', 'Silicona'], cuidado: 'Mira qué pasa por dentro de la pared antes de taladrar.', rayosx: true },
};
/** Solo para las tareas generadas por la aplicación: se reconocen por su título. */
export const ayudaDe = (t: Tarea): Ayuda | null => AYUDA[MODELOS.find((m) => m.titulo === t.titulo)?.clave ?? ''] ?? null;
