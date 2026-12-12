# Toolbox Online

Portal de herramientas online gratuitas, publicado con GitHub Pages.

## Estructura multipágina

La portada funciona como catálogo. Cada herramienta tiene su propio archivo HTML y su propia dirección; esto permite abrirla, compartirla y mantenerla de forma independiente.

| Herramienta | Página |
|---|---|
| QR para impresión 3D | `/herramientas/qr-3d.html` |
| Códigos de barras | `/herramientas/codigos-barras.html` |
| Convertidor de imágenes | `/herramientas/imagenes.html` |
| Herramientas PDF | `/herramientas/pdf.html` |
| Audio | `/herramientas/audio.html` |
| Vídeo | `/herramientas/video.html` |
| Diseñador de llaveros QR | `/herramientas/llaveros-qr.html` |

## Organización

- `index.html`: portada y catálogo.
- `herramientas/`: una página independiente por herramienta.
- `assets/css/styles.css`: estilos compartidos.
- `assets/js/`: lógica independiente para cada herramienta funcional y `utils.js` con utilidades compartidas.
- `privacy.html`: política de privacidad.
- `.github/workflows/pages.yml`: despliegue automático en GitHub Pages.

## Publicación

El sitio se publica automáticamente en GitHub Pages al actualizar la rama `main`.

URL: https://sambta-creator.github.io/toolbox-online/


## Creador QR: tres modalidades

La página `herramientas/qr-3d.html` ofrece tres modalidades:
- **Medios digitales:** genera QR para páginas web, redes sociales y contenido digital; descarga PNG o SVG.
- **Productos físicos:** prepara QR para etiquetas, empaques y material impreso; permite configurar el ancho físico y exportar un SVG con medida en milímetros.
- **Impresión 3D:** genera el mismo QR como relieve, permite ajustar módulo, base, altura y borde, ver el modelo flotante y girarlo en 360° con mouse o pantalla táctil. Incluye exportación STL.

Las tres modalidades codifican la URL introducida. En productos físicos y piezas 3D, esa URL debe apuntar a una ficha o página pública que ya exista.
