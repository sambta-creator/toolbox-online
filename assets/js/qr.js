const $ = (id) => document.getElementById(id);
const urlInput = $("qrUrl");
let currentMatrix = [];
let currentMode = "virtual";
let currentUrl = "";

const modeButtons = [...document.querySelectorAll("[data-mode]")];
const physicalIds = ["productName", "productSku", "moduleMm", "baseMm", "raisedMm", "quietZone"];

function normalizeUrl(value) {
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return null;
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

function setMode(mode) {
  currentMode = mode;
  modeButtons.forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  const physical = mode === "physical";
  $("physicalOptions").classList.toggle("hidden", !physical);
  $("destinationTitle").textContent = physical
    ? "Enlace a la ficha digital del producto"
    : "Enlace que abrirá el código";
  $("urlHelp").textContent = physical
    ? "Pega la dirección pública de la ficha del producto: al escanear el QR de la pieza física se abrirá esta página."
    : "Escribe la dirección completa que deseas compartir. El QR abrirá este enlace cuando alguien lo escanee.";
  $("qrLabel").textContent = physical ? "PRODUCTO FÍSICO · QR VINCULADO" : "LINK VIRTUAL";
  $("modeSummary").textContent = physical ? "Producto físico" : "Link virtual";
  $("downloadStl").classList.toggle("hidden", !physical);

  updatePreview();
}
modeButtons.forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));

function getDimensions() {
  const module = clampNumber($("moduleMm").value, .7, 3, 1.2);
  const base = clampNumber($("baseMm").value, 1, 6, 2);
  const raised = clampNumber($("raisedMm").value, .4, 3, .8);
  const quiet = Math.round(clampNumber($("quietZone").value, 4, 8, 4));
  return { module, base, raised, quiet };
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function getFileStem() {
  const raw = currentMode === "physical"
    ? ($("productName").value || $("productSku").value || "producto-qr")
    : "qr-link";
  const safe = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return safe || (currentMode === "physical" ? "producto-qr" : "qr-link");
}

function buildQrSvg(matrix, quiet = 4, cell = 12) {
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#111"/></svg>`;
}

function updatePreview() {
  const normalized = normalizeUrl(urlInput.value);
  const field = $("urlField");
  const hasInput = urlInput.value.trim().length > 0;
  field.classList.toggle("invalid", hasInput && !normalized);
  currentUrl = normalized || "";
  $("copyUrl").disabled = !currentUrl;
  $("downloadPng").disabled = !currentMatrix.length || !currentUrl;
  $("downloadSvg").disabled = !currentMatrix.length || !currentUrl;
  $("downloadStl").disabled = !currentMatrix.length || !currentUrl || currentMode !== "physical";

  if (!normalized) {
    currentMatrix = [];
    $("emptyPreview").classList.remove("hidden");
    $("qrCard").classList.add("hidden");
    $("destinationSummary").textContent = "Sin definir";
    $("qrResolution").textContent = "—";
    $("physicalSummary").textContent = currentMode === "physical" ? "Pendiente" : "No aplica";
    if (hasInput) setStatus("La dirección no es válida. Utiliza una URL completa que comience con https:// o http://.", true);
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

    const quiet = currentMode === "physical" ? getDimensions().quiet : 4;
    $("qrPreview").innerHTML = buildQrSvg(currentMatrix, quiet, 12);
    $("qrCard").classList.remove("hidden");
    $("emptyPreview").classList.add("hidden");
    $("qrUrlCaption").textContent = normalized.length > 54 ? normalized.slice(0, 51) + "…" : normalized;
    const productName = $("productName").value.trim();
    $("qrProductName").textContent = productName;
    $("qrProductName").classList.toggle("hidden", currentMode !== "physical" || !productName);

    $("destinationSummary").textContent = new URL(normalized).hostname;
    $("qrResolution").textContent = `${count} × ${count}`;
    if (currentMode === "physical") {
      const d = getDimensions();
      const side = (count + d.quiet * 2) * d.module;
      $("physicalSummary").textContent = `${side.toFixed(1)} × ${side.toFixed(1)} mm`;
    } else {
      $("physicalSummary").textContent = "No aplica";
    }

    $("downloadPng").disabled = false;
    $("downloadSvg").disabled = false;
    $("downloadStl").disabled = currentMode !== "physical";
    $("copyUrl").disabled = false;
    setStatus(currentMode === "physical"
      ? "Código listo. Este mismo QR llevará a la ficha digital y también puede exportarse como STL."
      : "Código listo para compartir o descargar.");
  } catch (error) {
    currentMatrix = [];
    $("emptyPreview").classList.remove("hidden");
    $("qrCard").classList.add("hidden");
    $("downloadPng").disabled = true;
    $("downloadSvg").disabled = true;
    $("downloadStl").disabled = true;
    setStatus("No se pudo generar el QR. Revisa el enlace e inténtalo de nuevo.", true);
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
  const quiet = currentMode === "physical" ? getDimensions().quiet : 4;
  const svgText = buildQrSvg(currentMatrix, quiet, 16);
  const stem = getFileStem();

  if (type === "svg") {
    downloadBlob(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), `${stem}.svg`);
    setStatus("Archivo SVG preparado.");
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

  // Superficie inferior continua, orientada hacia abajo.
  addQuad(triangles,
    point(0, gridSize, 0),
    point(gridSize, gridSize, 0),
    point(gridSize, 0, 0),
    point(0, 0, 0)
  );

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const h = topHeight[y][x];
      const x0 = x, x1 = x + 1, y0 = y, y1 = y + 1;

      // Cara superior de cada celda.
      addQuad(triangles, point(x0,y0,h), point(x1,y0,h), point(x1,y1,h), point(x0,y1,h));

      const north = y > 0 ? topHeight[y-1][x] : 0;
      const east = x < gridSize-1 ? topHeight[y][x+1] : 0;
      const south = y < gridSize-1 ? topHeight[y+1][x] : 0;
      const west = x > 0 ? topHeight[y][x-1] : 0;

      if (h > north) addQuad(triangles, point(x0,y0,north), point(x1,y0,north), point(x1,y0,h), point(x0,y0,h));
      if (h > east) addQuad(triangles, point(x1,y0,east), point(x1,y1,east), point(x1,y1,h), point(x1,y0,h));
      if (h > south) addQuad(triangles, point(x1,y1,south), point(x0,y1,south), point(x0,y1,h), point(x1,y1,h));
      if (h > west) addQuad(triangles, point(x0,y1,west), point(x0,y0,west), point(x0,y0,h), point(x0,y1,h));
    }
  }

  return { triangles, width: gridSize * module, height: gridSize * module, totalHeight: base + raised };
}

function downloadStl() {
  if (currentMode !== "physical" || !currentMatrix.length || !currentUrl) return;
  const { triangles } = buildSolidTriangles();
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  new Uint8Array(buffer, 0, 32).set(new TextEncoder().encode("QR Creator - physical product"));
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (const triangle of triangles) {
    const [a,b,c] = triangle;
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
  setStatus("Modelo STL generado. El QR del modelo contiene el enlace a la ficha digital del producto.");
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
urlInput.addEventListener("input", updatePreview);
urlInput.addEventListener("change", updatePreview);
["productName","productSku"].forEach((id) => $(id).addEventListener("input", () => {
  if (currentUrl) updatePreview();
}));
["moduleMm","baseMm","raisedMm","quietZone"].forEach((id) => $(id).addEventListener("input", () => {
  if (currentMode === "physical" && currentUrl) updatePreview();
}));

setMode("virtual");
