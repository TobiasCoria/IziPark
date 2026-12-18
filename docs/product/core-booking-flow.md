# Especificación funcional inicial: CORE-06 a CORE-08

**Estado:** reglas funcionales validadas; contratos y UI de demostración para cotización, resumen, bloqueo de 3 minutos y pago aprobado simulado agregados; persistencia, disponibilidad verificable, checkout y pagos reales pendientes  
**Alcance:** selección de horario/vehículo, disponibilidad, cotización, bloqueo temporal, pago y confirmación de reserva para cocheras privadas.

**Límite comercial:** el pago de una reserva es independiente del saldo/billetera del usuario. `WalletScreen` y las tarjetas guardadas actuales son demostraciones locales; no se envían al backend ni representan fondos/tokens de pago. No habilitar cobros reales hasta decidir quién recibe el dinero, la política de cancelación/reembolso y la disponibilidad que garantiza cada operador. Ver [`pagos-y-saldo-plan.md`](./pagos-y-saldo-plan.md).

Este documento convierte la correspondencia CORE del documento maestro en una primera especificación verificable. No aprueba reglas comerciales que siguen pendientes. Los estados y respuestas propuestos son contratos funcionales para revisar, no estados ya implementados.

## Base documental y límites

- `docs/product/mvp.md` define el flujo previsto: buscar oferta privada, crear un bloqueo temporal antes del checkout, confirmar y pagar mediante Mercado Pago, y actualizar el estado de pago desde notificaciones verificadas.
- `docs/architecture/decisions.md` y `docs/architecture/overview.md` reservan disponibilidad, cotización, bloqueos, reservas y pagos a servicios backend deterministas.
- `docs/mobile/development.md` confirma que la app actual es de demostración y no implementa disponibilidad en vivo, reservas, checkout ni pagos.
- El documento `Casos_de_uso_Izipark_Completo.docx` vincula CORE-06 con CU-M01-007, CU-M03-002, CU-M05-001 y CU-M07-004; CORE-07 con CU-M03-003 y CU-M07-004; CORE-08 con CU-M05-001, CU-M06-003/004 y CU-M07-004. También deja pendiente dónde viven checkout y asociación entre pago y bloqueo.

Solo las cocheras privadas aprobadas pueden entrar en este flujo. Estacionamientos tradicionales y referencias de calle siguen siendo informativos y no reservables en V0.

## Recorrido de punta a punta

1. La persona abre una cochera privada marcada como reservable y solicita un rango de estadía.
2. La app solicita al backend disponibilidad y una cotización para ese rango.
3. La persona revisa cochera, intervalo, vehículo, cobertura económica y total simulado. En la demo actual, la disponibilidad se mantiene explícitamente **sin verificar**.
4. Tras revisar el resumen, la persona pulsa **“Continuar al pago”**. En la demo actual, la API abre un bloqueo local temporal de **3 minutos** y devuelve su vencimiento; no confirma disponibilidad ni crea una reserva.
5. En la demo actual, la persona puede elegir una tarjeta ficticia y completar un pago simulado asociado al bloqueo vigente; la respuesta de API marca el pago como `simulated_approved` y entrega un comprobante de demostración. En producción, la app iniciará el checkout real de Mercado Pago y el pago no se considerará aprobado por la respuesta visual del cliente.
6. El backend procesa la notificación verificada de Mercado Pago y confirma la reserva si se cumplen las reglas definidas. Ante rechazo, cancelación o vencimiento del bloqueo, libera o cierra el intento de forma segura.
7. La app presenta el resultado confirmado por el backend y permite consultar la reserva. Los estados detallados del pago, el comprobante y el acceso al recibo requieren decisión de Producto.

## CORE-06 — Elegir horario, duración y vehículo

**Casos relacionados:** CU-M01-007, CU-M01-008, CU-M03-002, CU-M05-001 y CU-M07-004.

### Datos de entrada

