# Implementación de arquitectura y diferenciales — 18 de noviembre de 2026

Este documento registra qué se implementó del apartado técnico y qué propuestas siguen dependiendo de información o acuerdos que Izipark aún no tiene. Ninguna función marcada como pendiente se debe presentar como real.

## Implementado en código

- `apps/api/src/app.ts` compone rutas de dominio separadas: `routes/maps.ts`, `routes/copilot.ts`, `routes/catalog.ts`, `routes/account.ts` y `routes/bookings.ts`. Los endpoints y sus contratos actuales se conservaron.
- La configuración común de Supabase REST vive en `repositories/supabaseRest.ts`. Los servicios que usan credenciales de servidor permanecen en la API; las pantallas consumen servicios de la app.
- La vigencia de un reporte de anfitrión tiene una sola regla en `packages/contracts`: 10 minutos, comprobación de marca temporal y rechazo de marcas futuras. API y app móvil usan la misma función.
- Los límites de Maps y Copilot usan una ventana deslizante atómica en Upstash Redis si están configurados `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`. Sin Redis, el modo local usa memoria de un proceso; no sirve para varias instancias. Si Redis está configurado y falla, la API responde temporalmente con error en vez de dejar pasar consultas externas sin límite.
- La telemetría de API registra ruta, resultado, duración, operación del proveedor y cantidades agregadas de reportes frescos/vencidos/sin reporte. No escribe direcciones, consultas, coordenadas, IP, IDs de usuario, credenciales ni contenido de Copilot. Se puede desactivar con `API_TELEMETRY_ENABLED=false`.
- La telemetría permite contar llamadas por flujo y proveedor, pero no calcula cargos en dólares: el precio varía por SKU, campos pedidos, región y facturación. Para gasto monetario real hay que revisar Billing/Quotas de Google Cloud y el panel de Gemini.
- La ubicación continua se solicita únicamente mientras están enfocados Mapa o Copilot, se pausa al salir de esas pantallas y al pasar la app a segundo plano. Usa precisión balanceada, intervalo mínimo de 5 segundos y distancia mínima de 25 m. La búsqueda puntual sigue disponible sin mantener el seguimiento continuo.
- La tarjeta de recomendación de Copilot quedó en su propio componente. “Ver ruta en el mapa” selecciona la opción y lleva el scroll al mapa integrado; tocar la ficha abre su detalle.
- No se añadieron dependencias ni se modificaron versiones nativas en esta iteración.

## Estado de las 18 propuestas

| ID  | Estado real                                                                                                           | Falta para completarlo                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Procedencia y frescura compartidas en API y app; los reportes vencidos no muestran cantidad como actual.              | Reportes consistentes de anfitriones u operadores y validación operativa.                                                       |
| A2  | Catálogo Izipark y búsqueda de lugares ya existen.                                                                    | Acuerdos, consentimiento, tarifas y disponibilidad de operadores con frecuencia y responsable.                                  |
| A3  | Flujo de hold/estadía demo conservado y claramente marcado.                                                           | Inventario real por intervalo, transacción anti-sobreventa, políticas y operadores.                                             |
| A4  | Sigue en pausa por decisión del titular hasta la reunión de pagos.                                                    | Proveedor, liquidación, reembolsos, conciliación y decisión comercial.                                                          |
| A5  | Se muestran distancias y tiempos medidos a pie cuando Google los devuelve; la preferencia actual prioriza caminata.   | Duración de estadía y reglas de tarifas verificadas para comparar el costo total. No se inventa precio ni tiempo.               |
| A6  | Formularios y almacenamiento admiten dimensiones declaradas de vehículo y garage.                                     | Aplicar la migración pendiente, obtener medidas físicas verificadas y acordar margen de seguridad. No se afirma compatibilidad. |
| B1  | Búsqueda → opciones → selección → ruta ya está conectado con Maps.                                                    | Recorrido de QA en Android para errores, ubicaciones ausentes y cobertura.                                                      |
| B2  | Copilot usa herramientas determinísticas para buscar lugares y clima; límites compartidos disponibles mediante Redis. | Definir qué consultas pueden ser anónimas; autenticar acciones y datos personales antes de producción.                          |
| B3  | No se exponen saldo ni reservas demo como datos personales reales.                                                    | Endpoints de cuenta reales, autenticación obligatoria y fuentes transaccionales.                                                |
| B4  | La persona puede priorizar caminata medida y restablecer el orden recomendado.                                        | Preferencias editables para techo y servicios, únicamente cuando haya datos fiables.                                            |
| B5  | Pronóstico y alerta oficial se distinguen en la app.                                                                  | Calendario de eventos con licencia y revisión de cobertura/frescura de las fuentes.                                             |
| B6  | No hay recordatorios operativos de estadías demo.                                                                     | Reserva persistida real, reglas del operador, canal push/email y consentimiento.                                                |
| C1  | No hay reportes comunitarios publicados como información confiable.                                                   | Caducidad, antispam, evidencias, reputación y moderación operativa.                                                             |
| C2  | No se publica porcentaje de probabilidad sin calibración.                                                             | Observaciones etiquetadas de ocupación y evaluación de precisión en modo sombra.                                                |
| C3  | No se muestra mapa de presión por horario.                                                                            | Historial suficiente, agregado y anónimo con cobertura representativa.                                                          |
| D1  | No implementado.                                                                                                      | Operador con API de acceso/QR y credenciales temporales.                                                                        |
| D2  | No implementado.                                                                                                      | Validar demanda B2B, roles de empresa y reservas reales.                                                                        |
| D3  | No se muestran atributos de servicios como verificados sin fuente fiable.                                             | Catálogo validado o integración con redes/operadores para carga EV, accesibilidad y otros servicios.                            |

## Pendientes técnicos que no se declaran terminados

- `CopilotScreen.tsx` y `AccountHomeScreen.tsx` siguen siendo pantallas grandes. Se separó el bloque de recomendación de Copilot y ya existen pantallas/componentes de cotización, movimientos, billetera y pestañas de cuenta, pero aún se pueden dividir más sus estados y formularios.
- Las operaciones de Supabase ya están fuera de la capa visual en módulos de autenticación/servicio, pero varios servicios de dominio del servidor siguen definidos en `app.ts`; el siguiente paso de arquitectura es moverlos a repositorios por entidad y dejar `app.ts` como composición y configuración únicamente.
- No se actualizaron dependencias. El árbol instalado no se pudo consultar con `npm ls`: NVM bloqueó el ejecutable npm por su política de confianza. No se intentó cambiar esa política desde esta tarea.
- La telemetría de éxito/error no sustituye un crash reporter ni una exportación de facturación. No se añadieron proveedores externos de analítica.

## Configuración de despliegue

- Local: se puede omitir Upstash; el limitador vive en memoria del proceso.
- Varias instancias: configurar ambos secretos REST de Upstash en cada instancia antes de desplegar. Si falta uno o el servicio falla, se bloquean las rutas limitadas.
- `API_TELEMETRY_ENABLED=true` está activo por defecto; usar `false` para apagar los eventos estructurados de consola.
- Configurar límites diarios, cuotas y alertas monetarias desde las consolas de Google Cloud y Gemini antes de habilitar o ampliar facturación. Los rate limits por minuto no reemplazan topes de gasto del proveedor.
