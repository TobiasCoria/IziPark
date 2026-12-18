# Piloto de oferta real — Rosario

**Estado:** propuesta operativa para validar con Izipark y posibles operadores  
**Fecha:** 17 de noviembre de 2026  
**Relacionado:** DATA-01 del [roadmap maestro](./estrategia-y-roadmap-maestro.md)

## Objetivo

Probar que una persona puede elegir un destino en Rosario, comparar estacionamientos reales cercanos y entender qué información está vigente y quién la reportó. El piloto no promete disponibilidad garantizada ni reserva/pago real hasta que exista acuerdo operativo y capacidad transaccional comprobable.

## Alcance propuesto

- **Zona inicial:** Centro/Microcentro de Rosario. Para acotar el descubrimiento, usar como referencia la Zona A del estacionamiento medido municipal; la geometría exacta se debe confirmar contra la cartografía oficial vigente antes de cargarla.
- **Radio para cocheras privadas:** hasta 10 minutos a pie del destino, consistente con la preferencia de producto acordada.
- **Oferta privada:** empezar con 3 operadores participantes como mínimo para validar la operación; objetivo de descubrimiento de 5–10. Cada ficha debe ser revisada con el operador.
- **Vía pública:** evaluar por separado el sistema de estacionamiento medido. No mezclar sus boxes con cocheras privadas ni presentarlos como plazas reservables.
- **Fuera del piloto:** predicción de probabilidad, cobertura de toda Rosario, scraping de sitios/apps, pagos y reservas reales sin acuerdo e inventario conectado.

Los límites de 3 operadores y el objetivo de 5–10 son metas propuestas para la prueba, no acuerdos conseguidos.

## Fuentes y qué falta confirmar

| Fuente                                | Uso posible                                                                           | Evidencia actual                                                                                                                                                                                                                                                                                                                          | Condición antes de integrar                                                                                                                                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Google Maps / Places                  | Encontrar destinos, direcciones, rutas y lugares identificados como estacionamientos. | Ya integrado en Izipark. No entrega cupos garantizados de cocheras.                                                                                                                                                                                                                                                                       | Mantener los resultados como referencias; verificar operación, precio y disponibilidad directamente con cada operador.                                                                                                               |
| Operadores de cocheras privadas       | Catálogo operativo, tarifa/reglas y reporte de ocupación.                             | El proyecto tiene publicaciones de anfitrión y reporte de disponibilidad con vencimiento de 10 minutos. No consta todavía un grupo de operadores comerciales adheridos.                                                                                                                                                                   | Consentimiento explícito, datos verificados, responsable de actualización y prueba de reportes. Una declaración manual se etiqueta como reportada, no como confirmación automática.                                                  |
| Municipalidad / Tránsito Rosario S.A. | Posible fuente de ocupación de boxes del estacionamiento medido.                      | La Municipalidad identifica a Tránsito Rosario S.A. como concesionaria y publica área, zonas y horarios. Un informe de auditoría anterior describe una Zona de Información de Ocupación y sensores en una primera etapa de 50 cuadras, pero la evidencia revisada no confirma que hoy exista un feed/API vigente disponible para Izipark. | Solicitar confirmación de vigencia, cobertura, acceso técnico, licencia de redistribución, semántica, latencia, SLA y condiciones del sistema/concesión actual. No embeber ni scrapear páginas como sustituto de una API autorizada. |

Referencias consultadas:

