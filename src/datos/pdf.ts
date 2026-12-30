/** Presupuesto en PDF, generado en el dispositivo. */
import { NOMBRE_GREMIO } from '../dominio/catalogo';
import { AVISO } from '../dominio/normativa';
import { costePartida, totales } from '../dominio/presupuesto';
import { GREMIOS, type Proyecto } from '../dominio/tipos';

export async function presupuestoPDF(p: Proyecto): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const d = new jsPDF({ unit: 'mm', format: 'a4' }), t = totales(p), X = 15, D = 195;
  let y = 20;
  // La fuente estándar del PDF solo cubre WinAnsi: se sustituye lo que quede fuera.
  const limpio = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ').replace(/[^\u0020-\u00ff€–—‘’“”•…]/g, '?');
  const eur = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  const der = (s: string, x: number) => d.text(limpio(s), x, y, { align: 'right' });
  const salto = (h: number) => { if (y + h > 280) { d.addPage(); y = 20; } };
  d.setProperties({ title: `Presupuesto: ${p.nombre}` });
  d.setFont('helvetica', 'bold').setFontSize(18); for (const l of d.splitTextToSize(limpio(`Presupuesto: ${p.nombre}`), D - X) as string[]) { d.text(l, X, y); y += 8; }
  d.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90); d.text(limpio(`${new Date().toLocaleDateString('es-ES')} · Precios estimados sin IVA. ${AVISO}`), X, y); y += 10; d.setTextColor(20);
  for (const g of GREMIOS) {
    const ps = p.partidas.filter((x) => x.gremio === g); if (!ps.length) continue;
    salto(20); d.setFont('helvetica', 'bold').setFontSize(12); d.text(limpio(NOMBRE_GREMIO[g]), X, y); der(eur(ps.reduce((s, x) => s + costePartida(x), 0)), D); y += 2; d.setDrawColor(150).line(X, y, D, y); y += 5;
    d.setFont('helvetica', 'normal').setFontSize(10);
    for (const x of ps) {
      const ls = d.splitTextToSize(limpio(x.nombre + (x.hagoYo ? ' (mano de obra propia)' : '')), 95) as string[]; salto(ls.length * 5 + 1);
      der(`${x.cantidad.toLocaleString('es-ES')} ${x.unidad}`, 138); der(eur(x.material + (x.hagoYo ? 0 : x.manoObra)), 166); der(eur(costePartida(x)), D);
      for (const l of ls) { d.text(l, X, y); y += 5; } y += 1;
    }
    y += 4;
  }
  salto(34); d.line(X, y, D, y); y += 7;
  for (const [n, v] of [['Suma de partidas', t.partidas], ...(Math.abs(t.ajuste) > 0.005 ? [['Diferencia por presupuestos aceptados', t.ajuste] as const] : []), [`Imprevistos (${p.imprevistosPct.toLocaleString('es-ES')} %)`, t.imprevistos], [`IVA (${p.ivaPct.toLocaleString('es-ES')} %)`, t.iva]] as const) { d.text(n, X, y); der(eur(v), D); y += 6; }
  d.setFont('helvetica', 'bold').setFontSize(13); y += 1; d.text('Total', X, y); der(eur(t.total), D);
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(110); d.text(`Generado con ReformaCopilot · ${i} de ${n}`, X, 290); }
  return d.output('blob');
}
