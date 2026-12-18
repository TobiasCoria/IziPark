# DATA-02 — Disponibilidad con historial auditable

**Estado:** en pausa para el piloto actual; no hay migración aplicada.
**Alcance:** reportes manuales de anfitriones/operadores en el piloto informativo.
**Fuera de alcance:** reservas, retención de plazas, pagos y predicción de ocupación. Para la primera versión, usar la señal de tráfico de Google Maps solo como contexto orientativo de demanda; no inferir ni afirmar cupos libres.

### Señal orientativa de tránsito (implementada en la app)

La ruta de auto ya se solicita a Google Routes con `TRAFFIC_AWARE`. Izipark ahora conserva la duración con tráfico y la duración estática de esa misma ruta. La app muestra un aviso únicamente si la diferencia es al menos 20% y 2 minutos. El texto indica que podría haber más demanda al llegar y aclara que los cupos no están confirmados. Si Google no devuelve duración estática, no se muestra alerta. La señal describe la ruta desde la ubicación del usuario hacia el destino/estacionamiento; no mide ocupación de cocheras ni estima lugares libres.

## 1. Situación actual

`public.parking_spaces` conserva `available_spaces` y `availability_updated_at`, es decir, solo el valor más reciente. El flujo móvil actual actualiza esos campos directamente como anfitrión. La vista `copilot_parking_catalog` clasifica el reporte como `host_reported` durante 10 minutos y luego como `unverified`. Al reemplazar el valor anterior se pierde quién lo reportó, el valor previo y la secuencia necesaria para investigar errores.

La capacidad actual se guarda en `parking_spaces.capacity`. Si cambia, no debe alterar retroactivamente el denominador de reportes anteriores.

## 2. Decisión de diseño

Agregar una tabla de eventos inmutable y mantener las columnas actuales como una proyección rápida del evento más reciente. El evento es la evidencia histórica; las columnas en `parking_spaces` son una caché compatible con la app actual.

### Tabla propuesta: `public.parking_availability_reports`

| Campo | Tipo sugerido | Regla |
| --- | --- | --- |
| `id` | `uuid` | PK, `gen_random_uuid()` |
| `parking_space_id` | `uuid` | FK a `parking_spaces(id)`, `ON DELETE CASCADE` |
| `available_spaces` | `integer` | Obligatorio; incluye `0` para indicar que el operador informó lleno |
| `capacity_at_report` | `integer` | Capacidad en el momento del reporte, copiada por servidor; debe ser positiva y el cupo debe estar entre 0 y esa capacidad |
| `source` | `text` | Por ahora `host_report`; reservar `operator_api` para una integración autorizada futura |
| `reported_by` | `uuid` | FK a `auth.users`, asignado por servidor desde `auth.uid()`; no exponerlo en el catálogo público |
| `reported_at` | `timestamptz` | Hora del servidor al aceptar el reporte; el cliente no la elige |
| `expires_at` | `timestamptz` | `reported_at + interval '10 minutes'` durante el piloto; permitir cambiar la política sin reescribir eventos |
| `source_event_id` | `text` | Nullable; clave de idempotencia para la futura API del operador, única por fuente cuando exista |

Restricciones: `available_spaces between 0 and capacity_at_report`, `capacity_at_report > 0`, `expires_at > reported_at`, fuente permitida. No guardar texto libre del operador en eventos públicos. Los datos de soporte o notas internas, si hicieran falta, vivirían en una tabla operativa con permisos distintos.

Índices iniciales:

- `(parking_space_id, reported_at desc)` para consultar la secuencia reciente de una cochera.
- `(expires_at)` para tareas futuras de mantenimiento/retención, si el volumen lo requiere.
- Índice único parcial `(source, source_event_id)` cuando `source_event_id is not null`, para evitar duplicados de integraciones.

No particionar ni agregar infraestructura de colas en el piloto: el volumen no lo justifica.

## 3. Escritura segura y actualización atómica

La app no debería insertar eventos ni modificar `available_spaces` / `availability_updated_at` directamente. Crear una función RPC `report_parking_availability(space_id, available_spaces)` que:

1. Requiera sesión autenticada y tome `auth.uid()` como autor.
2. Bloquee la fila de cochera con `FOR UPDATE` para serializar reportes simultáneos.
3. Verifique que la cochera esté aprobada y pertenezca al autor autorizado.
4. Valide el valor contra la capacidad actual.
5. Inserte el evento con `reported_at = now()`, `capacity_at_report` desde la fila y `expires_at = now() + interval '10 minutes'`.
6. Actualice en la misma transacción el último valor y hora en `parking_spaces`.
7. Devuelva el evento aceptado (ID, valor, hora y expiración) sin datos privados.

Revocar `INSERT`/`UPDATE` directo de disponibilidad a `authenticated`; conceder solo `EXECUTE` de la RPC. La función debe usar `SECURITY DEFINER` únicamente si es necesario para el modelo de permisos, fijar `search_path` seguro, validar explícitamente identidad/propiedad y conceder ejecución solo a `authenticated`. Para un feed de operador futuro, usar un proceso backend con credencial de servidor y credencial de operador; nunca exponer `service_role` en móvil.