- [Municipalidad de Rosario: estacionamiento y zonas](https://www.rosario.gob.ar/inicio/node/1029)
- [Ente de la Movilidad: funcionamiento del estacionamiento medido](https://emr.gov.ar/estacionamiento-medido/funcionamiento-del-sistema)
- [Tránsito Rosario S.A.: sitio y datos de contacto publicados](https://www.medidorosario.net/)
- [Auditoría del sistema de ocupación, Tribunal Municipal de Cuentas](https://datos.tmcrosario.gob.ar/docs/dictamenes/DIC-001536-TMC-2025.pdf)

Los límites del sistema medido y la existencia histórica de una zona informada no prueban acceso actual a datos en tiempo real para terceros. Eso debe responderlo el titular/operador.

## Ficha mínima que se releva por operador

1. Nombre comercial, responsable y permiso para publicar la ficha.
2. Dirección y coordenada verificadas en el acceso real del estacionamiento.
3. Tipo de oferta: informativa, acepta consulta directa o reservable mediante acuerdo.
4. Horarios, días, restricciones, altura máxima, cubierta/descubierta y acceso.
5. Tarifas por hora/estadía y fecha de vigencia; no publicar precio si no fue confirmado.
6. Capacidad declarada y, si el operador participa, mecanismo de actualización de ocupación.
7. Fuente, hora de la última actualización, responsable y canal para corregir errores.
8. Procedimiento ante reclamos por ficha desactualizada o dato de disponibilidad incorrecto.

## Estados que verá el conductor

- **Google Maps — referencia:** el lugar aparece en Google; Izipark no confirma que opere ni que tenga plazas.
- **Informado por el operador — hace X min:** cifra enviada por el operador y todavía dentro de la ventana de frescura acordada. No implica retención de plaza.
- **Sin dato reciente:** el informe venció o no existe. No mostrar cupos anteriores como actuales.
- **Confirmado para reserva:** solo cuando haya integración/confirmación del operador y una reserva persistida por Izipark. Este estado no se habilita en el piloto informativo.
- **Estacionamiento medido — fuente oficial:** solo si el municipio/concesionario autoriza y ofrece una fuente actual. Debe indicar la cobertura de boxes, hora y limitaciones.

## Método de actualización inicial

1. Un operador completa o valida la ficha y firma/acepta autorización de publicación.
2. Izipark revisa ubicación, horario, tarifa, restricciones y contacto de soporte.
3. Para un piloto manual de ocupación, el operador reporta cupos y capacidad desde el flujo autenticado existente. El reporte vence a los 10 minutos según el reloj de la base; la migración `20261117120000_secure_host_availability_reports.sql` debe estar aplicada para que el servidor asigne la hora y los anfitriones no puedan extenderla enviando un timestamp futuro.
4. Si el operador no puede sostener actualizaciones frecuentes, la ficha permanece informativa y no muestra cantidad de plazas.
5. Izipark revisa semanalmente errores, reportes vencidos, reclamos y costos de Maps.

No agregar todavía tablas nuevas para historial: el esquema actual guarda el último valor y su hora, pero no conserva un historial auditable de reportes. DATA-02 debe definir ese historial y sus reglas antes de migrar.

## Puerta de salida de DATA-01

El piloto puede pasar a DATA-02 cuando estén documentados:

- una zona y un radio de búsqueda aceptados;
- al menos 3 operadores dispuestos a participar, o una explicación concreta de por qué el piloto comienza solo con fichas informativas;
- consentimiento para publicar y responsable/contacto de cada ficha;
- datos mínimos revisados para cada operador;
- método y frecuencia que cada operador puede sostener;
- evidencia de acceso autorizado para cualquier feed externo, si se propone usarlo;
- decisión explícita sobre si el primer piloto solo informa o también permite reservas.

Si no se consigue un feed municipal, el piloto privado puede continuar de forma independiente. Si no se consiguen operadores, no se simula disponibilidad: se mantiene Google como descubrimiento y se pospone la señal de cupos.

## Descubrimiento y próximos pasos

### Izipark

- Preparar una demo de ficha y reporte de ocupación para mostrar a operadores.
- Relevar 5–10 cocheras en Centro/Microcentro como candidatos; validar por teléfono o visita horarios, tarifas, acceso y disposición a reportar. La presencia en Google Maps solo sirve para encontrarlos, no cuenta como participación.
- Registrar contacto, resultado, objeciones, permiso y próxima acción. No enviar datos personales del conductor a operadores.

### Tránsito Rosario / Ente de la Movilidad

Solicitar una reunión técnica/comercial para confirmar si sigue operativo el sistema de ocupación y pedir:

- API/feed autorizado y documentación;
- cobertura vigente y definición exacta de “libre / pocos lugares / lleno”;
- frecuencia, retraso, precisión, disponibilidad e histórico;
- derechos de redistribución dentro de una app comercial;
- límites, costos, SLA, soporte y cambios vinculados a la concesión;
- posibilidad de piloto acotado en Zona A.

Contacto publicado por Tránsito Rosario S.A.: `info@medidorosario.net`, `0341 4360022 / 4374041`. Preparar y revisar el mensaje con el titular de Izipark antes de enviarlo; no se contactó a terceros durante esta tarea.

**Borrador de primer mensaje a Tránsito Rosario S.A.**

> Hola, somos Izipark, una app de Rosario para ayudar a encontrar estacionamiento cerca del destino. Estamos evaluando un piloto pequeño en el Centro y encontramos referencias públicas al módulo Zona Informada. ¿El servicio de ocupación sigue operativo actualmente? ¿Existe un feed/API disponible para integraciones de terceros? Queremos conocer cobertura y definición de estados, retraso/frecuencia, condiciones de redistribución, SLA, costos y el contacto técnico/comercial adecuado. No publicaríamos información sin autorización formal. ¿Podemos coordinar una breve reunión?

### Candidatos privados para validar

Un directorio comercial consultado lista estos estacionamientos en el Centro. Son **prospectos de contacto**, no socios ni fichas aprobadas: teléfono, operación, dirección de acceso, horario y disposición a participar deben confirmarse directamente antes de cargar datos en Izipark.

| Prospecto                | Dirección/teléfono publicados por el directorio | Estado                        |
| ------------------------ | ----------------------------------------------- | ----------------------------- |
| Garage Esmeralda         | Juan Manuel de Rosas 1347 · 0341 590-2187       | Sin contactar / sin verificar |
| Playa San Lorenzo        | San Lorenzo 1070 · 0341 431-4948                | Sin contactar / sin verificar |
| Estacionamiento Milenium | Santa Fe 1171 · 0341 527-2554                   | Sin contactar / sin verificar |
| Playa Catamarca          | Catamarca 1868 · 0341 449-6469                  | Sin contactar / sin verificar |
| San Lorenzo Parking      | San Lorenzo 1373 · 0341 424-9601                | Sin contactar / sin verificar |
| Sarmiento Parking        | Sarmiento 750 · 0341 500-7611                   | Sin contactar / sin verificar |
| Garage Moreno            | Mariano Moreno 250 · 0341 421-2136              | Sin contactar / sin verificar |

Fuente para el primer barrido: [directorio Cylex — estacionamientos en Rosario Centro](https://www.cylex.com.ar/rosario/aparcamiento/?dst=rosario-centro). Esta fuente sirve para iniciar llamadas, no para afirmar que los lugares siguen abiertos ni que aceptan público, tienen cupo o comparten datos.

### Borrador de primer mensaje a operadores privados

> Hola, somos Izipark, una app de Rosario para encontrar estacionamiento cerca del destino. Estamos preparando un piloto acotado en el Centro. Queremos validar una ficha de su cochera con ubicación, horarios, condiciones y tarifa confirmados por ustedes, y explorar si podrían informar ocupación periódicamente. La app mostraría claramente la fuente y la hora del último dato; no publicaríamos cupos ni precios sin su validación. ¿Podemos coordinar una charla breve para conocer su operación, qué información pueden compartir y bajo qué condiciones?

## Decisiones pendientes del titular de Izipark

1. Confirmar Centro/Microcentro como primera zona.
2. Elegir si el primer piloto será solo informativo o incluirá reportes manuales de ocupación por parte de operadores.
3. Definir quién de Izipark será responsable de hablar con operadores y verificar sus datos.
4. Aprobar cualquier acuerdo de publicación, distribución de datos, comisión, reserva o soporte.

## Estado inicial

- **Código:** hay catálogo aprobado, coordenadas y una cifra manual de disponibilidad con caducidad; el nuevo reporte usa hora de base de datos (requiere aplicar la migración indicada); no hay historial de cada reporte ni acuerdo de operadores evidenciado en el código.
- **Negocio/operaciones:** todavía no se registraron operadores comprometidos.
- **Prospección:** hay una lista inicial de 7 candidatos tomada de un directorio comercial; todos siguen sin contactar ni verificar.
- **Fuente municipal:** concesionario y cobertura general están publicados; acceso y vigencia del feed de ocupación para terceros siguen sin confirmar.
- **Siguiente bloque después de cerrar estos puntos:** DATA-02, modelo de disponibilidad por intervalo e historial de cambios.
