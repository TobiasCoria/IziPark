# Izipark Copilot — primer tramo funcional

**Estado:** especificación base para CU-M08-002 y CU-M08-003. Actualizada el 2026-11-06: proveedor Gemini opcional por API para preguntas abiertas; la clave local aún debe configurarse.

## Visión

Copilot es la entrada conversacional principal para planificar dónde estacionar. Debe comprender el destino y las preferencias expresadas durante el hilo, consultar fuentes de Izipark y mantener visible la procedencia y el nivel de verificación de cada dato. La persona siempre conserva el control de selección y de las operaciones transaccionales.

## Alcance de este tramo

Incluye:

- CU-M08-002 — Buscar manualmente y comparar alternativas.
- CU-M08-003 — Definir un viaje simple y consultar ruta, limitado por ahora a resolver destino y mostrar opciones. No hay proveedor de rutas, ETA o tráfico conectado.
- Continuidad del contexto dentro de una conversación activa; terminarla explícitamente desde la pantalla.
- Mostrar resultados existentes de la búsqueda Izipark y permitir abrir su ficha.
- Guardar la transcripción en `Mi cuenta > Movimientos` al terminar, si la persona inició sesión y la API está configurada.

Queda fuera de la generación con modelo: respuestas que consulten saldo, estadías, saldo del anfitrión u otros datos de cuenta; esas preguntas se responden por handlers locales. Tampoco se delegan al modelo clima en tiempo real, alertas oficiales, rutas/ETA, reservas, extensiones, navegación ni cambios en publicaciones.

## Comportamiento

1. Si no se reconoce un destino, Copilot solicita aclaración y ofrece los destinos de demostración disponibles.
2. Si se reconoce un destino, ejecuta la búsqueda disponible en la app y muestra sus opciones y procedencia.
3. En un seguimiento como “¿cuál queda más cerca?”, usa solo las opciones de la búsqueda vigente y describe la distancia como aproximada, sin convertirla en tiempo de viaje.
4. Si preguntan por precio o disponibilidad sin un dato comparable y confirmado, comunica que no puede verificarlo.
5. Si preguntan por ruta o ETA, comunica que esa integración todavía no existe.
6. Seleccionar una opción abre la ficha de Izipark; no crea reservas, bloqueos ni pagos.
7. “Terminar conversación” guarda el hilo en Movimientos cuando existe sesión. Sin sesión, informa que no puede guardarlo asociado a una cuenta.

## Privacidad y confianza

- Las preguntas abiertas y hasta ocho mensajes recientes pueden enviarse a Gemini. La interfaz lo informa y advierte que no se incluyan datos personales o financieros. El nivel gratuito puede usar el contenido enviado para mejorar productos de Google.
- No se solicitan DNI, datos de pago u otros datos sensibles.
- La API filtra coincidencias de DNI, tarjetas, CBU/CVU, patentes, teléfono, email, fechas personales, coordenadas, saldo y ubicación guardada de los mensajes enviados. El filtro no garantiza detectar cualquier dato personal redactado en lenguaje natural.
- La clave del proveedor solo existe en la API; no se incorpora al bundle de React Native.
- La transcripción se envía al endpoint autenticado existente solo al terminar el hilo; el endpoint aplica filtros por patrones y conserva el historial un mes.
- Los resultados de demostración, OSM o anfitriones mantienen las etiquetas existentes. Un registro cartográfico no confirma operación ni disponibilidad.
- La búsqueda manual existente permanece accesible desde Inicio.

## Criterios de aceptación

- Una consulta con un destino conocido muestra solo opciones devueltas por la búsqueda actual.
- Una pregunta de seguimiento utiliza el destino y resultados del hilo actual, sin mezclar conversaciones.
- La comparación de cercanía identifica la distancia como aproximada y no entrega ETA.
- El chat nunca afirma que hay lugar ni declara un precio más bajo sin datos vigentes y comparables.
- Una opción se abre mediante su ID existente en la app.
- La transcripción solo se guarda al terminar un hilo autenticado; el estado de guardado fallido se comunica sin perder el hilo en pantalla.
- Si Gemini falta o falla, la API devuelve un error controlado y la app mantiene las respuestas guiadas; no muestra que la respuesta generativa esté disponible.

## Dependencias para la siguiente iteración

- Contrato backend de búsqueda estructurada que reúna catálogo aprobado y fuentes informativas, con procedencia y verificación por dato.
- Configurar la clave Gemini del nivel gratuito en `apps/api/.env`, sin habilitar facturación, y verificar límites en AI Studio.
- Integración contextual de Open-Meteo y validación del feed oficial RSS/CAP del SMN para CU-M08-007.
- Proveedor de geocodificación/rutas/ETA para completar CU-M08-003 y CU-M08-008.