La tabla de eventos no admite `UPDATE` ni `DELETE` desde el cliente. A futuro, correcciones se guardan como nuevos eventos, no se edita evidencia previa. El borrado de la ficha puede eliminar en cascada sus eventos según la política de conservación; esto deberá alinearse con consentimiento/retención antes de producción.

## 4. Lectura y estados del dato

La vista pública actual puede seguir devolviendo el snapshot más reciente y compatible, sin mostrar identificadores personales. El historial completo se limita a anfitrión/operación, por una consulta autenticada que filtre por `parking_space_id` y aplique paginación.

Estados de producto:

- **Sin reporte:** no existe evento aceptado. No inferir cero.
- **Reporte reciente del anfitrión:** el último evento no venció; mostrar número y hora, atribuido correctamente. Sigue siendo un reporte, no una plaza reservada.
- **Reporte vencido:** `now() >= expires_at`; no mostrar el número como disponibilidad actual. Puede conservarse en el historial, etiquetado como vencido.
- **Google Maps / referencia:** no equivale a un reporte de cupos de Izipark.
- **Reserva confirmada:** permanece deshabilitada hasta integrar reserva real con el operador.

No calcular porcentajes o probabilidades en esta fase. Un reporte de `0` significa que el operador comunicó cero libres en ese instante; no predice la situación posterior.

## 5. Compatibilidad y migración

La migración futura debe ser aditiva: crear tabla, índices, políticas/RPC y actualizar vista; no renombrar ni eliminar las columnas actuales.

Backfill recomendado: convertir el snapshot actual en un evento por cochera solo cuando tanto `available_spaces` como `availability_updated_at` existan. Usar `availability_updated_at` como hora reportada y un origen `legacy_host_snapshot`; mantener su expiración original calculada como esa hora más diez minutos. Esto conserva la antigüedad y hace que snapshots viejos nazcan vencidos. Si el origen no puede distinguirse con certeza, omitir el backfill y dejar constancia: nunca inventar una hora fresca.

Orden seguro de despliegue:

1. Crear tabla/RPC y backfill opcional sin cambiar la lectura actual.
2. Publicar app/API que escriba mediante RPC.
3. Verificar que los nuevos reportes aparecen una sola vez y se reflejan en el snapshot.
4. Revocar escrituras directas y cambiar las lecturas al estado basado en `expires_at`.
5. Revisar permisos anon/authenticated y respuestas públicas antes de habilitar el flujo a operadores.

La aplicación no ejecuta migraciones automáticamente. La migración remota requerirá revisión y aplicación explícita por el responsable del proyecto, después de validar el SQL en entorno local/staging.

## 6. Retención, monitoreo y operación

- Conservar reportes durante el piloto para investigar calidad; definir plazo y borrado antes de abrirlo a público.
- No guardar ubicación del usuario ni datos sensibles en estos eventos.
- Medir reportes por cochera/día, proporción que vence sin actualización, frecuencia de valores repetidos, errores de validación y latencia.
- Alertar al equipo si una cochera muestra reportes inconsistentes; no bloquear automáticamente al operador por un dato aislado.
- La frecuencia de 10 minutos es la regla actual de frescura técnica, no un compromiso comercial de SLA. DATA-01 requiere validarla con cada operador.

## 7. Criterios de aceptación para implementar DATA-02

- Dos reportes sucesivos quedan preservados, ordenados y atribuibles a su cochera.
- Un dato fuera de `0..capacity_at_report` se rechaza sin insertar evento ni cambiar el snapshot.
- Dos escrituras simultáneas no dejan la tabla de eventos y el snapshot con valores diferentes.
- Un retry con la misma clave de evento de operador no duplica el registro.
- Un reporte vence tras 10 minutos y deja de presentarse como actual sin borrar el historial.
- El catálogo público no revela `reported_by`, notas internas ni el historial completo.
- El anfitrión solo reporta sus cocheras aprobadas; usuarios anónimos no pueden escribir.
- El backfill conserva timestamps existentes y no los renueva.
- Reservar, pagar y confirmar siguen fuera del alcance de este flujo.

## 8. Decisiones aún pendientes antes del SQL

1. Confirmar si el piloto comienza con anfitriones individuales, operadores comerciales o ambos.
2. Confirmar ventana de frescura por tipo de operación; 10 minutos se propone por compatibilidad con la regla existente.
3. Acordar retención de eventos y tratamiento de solicitudes de borrado.
4. Definir quién puede revisar historial (solo dueño, soporte Izipark, operador, o combinación) y con qué rol.
5. Confirmar si se necesita “cerrado temporalmente” como evento separado; por ahora, un dato ausente nunca significa cierre ni lleno.

**Siguiente bloque:** una vez cerradas estas decisiones, preparar una migración local revisable, no aplicarla en Supabase remoto hasta que el responsable valide permisos, retención y flujo del operador.