- Identificador de la cochera privada seleccionada.
- Inicio y fin solicitados, con zona horaria explícita.
- Una alternativa de reserva: seleccionar uno de los vehículos guardados en “Tus autos”, o elegir “Auto de un tercero” e informar modelo y patente para esta reserva.
- Si se elige un vehículo guardado, la patente se toma del registro del backend; el cliente no puede sustituirla en la solicitud.
- Si se informa un vehículo de tercero, modelo y patente se normalizan/validan con las reglas que Producto defina y se ligan como snapshot de esa reserva, sin crear ni modificar un vehículo del perfil.

### Comportamiento

- La pantalla presenta dos caminos claros: “Tus autos” y “Auto de un tercero”. En “Tus autos”, el vehículo habitual puede aparecer preseleccionado. En “Auto de un tercero”, se solicitan modelo y patente.
- El backend valida formato temporal, elegibilidad de la oferta, disponibilidad, pertenencia del vehículo cuando se usa uno guardado, formato de patente de tercero y reglas de solapamiento.
- El backend calcula o solicita la cotización; el cliente no calcula importes ni cobertura como fuente de verdad.
- Si cambia cochera, intervalo, vehículo o cualquier dato que altere precio/disponibilidad, la app descarta la cotización anterior y vuelve a consultar.

### Criterios de aceptación

- No se puede avanzar sin oferta reservable, intervalo válido y una selección válida: vehículo propio guardado, o modelo y patente de tercero completos y válidos.
- Un vehículo de otra cuenta no se puede usar aunque se manipule la solicitud del cliente; el auto de tercero solo se acepta por el camino explícito y requiere modelo y patente.
- La respuesta muestra resultado de disponibilidad, detalle de cotización, fuente/versión y momento de consulta, según contrato acordado.
- Si el rango dejó de estar disponible o la cotización venció/cambió, la persona recibe un resultado explícito y debe revisar el nuevo resultado antes de confirmar.
- Si la patente tiene un solapamiento, se informa el conflicto antes de crear el bloqueo y no se confirma esa solicitud.

### Decisiones acordadas

- En la reserva se elige entre **“Tus autos”** y **“Auto de un tercero”**. Para un tercero, se solicitan **modelo y patente**; se guardan como datos de esa reserva, sin crear un vehículo en el perfil. Se muestra el resumen y se pide confirmar antes de continuar.

### Decisiones pendientes

- Granularidad de inicio y fin por cochera; la configuración demo recibida fija mínimo 30 minutos y máximo 7 días.
- Formato/reglas de validación de patente, longitud/modelo aceptado, responsabilidad por exactitud y política de edición después de confirmar.
- Qué estados de reserva cuentan como conflicto de patente y cómo se tratan rangos que solo se tocan en el límite.
- Vigencia de la cotización y contrato para cambios de precio entre consulta y confirmación.

## CORE-07 — Revisar y confirmar reserva / bloqueo temporal

**Casos relacionados:** CU-M03-003 y CU-M07-004.

### Datos de entrada

- Identificador de oferta, intervalo, vehículo, cotización aceptada y clave de idempotencia de la operación.

### Comportamiento

- En producción, antes de reservar, el backend deberá volver a comprobar disponibilidad, vigencia de cotización, vehículo y solapamiento de patente. La implementación local actual no cuenta con disponibilidad autoritativa.
- La comprobación y creación del bloqueo deben ser atómicas para impedir que dos clientes adjudiquen el mismo intervalo.
- Si se adjudica, se crea un bloqueo temporal asociado a usuario, oferta, intervalo, vehículo, cotización y futuro intento de pago.
- El backend comunica identificador y vencimiento del bloqueo, cuya duración acordada es **3 minutos** desde su creación. El tiempo restante debe derivarse del reloj del servidor; el cliente solo lo presenta.
- Al vencer los 3 minutos sin completar el paso requerido, el backend libera el bloqueo y la app invalida ese intento. Para continuar, vuelve a consultar disponibilidad y crea un nuevo bloqueo.
- Expiración y liberación deben ser idempotentes y competir de forma segura con la confirmación del pago.

### Criterios de aceptación

