# QR Creator

Generador de códigos QR publicado con GitHub Pages.

## Acceso

La portada del proyecto abre directamente el generador:

https://sambta-creator.github.io/toolbox-online/

Página del generador:

https://sambta-creator.github.io/toolbox-online/herramientas/qr-3d.html

## Funciones

QR Creator codifica 15 tipos de contenido:
- URL, URL dinámica externa y páginas de destino.
- Texto, vCard y correo electrónico.
- WhatsApp, Wi-Fi, teléfono y SMS.
- Calendario y geolocalización.
- Direcciones de criptomonedas.
- Enlaces a documentos PDF.
- Perfiles de redes sociales.

## Formatos de salida

- PNG y SVG para uso digital.
- Etiquetas para productos físicos con ancho configurado en milímetros.
- Vista 3D giratoria y exportación STL binaria para impresión 3D.

La exportación STL admite matrices QR de hasta 69 módulos por lado para mantener el rendimiento. Si el código supera ese límite, PNG y SVG siguen disponibles.

## Estructura

- `index.html`: redirige al generador QR.
- `herramientas/qr-3d.html`: interfaz principal.
- `assets/js/qr.js`: validación, codificación, exportaciones y geometría 3D.
- `assets/js/qrcode-generator-1.4.4.js` y `qrcode-generator-utf8-1.4.4.js`: biblioteca local de generación QR.
- `assets/css/qr-creator.css`: estilos del generador.
- `assets/images/qr-dinamico.png`: logotipo.
- `privacy.html`: política de privacidad.
- `.github/workflows/pages.yml`: despliegue automático.

## Publicación

Cada actualización de la rama `main` activa el despliegue automático en GitHub Pages.
