/**
 * Datos normativos usados por la app, cada uno con su referencia.
 * REGLA DEL PROYECTO: ningún valor entra aquí sin fuente. Si no se ha podido
 * contrastar, se marca como supuesto y se muestra así en la interfaz.
 * Revisado: diciembre de 2026. Hay un nuevo REBT en tramitación (ver docs/NORMATIVA.md).
 */
import type { CodigoCircuito, TipoEstancia } from './tipos';

export const AVISO = 'Información orientativa, no sustituye a un profesional.';

export const FUENTES = {
  bt25: { titulo: 'REBT, ITC-BT-25 (RD 842/2002)', url: 'https://www.boe.es/biblioteca_juridica/codigos/abrir_pdf.php?fich=326_Reglamento_electrotecnico_para_baja_tension_e_ITC.pdf' },
  bt27: { titulo: 'REBT, ITC-BT-27 (RD 842/2002)', url: 'https://www.plcmadrid.es/wp-content/uploads/ITC-BT-27.pdf' },
  bt19: { titulo: 'REBT, ITC-BT-19 y UNE 20460-5-523', url: 'https://personales.unican.es/benitop/II_Tema_3_Apuntes.pdf' },
  hs4: { titulo: 'CTE DB-HS 4, Suministro de agua', url: 'https://normatia.com/es/normativa/cte-db-hs/2022/seccion-hs-4-suministro-de-agua' },
  hs5: { titulo: 'CTE DB-HS 5, Evacuación de aguas', url: 'https://normatia.com/es/normativa/cte-db-hs/2022/seccion-hs-5-evacuacion-de-aguas/' },
} as const;

/** ITC-BT-25, tabla 1. */
export const DATOS_CIRCUITO: Record<CodigoCircuito, {
  nombre: string; uso: string; potenciaToma: number; fs: number; fu: number;
  automatico: number; maxPuntos: number; seccion: number; tubo: number; color: string;
}> = {
  C1: { nombre: 'Iluminación', uso: 'Puntos de luz', potenciaToma: 200, fs: 0.75, fu: 0.5, automatico: 10, maxPuntos: 30, seccion: 1.5, tubo: 16, color: '#e8b400' },
  C2: { nombre: 'Tomas de uso general', uso: 'Enchufes de estancias, frigorífico y extractor', potenciaToma: 3450, fs: 0.2, fu: 0.25, automatico: 16, maxPuntos: 20, seccion: 2.5, tubo: 20, color: '#2f8f3a' },
  C3: { nombre: 'Cocina y horno', uso: 'Toma de 25 A', potenciaToma: 5400, fs: 0.5, fu: 0.75, automatico: 25, maxPuntos: 2, seccion: 6, tubo: 25, color: '#c2188f' },
  C4: { nombre: 'Lavadora, lavavajillas y termo', uso: 'Un enchufe por aparato', potenciaToma: 3450, fs: 0.66, fu: 0.75, automatico: 20, maxPuntos: 3, seccion: 4, tubo: 20, color: '#5b2fb0' },
  C5: { nombre: 'Baño y encimera de cocina', uso: 'Enchufes de baño y auxiliares de cocina', potenciaToma: 3450, fs: 0.4, fu: 0.5, automatico: 16, maxPuntos: 6, seccion: 2.5, tubo: 20, color: '#7a4a1e' },
};

/** ITC-BT-25, tabla 2 (resumen): tomas mínimas según estancia y superficie en m². */
export function puntosMinimos(tipo: TipoEstancia, m2: number, largo: number): Partial<Record<CodigoCircuito, number>> {
  switch (tipo) {
    case 'salon': case 'dormitorio': return { C1: m2 > 10 ? 2 : 1, C2: Math.max(3, Math.ceil(m2 / 6)) };
    case 'cocina': return { C1: m2 > 10 ? 2 : 1, C2: 2, C3: 1, C4: 3, C5: 3 };
    case 'bano': return { C1: 1, C5: 1 };
    case 'pasillo': return { C1: Math.max(1, Math.ceil(largo / 5)), C2: largo > 5 ? 2 : 1 };
    case 'vestibulo': return { C1: 1, C2: 1 };
    case 'terraza': return { C1: m2 > 10 ? 2 : 1 };
    default: return {};
  }
}

export const CAIDA_MAX_PCT = 3;
export const SECCIONES = [1.5, 2.5, 4, 6, 10, 16];
export const AUTOMATICOS = [10, 16, 20, 25, 32, 40, 50, 63];

/**
 * Intensidad admisible (A), cobre con aislamiento PVC bajo tubo empotrado a 40 °C.
 * Se usa a propósito la columna de TRES conductores cargados, más restrictiva que la
 * monofásica: es la que se pudo contrastar en la fuente y deja margen de seguridad.
 */
export const INTENSIDAD_ADMISIBLE: Record<number, number> = { 1.5: 13.5, 2.5: 18.5, 4: 24, 6: 32, 10: 44, 16: 59 };

/** Límite exterior del volumen 2 en baños (ITC-BT-27): 0,6 m desde el borde de bañera o plato. */
export const VOLUMEN2_M = 0.6;
export const VOLUMEN_ALTURA_M = 2.25;

/** HS4 tabla 2.1 (l/s), HS4 tabla 4.2 (Ø mm) y HS5 tabla 4.1 (UD y Ø mm, uso privado). */
export interface DatoAparato { nombre: string; fria: number; caliente: number; ramal: number; ud: number; desague: number }
export const APARATOS: Record<string, DatoAparato> = {
  lavabo: { nombre: 'Lavabo', fria: 0.1, caliente: 0.065, ramal: 12, ud: 1, desague: 32 },
  bide: { nombre: 'Bidé', fria: 0.1, caliente: 0.065, ramal: 12, ud: 2, desague: 32 },
  ducha: { nombre: 'Ducha', fria: 0.2, caliente: 0.1, ramal: 12, ud: 2, desague: 40 },
  banera: { nombre: 'Bañera', fria: 0.3, caliente: 0.2, ramal: 20, ud: 3, desague: 40 },
  inodoro: { nombre: 'Inodoro con cisterna', fria: 0.1, caliente: 0, ramal: 12, ud: 4, desague: 100 },
  fregadero: { nombre: 'Fregadero', fria: 0.2, caliente: 0.1, ramal: 12, ud: 3, desague: 40 },
  lavavajillas: { nombre: 'Lavavajillas', fria: 0.15, caliente: 0, ramal: 12, ud: 3, desague: 40 },
  lavadora: { nombre: 'Lavadora', fria: 0.2, caliente: 0, ramal: 20, ud: 3, desague: 40 },
};

/** HS5 tabla 4.3: UD máximas del ramal colector según diámetro, para pendientes del 2 % y del 4 %. */
export const RAMAL_COLECTOR: [diametro: number, ud2: number, ud4: number][] = [
  [32, 1, 1], [40, 2, 3], [50, 6, 8], [63, 11, 14], [75, 21, 28], [90, 60, 75], [110, 151, 181],
];

export const SEPARACION_FRIA_CALIENTE_M = 0.04;
export const SEPARACION_AGUA_ELECTRICIDAD_M = 0.3;
/** HS4 4.3: diámetro mínimo de alimentación de un cuarto húmedo privado. */
export const ALIMENTACION_CUARTO_HUMEDO_MM = 20;
/** HS4 4.2.1: velocidad máxima de cálculo (m/s). */
export const VELOCIDAD_MAX = { cobre: 2, PEX: 3.5, PVC: 3.5 } as const;