- Una respuesta positiva al cliente solo aparece si el backend creó el bloqueo.
- Una solicitud repetida con la misma clave no crea bloqueos duplicados.
- Una carrera por el último intervalo produce un único bloqueo; las demás solicitudes reciben indisponibilidad y no pasan al checkout.
- Un bloqueo vencido no puede transformarse luego en reserva confirmada por una notificación tardía sin reconciliación de estado.
- El cliente no puede extender el bloqueo localmente ni presentar la oferta como reservada antes de respuesta del backend.

### Estados funcionales propuestos (nombres por validar)

`checking_availability` → `available` / `unavailable` → `hold_created` → `hold_expired` o `payment_pending` → `confirmed` / `payment_failed` / `cancelled`.

La lista y transiciones definitivas pertenecen al modelo de dominio backend; no se considera aprobada por este documento.

### Decisiones acordadas

- El bloqueo dura **3 minutos**. El backend es autoridad sobre la expiración; el cliente muestra cuenta regresiva, no extiende el bloqueo y vuelve a consultar disponibilidad tras el vencimiento.
- La persona revisa el resumen antes de bloquear. Al pulsar **“Continuar al pago”**, el backend vuelve a validar disponibilidad y conflictos; si crea el bloqueo, comienza el contador de **3 minutos** y devuelve su vencimiento. No se ofrecerán extensiones hasta que Producto defina esa política.

### Implementación local actual

- La app presenta el resumen de la cochera, intervalo, vehículo, total de demostración y tarjeta ficticia guardada localmente. La tarjeta elegida solo se muestra en pantalla; no se envía a la API ni se usa para cobrar.
- **“Continuar al pago”** crea un bloqueo de demostración de 3 minutos en memoria del proceso API. El contador usa `expiresAt` de la respuesta, permite cancelar y consulta el estado al vencer.
- La disponibilidad continúa como `unverified`. No hay exclusión durable entre reinicios, ni reserva confirmada ni pago. Reiniciar la API borra cotizaciones y bloqueos.
- Mercado Pago se presenta como **“Próximamente”** y no abre un checkout.
- Con un bloqueo vigente, la persona puede tocar **“Pagar con tarjeta de prueba”**. La API vuelve a comprobar el bloqueo y devuelve una aprobación explícitamente simulada; la app anima un tilde y presenta cochera, horario, vehículo, tarjeta seleccionada, importe y referencia de demostración.
- El paso simulado no crea una reserva real, no ejecuta un cargo y conserva la disponibilidad como `unverified`. Bloqueos vencidos o cancelados no aceptan el pago simulado.
- El flujo transaccional indicado en los criterios anteriores sigue pendiente para producción; la demo no debe interpretarse como prueba de disponibilidad real.

### Decisiones pendientes

- Qué cancelaciones liberan inmediatamente inventario y cómo se evita una carrera con webhook.
- Política de reintento/idempotencia, conciliación de pagos tardíos y recuperación ante caída del proveedor.

## CORE-08 — Pagar y completar reserva

**Casos relacionados:** CU-M05-001, CU-M06-003/004 y CU-M07-004.

### Datos de entrada

- Bloqueo vigente y su identificador.
- Cotización asociada a ese bloqueo.
- Medio de pago elegido en checkout.
- Consentimiento/confirmación expresa del importe y condiciones, con contenido a definir por Producto.

### Comportamiento

- El backend inicia un intento de pago de Mercado Pago asociado al bloqueo; no acepta importes definidos por el cliente.
- El checkout devuelve al usuario un resultado de interfaz, pero la fuente de verdad del pago es el backend tras verificar el evento/notificación del proveedor.
- El backend confirma la reserva solo cuando el pago está aprobado, el bloqueo continúa siendo válido o existe una reconciliación segura, y la reserva puede persistirse.
- Si el pago es rechazado/cancelado o el bloqueo vence, la solicitud no se presenta como reserva confirmada.
- Las notificaciones repetidas deben ser idempotentes; discrepancias entre proveedor, bloqueo y reserva quedan en estado recuperable para conciliación operativa.

### Criterios de aceptación

