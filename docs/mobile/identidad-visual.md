# Identidad visual inicial de Izipark

## Idea

Izipark presenta una forma clara y confiable de encontrar estacionamiento urbano, con una voz cercana y práctica. El verde identifica la acción principal y la marca; el ámbar ayuda a ubicar destinos y puntos de atención. El azul se reserva para datos de OpenStreetMap. Los colores comunican categorías, pero nunca confirman disponibilidad ni veracidad operativa.

El símbolo combina una **P** de parking con un punto ámbar que evoca un marcador de ubicación. El nombre se escribe `IZIPARK` en mayúsculas y con espacio entre letras.

## Paleta

| Uso                          | Token                       | Color                 |
| ---------------------------- | --------------------------- | --------------------- |
| Marca y acciones principales | `primary`                   | `#146C43`             |
| Fondo de la marca            | `primaryMuted`              | `#DCEDE4`             |
| Acento de Izipark y destinos | `accent` / `accentStrong`   | `#8A4B00` / `#D97706` |
| Fondo del acento             | `accentMuted`               | `#FDE7C7`             |
| Referencias de OpenStreetMap | `mapDestination`            | `#145DA0`             |
| Fondos informativos azules   | `infoMuted` / `infoSurface` | `#E5EFF8` / `#F1F6FA` |
| Texto                        | `text` / `textMuted`        | `#17211B` / `#526159` |

## Tipografía y componentes

- Se usa la tipografía sans serif del sistema para evitar dependencias y mantener una lectura nativa.
- En Android, títulos y encabezados usan `sans-serif-rounded` para dar una voz más amable; el cuerpo conserva la fuente de sistema para priorizar la lectura.
- `display` identifica el mensaje principal; `title` organiza secciones; `body` explica; `label` nombra controles; `caption` acompaña metadatos.
- Verde para acciones principales, selección y elementos de marca.
- Ámbar para destinos y acentos de navegación. No se usa como indicador de disponibilidad.
- Azul para procedencia OSM y notas asociadas.
- Las superficies usan fondo blanco, bordes suaves y radios amplios; los controles mantienen un área táctil mínima de 44 px.
- Los estados importantes siempre llevan texto además del color, para que el significado no dependa solo de la percepción cromática.
- Los botones tienen esquinas amplias, una altura mínima de 52 px y una respuesta de escala breve al presionarlos. La acción principal puede incluir un icono dibujado con vistas nativas.
- Las sugerencias y tarjetas entran con un desplazamiento vertical corto y una aparición de 180 ms, en secuencia.

## Aplicación actual

Los tokens viven en `apps/mobile/src/theme/tokens.ts`. El símbolo reusable está en `apps/mobile/src/components/BrandMark.tsx` y la animación de entrada en `apps/mobile/src/components/Entrance.tsx`. La pantalla principal usa un encabezado verde oscuro con un trazo de ruta, un bloque de búsqueda prioritario y sugerencias de Rosario. La marca y las sugerencias usan el acento ámbar; las tarjetas y el detalle reutilizan colores semánticos para distinguir datos OSM y de demostración. Se conserva la paleta específica actual del mapa.
