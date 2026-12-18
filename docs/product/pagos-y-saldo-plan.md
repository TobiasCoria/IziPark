# Pagos, reservas y saldo — plan PAY

**Estado:** definición de producto inicial; no se conectó una pasarela ni se mueve dinero.

## Qué existe hoy

| Parte de la app | Hoy | No significa |
| --- | --- | --- |
| Reserva de cochera | Cotización y bloqueo de demostración en memoria de la API | Cochera reservada de verdad |
| Pago de reserva | Aprobación simulada | Cobro real o recibo fiscal |
| Tarjetas en Mi cuenta | Datos de demostración guardados localmente | Tarjeta tokenizada o lista para cobrar |
| Saldo del conductor/anfitrión | Billetera y movimientos de prueba locales | Dinero depositado, deuda o retiro bancario |

La pantalla puede servir para probar el recorrido, pero ningún importe o saldo actual se liquida con Mercado Pago o un banco.

## Decisión de diseño

**El pago de una reserva y el saldo de la cuenta son dos productos distintos.** No usar un “saldo” simulado para pagar reservas ni convertir una tarjeta local en una tarjeta activa.

### PAY-01 — Cobro de una reserva

Secuencia propuesta:

1. Mostrar solo una cochera que acepte reservas, con disponibilidad, horario, reglas e importe vigentes.
2. La persona revisa vehículo, fechas, total y política de cancelación.
3. Al pulsar confirmar, el backend vuelve a validar precio/disponibilidad y crea un bloqueo temporal. La cuenta regresiva usa el vencimiento del servidor.
4. Abrir el checkout de Mercado Pago en prueba, asociado a ese bloqueo. El importe lo calcula el backend; el móvil no envía el monto como autoridad.
5. Confirmar la reserva solamente después de una notificación verificada del proveedor y una validación final del bloqueo.
6. Si el pago se rechaza, cancela o vence, liberar el bloqueo de forma idempotente. Si llega un pago aprobado tarde, marcarlo para revisión/reconciliación; no confirmar una plaza ya liberada.
7. La app consulta el estado al volver del checkout o después de un cierre inesperado. La pantalla “éxito” del proveedor no es por sí sola prueba de reserva.

Estados que debe distinguir la interfaz: **pendiente**, **confirmada**, **pago rechazado/cancelado**, **bloqueo vencido**, **requiere revisión** y, cuando exista política aprobada, **devolución pendiente/devolución realizada**. Una reserva solo pasa a confirmada desde el backend.

### PAY-02 — Saldo y retiros

Para que el saldo signifique dinero real hace falta un libro de movimientos (ledger) del lado servidor, no un número editable o guardado en el teléfono. Cada movimiento debe tener origen, importe/moneda, estado, identificador idempotente y referencia verificable del proveedor. Un retiro debe comprobar saldo disponible, evitar duplicados, guardar el estado de transferencia y poder reconciliar rechazos/devoluciones.

Hasta diseñar ese ledger y los contratos de cobro/liquidación, conservar el saldo, las cargas y los retiros como demo, claramente marcados. No prometer fondos disponibles ni permitir retirar dinero real.

## Bloqueadores para aceptar dinero real

Antes de pasar PAY-01 de prueba a producción, el titular de Izipark debe decidir:

1. **Quién cobra al conductor:** Izipark como marketplace/plataforma, o cada operador con su propia cuenta de cobro. Esto determina la integración y la liquidación; no asumir un modelo de reparto.
2. **Quién soporta cancelaciones y reembolsos** y qué plazos/condiciones se muestran antes de confirmar.
3. **Qué cocheras son realmente reservables**, cómo se confirma disponibilidad y qué pasa si el operador no cumple la reserva.
4. **Qué comprobante recibe el conductor** y quién responde consultas/disputas.

Si cualquiera de estos puntos está sin resolver, el checkout real sigue apagado. La integración puede probarse en sandbox con usuarios y credenciales de prueba, sin usar credenciales de producción.

## Límites de seguridad

- Nunca guardar número completo de tarjeta ni CVV en Izipark. El proveedor captura y tokeniza los datos; el backend conserva solo referencias permitidas y datos de presentación como marca/últimos cuatro.
- Nunca confiar en importe, usuario, estado de pago, vencimiento o saldo enviado por el móvil.
- Verificar firma/autenticidad de webhooks, guardar el evento procesado y aplicar idempotencia en operaciones y notificaciones repetidas.
- Mantener reserva, cobro, devolución y saldo como estados distintos; un pago aprobado no crea una plaza disponible ni resuelve por sí solo un fallo operativo.
- Hacer pruebas con montos, cuentas, tarjetas y credenciales de sandbox; no habilitar cobros reales como prueba técnica.

## Orden de trabajo

1. Mantener claros los rótulos de demo en la app actual.
2. Obtener decisiones del titular sobre cobro, operador, cancelación y comprobante.
3. Validar cocheras, disponibilidad y precio para un piloto que pueda cumplir reservas.
4. Diseñar y probar persistencia, idempotencia, expiración y conciliación del backend.
5. Integrar checkout sandbox y notificaciones verificadas.
6. Recién después de validación operativa, legal y de pruebas, decidir si y cuándo habilitar credenciales productivas.
7. Trabajar PAY-02 (saldo/retiros) por separado, después de decidir quién recauda y liquida.

## Criterios de aceptación para PAY-01 de prueba

- Repetir la misma solicitud no crea dos bloqueos ni dos pagos.
- Dos personas no pueden quedarse con el mismo intervalo de una cochera.
- Si vence el bloqueo, la app no muestra una reserva confirmada.
- Repetir una notificación del proveedor no crea movimientos ni reservas duplicados.
- Un pago aprobado tarde queda visible para operación y no adjudica inventario automáticamente.
- La app recupera el estado consultándolo al backend tras volver de Mercado Pago.
- Rechazos, cancelaciones y errores de red tienen un camino de salida seguro.
- Toda pantalla y recibo distingue sandbox/demo de una transacción real.

## Relación con especificación existente

La especificación técnica detallada de disponibilidad, cotización, bloqueo, pago y estados queda en [`core-booking-flow.md`](./core-booking-flow.md). Este documento resume el orden y la decisión de producto que falta para que la implementación no mezcle reservas, tarjetas y billetera.
