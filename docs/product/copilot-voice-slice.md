# Izipark Copilot — conversación por voz por turnos

**CU:** CU-M08-006  
**Estado:** módulos de voz instalados y flujo manos libres en primer plano implementado. Falta validar estos últimos cambios de interacción en el emulador.

## Flujo

1. La persona toca **Hablar con Copilot** para activar la conversación por voz.
2. En el primer uso, Izipark solicita los permisos de micrófono y reconocimiento del sistema operativo. No escucha al abrir la app ni con Copilot en segundo plano.
3. Mientras esta pantalla permanece abierta, Izipark escucha una intervención. Se puede iniciar con la palabra **Copilot**; esa palabra se elimina antes de procesar la consulta.
4. Al recibir una transcripción final, Copilot la procesa y muestra el texto como mensaje del usuario. La persona no necesita pulsar **Enviar** en este modo.
5. Copilot muestra su respuesta, la lee en voz alta mediante el sintetizador del dispositivo y reanuda la escucha por turnos. Un borde verde animado indica que el modo sigue activo.
6. La persona toca **Finalizar modo de voz** o sale de la pantalla para apagar el micrófono. El texto de la conversación se guarda en Movimientos según las reglas actuales; no se guarda audio.

## Privacidad y controles

- El modo de voz requiere acción explícita y solo escucha en primer plano mientras la pantalla Copilot está activa. No implementa una palabra de activación con la app cerrada o en segundo plano.
- El reconocimiento nativo usa el servicio configurado en el dispositivo (por ejemplo, Google o Siri); la ruta de procesamiento puede depender del sistema. Izipark no conserva el audio.
- Se envía al backend únicamente el texto reconocido y procesado, sujeto a autenticación, filtros existentes y retención de un mes.
- Si el reconocimiento no está disponible o se niega el permiso, el chat escrito sigue funcionando. No se vuelve a pedir el permiso automáticamente si fue denegado.
- Las respuestas habladas se generan en el dispositivo mediante TTS; no requieren proveedor de voz externo.

## Tecnología prevista para Expo SDK 57

- `expo-speech-recognition@^57.0.0` para Android/iOS; incluye config plugin y necesita reconstruir el development client.
- `expo-speech@~57.0.3` para lectura local de respuestas.
- Idioma inicial: `es-AR`; reconocimiento de una sola intervención (no escucha continua).

La pantalla ofrece un modo de conversación por voz activado por la persona, escucha por turnos, envío automático de transcripciones finales, lectura de respuestas y salida explícita. La captura se configura sin persistir audio. La disponibilidad y el tratamiento de voz dependen del servicio configurado en el dispositivo.

## Criterios de aceptación

- Al activar el modo de voz, se solicita el permiso y el borde verde indica que la conversación está activa.
- Una transcripción final produce como máximo un mensaje; los resultados parciales no se envían.
- Una consulta que empieza con “Copilot” se procesa sin incluir la palabra de activación en el contenido de la consulta.
- La respuesta escrita permanece visible, se reproduce por voz y luego el reconocimiento vuelve a escuchar.
- El micrófono no se activa antes de tocar **Hablar con Copilot** y se apaga al finalizar el modo o salir de la pantalla.
- Permiso denegado, servicio ausente, silencio, error nativo o TTS no disponible dejan accesible el modo escrito y muestran un mensaje claro.
- No se guarda ni sube archivo de audio.
