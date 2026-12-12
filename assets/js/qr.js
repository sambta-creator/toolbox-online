const $ = (id) => document.getElementById(id);
const urlInput = $("qrUrl");
const modeButtons = [...document.querySelectorAll("[data-mode]")];

let currentMatrix = [];
let currentMode = "digital";
let currentUrl = "";
let meshCache = null;
let yaw = -0.62;
let pitch = 0.62;
let autoRotateEnabled = true;
let dragging = false;
let dragPointerId = null;
let previousPointer = { x: 0, y: 0 };
let animationFrame = 0;
let lastFrameTime = 0;

function normalizeUrl(value) {
  let raw = String(value ?? "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!raw) return null;

  // Permite pegar dominios con o sin protocolo (por ejemplo, www.ejemplo.com).
  // Solo se aceptan direcciones web HTTP/HTTPS, que son las que puede abrir un QR.
  const scheme = raw.match(/^([a-z][a-z0-9+.-]*):/i);
  if (scheme) {
    if (!["http", "https"].includes(scheme[1].toLowerCase())) return null;
  } else {
    raw = raw.startsWith("//") ? "https:" + raw : "https://" + raw;
  }

  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return null;
    if (/\s/.test(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function setStatus(message, isError = false) {
  const status = $("qrStatus");
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function has3DOutput() {
  return currentMode === "3d" || $("enable3D").checked;
}

function setMode(mode) {
  if (!["digital", "product", "3d"].includes(mode)) return;
  currentMode = mode;

  // Elegir impresión 3D como uso principal la activa automáticamente.
  if (mode === "3d") $("enable3D").checked = true;

  const isProduct = mode === "product";
  const is3dMode = mode === "3d";
  const wants3D = has3DOutput();
  const isPhysical = isProduct || is3dMode;

  modeButtons.forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  $("productOptions").classList.toggle("hidden", !isPhysical);
  $("printOptions").classList.toggle("hidden", !isProduct);
  $("threeDRequest").classList.toggle("hidden", is3dMode);
  $("threeDOptions").classList.toggle("hidden", !wants3D);
  $("downloadStl").classList.toggle("hidden", !wants3D);

  $("destinationTitle").textContent = is3dMode
    ? "Enlace que abrirá el QR de la pieza"
    : isProduct
      ? "Enlace que abrirá el QR del producto"
      : "Enlace que abrirá el código";
  $("urlHelp").textContent = is3dMode
    ? "Pega la dirección pública que deseas abrir al escanear el QR fabricado en 3D."
    : isProduct
      ? "Pega la dirección pública de la ficha, catálogo o información del producto."
      : "Introduce la dirección completa que deseas compartir en medios digitales.";
  $("qrLabel").textContent = isProduct ? "PRODUCTO FÍSICO" : "MEDIOS DIGITALES";
  $("previewTitle").textContent = wants3D ? "Vista tridimensional del QR" : "Tu código QR";
  const baseMode = is3dMode ? "Impresión 3D" : isProduct ? "Productos físicos" : "Medios digitales";
  $("modeSummary").textContent = wants3D && !is3dMode ? `${baseMode} + 3D` : baseMode;

  if (wants3D) {
    $("downloadPng").textContent = "↓ Descargar QR PNG";
    $("downloadSvg").textContent = "↓ Descargar QR SVG";
  } else {
    $("downloadPng").textContent = isProduct ? "↓ Descargar etiqueta PNG" : "↓ Descargar PNG";
    $("downloadSvg").textContent = isProduct ? "↓ Descargar etiqueta SVG" : "↓ Descargar SVG";
  }

  updatePreview();
}

modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function getDimensions() {
  return {
    module: clampNumber($("moduleMm").value, .7, 3, 1.2),
    base: clampNumber($("baseMm").value, 1, 6, 2),
    raised: clampNumber($("raisedMm").value, .4, 3, .8),
    quiet: Math.round(clampNumber($("quietZone").value, 4, 8, 4))
  };
}

function getFileStem() {
  const raw = currentMode === "digital"
    ? "qr-digital"
    : ($("productName").value || $("productSku").value || (currentMode === "3d" ? "qr-impresion-3d" : "qr-producto"));
  const safe = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return safe || "codigo-qr";
}

function getQuietZone() {
  return has3DOutput() ? getDimensions().quiet : 4;
}

function buildQrSvg(matrix, quiet = 4, cell = 16, physicalMm = null) {
  const count = matrix.length;
  const size = (count + quiet * 2) * cell;
  let path = "";

  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!matrix[row][col]) continue;
      const x = (col + quiet) * cell;
      const y = (row + quiet) * cell;
      path += `M${x} ${y}h${cell}v${cell}h-${cell}z`;
    }
  }

  const physicalSize = physicalMm ? `width="${physicalMm}mm" height="${physicalMm}mm"` : `width="${size}" height="${size}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ${physicalSize} shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#111"/></svg>`;
}

function updateModeLabels() {
  const isProduct = currentMode === "product";
  const wants3D = has3DOutput();
  const productName = $("productName").value.trim();
  $("qrProductName").textContent = productName;
  $("qrProductName").classList.toggle("hidden", !isProduct || !productName);
  $("qrUrlCaption").textContent = currentUrl.length > 54 ? currentUrl.slice(0, 51) + "…" : currentUrl;

  const baseMode = currentMode === "3d" ? "Impresión 3D" : isProduct ? "Productos físicos" : "Medios digitales";
  $("modeSummary").textContent = wants3D && currentMode !== "3d" ? `${baseMode} + 3D` : baseMode;

  if (wants3D) {
    const d = getDimensions();
    const side = (currentMatrix.length + d.quiet * 2) * d.module;
    $("physicalSummary").textContent = `${side.toFixed(1)} × ${side.toFixed(1)} mm`;
  } else {
    $("physicalSummary").textContent = isProduct
      ? `${clampNumber($("printWidth").value, 10, 500, 35)} mm de ancho`
      : "Digital";
  }
}

function updatePreview() {
  const normalized = normalizeUrl(urlInput.value);
  const hasInput = urlInput.value.trim().length > 0;
  const urlField = $("urlField");
  urlField.classList.toggle("invalid", hasInput && !normalized);
  urlInput.setAttribute("aria-invalid", String(hasInput && !normalized));
  currentUrl = normalized || "";

  if (!normalized) {
    currentMatrix = [];
    meshCache = null;
    stopAnimationLoop();
    $("emptyPreview").classList.remove("hidden");
    $("qrCard").classList.add("hidden");
    $("preview3dPanel").classList.add("hidden");
    $("destinationSummary").textContent = "Sin definir";
    $("qrResolution").textContent = "—";
    $("physicalSummary").textContent = has3DOutput()
      ? "Pendiente 3D"
      : currentMode === "product" ? "Pendiente" : "Digital";
    $("downloadPng").disabled = true;
    $("downloadSvg").disabled = true;
    $("downloadStl").disabled = true;
    $("copyUrl").disabled = true;

    if (hasInput) setStatus("La dirección no parece una URL web válida. Escribe un dominio como ejemplo.com o una dirección https://.", true);
    else setStatus("Esperando una dirección web.");
    return;
  }

  if (typeof qrcode !== "function") {
    setStatus("No se cargó la librería QR. Comprueba tu conexión e inténtalo de nuevo.", true);
    return;
  }

  try {
    const qr = qrcode(0, "M");
    qr.addData(normalized);
    qr.make();
    const count = qr.getModuleCount();
    currentMatrix = Array.from({ length: count }, (_, row) =>
      Array.from({ length: count }, (_, col) => qr.isDark(row, col))
    );

    // La URL quedó validada y el QR se generó: limpiar cualquier aviso rojo anterior.
    $("urlField").classList.remove("invalid");
    urlInput.setAttribute("aria-invalid", "false");
    $("emptyPreview").classList.add("hidden");
    $("destinationSummary").textContent = new URL(normalized).hostname;
    $("qrResolution").textContent = `${count} × ${count}`;
    $("downloadPng").disabled = false;
    $("downloadSvg").disabled = false;
    $("copyUrl").disabled = false;

    const wants3D = has3DOutput();
    $("qrCard").classList.toggle("hidden", wants3D);
    $("preview3dPanel").classList.toggle("hidden", !wants3D);

    if (wants3D) {
      meshCache = buildSolidTriangles();
      $("downloadStl").disabled = false;
      updateModeLabels();
      render3D();
      startAnimationLoop();
      setStatus(currentMode === "3d"
        ? "Modelo 3D listo. Arrástralo para girarlo o pausa el giro automático."
        : "Versión 3D preparada además de tu QR original. El enlace se mantiene igual en ambos formatos.");
    } else {
      meshCache = null;
      stopAnimationLoop();
      $("qrPreview").innerHTML = buildQrSvg(currentMatrix, getQuietZone(), 12);
      updateModeLabels();
      $("downloadStl").disabled = true;
      setStatus(currentMode === "product"
        ? "QR listo para etiqueta, empaque o material impreso. El SVG conserva el tamaño físico elegido."
        : "QR listo para compartir en medios digitales.");
    }
  } catch (error) {
    currentMatrix = [];
    meshCache = null;
    $("emptyPreview").classList.remove("hidden");
    $("qrCard").classList.add("hidden");
    $("preview3dPanel").classList.add("hidden");
    $("downloadPng").disabled = true;
    $("downloadSvg").disabled = true;
    $("downloadStl").disabled = true;
    setStatus("No se pudo generar el código QR. Comprueba el contenido del enlace e inténtalo de nuevo.", true);
  }
}

function downloadBlob(blob, filename) {
  if (!blob) {
    setStatus("No fue posible preparar el archivo para descargar.", true);
    return;
  }
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

function downloadQr(type) {
  if (!currentMatrix.length || !currentUrl) return;
  const quiet = getQuietZone();
  let physicalMm = null;

  if (currentMode === "product" && !has3DOutput()) {
    physicalMm = clampNumber($("printWidth").value, 10, 500, 35);
  } else if (has3DOutput()) {
    const d = getDimensions();
    physicalMm = (currentMatrix.length + d.quiet * 2) * d.module;
  }

  const svgText = buildQrSvg(currentMatrix, quiet, 24, type === "svg" ? physicalMm : null);
  const stem = getFileStem();

  if (type === "svg") {
    downloadBlob(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), `${stem}.svg`);
    setStatus(physicalMm
      ? `SVG preparado con un ancho físico de ${physicalMm} mm.`
      : "Archivo SVG vectorial preparado.");
    return;
  }

  const image = new Image();
  const objectUrl = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml" }));
  image.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = image.width * 2;
    canvas.height = image.height * 2;
    const context = canvas.getContext("2d");
    if (!context) {
      URL.revokeObjectURL(objectUrl);
      setStatus("No se pudo preparar la imagen PNG.", true);
      return;
    }
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(objectUrl);
    canvas.toBlob((blob) => {
      downloadBlob(blob, `${stem}.png`);
      setStatus("Archivo PNG preparado.");
    }, "image/png");
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    setStatus("No se pudo convertir el QR a PNG.", true);
  };
  image.src = objectUrl;
}

function addTriangle(triangles, a, b, c) {
  triangles.push([a, b, c]);
}

function addQuad(triangles, a, b, c, d) {
  addTriangle(triangles, a, b, c);
  addTriangle(triangles, a, c, d);
}

function buildSolidTriangles() {
  const { module, base, raised, quiet } = getDimensions();
  const n = currentMatrix.length;
  const gridSize = n + quiet * 2;
  const topHeight = Array.from({ length: gridSize }, (_, y) =>
    Array.from({ length: gridSize }, (_, x) => {
      const row = y - quiet;
      const col = x - quiet;
      const dark = row >= 0 && row < n && col >= 0 && col < n && currentMatrix[row][col];
      return base + (dark ? raised : 0);
    })
  );

  const triangles = [];
  const point = (x, y, z) => [x * module, y * module, z];

  // Base teselada módulo a módulo. Así las aristas inferiores
  // quedan alineadas con los segmentos de las paredes laterales.
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      addQuad(
        triangles,
        point(x, y, 0),
        point(x + 1, y, 0),
        point(x + 1, y + 1, 0),
        point(x, y + 1, 0)
      );
    }
  }

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const h = topHeight[y][x];
      const x0 = x, x1 = x + 1, y0 = y, y1 = y + 1;
      // Superficie superior orientada hacia fuera (+Z).
      addQuad(triangles, point(x0,y0,h), point(x0,y1,h), point(x1,y1,h), point(x1,y0,h));

      const north = y > 0 ? topHeight[y-1][x] : 0;
      const east = x < gridSize-1 ? topHeight[y][x+1] : 0;
      const south = y < gridSize-1 ? topHeight[y+1][x] : 0;
      const west = x > 0 ? topHeight[y][x-1] : 0;

      // Paredes laterales con normales hacia el exterior del sólido.
      if (h > north) addQuad(triangles, point(x0,y0,h), point(x1,y0,h), point(x1,y0,north), point(x0,y0,north));
      if (h > east) addQuad(triangles, point(x1,y0,h), point(x1,y1,h), point(x1,y1,east), point(x1,y0,east));
      if (h > south) addQuad(triangles, point(x1,y1,h), point(x0,y1,h), point(x0,y1,south), point(x1,y1,south));
      if (h > west) addQuad(triangles, point(x0,y1,h), point(x0,y0,h), point(x0,y0,west), point(x0,y1,west));
    }
  }

  return { triangles, width: gridSize * module, height: gridSize * module, totalHeight: base + raised, base, raised };
}

