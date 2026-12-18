# Izipark Copilot — clima contextual inicial

**Estado:** implementación parcial de CU-M08-007. Consulta pronóstico por destino; alertas oficiales solo se enlazan al SAT del SMN y no se interpretan dentro de Izipark.

## Comportamiento disponible

- En una conversación con un destino conocido, preguntas sobre clima, lluvia o granizo consultan el pronóstico horario de Open-Meteo para las coordenadas de ese destino.
- La respuesta informa temperatura actual, condición, máxima probabilidad de lluvia de la ventana consultada y si el pronóstico contiene un código explícito de granizo.
- La respuesta se identifica como pronóstico de Open-Meteo y enlaza la página oficial de alertas del SMN.
- Si la consulta falla, Copilot lo dice y no afirma que el tiempo esté despejado o libre de riesgo.

## Límites

- Esto no es interpretación conversacional con IA: el reconocimiento de preguntas meteorológicas usa reglas deterministas.
- Los códigos WMO 96/99 solo deben describirse como granizo explícito cuando el API los devuelve. No son una alerta oficial del SMN ni prueba de ausencia de granizo si no aparecen.
- Izipark no descarga ni procesa todavía el RSS/CAP del SMN, sus polígonos, niveles, vigencias o fenómenos. El enlace permite consultar el SAT oficial.
- No se consulta clima histórico, tránsito, condiciones de ruta ni exposición de un auto estacionado.
- La búsqueda inicial cubre los tres destinos estáticos de Rosario; no hay geocodificación libre.

## Licencia y operación

Open-Meteo indica que su API gratuita no comercial está limitada por llamadas, requiere atribución CC BY 4.0 y no puede usarse en productos comerciales. Por ello la conexión directa actual es apta para prototipado/evaluación no comercial; antes de una beta comercial se debe elegir un plan con licencia comercial o una fuente alternativa compatible. La app no debe escalar llamadas desde cada dispositivo sin caché ni control de uso.

Referencias consultadas el 2026-11-05:

- [Documentación de Forecast API y códigos WMO](https://open-meteo.com/en/docs)
- [Términos de uso de Open-Meteo](https://open-meteo.com/en/terms)
- [Precios y licencia comercial](https://open-meteo.com/en/pricing)
- [Sistema de Alertas Tempranas del SMN](https://ws2.smn.gob.ar/alertas)
- [RSS/CAP del SMN](https://ssl.smn.gob.ar/CAP/AR.php)