- Nunca se muestra “Reserva confirmada” basándose solamente en el retorno del SDK/app o en una pantalla de éxito del proveedor.
- Todo intento de pago referencia una reserva/bloqueo y conserva importe, moneda, cotización, estado y referencias externas necesarias para auditoría, sin guardar datos sensibles de tarjeta.
- Repetir un webhook no duplica un cobro lógico, reserva ni movimiento.
- Rechazo, cancelación, timeout y error de red explican el estado y ofrecen una acción segura de reintento o salida, según la vigencia del bloqueo.
- La app permite consultar estado final desde backend aunque se cierre durante el checkout.
- Tarjetas guardadas solo se muestran/seleccionan si existe una integración de tokenización y asociación segura con el cliente. Si no, el checkout permite usar los medios que el proveedor ofrezca sin afirmar que están guardados en Izipark.

### Decisiones acordadas

- Mercado Pago será el checkout previsto para V0.
- Las tarjetas guardadas se incluyen en V0, sujetas a la integración de tokenización/backend de Mercado Pago, consentimiento y requisitos de seguridad. Izipark no almacena el número completo ni el CVV.
- Horas/cobertura y cobros se simularán durante esta etapa; no se presentarán como dinero o derechos reales ni ejecutarán transacciones económicas reales. Cada estacionamiento define sus reglas; la simulación las representa con valores de demostración claramente identificados y atribuibles a ese estacionamiento.
- Mientras importes/cobros sean simulados, la integración de Mercado Pago se limita al entorno de prueba y no puede crear cargos reales. La forma de probar tarjetas guardadas depende de las capacidades disponibles en ese entorno.

### Decisiones pendientes

- Asignar formalmente creación del checkout, confirmación, conciliación y errores a CU-M06-003/004, o crear un caso identificable de pago de reserva.
- Qué experiencia/SDK de Mercado Pago se adoptará y cómo se vincula una tarjeta guardada con la identidad del comprador.
- Qué mecanismo de prueba de Mercado Pago soporta el recorrido completo de tokenización/consulta/eliminación de tarjetas guardadas sin cargos reales.
- Estados de pago y reserva, cancelación, reembolso/devolución, conciliación, recibo y comprobante.
- Para la simulación: definir datos ficticios, presentación y cómo se muestra que no hay cobro real. Impuestos, comisiones y valores reales requieren definición comercial aprobada antes de producción.
- La regla demo recibida indica ARS 7.000 por hora y ARS 200.000 por semana; falta definir fracciones, aplicación de tarifa semanal y el alcance de cochera(s) que la usan.
- La agenda demo recibida indica todos los días de 06:00 a 22:00; falta confirmar si limita toda la estadía o solo el horario de entrada/salida.
- Plazos y evidencias de webhook; credenciales/entorno de prueba; política ante pago aprobado fuera de tiempo.
- Texto legal/consentimiento, privacidad y requisitos operativos antes de producción.

## Errores y respuestas comunes

| Situación                                                                                | Resultado esperado                                                                                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| La oferta es informativa o no reservable                                                 | Bloquear avance y explicar que no admite reserva en Izipark.                                                              |
| El intervalo es inválido o contradice reglas vigentes                                    | No cotizar ni bloquear; indicar qué dato revisar.                                                                         |
| No hay disponibilidad                                                                    | No crear bloqueo; ofrecer volver a consultar o cambiar horario.                                                           |
| Vehículo ajeno/inexistente, modelo/patente de tercero incompletos o patente en conflicto | No crear bloqueo; explicar el motivo y permitir corregir datos o elegir otro vehículo.                                    |
| El bloqueo alcanza los 3 minutos                                                         | El backend libera el intento; la app informa que venció y consulta disponibilidad de nuevo antes de ofrecer otro intento. |
| Cotización vencida/cambiada                                                              | No confirmar con el importe anterior; mostrar la cotización actualizada para revisión.                                    |
| No se pudo comprobar disponibilidad o pago                                               | Estado desconocido/en verificación; consultar backend antes de reintentar para evitar duplicados.                         |
| Proveedor rechaza/cancela                                                                | No confirmar reserva; conservar estado consultable y aplicar regla aprobada de liberar bloqueo.                           |
| Notificación tardía o inconsistente                                                      | No inferir éxito en cliente; enviar a reconciliación backend/operativa.                                                   |

