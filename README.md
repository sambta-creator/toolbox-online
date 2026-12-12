# Toolbox Online

Portal público de herramientas web gratuitas. Esta primera versión incluye generador QR para impresión 3D, generador de códigos de barras y convertidor/compresor de imágenes.

## Publicación con GitHub Pages

1. Abre **Settings → Pages** en el repositorio.
2. En **Build and deployment**, selecciona **GitHub Actions** como fuente.
3. El workflow `.github/workflows/pages.yml` publica el contenido de la raíz del repositorio al actualizar la rama `main`.
4. URL prevista: https://sambta-creator.github.io/toolbox-online/

## Herramientas disponibles

- **QR para impresión 3D:** genera QR en el navegador, permite ajustar tamaño de módulo, base, relieve y borde, y descarga PNG, SVG y STL.
- **Códigos de barras:** genera Code 128, EAN-13, UPC-A, Code 39 e ITF-14; descarga SVG o PNG.
- **Imágenes:** convierte imágenes entre WEBP, JPG y PNG y permite ajustar calidad.

Las herramientas en desarrollo se muestran como tales y no se presentan como funcionalidades terminadas.

## Privacidad y publicidad

La publicidad está desactivada y no se carga Google AdSense. Los datos introducidos en las herramientas activas se procesan localmente en el navegador. Algunas bibliotecas y tipografías se cargan desde proveedores externos; consulta `privacy.html`.

Antes de activar publicidad, analítica o nuevas integraciones, actualizaremos la política de privacidad y comprobaremos las condiciones del alojamiento y de los proveedores correspondientes.

## Desarrollo

La web es estática y no requiere backend. Las dependencias de QR y códigos de barras se cargan desde CDN. Para que esas funciones estén disponibles, el navegador necesita conexión a Internet.

## Compatibilidad

Diseño adaptable a escritorio, tabletas y móviles. Pensado para navegadores modernos como Chrome, Brave, Edge, Firefox y Safari.
