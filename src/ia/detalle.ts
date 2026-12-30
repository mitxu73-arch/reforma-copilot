/** Datos del proyecto con más detalle, para un modelo que puede relacionarlos. */
import { ELECTRICOS, NOMBRE_ESTANCIA, NOMBRE_GREMIO, NOMBRE_RED } from '../dominio/catalogo';
import { revisarDiseno } from '../dominio/diseno';
import { estiloDe } from '../dominio/estilos';
import { revisarElectricidad } from '../dominio/electricidad';
import { revisarFontaneria } from '../dominio/fontaneria';
import { estanciaEn, dist, longitud } from '../dominio/geometria';
import { programar } from '../dominio/planObra';
import { costePartida, euros } from '../dominio/presupuesto';
import { GREMIOS, hoy, type Proyecto } from '../dominio/tipos';
import type { Fuente } from './indice';

const nf = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });
const contar = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].map(([x, n]) => `${n} × ${x}`).join(', ');

export function detalleProyecto(p: Proyecto): Fuente[] {
  const f = (seccion: string, texto: string): Fuente => ({ origen: 'proyecto', documento: `Tu proyecto: ${p.nombre}`, fragmento: { id: `d-${seccion}`, texto: texto.slice(0, 9000), seccion, pagina: null } });
  const r: Fuente[] = [], donde = (q: { x: number; y: number }) => estanciaEn(q, p.estancias)?.nombre ?? 'fuera de las estancias';
  r.push(f('Vivienda y alcance', `Edificio ${p.vivienda.anio ? `de ${p.vivienda.anio}` : 'de año desconocido'}, techo a ${nf(p.vivienda.alturaTecho)} m. Estilo de decoración: ${p.estilo ? estiloDe(p).nombre : 'sin elegir (la app usa el nórdico)'}. Se reforma: ${p.alcance.join(', ') || 'nada marcado'}. Inicio de la obra: ${p.inicioObra}. Hoy es ${hoy()}. ${p.ejemplo ? 'Es el piso de ejemplo de la app, con medidas inventadas.' : ''}`));
  if (p.paredes.length) r.push(f('Paredes, puertas y ventanas', p.paredes.map((w, i) => {
    const hs = p.huecos.filter((h) => h.paredId === w.id);
    return `Pared ${i + 1}: ${nf(dist(w.a, w.b))} m de largo, ${nf(w.grosor * 100)} cm de grosor, tipo ${w.tipo}, estado ${w.estado}${hs.length ? `, con ${hs.map((h) => `${h.tipo} de ${nf(h.ancho)} × ${nf(h.alto)} m`).join(' y ')}` : ''}.`;
  }).join('\n')));
  const porZona = p.estancias.map((e) => {
    const el = p.electricos.filter((x) => estanciaEn(x, p.estancias)?.id === e.id).map((x) => `${ELECTRICOS[x.tipo].nombre.toLowerCase()}${x.circuito ? ` (${x.circuito})` : ' (sin circuito)'} a ${nf(x.altura)} m`);
    const mu = p.muebles.filter((x) => estanciaEn(x, p.estancias)?.id === e.id).map((x) => x.tipo);
    return `${e.nombre} (${NOMBRE_ESTANCIA[e.tipo].toLowerCase()}): electricidad: ${contar(el) || 'nada'}; muebles y aparatos: ${contar(mu) || 'nada'}.`;
  });
  if (porZona.length) r.push(f('Qué hay en cada estancia', porZona.join('\n')));
  if (p.tuberias.length) r.push(f('Tuberías dibujadas', p.tuberias.map((t) => `${NOMBRE_RED[t.red]} de ${t.material} de ${nf(t.diametro)} mm, ${nf(longitud(t.puntos))} m, de ${donde(t.puntos[0])} a ${donde(t.puntos[t.puntos.length - 1])}${t.red === 'desague' ? `, pendiente ${nf(t.pendiente)} %` : ''}.`).join('\n')));
  const avisos = [...revisarElectricidad(p), ...revisarFontaneria(p), ...revisarDiseno(p)];
  r.push(f('Revisión automática de la app', avisos.length ? avisos.map((a) => `${a.nivel === 'error' ? 'Problema' : a.nivel === 'aviso' ? 'Aviso' : 'Información'}: ${a.texto}${a.consejo ? ` ${a.consejo}` : ''}`).join('\n') : 'Las comprobaciones automáticas no encuentran problemas. No sustituyen la revisión de un profesional.'));
  if (p.partidas.length) r.push(f('Partidas del presupuesto', GREMIOS.flatMap((g) => p.partidas.filter((x) => x.gremio === g).map((x) => `${NOMBRE_GREMIO[g]}, ${x.nombre}: ${nf(x.cantidad)} ${x.unidad}, ${euros(costePartida(x))}${x.hagoYo ? ', lo hace la persona usuaria' : ''}.`)).join('\n')));
  if (p.tareas.length) {
    const { fechas } = programar(p.tareas, p.inicioObra);
    r.push(f('Tareas de la obra', p.tareas.map((t) => { const x = fechas.get(t.id); return `${t.titulo}: ${t.estado}${x ? `, del ${x.inicio} al ${x.fin}` : ''}${t.profesional ? `, profesional: ${t.profesional}` : ''}.`; }).join('\n')));
  }
  return r;
}