function rotatePoint(point, mesh) {
  const x = point[0] - mesh.width / 2;
  const y = mesh.height / 2 - point[1];
  const z = point[2] - mesh.totalHeight / 2;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);

  const rotatedX = x * cy + z * sy;
  const rotatedZ = -x * sy + z * cy;
  const rotatedY = y * cp - rotatedZ * sp;
  const depthZ = y * sp + rotatedZ * cp;
  return [rotatedX, rotatedY, depthZ];
}

let webglRenderer = null;

function compileWebGLShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("No se pudo crear el shader WebGL.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Error compilando shader.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createWebGLRenderer(canvas) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    depth: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false
  }) || canvas.getContext("experimental-webgl");

  if (!gl) return null;

  const vertexSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    uniform float uYaw;
    uniform float uPitch;
    uniform float uDistance;
    uniform float uFocalX;
    uniform float uFocalY;
    uniform float uNear;
    uniform float uFar;
    varying vec3 vNormal;
    varying vec3 vColor;

    void main() {
      float cy = cos(uYaw);
      float sy = sin(uYaw);
      float cp = cos(uPitch);
      float sp = sin(uPitch);

      float rx = aPosition.x * cy + aPosition.z * sy;
      float rz = -aPosition.x * sy + aPosition.z * cy;
      float ry = aPosition.y * cp - rz * sp;
      float depthZ = aPosition.y * sp + rz * cp;
      float cameraW = uDistance - depthZ;
      float depthA = (uFar + uNear) / (uFar - uNear);
      float depthB = (2.0 * uFar * uNear) / (uFar - uNear);

      gl_Position = vec4(rx * uFocalX, ry * uFocalY, depthA * cameraW - depthB, cameraW);

      float normalX = aNormal.x * cy + aNormal.z * sy;
      float normalZ = -aNormal.x * sy + aNormal.z * cy;
      float normalY = aNormal.y * cp - normalZ * sp;
      float normalDepth = aNormal.y * sp + normalZ * cp;
      vNormal = vec3(normalX, normalY, normalDepth);
      vColor = aColor;
    }
  `;

  const fragmentSource = `
    precision mediump float;
    varying vec3 vNormal;
    varying vec3 vColor;
    void main() {
      vec3 normal = normalize(vNormal);
      vec3 lightDirection = normalize(vec3(-0.35, 0.65, 0.95));
      float diffuse = max(dot(normal, lightDirection), 0.0);
      float light = 0.66 + 0.34 * diffuse;
      gl_FragColor = vec4(vColor * light, 1.0);
    }
  `;

  try {
    const vertexShader = compileWebGLShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = compileWebGLShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!program) throw new Error("No se pudo crear el programa WebGL.");
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Error enlazando el programa WebGL.");
    }

    const renderer = {
      gl,
      program,
      positionBuffer: gl.createBuffer(),
      normalBuffer: gl.createBuffer(),
      colorBuffer: gl.createBuffer(),
      mesh: null,
      vertexCount: 0,
      attributes: {
        position: gl.getAttribLocation(program, "aPosition"),
        normal: gl.getAttribLocation(program, "aNormal"),
        color: gl.getAttribLocation(program, "aColor")
      },
      uniforms: {
        yaw: gl.getUniformLocation(program, "uYaw"),
        pitch: gl.getUniformLocation(program, "uPitch"),
        distance: gl.getUniformLocation(program, "uDistance"),
        focalX: gl.getUniformLocation(program, "uFocalX"),
        focalY: gl.getUniformLocation(program, "uFocalY"),
        near: gl.getUniformLocation(program, "uNear"),
        far: gl.getUniformLocation(program, "uFar")
      }
    };
    if (!renderer.positionBuffer || !renderer.normalBuffer || !renderer.colorBuffer) {
      throw new Error("No se pudieron reservar los buffers gráficos.");
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CCW);
    gl.clearColor(0, 0, 0, 0);

    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      stopAnimationLoop();
      webglRenderer = null;
      setStatus("La vista 3D perdió el contexto gráfico. Recuperando el renderizado…", true);
    });
    canvas.addEventListener("webglcontextrestored", () => {
      webglRenderer = null;
      render3D();
      if (autoRotateEnabled) startAnimationLoop();
    });
    return renderer;
  } catch (error) {
    console.error("QR WebGL:", error);
    return null;
  }
}

function uploadWebGLMesh(mesh) {
  if (!webglRenderer || !mesh) return;
  const { gl } = webglRenderer;
  const triangles = mesh.triangles;
  const positions = new Float32Array(triangles.length * 9);
  const normals = new Float32Array(triangles.length * 9);
  const colors = new Float32Array(triangles.length * 9);
  let offset = 0;

  // Y se invierte una sola vez para llevar el sistema de coordenadas de la
  // cuadrícula QR (origen arriba) al sistema 3D estándar (Y hacia arriba).
  const toModelPoint = (point) => [
    point[0] - mesh.width / 2,
    mesh.height / 2 - point[1],
    point[2] - mesh.totalHeight / 2
  ];

  const colorForFace = (normal, averageZ) => {
    if (normal[2] > .7) {
      return averageZ > mesh.base + mesh.raised * .55
        ? [0.149, 0.208, 0.176]
        : [0.961, 0.953, 0.918];
    }
    if (normal[2] < -.7) return [0.31, 0.37, 0.28];
    return [0.443, 0.51, 0.40];
  };

  for (const triangle of triangles) {
    const a = toModelPoint(triangle[0]);
    const b = toModelPoint(triangle[1]);
    const c = toModelPoint(triangle[2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    const normal = [nx / length, ny / length, nz / length];
    // La altura original identifica si la cara pertenece al relieve oscuro.
    // averageZ está centrado para la cámara, por eso no debe usarse aquí.
    const averageHeight = (triangle[0][2] + triangle[1][2] + triangle[2][2]) / 3;
    const color = colorForFace(normal, averageHeight);

    for (const point of [a, b, c]) {
      positions.set(point, offset);
      normals.set(normal, offset);
      colors.set(color, offset);
      offset += 3;
    }
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, webglRenderer.positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, webglRenderer.normalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, webglRenderer.colorBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, colors, gl.STATIC_DRAW);
  webglRenderer.mesh = mesh;
  webglRenderer.vertexCount = positions.length / 3;
}

function render3D() {
  if (!has3DOutput() || !currentMatrix.length) return;
  if (!meshCache) meshCache = buildSolidTriangles();

  const canvas = $("qr3dCanvas");
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(260, rect.width || 420);
  const height = Math.max(220, rect.height || 330);
  const dpr = Math.min(1.75, window.devicePixelRatio || 1);

  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }

  if (!webglRenderer) {
    webglRenderer = createWebGLRenderer(canvas);
    if (!webglRenderer) {
      setStatus("Tu navegador no pudo iniciar la aceleración gráfica WebGL. El QR y el archivo STL siguen disponibles.", true);
      return;
    }
  }

  const renderer = webglRenderer;
  const { gl } = renderer;
  if (renderer.mesh !== meshCache) uploadWebGLMesh(meshCache);

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(renderer.program);

  gl.bindBuffer(gl.ARRAY_BUFFER, renderer.positionBuffer);
  gl.enableVertexAttribArray(renderer.attributes.position);
  gl.vertexAttribPointer(renderer.attributes.position, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, renderer.normalBuffer);
  gl.enableVertexAttribArray(renderer.attributes.normal);
  gl.vertexAttribPointer(renderer.attributes.normal, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, renderer.colorBuffer);
  gl.enableVertexAttribArray(renderer.attributes.color);
  gl.vertexAttribPointer(renderer.attributes.color, 3, gl.FLOAT, false, 0, 0);

  const distance = Math.max(meshCache.width, meshCache.height) * 2.55 + meshCache.totalHeight * 3;
  const focal = Math.min(width, height) * 1.35;
  const near = 0.1;
  const far = distance + Math.max(meshCache.width, meshCache.height) * 4 + 50;

  gl.uniform1f(renderer.uniforms.yaw, yaw);
  gl.uniform1f(renderer.uniforms.pitch, pitch);
  gl.uniform1f(renderer.uniforms.distance, distance);
  gl.uniform1f(renderer.uniforms.focalX, (2 * focal) / width);
  gl.uniform1f(renderer.uniforms.focalY, (2 * focal) / height);
  gl.uniform1f(renderer.uniforms.near, near);
  gl.uniform1f(renderer.uniforms.far, far);
  gl.drawArrays(gl.TRIANGLES, 0, renderer.vertexCount);
}

function startAnimationLoop() {
  if (animationFrame || !webglRenderer || !has3DOutput() || !currentMatrix.length || !autoRotateEnabled) return;
  lastFrameTime = 0;

  const animate = (time) => {
    if (!has3DOutput() || !autoRotateEnabled) {
      animationFrame = 0;
      return;
    }
    if (!lastFrameTime) lastFrameTime = time;
    const elapsed = time - lastFrameTime;
    lastFrameTime = time;
    if (!dragging) {
      yaw += Math.min(elapsed, 50) * 0.00032;
      render3D();
    }
    animationFrame = window.requestAnimationFrame(animate);
  };
  animationFrame = window.requestAnimationFrame(animate);
}

function stopAnimationLoop() {
  if (animationFrame) window.cancelAnimationFrame(animationFrame);
  animationFrame = 0;
}

function updateRotationButton() {
  const button = $("autoRotate");
  button.classList.toggle("active", autoRotateEnabled);
  button.setAttribute("aria-pressed", String(autoRotateEnabled));
  button.textContent = autoRotateEnabled ? "⏸ Pausar giro" : "⟳ Giro automático";
}

function downloadStl() {
  if (!has3DOutput() || !currentMatrix.length || !currentUrl) return;
  if (!meshCache) meshCache = buildSolidTriangles();

  const triangles = meshCache.triangles;
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  new Uint8Array(buffer, 0, 32).set(new TextEncoder().encode("QR Creator - 3D QR product"));
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (const triangle of triangles) {
    // Corrige el eje Y al mismo sistema espacial usado por el render 3D.
    const toStlPoint = (point) => [point[0], meshCache.height - point[1], point[2]];
    const [a,b,c] = triangle.map(toStlPoint);
    const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2];
    const vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
    const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
    const length=Math.hypot(nx,ny,nz)||1;
    for (const value of [nx/length,ny/length,nz/length,...a,...b,...c]) {
      view.setFloat32(offset,value,true);
      offset += 4;
    }
    view.setUint16(offset,0,true);
    offset += 2;
  }

  downloadBlob(new Blob([buffer], { type: "model/stl" }), `${getFileStem()}-qr-3d.stl`);
  setStatus("Modelo STL generado. El archivo contiene el mismo enlace que ves en la ficha de destino.");
}

$("copyUrl").addEventListener("click", async () => {
  if (!currentUrl) return;
  try {
    await navigator.clipboard.writeText(currentUrl);
    setStatus("Enlace copiado al portapapeles.");
  } catch {
    urlInput.focus();
    urlInput.select();
    setStatus("Seleccionamos el enlace; cópialo con Ctrl+C.", true);
  }
});

$("downloadPng").addEventListener("click", () => downloadQr("png"));
$("downloadSvg").addEventListener("click", () => downloadQr("svg"));
$("downloadStl").addEventListener("click", downloadStl);
$("enable3D").addEventListener("change", () => {
  $("threeDOptions").classList.toggle("hidden", !has3DOutput());
  $("downloadStl").classList.toggle("hidden", !has3DOutput());
  $("previewTitle").textContent = has3DOutput() ? "Vista tridimensional del QR" : "Tu código QR";
  const baseMode = currentMode === "product" ? "Productos físicos" : "Medios digitales";
  $("modeSummary").textContent = has3DOutput() ? `${baseMode} + 3D` : baseMode;
  $("physicalSummary").textContent = has3DOutput() ? "Pendiente 3D" : currentMode === "product" ? "Pendiente" : "Digital";
  if (currentUrl) updatePreview();
  else if (has3DOutput()) startAnimationLoop();
  else stopAnimationLoop();
});
urlInput.addEventListener("input", updatePreview);
urlInput.addEventListener("change", updatePreview);

["productName","productSku","printWidth"].forEach((id) => {
  $(id).addEventListener("input", () => {
    if (!currentUrl) return;
    updatePreview();
  });
});

["moduleMm","baseMm","raisedMm","quietZone"].forEach((id) => {
  $(id).addEventListener("input", () => {
    if (has3DOutput() && currentUrl) {
      meshCache = buildSolidTriangles();
      updateModeLabels();
      render3D();
    }
  });
});

$("autoRotate").addEventListener("click", () => {
  autoRotateEnabled = !autoRotateEnabled;
  updateRotationButton();
  if (autoRotateEnabled && has3DOutput()) startAnimationLoop();
  else stopAnimationLoop();
});

$("resetView").addEventListener("click", () => {
  yaw = -0.62;
  pitch = 0.62;
  render3D();
});

const canvasWrap = $("canvasWrap");
canvasWrap.addEventListener("pointerdown", (event) => {
  if (!has3DOutput() || !currentMatrix.length) return;
  dragging = true;
  dragPointerId = event.pointerId;
  previousPointer = { x: event.clientX, y: event.clientY };
  canvasWrap.setPointerCapture(event.pointerId);
  event.preventDefault();
});

canvasWrap.addEventListener("pointermove", (event) => {
  if (!dragging || event.pointerId !== dragPointerId) return;
  const dx = event.clientX - previousPointer.x;
  const dy = event.clientY - previousPointer.y;
  previousPointer = { x: event.clientX, y: event.clientY };
  yaw += dx * .012;
  pitch = Math.max(-1.25, Math.min(1.25, pitch + dy * .009));
  render3D();
});

function endDrag(event) {
  if (event.pointerId !== dragPointerId) return;
  dragging = false;
  dragPointerId = null;
}
canvasWrap.addEventListener("pointerup", endDrag);
canvasWrap.addEventListener("pointercancel", endDrag);
canvasWrap.addEventListener("lostpointercapture", () => {
  dragging = false;
  dragPointerId = null;
});

window.addEventListener("resize", () => {
  if (has3DOutput() && currentMatrix.length) render3D();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopAnimationLoop();
  else if (has3DOutput() && currentMatrix.length && autoRotateEnabled) startAnimationLoop();
});

updateRotationButton();
setMode("digital");
