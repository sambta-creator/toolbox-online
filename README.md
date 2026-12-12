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


## Creador QR: tres modalidades y adaptación 3D opcional

La página `herramientas/qr-3d.html` ofrece tres usos principales:
- **Medios digitales:** QR para páginas web, redes sociales y contenido digital.
- **Productos físicos:** QR para etiquetas, empaques y material impreso, con configuración del ancho físico.
- **Impresión 3D:** crea directamente un modelo STL con relieve y vista giratoria en 360°.

Además, los dos primeros usos tienen la opción **También necesito una versión para impresión 3D**. Al activarla, el mismo QR, con el mismo enlace de destino, adquiere una vista 3D, medidas configurables y descarga STL. No hay que volver a introducir el enlace ni generar un QR distinto.
