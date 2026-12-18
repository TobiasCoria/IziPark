# Datos y decisiones pendientes para A2–C3

**Estado:** guía de desbloqueo; no acredita acuerdos ni disponibilidad real.  
**Actualizado:** 18 de noviembre de 2026  
**Regla:** conservar como informativo/demo cualquier dato que todavía no tenga fuente autorizada y responsable.

## Qué quedó preparado

- **A6:** se agregaron campos opcionales de largo, ancho y altura (cm) para vehículos y cocheras. Las medidas se etiquetan como declaradas por usuario/anfitrión; no se afirma compatibilidad verificada ni se descartan opciones automáticamente.
- La migración `20261117130000_add_vehicle_and_garage_dimensions.sql` está creada, pendiente de aplicar.
- La migración `20261117120000_secure_host_availability_reports.sql` del reporte de anfitrión también figura pendiente en el último listado remoto. Aplicar ambas en ese orden.
- **A2:** el documento del piloto y el flujo técnico de catálogo/reporte existen; faltan operadores, consentimiento y datos confirmados.
- **A3, B3, B6 y C1–C3:** no se deben activar con fixtures ni respuestas inventadas. Sus requisitos operativos y puertas de salida están debajo.

## Insumos que necesito de Izipark

### A2 — oferta de operadores

Para cada cochera participante: nombre comercial, responsable, consentimiento escrito para publicar, entrada/coordenada confirmada, horario, tarifa y restricciones vigentes, capacidad, método y cadencia de actualización, contacto de soporte/corrección y permiso/licencia de cualquier fuente externa.

**Desbloqueo mínimo sugerido:** confirmar Centro/Microcentro y conseguir tres operadores participantes, o decidir que el piloto empieza como directorio informativo sin cupos. Los prospectos del documento del piloto todavía no están contactados/verificados.

### A3 — inventario reservable

Cada operador debe confirmar que acepta reservas de Izipark y aportar capacidad por intervalo/horario, cierres y anticipación, forma de confirmación, tiempo de retención mientras el usuario confirma, cancelación/no presentación/extensión y responsable de conflictos. También hay que decidir si en el piloto se reserva sin cobro o se espera a la reunión de pagos. **Pagos, checkout y saldo siguen en pausa por decisión previa.**

Hasta tener esas respuestas, una ficha puede informar, pero no aceptar ni prometer una reserva real. Entonces implementaré retención atómica, expiración y auditoría de acuerdo con la política acordada.

### A6 — dimensiones y compatibilidad

Hace falta relevar en cada garage ancho útil de entrada/plaza, largo y altura libre; quién midió y si hay columnas u obstáculos. Para el vehículo, confirmar dimensiones con fuente automotriz o con el usuario. Izipark debe definir margen de seguridad y la conducta cuando falten medidas. Los formularios ya capturan dimensiones básicas como declaradas; falta verificación física y criterio de ajuste antes de mostrar “compatible”.

### B3 — consultas personales del Copilot

Elegí qué consultas habilitar primero: vehículos propios, estadías/reservas, movimientos, saldo u otra. Para cada una se necesita fuente transaccional real, sesión autenticada y alcance de datos permitido. Saldo y estadías actuales siguen siendo demo. La implementación debe consultar esos datos en servidor y entregar al Copilot una respuesta mínima; nunca pasar credenciales, patente completa ni datos de pago al modelo.

### B6 — recordatorios de estadía

Necesitamos una estadía persistida y operativa, antelación del aviso (sugerencia inicial: 15 min), canal (push/email), consentimiento y configuración de notificaciones. Extender solo si el operador confirma espacio y precio para el nuevo intervalo. No programar avisos basados en estadías demo.

### C1 — reportes comunitarios confiables

Definir categorías iniciales (por ejemplo, entrada cerrada, fila, tarifa distinta), caducidad por categoría, responsable de moderación, disputa/retirada, límites antispam y si el reporte se mantiene oculto hasta revisión. Siempre identificarlo como reporte de usuario con hora; nunca como confirmación del operador.

### C2–C3 — predicciones e historial

Hace falta fuente autorizada de observaciones de ocupación, cobertura, frecuencia y estados consistentes; permiso y plazo de retención; volumen mínimo por zona/horario; resolución espacial/temporal; y umbrales de error/calibración para una prueba en sombra. No hay un número universal de observaciones: primero se mide cobertura y error con historial autorizado. Hasta aprobar el umbral, no mostrar porcentajes ni mapa predictivo.

## Respuesta rápida

```text
A2: Centro/Microcentro sí/no; operadores/contactos que tengo: ___; modo inicial informativo/manual/API: ___
A3: aceptan reservas sí/no/aún no: ___; durante el piloto se reserva sin cobro sí/no: ___
A6: puedo conseguir medidas verificadas de ___ cocheras; vehículo de prueba (marca/modelo/año): ___
B3: consultas personales prioritarias: ___
B6: recordatorio (15 min u otro): ___; canal push/email: ___
C1: categorías y quién modera: ___
C2–C3: fuente/historial de ocupación disponible: ___; si no hay, queda pendiente: sí/no
```

## Próximos pasos técnicos

1. Aplicar `20261117120000_secure_host_availability_reports.sql` y luego `20261117130000_add_vehicle_and_garage_dimensions.sql` en el proyecto Supabase correcto.
2. Verificar las dimensiones y fichas de los operadores participantes.
3. Definir inventario y políticas de reserva con cada operador; pagos siguen pausados.
4. Añadir herramientas privadas de Copilot solo para fuentes reales y consultas autorizadas.
5. Configurar recordatorios solo para estadías reales.
6. Construir ingreso/moderación de reportes y empezar recolección autorizada antes de evaluar predicciones.

No contacté ni contactaré operadores en tu nombre sin autorización específica para enviar mensajes.