## Puertas de avance

1. **Configuración por cochera:** cargar calendario, límites y reglas económicas que define cada estacionamiento; no incorporar valores globales ficticios como reglas reales.
2. **Contrato técnico:** aprobar estados/transiciones, payloads, errores, idempotencia y autoridad del backend.
3. **Implementación de dominio:** disponibilidad y cotización antes de bloqueo/reserva; pago mediante adaptador y evento verificado.
4. **Integración móvil:** selección de horario/vehículo, resumen, checkout y estados recuperables.
5. **Medios de pago en Mi cuenta:** agregar tarjetas guardadas al checkout de Mercado Pago mediante tokenización y asociación segura con el cliente; no almacenar PAN/CVV en Izipark.

## Reglas funcionales validadas por Producto

Estas reglas forman la base funcional de V0. No equivalen a implementación; los contratos técnicos, estados exactos y comportamiento del proveedor todavía deben verificarse al construirlos.

| Tema                            | Regla funcional validada                                                                                                                                                                                                                                                                                                                                   | Límite técnico / seguimiento                                                                                                                                       |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Intervalos y zona horaria       | Interpretar estadías como `[inicio, fin)` y usar la zona horaria local de la cochera. La duración mínima, máxima y granularidad son configuración que aporta cada cochera.                                                                                                                                                                                 | Evita conflictos falsos cuando una estadía termina exactamente cuando comienza otra. No fija horarios ni duraciones que no estén definidos por el estacionamiento. |
| Conflicto de patente            | Comparar patente normalizada en toda la plataforma para la ventana pedida. Bloquear el avance si existe para esa patente otro bloqueo vigente, pago pendiente, reserva confirmada o sesión activa con intervalos intersectados. Excluir intentos fallidos, cancelados o vencidos. Aplicar validación y creación del bloqueo en la misma operación backend. | Los estados exactos del backend deben mapearse a esta regla; la validación y creación deben ser atómicas.                                                          |
| Patente y modelo de tercero     | Guardar modelo y patente en el snapshot de la reserva, sin agregarlos a “Tus autos”. Normalizar en mayúsculas, quitar espacios/guiones y validar alfanumérico de 5–12 caracteres, igual que el esquema actual de vehículos. Mostrar la patente normalizada para que la persona la confirme antes de bloquear.                                              | Reutiliza el formato técnico actual; no afirma por sí sola cobertura de toda placa permitida en Argentina. Validar formatos admitidos antes de beta.               |
| Bloqueo de 3 minutos            | Iniciarlo solo al pulsar “Continuar al pago” y cuando el backend haya creado el bloqueo; tomar vencimiento del reloj backend; no permitir extensión en la primera versión. Pago no completado al vencimiento libera el intervalo.                                                                                                                          | No consume el plazo mientras la persona revisa el resumen. Un pago aprobado tardío va a conciliación, no a confirmación automática en cliente.                     |
| Cotización simulada por cochera | Cada cochera de demostración aporta una configuración identificable de tarifa/cobertura y su versión; el backend genera un resumen con esos componentes. La app rotula el resultado “Simulación — no se realizará un cobro”. No aplicar una fórmula global de Horas/ARS: cada estacionamiento define sus reglas.                                           | Los números de demostración no se confunden con tarifa comercial. La implementación debe representar reglas configuradas por cada estacionamiento.                 |
| Mercado Pago y tarjetas         | Conectar primero en credenciales/usuarios de prueba; verificar que ese modo cubre guardar/listar/eliminar tarjeta y selección en checkout. No aceptar pagos reales mientras cotización/cobro siga simulado.                                                                                                                                                | “Tarjeta guardada” en Mi cuenta solo se presenta activa si el proveedor confirma el token asociado al usuario; no guardar PAN/CVV.                                 |
| Cancelación y vencimiento       | Antes de pago aprobado, cancelar checkout o expirar el bloqueo libera la cochera de forma idempotente. Si llega un pago aprobado luego de expirar, dejarlo en conciliación operativa y no confirmar la cochera automáticamente. Reembolsos reales requieren política aprobada y no se simulan como dinero devuelto.                                        | Pagos tardíos y cancelaciones posteriores requieren una resolución operativa auditada; el producto no simula una devolución real.                                  |

