# QR Creator

Generador de códigos QR publicado con GitHub Pages.

## Acceso

https://sambta-creator.github.io/toolbox-online/

Página del generador:
https://sambta-creator.github.io/toolbox-online/herramientas/qr-3d.html

## Funciones

QR Creator genera 12 tipos de contenido:
- URL: cualquier enlace público, incluidas páginas web, landing pages, documentos PDF y enlaces de redirección de servicios externos.
- Texto y vCard.
- Correo electrónico, WhatsApp, Wi-Fi, teléfono y SMS.
- Calendario y geolocalización.
- Direcciones de criptomonedas.
- Perfiles de redes sociales.

El generador crea el código QR a partir del contenido indicado. No crea ni aloja páginas web, documentos, cuentas de redirección ni servicios externos.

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
