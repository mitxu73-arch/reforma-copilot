/**
 * Consumos por superficie y precios de referencia. Cada dato lleva su origen.
 * Los precios caducan: se consultaron en diciembre de 2026 salvo que se indique otra cosa.
 */
export const CONSUMOS = {
  tabique: { titulo: 'Pladur, rendimientos de materiales, tabique 72/400 (5 % de pérdidas incluido)', url: 'https://construnews.com/archivos/28102/rendimientos_de_materiales.pdf', placa: 2.1, montante: 3.5, canal: 0.95, tornillos: 42, cinta: 3.15, pasta: 0.9, banda: 0.47, lana: 1.05 },
  adhesivo: { titulo: 'Ficha de Tector Cola Plus: 5 a 6 kg/m² con llana de 10 mm', url: 'https://www.holcim.es/sites/spain/files/documents/tector_cola_plus.pdf', kg: 5 },
  junta: { titulo: 'Fórmula de la ficha SikaCeram-650 Classic', url: 'https://esp.sika.com/dam/dms/es01/s/sikaceram_-650_classic.pdf', densidad: 1.9 },
  impermeabilizante: { titulo: 'Ficha de Sikalastic-260: 1,2 kg/m² en dos capas', url: 'https://esp.sika.com/dam/dms/es01/l/sikalastic-260-stopaqua.pdf', kg: 1.2 },
  pintura: { titulo: 'Ficha de pintura mate AkzoNobel: 10 a 14 m² por litro y mano', url: 'https://msp.images.akzonobel.com/prd/dh/eesbru/documents/j498_pinturas_techos_es_2023.pdf', m2: 10 },
} as const;

/** Supuestos de medición: no salen de ninguna norma y se muestran como tales. */
export const SUPUESTOS_OBRA = {
  margenCable: 1.15, margenTubo: 1.1, margenPieza: 1.1, manos: 2,
  /** Roza de 4 × 4 cm. */
  rozaM: 0.04, yesoKgPorLitro: 1,
  /** Azulejo de 30 × 60 cm y 9 mm, con junta de 2 mm. */
  pieza: { largo: 600, ancho: 300, grosor: 9, junta: 2 },
  tomaAguaM: 0.5, abrazaderasPorM: 1, conectoresPorPunto: 3,
  /** Un cubo de 25 cm de alto abulta un tercio más una vez roto. */
  esponjamiento: 1.35, grosorAlicatadoM: 0.03,
} as const;

/** Precio de un envase, con IVA. */
export interface Referencia { precio: number; envase: number; origen: string; url: string }
const cype = (sinIva: number): Referencia => ({ precio: Math.round(sinIva * 121) / 100, envase: 1, origen: 'CYPE, dic. 2026, con 21 % de IVA', url: 'https://construiaapp.com/observatorio-precios' });
const brico = (precio: number, envase: number, url: string): Referencia => ({ precio, envase, origen: 'Brico Depôt, dic. 2026', url: `https://www.bricodepot.es/${url}` });
const obramat = (precio: number, envase: number, url: string): Referencia => ({ precio, envase, origen: 'Obramat, dic. 2026', url: `https://www.obramat.es/productos/${url}.html` });
const CORRUGADO = 'v/rollo-tubo-corrugado';

/** Sin referencia contrastada no hay precio: la lista lo deja vacío en vez de inventarlo. */
export const PRECIOS: Record<string, Referencia> = {
  'cable-1.5': brico(25, 100, 'v/cables-electricos-1-5-mm'), 'cable-2.5': brico(39.95, 100, 'v/cables-de-2-5-mm'), 'cable-6': obramat(76, 100, 'hilo-pvc-h07v-k-6mm2-negro-100m-10540642'),
  'corrugado-16': brico(14.95, 100, CORRUGADO), 'corrugado-20': brico(15.75, 100, CORRUGADO), 'corrugado-25': brico(15.4, 75, CORRUGADO),
  enchufe: cype(10.13), interruptor: cype(10.25), 'caja-mecanismo': cype(0.33), diferencial: cype(93.73), iga: cype(42.07), automatico: cype(14.08), cuadro: cype(27.98), sobretensiones: cype(102.38),
  'PEX-16': obramat(60, 100, 'rollo-16mm-100m-pex-a-10809631'), 'PEX-20': { ...obramat(23.5, 25, 'rollo-20mm-25m-pex-a-10855131'), origen: 'Obramat, nov. 2026' },
  'PVC-40': obramat(2.37, 3, 'tubo-40mm-3m-pvc-10309432'), 'PVC-110': obramat(6.21, 3, 'tubo-110mm-3m-pvc-10106803'),
  escuadra: brico(4.99, 2, 'v/llave-escuadra-1-2-3-8'), latiguillo: brico(1.75, 1, 'latiguillo-acero-inox-h-3-8-h-3-8-40-cm-8424902372638'),
  placa: obramat(7.7, 3, 'placa-de-yeso-laminado-ba-2500x1200x13mm-10043054'), montante: brico(2.6, 2.5, 'montante-m-48-25m-teczone-8436574721799'), canal: obramat(2, 3, 'canal-ingeperfil-48-mm-3-m-25071466'),
  tornillos: obramat(5.9, 1000, 'tornillo-placa-yeso-fosfatado-3-5x25mm-1000uds-10982104'), pasta: obramat(18.89, 20, 'pasta-de-juntas-preparada-placomix-pro-20-kg-10047282'),
  adhesivo: obramat(7.95, 25, 'cemento-cola-aplicacer-super-porcelanico-c2te-25kg-gris-25060274'), pintura: brico(15.95, 15, 'pintura-plastica-interior-blanca-mate-15l-8422466549350'),
};
