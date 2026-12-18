# Desarrollo móvil y API — Izipark

Esta guía describe el estado del checkout actual: Expo/React Native, Fastify, Supabase y Google Maps. Las funciones de reserva, saldo y pagos siguen siendo de demostración salvo que una pantalla o contrato indique explícitamente lo contrario.

## Requisitos

- Node.js 22 y npm 10.
- Dependencias instaladas en la raíz con `npm install` (o `npm ci` en un checkout limpio).
- Para Android: Android Studio, JDK 17 o posterior, Android SDK y un emulador/dispositivo iniciado.
- Docker Desktop solo es necesario para levantar Supabase local.

## Variables de entorno

Copiá los ejemplos y completá las claves correspondientes:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/mobile/.env.example apps/mobile/.env
```

`apps/api/.env` contiene la URL y clave publicable de Supabase local, la clave de Gemini y claves de servidor de Google Places y Routes. Las claves de servidor no deben copiarse a la app móvil.

`apps/mobile/.env` contiene la URL de Supabase accesible desde el dispositivo, la clave publicable y la URL de Izipark API. Para Android Emulator, la máquina anfitriona se alcanza como `10.0.2.2`; por eso los ejemplos usan `http://10.0.2.2:54321` para Supabase y `http://10.0.2.2:3000` para la API. El SDK nativo de Google Maps recibe una clave restringida por plataforma y aplicación mediante `GOOGLE_MAPS_ANDROID_API_KEY` (y, si corresponde, `GOOGLE_MAPS_IOS_API_KEY`).

En la API, `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` son opcionales al desarrollar en una sola instancia. Configurá ambos en el entorno de despliegue antes de ejecutar varias instancias para compartir los límites de Maps y Copilot. Los eventos estructurados de uso y errores se imprimen en stdout; se pueden desactivar con `API_TELEMETRY_ENABLED=false`. No contienen búsquedas, direcciones, coordenadas, IP ni datos de cuenta. Miden llamadas y tiempos, no cargos monetarios exactos.

No pegues secretos en el código ni en el chat. Los archivos `.env` están ignorados por Git.

## Levantar los servicios

### 1. Supabase local (opcional)

Iniciá Docker Desktop y, desde la raíz:

```powershell
npm run supabase:start
npm run supabase:status
```

Aplicá las migraciones locales pendientes con:

```powershell
npx supabase migration up --local
```

Para aplicar una migración aditiva al proyecto alojado, revisá primero el archivo nuevo y el proyecto enlazado, y luego usá `npx supabase db push --linked` desde la raíz. La migración de reporte de disponibilidad debe aplicarse antes de usar esa acción desde la app.

No uses `db reset` si querés conservar los datos locales. Para detener Supabase: `npm run supabase:stop`.

### 2. API

En una terminal, desde la raíz del proyecto:

```powershell
npm run build --workspace @izipark/api
npm run start --workspace @izipark/api
```

La API escucha por defecto en el puerto `3000`. Si ves `EADDRINUSE`, ya hay un proceso escuchando ahí: identificá ese proceso antes de detenerlo; no inicies múltiples copias de la API.

### 3. App Android

Para compilar e instalar el development client en un emulador conectado:

```powershell
npm run android --workspace @izipark/mobile
```

Para cambios JavaScript/TypeScript posteriores, iniciá Metro desde la raíz:

```powershell
npm exec --workspace @izipark/mobile -- expo start --clear --dev-client --port 8082
```

Abrí Izipark en el emulador y conectalo al servidor de desarrollo. Si el puerto `8082` ya está ocupado, cerrá la sesión de Metro anterior o elegí otro puerto y mantené el mismo puerto en el cliente. Cambios en claves nativas de Google Maps o dependencias nativas requieren recompilar e instalar Android; reiniciar Metro no los incorpora al APK ya instalado.

Si Android no aparece en `adb devices`, iniciá un emulador desde Android Studio o conectá el teléfono con depuración USB. Para un teléfono físico por USB, puede hacer falta `adb reverse tcp:8082 tcp:8082` (y el puerto configurado de la API/Supabase según el entorno).

## Integraciones y límites de datos

- El mapa Android usa `react-native-maps` con proveedor Google.
- Places resuelve destinos y busca referencias identificadas como estacionamientos; Routes calcula rutas y caminatas cuando hay cobertura.
- Un lugar listado por Google no confirma que esté operativo, acepte público, tenga precio vigente ni tenga plazas libres.
- Las fichas aprobadas de anfitriones pueden incluir tarifa declarada y reporte manual de disponibilidad. Los reportes vencen a los 10 minutos; vencido el plazo, la interfaz no debe presentar la cantidad como actual.
- El aviso de tránsito de Google es una señal contextual, no una predicción calibrada de disponibilidad.
- Cotizaciones, holds, reservas, saldo, movimientos financieros y pagos que estén marcados como demo no representan dinero ni una reserva operativa.
- El Copilot puede usar herramientas de búsqueda/clima, pero no es fuente de verdad para precios, cupos, reservas, saldo ni pagos.
- Los reportes de anfitrión se consideran frescos por hasta 10 minutos mediante una regla compartida entre API y app. Un reporte vencido mantiene la hora como antecedente, no la cantidad como disponibilidad actual.
- El seguimiento GPS continuo solo permanece activo mientras Mapa o Copilot están enfocados y la app está en primer plano; al cambiar de pantalla o ir a segundo plano se detiene. Las solicitudes puntuales de ubicación no habilitan seguimiento continuo.
- Los eventos de uso por proveedor ayudan a comparar volumen por flujo, pero para conocer gasto real se usan las páginas de uso/facturación de Google Cloud y Gemini y sus cuotas/alertas monetarias.

## Verificación antes de entregar cambios

Desde la raíz:

```powershell
npm run typecheck
npm run lint
```

El recorrido visual/funcional requiere abrir la app en Android. Verificá como mínimo mapa, permiso de ubicación, búsqueda escrita, selección de un lugar, ruta, estados sin resultados y errores de API. Un `typecheck` correcto no demuestra que el emulador pueda cargar las claves o dibujar el mapa.

No ejecutes `npm test` o builds nativos largos como parte de una verificación casual; corrélos cuando el cambio lo requiera y registrá qué parte validó cada comando.

## Problemas habituales

- **Puerto ocupado:** consultá el PID que escucha en `3000` (API) o el puerto de Metro antes de detener procesos.
- **Pantalla en blanco / bundle no disponible:** confirmá que Metro esté corriendo, que el emulador use el mismo puerto y que abriste el development client de Izipark.
- **Google Maps sin mapa:** confirmá la clave nativa, sus restricciones de Android (SDK, nombre de paquete y certificado) y recompilá/reinstalá la app.
- **Búsqueda sin respuesta:** revisá que la API esté activa, que `EXPO_PUBLIC_IZIPARK_API_URL` apunte al anfitrión correcto y que las claves Places/Routes del servidor estén configuradas.
- **`EADDRINUSE` en la API:** no arranques otra instancia; identificá el proceso en el puerto y reutilizalo o cerralo de manera explícita.
- **Fallos de Gradle:** verificá JDK 17+, `ANDROID_HOME`/`ANDROID_SDK_ROOT`, SDK y NDK requeridos por el proyecto. Si CMake falla por rutas largas en Windows, mantené `GRADLE_USER_HOME` corto y fuera de carpetas profundamente anidadas.