Con esta base validada, ya se puede preparar el contrato técnico. La duración/calendario y reglas de cotización vienen de cada cochera; concurrencia, idempotencia y autorización quedan del lado backend. La elección de API/SDK y el mapeo de estados de Mercado Pago se verifican durante el diseño técnico, sin alterar estas reglas funcionales sin volver a Producto.

### Configuración simulada recibida para una cochera de prueba

Producto aportó estos valores como base de demostración para **Estacionamiento Cartamarca** (`osm-cartamarca`) y **Cochera ficticia cerca de Río Mío** (`demo-riomio-01`); no representan tarifas reales ni se extienden a otras cocheras:

- Zona horaria: `America/Argentina/Buenos_Aires` (Rosario).
- Días/horario informado para ingreso y egreso: lunes a domingo, 06:00–22:00. El vehículo puede permanecer estacionado fuera de esa ventana, incluso durante la noche.
- Duración mínima: 30 minutos; duración máxima: 7 días.
- Tarifa informada: ARS 7.000 por hora iniciada; para una estadía de **7 días exactos**, ARS 200.000.
- El checkout permanece en entorno de prueba, sin cargos reales mientras Horas/cobros sean simulados.

Aplicación de la tarifa acordada: para duraciones menores a 7 días, cobrar `ceil(duración_en_minutos / 60) × ARS 7.000`; para exactamente 7 días, ARS 200.000. Esto produce una diferencia de precio abrupta entre 7 días exactos y una duración apenas menor. Antes de beta debe confirmarse visualmente en el resumen; la fórmula se conserva tal como fue indicada por Producto.

**Límite de reservabilidad:** `osm-cartamarca` es un estacionamiento tradicional encontrado en OSM, con operación y disponibilidad no verificadas. La regla de tarifa puede mostrarse como dato simulado/informativo, pero no convierte ese registro en una cochera reservable ni habilita checkout. `demo-riomio-01` es ficticia y puede usarse para probar el flujo simulado, con avisos visibles de que no es una oferta real.

El vencimiento de la cotización no tiene una duración definida. La API debe vincularla a una versión de regla y volver a validar esa versión al crear el bloqueo; si cambió, devuelve `QUOTE_CHANGED` y exige cotizar/aceptar otra vez. No se inventa un TTL fijo.

## Contrato técnico inicial de API

**Estado:** tipos iniciales en `packages/contracts/src/index.ts`; consulta de disponibilidad no verificada y cotización simulada en `apps/api/src/app.ts`; el detalle de Río Mío consume el cotizador mediante `DemoQuoteSection.tsx`. El código agregado no fue ejecutado en esta sesión. Persistencia de cotizaciones y endpoints de hold, checkout, reserva y métodos de pago todavía no están implementados. Los nombres pueden adaptarse al estándar final del backend, pero las responsabilidades, controles de concurrencia y límites de seguridad deben conservarse.

### Reglas comunes

- Las rutas de usuario requieren `Authorization: Bearer <Supabase access token>`. La API valida firma, emisor, audiencia y vigencia del token; toma `userId` de la identidad verificada, nunca del body.
- Fechas se envían en ISO-8601 con offset o `Z`; el backend las convierte y conserva zona horaria de la cochera para presentación y reglas de agenda.
- Dinero se representa como entero en unidad menor y moneda explícita; Horas/cobertura se representan en campos separados. El backend genera la cotización y la app solo la presenta.
- Las operaciones que cambian disponibilidad, hold, reserva o pago reciben/crean una clave de idempotencia. Repetir la misma operación no duplica efectos.
- El cliente nunca decide disponibilidad, importe, expiración, estado de pago o confirmación final.

### Disponibilidad y cotización

`GET /v1/parking-spaces/{spaceId}/availability?startsAt={iso}&endsAt={iso}`

