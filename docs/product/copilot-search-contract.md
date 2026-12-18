# Contrato funcional inicial: búsqueda y datos del Copilot

**Estado:** contrato inicial parcialmente implementado; revisar antes de ampliar herramientas  
**Última revisión:** 2026-11-17  
**Alcance:** fuentes de datos, resultados de búsqueda, contexto conversacional y límites de acción para una primera versión del Izipark Copilot.

Este documento propone cómo debe interpretar y presentar información el Copilot. Separa lo que existe hoy en el repositorio de lo que se propone construir. Ninguna regla marcada como propuesta se considera una validación comercial o una integración ya disponible.

## 1. Principios del contrato

1. **La API y las fuentes registradas son la autoridad sobre datos de estacionamiento.** El modelo puede explicar y recomendar; no puede completar campos ausentes con suposiciones.
2. **Cada resultado conserva su origen y estado de verificación.** La ubicación en OpenStreetMap, una declaración de anfitrión y una disponibilidad consultada no significan lo mismo.
3. **Desconocido no significa disponible, abierto, barato ni cercano por ruta.** Si falta una fuente confiable, el Copilot lo comunica y ofrece una alternativa útil.
4. **La búsqueda y la comparación deben ser reproducibles.** La misma consulta, criterios y conjunto de datos deben producir el mismo orden.
5. **La IA no escribe la verdad transaccional.** No modifica disponibilidad, precios, bloqueos, reservas, pagos, sesiones ni liquidaciones.
6. **La ubicación y el historial se tratan con minimización y transparencia.** La app puede usar la ubicación del dispositivo con permiso; las conversaciones y los lugares visitados se guardan para el usuario y se consultan desde Movimientos. Solo se envía al proveedor del modelo el contexto estrictamente necesario.

## 2. Estado observado del repositorio

Lo siguiente describe la implementación relevante actual; no son requisitos futuros:

- La pantalla principal conserva resultados de demostración locales y también ofrece búsqueda global con Google Places. En Copilot, los destinos conocidos ya no devuelven directamente los fixtures: se resuelven con Google Places y consultan el endpoint `POST /v1/maps/parking/nearby`, que combina lugares identificados como estacionamientos por Google con publicaciones Izipark aprobadas. Google Places no verifica operación, acceso público, precios ni cupos.
- `POST /v1/copilot/answer` permite a Gemini solicitar la herramienta `search_parking_near_destination`; el servidor resuelve el destino con Google Places, pide estacionamientos cercanos y mide caminatas con Google Routes hasta 10 minutos cuando hay rutas disponibles. El resultado vuelve al móvil con origen, distancia/tiempo y disponibilidad declarada si corresponde.
- El mapa principal y el mapa del Copilot usan Google Maps. Al seleccionar una opción, el mapa puede calcular el recorrido en auto desde la ubicación del dispositivo y el tramo a pie hasta el destino; sin ruta medida, la UI debe identificar cualquier distancia en línea recta como aproximada.
- Las opciones privadas ficticias están identificadas como demostración. Las publicaciones locales antiguas y la revisión de demostración se guardan en `AsyncStorage`. Las nuevas publicaciones de anfitrión se guardan en Supabase como pendientes de revisión; su posición permanece aproximada hasta verificarla.
- `GET /v1/parking-spaces/:spaceId/availability` devuelve `unverified` en la implementación demo. La cotización también es explícitamente simulada. Cotizaciones, bloqueos demo, estadías y opiniones se mantienen en mapas en memoria de la API.
- Supabase contiene migraciones para `profiles`, `vehicles`, `account_deletion_requests` y `account_movements`. Se agregó un esquema de `parking_spaces` y una vista pública restringida al catálogo aprobado, pero la carga y revisión desde la app todavía usan almacenamiento local de demostración. No hay tablas persistentes de disponibilidad, precios transaccionales o reservas.
- El widget del clima consulta Open-Meteo. La ruta en auto del mapa usa `TRAFFIC_AWARE` cuando Google Routes devuelve los campos; la app puede mostrar una demora comparada con el tiempo estático, pero eso no informa cupos.
- El endpoint Copilot usa Gemini con herramientas de búsqueda y pronóstico. El modelo no tiene herramientas de escritura, pagos ni acceso a los datos personales de la cuenta. El servidor agrega resultados concretos al payload y el móvil actualiza destino, marcadores y fichas.
- Si la búsqueda de estacionamientos no devuelve opciones, el mapa del Copilot conserva el destino resuelto y lo centra; no reemplaza los resultados vacíos con garages de demostración. Las consultas directas a Google se cancelan al iniciar otra; una respuesta Gemini tardía no reemplaza el destino más reciente en el mapa.

