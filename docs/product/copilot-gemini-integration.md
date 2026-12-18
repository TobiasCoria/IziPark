# Integración inicial de Gemini en Copilot

**Estado:** implementación local opcional; requiere configurar una clave de Gemini en el backend para habilitar respuestas abiertas.

## Alcance

- `POST /v1/copilot/answer` procesa consultas abiertas con Gemini desde la API Node. La clave nunca se incluye en React Native.
- Se usa `gemini-3.6-flash` por defecto; `GEMINI_MODEL` permite cambiarlo en el servidor.
- El contexto de estacionamientos se consulta en modo lectura desde `copilot_parking_catalog`, una vista de publicaciones aprobadas. No se aceptan SQL, herramientas de escritura ni instrucciones generadas por el modelo.
- La app conserva handlers locales para saldo, estadía, extensión, clima, reservas y navegación. Gemini no ejecuta acciones ni confirma datos transaccionales.
- La API limita el historial enviado a ocho mensajes, limita la respuesta a 600 tokens y aplica un máximo local de 15 solicitudes por minuto por identidad o IP.
- Se filtran de los mensajes enviados DNI, tarjetas, CVU/CBU, patentes, teléfonos, emails, fechas personales, coordenadas y consultas de saldo o ubicación guardada. El saldo y otros datos de cuenta siguen resolviéndose localmente.
- Si el proveedor no está configurado o falla, Copilot explica que no pudo responder y conserva las consultas guiadas existentes.

## Activación en desarrollo

1. Crear una clave en [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Guardar `GEMINI_API_KEY=...` en `apps/api/.env`. Ese archivo está ignorado por Git; no copiar la clave a `apps/mobile/.env`, Expo ni código fuente.
3. Mantener el proyecto en el nivel gratuito y no habilitar facturación para que superar una cuota cause un error en lugar de un cargo. Revisar el uso en Google AI Studio.
4. Compilar y reiniciar la API:

   ```powershell
   npm run build --workspace @izipark/api
   npm run start --workspace @izipark/api
   ```

5. Reiniciar la app o recargar Metro. Las respuestas abiertas requieren conectividad a Internet.

## Privacidad y límites

En el nivel gratuito, Google indica que puede usar el contenido enviado para mejorar sus productos. No enviar datos personales o financieros al chat. La app muestra un aviso, minimiza el historial y filtra campos conocidos, pero ese filtro no puede detectar todos los datos personales escritos en lenguaje natural. Para información sensible o uso productivo se debe reevaluar el nivel de servicio y sus condiciones de privacidad.

Las respuestas se basan en el catálogo aprobado accesible y en el contexto funcional de la app. Catálogo vacío, datos obsoletos o falta de acceso deben terminar en una respuesta de desconocimiento, no en una suposición. El proveedor de lenguaje puede equivocarse; todas las acciones operativas siguen bajo los flujos y validaciones existentes.
