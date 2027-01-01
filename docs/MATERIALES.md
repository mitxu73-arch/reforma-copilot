# Cálculo de materiales y precios

La lista está en Presupuesto, «Materiales». Sale del plano (`src/dominio/materiales.ts`) y cada línea explica su cuenta. Es una estimación para pedir precio, no una medición de obra.

## Cómo se mide

| Material | Cálculo |
|---|---|
| Cable y tubo corrugado | Por el techo en ángulo recto, de punto en punto, con bajada a cada uno. Más un 15 %. Se separa por sección y color. A cada interruptor bajan fase y retorno |
| Mecanismos, cajas y luces | Los colocados en el plano |
| Protecciones | Un automático por circuito y un diferencial por cada cinco |
| Tubo de agua | Lo dibujado más la bajada a cada aparato, más un 10 %. El mismo tubo se compra junto para fría y caliente |
| Cable y corrugado | Los tramos del esquema de instalaciones: del cuadro a la caja de cada habitación y de la caja a cada punto, por el techo |
| Codos y tes de agua | Los del esquema de instalaciones, con las bajadas a cada toma |
| Azulejo y baldosa | Superficie más un 10 % |
| Adhesivo | 5 kg/m² ([ficha](https://www.holcim.es/sites/spain/files/documents/tector_cola_plus.pdf)) |
| Mortero de juntas | [Fórmula de Sika](https://esp.sika.com/dam/dms/es01/s/sikaceram_-650_classic.pdf), para piezas de 30 × 60 cm |
| Impermeabilizante | 1,2 kg/m² ([ficha](https://esp.sika.com/dam/dms/es01/l/sikalastic-260-stopaqua.pdf)) |
| Tabique de placa | [Rendimientos de Pladur](https://construnews.com/archivos/28102/rendimientos_de_materiales.pdf), 72/400, edición de 2007 |
| Pintura | Dos manos, 10 m² por litro ([ficha: 10 a 14](https://msp.images.akzonobel.com/prd/dh/eesbru/documents/j498_pinturas_techos_es_2023.pdf)) |
| Rodapié | Perímetro menos pasos de puerta, más un 10 % |

Son **supuestos sin contrastar**, y así se indican: cajas de registro (una por habitación con varios puntos y alguna más si tiene muchos), conectores, abrazaderas, yeso para rozas, silicona, espuma, cinta e imprimación.

No incluye herramientas, electrodomésticos, termo, muebles sueltos, falsos techos ni nivelación de suelos. Si falta algo en el plano, la lista lo avisa arriba.

## Precios

- Algunos materiales traen un precio de referencia consultado en diciembre de 2026, con enlace a su origen (Brico Depôt, Obramat o CYPE). Caducan: compruébalos.
- Lo que no tiene precio contrastado queda **vacío** y no se suma. La app dice cuántos faltan.
- Los de la lista llevan IVA. Los de las partidas, no.

### Importar

1. Descarga «CSV para pedir precio», mándalo a tu tienda o rellénalo, y tráelo con «Importar precios». Coincide todo.
2. También vale cualquier tarifa en CSV, o celdas pegadas de Excel, con una columna de nombre y otra de precio por unidad.
3. Revisa las parejas propuestas antes de aplicarlas. La app nunca propone un cable de otra sección, pero sí puede dudar entre productos parecidos.

En Partidas puedes importar el presupuesto de un profesional. Los PDF y Excel no se leen directamente: copia y pega las celdas.

«Usar estos precios en el presupuesto» solo cambia una partida si todo su material tiene precio, para no dar un total engañosamente bajo.
