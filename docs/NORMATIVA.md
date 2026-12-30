# Normativa y fuentes

Revisado en diciembre de 2026. Ningún valor entra en `src/dominio/normativa.ts` sin fuente. Esta app **no certifica** que una instalación cumpla.

## Aviso: el REBT está a punto de cambiar

La app usa el RD 842/2002. A 21 de diciembre de 2026 la prensa anunciaba la publicación de un **nuevo reglamento** en el BOE para finales de año o principios de 2027 ([El Debate](https://www.eldebate.com/economia/vivienda/20261221/esta-nueva-modificacion-obligara-cambiar-cuadro-electrico-hogares-cns_493398.html), [cambios del borrador](https://www.caloryfrio.com/construccion-sostenible/material-electrico-iluminacion/novedades-del-rebt-que-cambia-en-el-ultimo-borrador.html)). Cuando se publique hay que revisar `normativa.ts`, `conocimiento.ts` y sus pruebas. Mientras tanto, pregunta a tu instalador qué versión se aplica a tu obra.

## Datos con fuente

| Dato | Fuente |
|---|---|
| Circuitos C1 a C5, tomas mínimas, caída del 3 %, diferencial de 30 mA por cada 5 circuitos | [ITC-BT-25](https://www.plcmadrid.es/wp-content/uploads/ITC-BT-25.pdf) |
| Volúmenes del baño | [ITC-BT-27](https://www.plcmadrid.es/wp-content/uploads/ITC-BT-27.pdf) |
| Intensidad admisible: 13,5 / 18,5 / 24 / 32 / 44 / 59 A | [Apuntes de la Universidad de Cantabria](https://personales.unican.es/benitop/II_Tema_3_Apuntes.pdf) |
| Conductividad del cobre a 70 °C: 48 | [UPCT](https://ocw.bib.upct.es/pluginfile.php/9860/mod_resource/content/1/Tema%20VI_C%C3%A1lculo%20de%20secciones_rev1.pdf) |
| Caudales, ramales y separaciones | [CTE DB-HS 4](https://normatia.com/es/normativa/cte-db-hs/2022/seccion-hs-4-suministro-de-agua) |
| Desagües, pendientes y distancias | [CTE DB-HS 5](https://normatia.com/es/normativa/cte-db-hs/2022/seccion-hs-5-evacuacion-de-aguas/) |
| Gas: empresa habilitada | [RD 919/2006](https://www.boe.es/buscar/act.php?id=BOE-A-2006-15345) |

La intensidad usa a propósito la columna de tres conductores cargados, más estricta que la monofásica. Se consultaron copias y resúmenes de las normas, no siempre el BOE: contrasta los valores antes de una obra real.

## Supuestos sin contrastar

- Simultaneidad en fontanería: 1/√(n−1).
- Diámetros interiores comerciales de los tubos.
- Recorrido de cables por el techo y bajada vertical a cada punto. Mide el real.
- Duración de las tareas.
- Accesorios de fontanería, conectores, rozas y otros materiales marcados como «Supuesto». Ver [materiales](MATERIALES.md).
- Precios marcados como «estimación propia». El resto procede de CYPE a través de [un observatorio de precios](https://construiaapp.com/observatorio-precios).

## Lo que no puedes hacer por tu cuenta

- **Electricidad:** la instalación la ejecuta y certifica una empresa habilitada. Puedes planificar y pactar trabajos auxiliares, como las rozas.
- **Gas:** solo una empresa instaladora de gas.
- **Estructura:** arquitecto o aparejador, y normalmente licencia.
- **Amianto:** solo empresas inscritas en el RERA.
