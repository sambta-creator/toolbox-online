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


## Creador QR: link virtual y producto físico

La página `herramientas/qr-3d.html` ofrece dos modalidades:
- **Link virtual:** genera el QR y permite descargarlo en PNG o SVG.
- **Producto físico:** utiliza el mismo enlace de destino, muestra los datos de identificación del artículo y permite exportar un STL para impresión 3D.

El QR del objeto físico no contiene los datos escritos en el formulario: contiene la URL pública de la ficha digital indicada por el usuario. Por eso la ficha debe existir y ser accesible antes de fabricar el artículo.