Respuesta propuesta (solo reportar `available` o `unavailable` cuando la fuente de disponibilidad esté configurada/verificada; mientras tanto responder `unverified`):

```json
{
  "spaceId": "uuid",
  "availability": "available",
  "checkedAt": "2026-10-27T12:00:00Z",
  "scheduleTimeZone": "America/Argentina/Buenos_Aires",
  "ruleVersion": "demo-rule-v1"
}
```

`POST /v1/quotes`

```json
{
  "spaceId": "uuid",
  "startsAt": "2026-10-27T15:00:00-03:00",
  "endsAt": "2026-10-27T17:00:00-03:00",
  "vehicle": {
    "kind": "saved",
    "vehicleId": "uuid"
  }
}
```

Para tercero, `vehicle` es `{ "kind": "third_party", "model": "...", "plate": "..." }`; Producto acordó solicitar modelo y patente. La respuesta contiene `quoteId`, `simulated: true`, versión de regla, componentes de importe/cobertura provistos por ese estacionamiento y una leyenda explícita de simulación. No se define una fórmula económica global en el cliente. No hay TTL fijo de cotización: al intentar crear el hold, el backend verifica que la versión de regla siga vigente; si cambió, devuelve `QUOTE_CHANGED`.

### Crear bloqueo al continuar al pago

`POST /v1/holds` — requiere `Idempotency-Key`.

```json
{
  "quoteId": "uuid",
  "vehicle": {
    "kind": "third_party",
    "model": "Etios",
    "plate": "AB123CD"
  },
  "acceptedQuoteVersion": "demo-rule-v1"
}
```

El backend resuelve la cotización y comprueba de forma atómica que siga vigente la oferta, la cotización, la patente y el intervalo. Si puede reservarlo, responde `holdId`, `status: "held"`, `expiresAt` fijado a tres minutos desde creación y los datos de resumen. Si no puede, no deja hold parcial. La app inicia el contador usando `expiresAt` del servidor.

### Crear checkout y consultar estado

- `POST /v1/holds/{holdId}/checkout` — requiere `Idempotency-Key`; crea la sesión/preferencia de Mercado Pago en entorno de prueba y la asocia al hold y a su cotización. El cuerpo no acepta importes. Puede incluir una referencia a método de pago tokenizado si el proveedor lo permite.
- `GET /v1/bookings/{bookingId}` — devuelve estado consultable de la reserva, intervalo, cochera, vehículo snapshot, resumen económico y estado de pago.
- `GET /v1/holds/{holdId}` — permite recuperar checkout/hold tras volver a la app; si venció, devuelve `expired` y exige consultar disponibilidad otra vez.
- `POST /v1/holds/{holdId}/cancel` — solicita cancelación idempotente; la API decide si libera el hold según estado de pago/proveedor.

La API responde con estados de pago `pending`, `approved`, `rejected`, `cancelled` o `reconciliation_required`; y de reserva `not_created`, `confirmed`, `cancelled`, `active` o `completed`. Son nombres iniciales para alinear con el adaptador y el modelo final. Solo webhook verificado o conciliación backend puede mover pago a `approved` y habilitar `confirmed`.

### Webhook de Mercado Pago

`POST /v1/webhooks/mercadopago`

- No usa sesión móvil; verifica autenticidad/firma según el mecanismo oficial vigente del proveedor.
- Persiste un identificador de evento único, rechaza/reconoce duplicados de forma idempotente y evita confiar en importe/estado enviados por la app.
- Responde pronto al proveedor y procesa/reconcilia el evento desde backend. Al confirmar, comprueba que pago, hold, importe simulado y reserva correspondan entre sí.
- Evento aprobado después del vencimiento del hold pasa a `reconciliation_required`; no confirma automáticamente inventario ya liberado.

### Medios de pago guardados