Referencias: [búsqueda](../../apps/mobile/src/home/search.ts), [datos de demostración](../../apps/mobile/src/home/fixtures.ts), [mapa](../../apps/mobile/src/home/ParkingResultsMap.tsx), [Copilot móvil](../../apps/mobile/src/navigation/CopilotScreen.tsx), [API](../../apps/api/src/app.ts), [contratos compartidos](../../packages/contracts/src/index.ts), [migraciones](../../supabase/migrations) y [widget del clima](../../apps/mobile/src/navigation/WhereToCard.tsx).

## 2.1 Decisiones confirmadas por Producto

Estas decisiones fueron aportadas por Producto el 2026-11-05. Son requisitos de producto acordados; todavía no implican que estén implementados.

- **Ubicación:** se solicita permiso una sola vez al entrar a la app. Si la persona lo deniega, la app no vuelve a mostrar el diálogo automáticamente y ofrece búsqueda manual o acceso a los ajustes del dispositivo. Android/iOS controlan el permiso efectivo y pueden revocarlo; la app debe manejar ese estado sin bloquear el uso.
- **Conversación:** el contexto permanece hasta que la persona corte la conversación o responda que no necesita más cuando el Copilot lo consulte. Si responde que sí, continúa el mismo hilo.
- **Clima y alertas:** Open-Meteo seguirá aportando condiciones y pronóstico. Para alertas oficiales, la recomendación técnica es usar el RSS/CAP público del Servicio Meteorológico Nacional (SMN), que publica avisos por área y contempla los niveles verde, amarillo, naranja y rojo ([feed oficial RSS/CAP](https://ssl.smn.gob.ar/CAP/AR.php), [sistema oficial de alertas](https://ws2.smn.gob.ar/alertas)). El gasto esperado es cero. Hay que validar el filtrado geográfico para Rosario, expiración/actualización del feed y atribución requerida antes de producción. Open-Meteo documenta códigos WMO 96/99 para tormenta con granizo solo cuando el modelo seleccionado produce pronóstico explícito de granizo; estos códigos complementan el pronóstico, no reemplazan la alerta oficial ([documentación](https://open-meteo.com/en/docs)).
- **Historial:** se guardarán conversaciones y lugares visitados durante un mes, ordenados por fecha y hora, en **Mi cuenta > Movimientos**. Un garage cuenta como visitado al finalizar la estadía y enviar su calificación. El sistema debe purgar automáticamente registros vencidos.
- **Costos:** se priorizan componentes gratuitos. El gasto previsto para proveedores externos es cero salvo aprobación explícita; si una capacidad necesita un proveedor pago, queda desactivada o en modo demostración hasta aprobarlo.
- **Conocimiento y acceso a datos:** el Copilot puede consultar libremente los datos de Izipark en modo lectura. Quedan excluidos los datos sensibles, incluidos DNI y datos de tarjetas de pago. El backend ejecuta las consultas con identidad de lectura; el modelo nunca recibe credenciales y no hay permisos de escritura, cambios de esquema o comandos. Las acciones transaccionales siguen los flujos explícitos de la app.
- **Publicaciones:** una persona revisa manualmente los garages antes de que se publiquen. El contrato debe mantener separado el estado de revisión del anfitrión y la verificación de cada dato operativo.

## 2.2 Avance implementado en el primer slice

Este avance es parcial y no equivale a una integración completa del Copilot:

- La app solicita permiso de ubicación cuando se inicia el proveedor principal, guarda que ya presentó el diálogo y no vuelve a pedirlo automáticamente. Si el permiso existe, obtiene una ubicación aproximada en memoria de la app; no persiste coordenadas.
- El widget consulta Open-Meteo con la ubicación autorizada, o Rosario como alternativa. Incluye condiciones actuales y revisa los próximos seis horarios en busca de códigos de granizo. Esa indicación se etiqueta como pronóstico, no como alerta oficial ni nivel SMN.
- Se agregó almacenamiento de Movimientos asociado al usuario, con vencimiento de un mes y una tarea de limpieza horaria de filas expiradas. La pantalla permite consultar visitas y desplegar el contenido de conversaciones almacenadas.
- Una visita se registra en la API cuando la estadía está marcada como completada y la persona envía la calificación. La estadía de reserva y la calificación continúan siendo datos de demostración en memoria; el historial persistido no cambia eso.
- Se agregó un endpoint para guardar conversaciones con sustitución de patrones comunes de DNI, números de tarjeta, código de seguridad, patente, fecha de nacimiento, email y teléfono. Los filtros por patrón no son una garantía completa de desidentificación.
- Existe pantalla de conversación y se agregó `POST /v1/copilot/answer`, con Gemini opcional por API para preguntas abiertas. La clave queda en el servidor; si no está configurada, se conservan los handlers guiados y se muestra un error claro. El endpoint consulta solo `copilot_parking_catalog`, nunca ejecuta SQL arbitrario ni ofrece escritura. No da acceso al modelo a perfiles, vehículos, pagos, saldo o estadías personales.
- No se integró aún el RSS/CAP del SMN a la app. Es la fuente recomendada para alertas oficiales; antes de mostrar alertas por ubicación se debe validar la coincidencia de polígonos/áreas y nivel en documentos CAP. En el estado actual, la interfaz no debe presentar condiciones de Open-Meteo como advertencias oficiales.
- Las nuevas publicaciones y cambios de estado del anfitrión ya se guardan/leen en `parking_spaces`; el catálogo aprobado se consulta mediante `GET /v1/copilot/parking-catalog` desde búsqueda, favoritos y detalle. La revisión interna de la app sigue siendo una simulación local y no administra esta tabla. La aprobación debe realizarla una persona con acceso operativo a Supabase y guardar el ID del revisor y la fecha; la app del anfitrión no puede establecer `approved`.
- La pantalla todavía solicita nombre, contacto, formato de DNI y marcas de fotos simuladas para recorrer el flujo, pero no guarda DNI, email ni nombre en el catálogo ni sube fotos reales. Hace falta un proceso operativo para revisar identidad y evidencia antes de considerar esto listo para producción.

Archivos principales: [AppExperience](../../apps/mobile/src/navigation/AppExperience.tsx), [WhereToCard](../../apps/mobile/src/navigation/WhereToCard.tsx), [Movimientos](../../apps/mobile/src/navigation/MovementsScreen.tsx), [API](../../apps/api/src/app.ts), [migración de Movimientos](../../supabase/migrations/20261105000000_create_account_movements.sql).

## 3. Información que puede devolver una búsqueda

El contrato propuesto agrupa los datos por estacionamiento. Los campos concretos se implementarán después de acordar sus fuentes.

### 3.1 Identidad y tipo de oferta

- `id`: identificador estable del catálogo.
- `name` y `address`: nombre y dirección disponibles en la fuente.
- `supplyKind`: reutiliza los tipos existentes `private_space`, `traditional_parking` y `street_recommendation`.
- `listingMode`: reservable o informativo, solo cuando la fuente lo determina.
- `source`: origen trazable del registro, por ejemplo publicación de anfitrión, registro OSM, catálogo manual o fixture de demostración.
- `verification`: estado de cada dato operativo relevante; no se deduce del tipo de fuente.

### 3.2 Ubicación y distancia

- Coordenada solo si está disponible y su precisión está indicada.
- `distanceMeters` debe identificar a qué punto se mide: destino o ubicación actual.
- `distanceMethod` debe distinguir distancia geométrica de distancia por ruta. El cliente no debe llamar “a minutos” a una distancia en metros.
- `travelMode` identifica conducción o caminata cuando se use un proveedor de rutas.
- `etaSeconds` solo se devuelve si una integración de rutas lo calculó, con `calculatedAt` y proveedor. Sin esa integración, el campo se omite.

La app actual no tiene una fuente de rutas/ETA conectada. Un cálculo lineal futuro no debe presentarse como tiempo real de conducción o caminata.

### 3.3 Precio, horarios y disponibilidad

Cada valor debe tener estado, fuente y momento de consulta propios:

- Precio: monto, moneda, unidad o período tarifario, condiciones aplicables, si es una estimación, versión de la regla y fecha de cálculo.
- Horario: días, intervalos, zona horaria y fuente. Un horario informado por el anfitrión no equivale a una confirmación operativa independiente.
- Disponibilidad: `available`, `unavailable` o `unverified`, más `checkedAt` y fuente. `available` solo se permite tras una consulta a una fuente autoritativa dentro de su vigencia acordada.

Si no se conoce el precio, no se incluye en el orden “más barato”. Si las tarifas no son comparables para el mismo rango de estadía, el Copilot debe explicarlo en vez de declarar un ganador.

### 3.4 Servicios y reputación

Servicios, cobertura, acceso y restricciones se devuelven únicamente si están registrados. Las valoraciones deben identificar promedio, cantidad y condición de opinión posterior a estadía. La implementación actual de opiniones es demo y en memoria, por lo que no constituye todavía una reputación persistente de producción.

## 4. Estados de procedencia y verificación propuestos

Son ejes separados para evitar interpretar una fuente como prueba:

### Origen

- `host_submission`: declarado por el anfitrión.
- `operator_confirmation`: confirmado por operador o por una verificación operativa definida por Izipark.
- `openstreetmap`: elemento cartográfico con tipo e ID OSM.
- `editorial_catalog`: carga manual informativa.
- `demo_fixture`: dato sintético de la demostración.
- `unknown`: origen no disponible.

### Verificación

- `confirmed`: verificado por el proceso/fuente indicado para ese campo.
- `reported`: declarado por una persona responsable, sin verificación adicional.
- `mapped_only`: existe un registro cartográfico; no confirma operación.
- `unverified`: falta una comprobación vigente.
- `demo`: dato o resultado simulado.

`confirmed` exige que el contrato futuro identifique quién o qué lo confirma, para qué campos y durante cuánto tiempo. Un registro puede tener dirección confirmada y disponibilidad sin verificar. Por eso la verificación no debe ser un único indicador genérico por estacionamiento.

## 5. Solicitud de búsqueda propuesta

La búsqueda backend recibe una solicitud estructurada. Para el Copilot, Producto define acceso de lectura amplio a los datos; la implementación debe separar ese acceso de las operaciones de escritura y conservar trazabilidad de consultas. Las consultas se ejecutan con credenciales de solo lectura, sin permisos DDL/DML y con límites operativos para evitar consultas que consuman recursos en exceso.

```ts
interface ParkingSearchRequest {
  destination:
    | { kind: "known_place"; placeId: string }
    | { kind: "text"; query: string }
    | { kind: "coordinates"; latitude: number; longitude: number };
  currentLocation?: { latitude: number; longitude: number };
  preferences?: {
    priority?: "balanced" | "lowest_price" | "shortest_distance" | "open_now";
    supplyKinds?: ParkingSupplyKind[];
    covered?: boolean;
    maxDestinationDistanceMeters?: number;
  };
  stay?: { startsAt: IsoDateTime; endsAt: IsoDateTime };
  limit?: number;
}
```

Reglas propuestas:

- El permiso de ubicación se solicita una sola vez al entrar a la app. Si la persona lo deniega, se ofrece búsqueda manual y no se repite automáticamente el diálogo. El sistema operativo puede revocarlo o restablecerlo; la app debe reconocer ese estado y permitir que la persona abra los ajustes del dispositivo. La ubicación no se infiere por IP ni se conserva en Movimientos salvo que sea necesaria para representar un lugar visitado; la precisión y la forma de almacenarla se minimizan.
- Un texto libre requiere resolver el destino. Si no hay geocodificador conectado o la coincidencia es ambigua, se pide una aclaración y no se inventa un `placeId`.
- `stay` solo habilita consulta de precio/disponibilidad si esos servicios tienen fuente configurada. No convierte una estimación demo en oferta confirmada.
- Un filtro por `open_now` solo se aplica con horario y zona horaria disponibles y vigentes. Si faltan, se informa que no se pudo confirmar.
- El backend limita el tamaño de `limit`, valida coordenadas/rango horario y normaliza la consulta antes de buscar.

## 6. Respuesta de búsqueda propuesta

La respuesta incluye resultados y las limitaciones de esa consulta, incluso si no hay resultados.

```ts
interface ParkingSearchResponse {
  destination: ResolvedDestination | { query: string; resolved: false };
  results: ParkingSearchResult[];
  searchedAt: IsoDateTime;
  appliedCriteria: string[];
  unavailableCriteria: string[];
  dataNotice?: string;
}

interface ParkingSearchResult {
  option: ParkingOptionSummary;
  address?: SourcedFact<string>;
  location?: SourcedFact<{
    latitude: number;
    longitude: number;
    precision: "exact" | "approximate";
  }>;
  destinationDistance?: SourcedFact<{
    meters: number;
    method: "straight_line" | "walking_route" | "driving_route" | "unknown";
  }>;
  price?: SourcedFact<{
    amountMinor: number;
    currency: string;
    unit: string;
    quoteId?: string;
    simulated: boolean;
  }>;
  openingHours?: SourcedFact<{
    timeZone: string;
    intervals: Array<{ days: number[]; opensAt: string; closesAt: string }>;
  }>;
  availability?: SourcedFact<AvailabilityStatus>;
  features?: SourcedFact<string[]>;
  rating?: SourcedFact<{ average: number | null; count: number }>;
}

interface ResolvedDestination {
  placeId?: string;
  name: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  source: SourcedFact<string>;
}

type SourceOrigin =
  | "host_submission"
  | "operator_confirmation"
  | "openstreetmap"
  | "editorial_catalog"
  | "demo_fixture"
  | "unknown";

type VerificationStatus =
  "confirmed" | "reported" | "mapped_only" | "unverified" | "demo";

interface SourcedFact<T> {
  value: T;
  origin: SourceOrigin;
  verification: VerificationStatus;
  recordedAt?: IsoDateTime;
  checkedAt?: IsoDateTime;
  validUntil?: IsoDateTime;
}
```

Los nombres son una propuesta de diseño; deben convertirse en tipos concretos una vez acordados el almacenamiento y las fuentes. No se deben agregar campos vacíos solo para que el modelo improvise una respuesta.

## 7. Acceso de lectura del Copilot

Producto define que el Copilot pueda consultar libremente los datos de Izipark en modo lectura, no solo mediante un catálogo cerrado de preguntas. Para eso, el backend puede exponer un ejecutor de consultas de lectura que permita al modelo consultar el esquema y generar consultas según la pregunta. El modelo no recibe credenciales ni conecta directamente a la base.

La cuenta de base de datos del ejecutor tendrá permisos de lectura y sin permisos de escritura o cambios de esquema. El backend validará que cada operación sea una consulta de lectura, aplicará límites de tiempo, filas y costo, y registrará auditoría. Las herramientas semánticas siguen siendo útiles para operaciones frecuentes:

| Herramienta | Uso | Límite |
| --- | --- | --- |
| `query_izipark_data` | Consultar datos y esquema para responder preguntas | Solo lectura; sin DML/DDL ni comandos; con límites y auditoría. |
| `search_parking` | Resolver destino y buscar opciones | Devuelve datos disponibles y su procedencia. |
| `get_parking_details` | Consultar una opción encontrada | No completa horarios, servicios o precio ausentes. |
| `compare_parking` | Comparar opciones por criterios solicitados | Compara campos comparables y marca faltantes. |
| `propose_map_selection` | Pedir a la app que centre/seleccione un resultado | La app valida que el ID esté en la respuesta vigente. |

El acceso de lectura no habilita crear reservas, cambiar disponibilidad, cobrar, cancelar pagos ni liquidar a anfitriones. La selección y navegación permanecen visibles y confirmables en la interfaz; la reserva deriva al flujo transaccional determinista.

## 8. Contexto conversacional

El contexto conversacional activo se mantiene hasta que la persona termine la conversación o el Copilot pregunte si necesita algo más y la persona indique que no. Si responde que sí, continúa el mismo contexto. El cambio de destino o el vencimiento de resultados obliga a refrescar los datos afectados, pero no borra por sí solo la conversación guardada.

Dentro de esa conversación activa, el Copilot puede conservar:

- Destino resuelto y zona/barrio que la persona menciona.
- Criterio de preferencia expresado (por ejemplo, menos distancia o menor precio).
- IDs y datos de las opciones que ya mostró.
- Una solicitud de aclaración pendiente.

El contexto no se reutiliza entre cuentas ni conversaciones. Si cambia el destino, se actualiza la búsqueda; nunca se reutiliza disponibilidad vencida como actual.

La persona podrá consultar en **Mi cuenta > Movimientos** un historial ordenado por fecha y hora que incluya conversaciones con el Copilot y garages visitados. Un garage se registra al completarse la estadía y enviarse la calificación. Los registros se conservan un mes y luego se eliminan automáticamente. Antes de producción deben definirse borrado manual/exportación y minimizar o eliminar coordenadas exactas cuando ya no sean necesarias.

## 9. Reglas conversacionales y límites de afirmación

- Si falta el destino, preguntar a dónde quiere ir.
- Si el destino no se resuelve con suficiente precisión, ofrecer coincidencias y pedir elección.
- “Más barato” requiere precios vigentes y comparables para el mismo intervalo y moneda. Si solo algunos tienen precio, decir “entre las opciones con precio informado”.
- “Más cerca” requiere distancia al destino y método conocido; diferenciar distancia en línea recta de ruta.
- “Abierto” requiere un horario vigente en la zona horaria del estacionamiento. No traducir ausencia de horario a abierto.
- “Tiene lugar” requiere disponibilidad autoritativa reciente. Con estado `unverified`, responder que no se pudo confirmar.
- Tránsito y ETA solo se mencionan si una integración de rutas/tráfico los entrega para el recorrido consultado.
- El Copilot debe reutilizar Open-Meteo, que ya alimenta el widget, y mostrar estado (soleado, nublado, lluvia), grados y pronóstico pertinente al usuario. Granizo tiene prioridad y deben mostrarse niveles de alerta amarilla y los demás que proporcione la fuente. La implementación actual consulta condiciones actuales para coordenadas fijas de Rosario, así que falta habilitar consulta por ubicación y pronóstico. Los códigos WMO 96 y 99 describen tormentas con granizo leve/fuerte solo si el modelo seleccionado tiene pronóstico explícito de granizo; no se deben presentar como alertas oficiales sin una fuente de alertas que las emita. Cada dato conserva fuente y hora de consulta. Si no hay datos de riesgo vigentes, la app lo comunica y no afirma que no hay peligro.
- Toda recomendación resume el criterio usado y una limitación relevante, sin repetir una lista larga de datos.
- Si falla una herramienta o su resultado caducó, comunicarlo y no completar los datos con conocimiento del modelo.

## 10. Acciones y confirmación del usuario

El resultado de una llamada del modelo puede proponer una acción, no ejecutarla implícitamente:

```ts
type CopilotActionProposal =
  | { kind: "select_parking"; optionId: string }
  | { kind: "start_navigation"; optionId: string; confirmedByUser: true };
```

- Seleccionar un resultado puede resaltar su tarjeta y marcador dentro de Izipark.
- Iniciar navegación requiere que la persona lo pida de forma inequívoca o confirme una propuesta. La app valida que el estacionamiento exista en la respuesta vigente.
- No hay proveedor de rutas integrado actualmente; hasta elegir uno, no se promete ruta en Izipark ni ETA. Una alternativa futura de abrir una app externa requiere definición de Producto.
- “Reservar”, “pagar” y acciones transaccionales abren el flujo existente; el modelo no confirma esos estados.

## 11. Requisitos no funcionales para el endpoint futuro

La propuesta es agregar el endpoint al servicio Fastify existente y ampliar `@izipark/contracts`; no crear una conexión de OpenAI desde React Native.

- La clave del proveedor se guarda como secreto de backend (por ejemplo, `OPENAI_API_KEY` en el proceso API), nunca bajo `EXPO_PUBLIC_*` ni en el bundle móvil.
- Se autentica al usuario, se limita frecuencia, tamaño de mensajes, longitud de contexto y cantidad de resultados. Las herramientas tienen esquemas estrictos y conjunto permitido.
- El modelo no recibe credenciales. Un componente de backend ejecuta las consultas que el Copilot necesite con una identidad de base de datos de solo lectura, sin permisos de escritura ni cambios de esquema; el acceso amplio incluye los datos de Izipark no sensibles necesarios para responder, con exclusión efectiva de campos sensibles. Deben registrarse consultas de forma auditable sin volcar datos sensibles en logs.
- Las consultas libres requieren límites de tiempo, filas, costo y concurrencia, además de protección contra extracción masiva de datos personales. “Solo lectura” evita modificaciones, pero no evita por sí solo la exposición o extracción de información.
- Cada turno/tool call tiene ID de correlación, timeout y manejo de error. Se priorizan opciones gratuitas y el costo externo previsto es cero. No se activa un proveedor pago ni un costo recurrente sin aprobación explícita; límites de tokens y frecuencia evitan consumos inesperados.
- Las conversaciones se guardan en el historial de Movimientos asociado a la cuenta. Los logs operativos se mantienen separados y no deben duplicar transcripciones ni coordenadas exactas por defecto.
- La API devuelve errores tipados, no texto arbitrario de proveedor. Si el proveedor falla, la búsqueda determinista debe seguir disponible desde la app.
- Las llamadas externas de modelo, clima y rutas tienen presupuesto y proveedores aprobados antes de habilitarse para usuarios.

## 12. Criterios de aceptación del primer slice

1. Una pregunta de búsqueda produce resultados que existen en la respuesta de `search_parking`; el modelo no inventa estacionamientos ni IDs.
2. Cada respuesta que menciona precio, horario, ubicación o disponibilidad puede vincularse a su dato/fuente y estado.
3. En los datos actuales de demo, el copiloto dice explícitamente “demostración”, “aproximado” o “sin verificar” según corresponda.
4. Si no hay disponibilidad verificada, nunca responde “hay lugar”, “está libre” o equivalente.
5. Si falta precio comparable, no declara una opción como la más barata.
6. Sin un proveedor de rutas no presenta ETA ni tráfico.
7. Un seguimiento como “el más barato” se aplica a las opciones de la búsqueda vigente; si vencieron o cambió el destino, vuelve a consultar.
8. Las acciones propuestas solo operan sobre resultados de la respuesta vigente y las acciones externas/transaccionales exigen confirmación.
9. No se filtran datos de perfil ni contexto entre cuentas o conversaciones; el historial de Movimientos solo es accesible para la cuenta propietaria.
10. La indisponibilidad del modelo deja utilizable la búsqueda determinista.
11. Un garage se incorpora a Movimientos como visitado solo al finalizar la estadía y enviar la calificación.

## 13. Trazabilidad con casos de uso

Según el índice de casos CORE compartido por Producto:

- **CU-M08-002 — Buscar manualmente y comparar alternativas:** búsqueda global con Google Places, lugares de estacionamiento cercanos, ranking por tiempo a pie cuando Routes lo mide y etiquetas de origen/limitaciones. Filtros y comparación todavía pueden ampliarse.
- **CU-M08-003 — Definir viaje simple y consultar ruta:** búsqueda del destino y rutas en Google Maps desde la ubicación permitida; sin ubicación o ruta, se comunica la limitación y no se inventa ETA.
- **CU-M08-005 — Pedir ayuda o preparar extensión con copiloto:** contexto y conversación; la preparación de extensión no confirma una operación.
- **CU-M08-007 — Usar clima y tránsito en recomendaciones:** Open-Meteo aporta pronóstico y Google Routes compara duración con tráfico frente al tiempo estático; el aviso es orientativo y no informa disponibilidad de estacionamiento.
- **CU-M08-008 — Navegar al spot y continuar a pie:** mapa dibuja ruta de manejo al lugar enfocado y tramo peatonal al destino si Google devuelve ambos; no equivale a navegación giro a giro.
- **CU-M08-001 — Confirmar una reserva desde búsqueda asistida:** etapa posterior; el Copilot entrega al flujo de reserva determinista, no crea una reserva directamente.

## 14. Pendientes de producto y validación

1. ¿Qué política de vigencia aplica a ubicación, precio, horario, disponibilidad y pronóstico?
2. Revisar qué registros anteriores del catálogo son referencias OSM, cuáles conviene conservar como informativos y cuáles requieren una ubicación verificada.
3. Google Maps / Places / Routes ya está integrado. Falta continuar el control de cuotas/costos y comprobar cobertura real de estacionamientos por ciudad antes de ampliar el uso.
4. ¿Qué precisión se necesita para búsqueda y para representar un lugar visitado en Movimientos?
5. Validar técnicamente la cobertura geográfica del feed oficial del SMN en Rosario, actualización, vencimiento, atribución y respuesta ante indisponibilidad.
6. ¿Qué controles de borrado y exportación tendrá la persona para conversaciones y lugares conservados durante un mes?
8. ¿Qué latencia objetivo y política de fallback tendrá el proveedor gratuito? Si no existe una opción gratuita sostenible, ¿se mantiene el modo demo hasta aprobar gasto?
9. ¿Qué campos del garage revisa manualmente una persona, qué evidencia necesita y cómo se registra esa aprobación?
10. Mantener el Copilot limitado al catálogo público aprobado y excluir datos sensibles. Revisar cada nueva herramienta antes de agregarla. La revisión de publicaciones y la administración interna aún no tienen un flujo operativo completo en la app.

La prueba de aceptación del Copilot debe cubrir consultas escritas y habladas, destinos con y sin ubicación del dispositivo, cero resultados, ruta peatonal no disponible y demoras de Google. Las fichas deben conservar fuente, hora de reporte y estado de disponibilidad; el modelo no sustituye esa evidencia.




## 2.3 Decisiones confirmadas para búsqueda y navegación (2026-11-13)

- **Mapa:** reemplazar el renderer MapLibre/OpenStreetMap por Google Maps para búsqueda, marcadores y visualización de resultados. Los datos de Places/Routes se mostrarán exclusivamente sobre el mapa de Google. En la app móvil, `react-native-maps` es el candidato inicial compatible con Expo; requiere configurar una API key por plataforma, restringirla a los SDK/API necesarios y volver a generar/recompilar el cliente nativo.
- **Cobertura de búsqueda:** Rosario como primer ámbito. Al buscar un destino, mostrar estacionamientos y referencias a una distancia peatonal de hasta 10 minutos cuando el proveedor devuelva rutas/distancias peatonales. No presentar distancia en línea recta como tiempo a pie.
- **Navegación:** el flujo debe cubrir el viaje completo: ruta en auto desde la ubicación actual al estacionamiento elegido y, cuando el destino final sea distinto, tramo a pie desde el estacionamiento al destino. La geometría y las métricas deben venir de un proveedor de rutas. Si no hay ubicación, ruta o respuesta del proveedor, mostrar el estado de limitación y no inventar ETA. Las rutas peatonales de Google pueden omitir veredas y pasos peatonales; incluir la advertencia correspondiente.
- **Disponibilidad real:** Producto confirmó que todavía no existe acceso a disponibilidad actualizada de cocheras ni operadores de Rosario. Por lo tanto, la primera integración no puede prometer espacios libres ni mostrar una probabilidad numérica real. El estado actual debe ser “disponibilidad no verificada”.
- **Significado de probabilidad:** ocupación y probabilidad de encontrar lugar no son equivalentes sin datos de capacidad, disponibilidad a la hora de llegada, frecuencia de actualización y resultados observados. Un 50% de ocupación puede presentarse como dato de ocupación solo si una fuente lo entrega; no se debe convertir automáticamente en “50% de probabilidad”. La métrica futura debe estimar la chance de encontrar al menos una plaza entre opciones dentro del radio/tiempo elegido y validar sus predicciones contra resultados reales. Hasta conseguir una fuente y calibración, dejar el porcentaje desactivado.
- **Dependencia económica:** la app de Maps, Places y Routes requiere proyecto de Google Cloud, APIs habilitadas, clave restringida y facturación vinculada. Antes de activarla para usuarios, fijar cuotas y alertas presupuestarias por API; cualquier consumo queda sujeto al precio vigente de cada SKU y no se trata como gratuito por defecto.

### Estado de implementación

Estas decisiones son requisitos acordados; su implementación es parcial. Las pantallas de mapa del cliente y del anfitrión ya usan `react-native-maps`, y la API de Izipark incorpora un endpoint de Routes en servidor para geometría de manejo y caminata. La app móvil consulta ese endpoint sin recibir la clave de servidor. Para ver el mapa nativo de Google hace falta configurar una clave restringida del Maps SDK en `apps/mobile/.env` y crear un nuevo build nativo; el endpoint de Routes requiere otra clave restringida en `apps/api/.env`, habilitar Routes API y configurar facturación/cuotas. Este cambio no creó claves ni habilitó facturación.

La integración de Places quedó preparada en la API: autocompletado sesgado a Rosario, resolución de la dirección elegida y consulta cercana de estacionamientos. La consulta filtra candidatos con Routes Matrix a un máximo de 10 minutos a pie. El inventario de estacionamientos en vivo de operadores y una probabilidad de estacionar calibrada no están disponibles; Google Places solo confirma que existe una ficha del lugar, no que admita público ni que tenga cupo. Hasta contar con una fuente de inventario, toda disponibilidad se presenta como no verificada. Sin claves o si falla el proveedor, el buscador conserva las referencias demo existentes para destinos conocidos y muestra una limitación para direcciones generales; no dibuja una línea recta como ruta vial ni promete un ETA.