- `GET /v1/payment-methods` devuelve los métodos tokenizados del cliente: `id`, `brand`, `lastFour`, `isDefault` y `status`; vencimiento solo si el proveedor lo devuelve y el producto decide mostrarlo.
- `POST /v1/payment-methods/setup` inicia el flujo seguro de alta/tokenización del proveedor; no recibe PAN/CVV en el API de Izipark.
- `POST /v1/payment-methods` registra en backend el token de tarjeta generado por el flujo del proveedor y su referencia de cliente. El token no se trata como un número de tarjeta y se restringe al backend.
- `PATCH /v1/payment-methods/{methodId}/default` marca el método predeterminado del usuario autenticado.
- `DELETE /v1/payment-methods/{methodId}` quita la referencia/token conforme a las capacidades y política del proveedor.
- El checkout obtiene los métodos del usuario autenticado; nunca confía en un `customerId` enviado libremente por el móvil. Si el SDK requiere CVV al pagar una tarjeta guardada, se captura en el componente seguro del proveedor y no se persiste en Izipark.

### Errores estables de dominio

| HTTP sugerido | `code`                                               | Significado / acción de app                                                                                               |
| ------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 400           | `INVALID_INTERVAL`                                   | Rango inválido; pedir corregir fecha/hora.                                                                                |
| 401/403       | `AUTH_REQUIRED` / `RESOURCE_FORBIDDEN`               | Sesión ausente o recurso ajeno; no continuar.                                                                             |
| 404           | `SPACE_NOT_FOUND` / `QUOTE_NOT_FOUND`                | Oferta/cotización no disponible; regresar a búsqueda.                                                                     |
| 409           | `SPACE_NOT_BOOKABLE`                                 | La opción existe, pero es informativa o no admite reserva.                                                                |
| 409           | `SPACE_UNAVAILABLE`                                  | Otra operación ganó el intervalo; refrescar disponibilidad.                                                               |
| 503           | `QUOTE_RULES_UNCONFIGURED`                           | El estacionamiento todavía no aportó regla de cotización simulada; no inventar un importe.                                |
| 409           | `PLATE_CONFLICT`                                     | Hay un hold/reserva/sesión intersectada para esa patente; informar conflicto sin revelar datos personales de otra cuenta. |
| 409           | `QUOTE_EXPIRED` / `QUOTE_CHANGED`                    | Volver a cotizar y pedir aceptación del nuevo resumen.                                                                    |
| 409           | `HOLD_EXPIRED`                                       | Bloqueo vencido; consultar disponibilidad de nuevo.                                                                       |
| 422           | `INVALID_VEHICLE` / `INVALID_THIRD_PARTY_VEHICLE`    | Corregir selección, modelo o patente.                                                                                     |
| 503           | `AVAILABILITY_UNVERIFIED` / `PAYMENT_STATUS_UNKNOWN` | Mostrar estado en verificación y consultar antes de repetir operación.                                                    |

Los códigos HTTP son orientativos; contratos compartidos definirán forma exacta del envelope (`code`, `message`, `retryable`, `correlationId`) y política de privacidad.

### Base de persistencia requerida

La implementación necesita, como mínimo, entidades de cochera/oferta, regla/configuración económica versionada por cochera, agenda/bloqueos, cotización snapshot, hold, reserva, vehículo propio o snapshot de vehículo tercero, intento de pago/evento de webhook y métodos tokenizados. Debe existir restricción transaccional para que no se adjudiquen dos intervalos superpuestos para la misma cochera ni se acepten solapamientos de patente en los estados definidos. Los detalles de índices/constraints se verifican contra PostgreSQL/Supabase durante implementación.

## Trazabilidad

| Slice                                     | Casos del alcance completo                         | Estado en repo al crear este borrador                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CORE-06: horario, duración y vehículo     | CU-M01-007/008, CU-M03-002, CU-M05-001, CU-M07-004 | Tipos, endpoint y UI de cotización simulada agregados; disponibilidad responde `unverified`; la app móvil no puede continuar a reserva y no hay persistencia. |
| CORE-07: revisión, confirmación y bloqueo | CU-M03-003, CU-M07-004                             | Tipos de hold definidos; endpoints, persistencia y expiración no implementados.                                                                               |
| CORE-08: pago y finalización              | CU-M05-001, CU-M06-003/004, CU-M07-004             | Tipos definidos; Mercado Pago adapter, checkout, métodos de pago y webhook no implementados.                                                                  |
