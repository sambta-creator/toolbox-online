const $ = (id) => document.getElementById(id);
const modeButtons = [...document.querySelectorAll("[data-mode]")];

let currentMatrix = [];
let currentMode = "digital";
let currentPayload = "";
let currentCaption = "";
let currentContentSummary = "";
let currentContentType = "url";
let meshCache = null;
let yaw = -0.62;
let pitch = 0.62;
let autoRotateEnabled = true;
let dragging = false;
let dragPointerId = null;
let previousPointer = { x: 0, y: 0 };
let animationFrame = 0;
let lastFrameTime = 0;
const MAX_3D_MATRIX_SIZE = 69;

function normalizeUrl(value) {
  let raw = String(value ?? "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!raw || /[\u0000-\u0020\u007F\\]/.test(raw)) return null;

  const explicitScheme = raw.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (explicitScheme && !["http", "https"].includes(explicitScheme[1].toLowerCase())) return null;

  if (raw.startsWith("//")) raw = "https:" + raw;
  else if (!explicitScheme) raw = "https://" + raw;

  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return null;
    if (url.username || url.password) return null;

    const hostname = url.hostname.toLowerCase();
    if (hostname.startsWith("[") && hostname.endsWith("]")) return url.href;

    const domain = hostname.endsWith(".") ? hostname.slice(0, -1) : hostname;
    if (!domain || domain.length > 253 || domain.includes("..")) return null;

    const labels = domain.split(".");
    const isIpv4 = labels.length === 4 &&
      labels.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
    if (isIpv4) return url.href;

    if (labels.length < 2) return null;
    if (labels.some((part) =>
      part.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part)
    )) return null;

    const tld = labels[labels.length - 1];
    if (!/^(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i.test(tld)) return null;

    return url.href;
  } catch {
    return null;
  }
}


const CONTENT_TYPES = [
{id:"url",label:"URL",icon:"↗",description:"Abre una página web o enlace normal.",note:"Puedes escribir el dominio con o sin https://.",fields:[{id:"targetUrl",label:"Dirección web",required:true,placeholder:"https://ejemplo.com"}]},
{id:"dynamic",label:"URL dinámica",icon:"⟳",description:"Usa un enlace corto de redirección que puedas cambiar desde el servicio que lo administra.",note:"Pega la URL dinámica que ya te entregó tu proveedor. Este generador crea el QR, pero no aloja ni cambia la redirección.",fields:[{id:"dynamicUrl",label:"URL dinámica de redirección",required:true,placeholder:"https://tu-servicio.com/abc123",full:true}]},
{id:"landing",label:"Página de destino",icon:"▣",description:"Crea un QR que abra una página de destino o landing page.",note:"La página debe estar publicada en Internet. Aquí se genera el QR que lleva a ella; no se publica una landing page automáticamente.",fields:[{id:"landingUrl",label:"URL pública de la página",required:true,placeholder:"https://ejemplo.com/mi-pagina",full:true}]},
{id:"text",label:"Texto",icon:"≡",description:"Muestra texto directamente al escanear el código.",note:"El texto queda guardado dentro del QR. No necesitas una página web.",fields:[{id:"qrText",label:"Texto que contendrá el QR",type:"textarea",required:true,placeholder:"Escribe tu mensaje o información.",full:true}]},
{id:"vcard",label:"vCard",icon:"▤",description:"Comparte una ficha de contacto que se puede guardar en el teléfono.",note:"Un teléfono compatible podrá reconocer los datos del contacto.",fields:[
{id:"vFirstName",label:"Nombre",required:true,placeholder:"Nombre"},{id:"vLastName",label:"Apellido",required:true,placeholder:"Apellido"},{id:"vOrg",label:"Empresa",placeholder:"Empresa u organización"},{id:"vTitle",label:"Cargo",placeholder:"Cargo"},{id:"vPhone",label:"Teléfono",type:"tel",placeholder:"+57 300 123 4567"},{id:"vEmail",label:"Correo electrónico",type:"email",placeholder:"persona@empresa.com"},{id:"vWebsite",label:"Página web",placeholder:"https://empresa.com",full:true},{id:"vAddress",label:"Dirección",placeholder:"Dirección física",full:true}]},
{id:"email",label:"Correo electrónico",icon:"✉",description:"Abre la aplicación de correo con destinatario, asunto y mensaje preparados.",note:"El usuario deberá confirmar el envío desde su aplicación de correo.",fields:[
{id:"emailTo",label:"Correo destinatario",type:"email",required:true,placeholder:"destino@ejemplo.com",full:true},{id:"emailSubject",label:"Asunto",placeholder:"Asunto del correo",full:true},{id:"emailBody",label:"Mensaje",type:"textarea",placeholder:"Escribe el mensaje...",full:true}]},
{id:"whatsapp",label:"WhatsApp",icon:"◉",description:"Abre una conversación de WhatsApp con un número y un mensaje opcional.",note:"Incluye el indicativo del país. Ejemplo: 573001234567.",fields:[
{id:"waPhone",label:"Número de WhatsApp",type:"tel",required:true,placeholder:"573001234567",full:true},{id:"waMessage",label:"Mensaje inicial",type:"textarea",placeholder:"Hola, quisiera más información...",full:true}]},
{id:"wifi",label:"Wi-Fi",icon:"⌁",description:"Permite conectarse a una red Wi-Fi escaneando el QR.",note:"El tipo de seguridad y la contraseña deben coincidir con el router.",fields:[
{id:"wifiSsid",label:"Nombre de la red (SSID)",required:true,placeholder:"Nombre de tu Wi-Fi",full:true},{id:"wifiSecurity",label:"Seguridad",type:"select",value:"WPA",options:[["WPA","WPA / WPA2 / WPA3"],["WEP","WEP"],["nopass","Sin contraseña"]]},{id:"wifiPassword",label:"Contraseña",type:"password",placeholder:"Contraseña de la red"},{id:"wifiHidden",label:"Red oculta",type:"checkbox",full:true}]},
{id:"phone",label:"Teléfono",icon:"☎",description:"Abre el marcador telefónico con el número indicado.",note:"La persona decide si realiza la llamada.",fields:[{id:"phoneNumber",label:"Número telefónico",type:"tel",required:true,placeholder:"+57 300 123 4567",full:true}]},
{id:"sms",label:"SMS",icon:"▰",description:"Prepara un mensaje SMS para el número indicado.",note:"El usuario debe confirmar el envío del SMS en su teléfono.",fields:[
{id:"smsPhone",label:"Número de destino",type:"tel",required:true,placeholder:"+57 300 123 4567",full:true},{id:"smsMessage",label:"Mensaje",type:"textarea",placeholder:"Escribe el mensaje SMS...",full:true}]},
{id:"calendar",label:"Calendario",icon:"▦",description:"Guarda los datos de un evento en formato de calendario iCalendar.",note:"Incluye fecha y hora de inicio y finalización. Un teléfono compatible podrá ofrecer agregar el evento.",fields:[
{id:"eventTitle",label:"Nombre del evento",required:true,placeholder:"Reunión, cita o evento",full:true},{id:"eventLocation",label:"Lugar",placeholder:"Dirección o lugar",full:true},{id:"eventStart",label:"Fecha y hora de inicio",type:"datetime-local",required:true},{id:"eventEnd",label:"Fecha y hora de finalización",type:"datetime-local",required:true},{id:"eventDescription",label:"Descripción",type:"textarea",placeholder:"Detalles del evento...",full:true}]},
{id:"geo",label:"Geolocalización",icon:"◎",description:"Abre la ubicación geográfica indicada.",note:"Usa coordenadas decimales. Ejemplo: Bogotá 4.7110, -74.0721.",fields:[
{id:"geoLat",label:"Latitud",type:"number",required:true,placeholder:"4.7110",step:"any"},{id:"geoLng",label:"Longitud",type:"number",required:true,placeholder:"-74.0721",step:"any"},{id:"geoLabel",label:"Nombre del lugar",placeholder:"Nombre o referencia",full:true}]},
{id:"crypto",label:"Criptomonedas",icon:"₿",description:"Crea un QR con una dirección de recepción de criptomonedas.",note:"Verifica moneda, red y dirección. El QR no verifica pagos ni ejecuta transacciones.",fields:[
{id:"cryptoCurrency",label:"Criptomoneda",type:"select",value:"BTC",options:[["BTC","Bitcoin (BTC)"],["ETH","Ethereum (ETH)"],["LTC","Litecoin (LTC)"]],full:true},{id:"cryptoAddress",label:"Dirección de recepción",required:true,placeholder:"Dirección de tu billetera",full:true},{id:"cryptoAmount",label:"Cantidad (opcional)",type:"number",placeholder:"0.001",step:"any",full:true}]},
{id:"pdf",label:"PDF",icon:"▧",description:"Crea un QR que abra un documento PDF.",note:"El archivo debe estar alojado en una dirección pública. El generador no sube ni almacena el PDF.",fields:[{id:"pdfUrl",label:"Enlace público del PDF",required:true,placeholder:"https://ejemplo.com/documento.pdf",full:true}]},
{id:"social",label:"Redes sociales",icon:"♧",description:"Dirige a un perfil o canal de una red social.",note:"Pega el enlace completo o escribe el usuario del perfil.",fields:[
{id:"socialNetwork",label:"Red social",type:"select",value:"instagram",options:[["instagram","Instagram"],["facebook","Facebook"],["tiktok","TikTok"],["youtube","YouTube"],["x","X"],["linkedin","LinkedIn"],["telegram","Telegram"]],full:true},{id:"socialProfile",label:"Usuario o enlace del perfil",required:true,placeholder:"@usuario o https://...",full:true}]}
];

const CONTENT_TYPE_HELP = {
  url: "Abre una página web al escanear el código.",
  dynamic: "Usa un enlace corto cuya redirección puedes cambiar desde tu proveedor.",
  landing: "Lleva a una página de presentación, promoción o registro.",
  text: "Muestra un mensaje o información sin abrir una página web.",
  vcard: "Permite compartir tus datos y guardarlos como contacto.",
  email: "Prepara un correo con destinatario, asunto y mensaje.",
  whatsapp: "Abre un chat de WhatsApp con un número y un mensaje opcional.",
  wifi: "Permite conectarse a tu red Wi‑Fi sin escribir la contraseña.",
  phone: "Abre el marcador del teléfono con el número indicado.",
  sms: "Prepara un mensaje de texto para enviarlo por SMS.",
  calendar: "Comparte una cita o evento para añadirlo al calendario.",
  geo: "Abre una ubicación a partir de sus coordenadas.",
  crypto: "Comparte una dirección para recibir BTC, ETH o LTC.",
  pdf: "Abre un documento PDF publicado en internet.",
  social: "Lleva directamente a un perfil de una red social."
};

let activeTypeHelp = null;

function closeContentTypeHelp() {
  const panel = $("contentTypeHelpPanel");
  if (panel) panel.classList.add("hidden");
  const grid = $("contentTypeGrid");
  if (grid) {
    grid.querySelectorAll(".content-type-help-button").forEach((button) => {
      button.setAttribute("aria-expanded", "false");
    });
  }
  activeTypeHelp = null;
}

function toggleContentTypeHelp(type, button) {
  const panel = $("contentTypeHelpPanel");
  const isSameOpen = activeTypeHelp === type.id && !panel.classList.contains("hidden");
  closeContentTypeHelp();
  if (isSameOpen) return;

  $("contentTypeHelpTitle").textContent = type.label;
  $("contentTypeHelpText").textContent = CONTENT_TYPE_HELP[type.id] || type.description;
  panel.classList.remove("hidden");
  button.setAttribute("aria-expanded", "true");
  activeTypeHelp = type.id;
}

function escapeVCard(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}
function escapeWifi(value) {
  return String(value || "").replace(/([\\;,:"])/g, "\\$1");
}
function escapeCalendar(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/([,;])/g, "\\$1");
}
function normalizePhone(value, minDigits = 7, maxDigits = 15, requireInternational = false) {
  const raw = String(value ?? "").trim();
  if (!raw || !/^\+?[0-9][0-9\s().-]*[0-9]$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < minDigits || digits.length > maxDigits) return null;
  if (requireInternational && !raw.startsWith("+") && digits.length < 11) return null;
  return { digits, international: "+" + digits };
}
function validEmail(value) {
  const email = String(value || "").trim();
  if (!email || email.length > 254 || /\s/.test(email)) return false;
  const parts = email.split("@");
  if (parts.length !== 2) return false;
  const local = parts[0], domain = parts[1];
  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_{|}~.-]+$/.test(local)) return false;
  const labels = domain.toLowerCase().split(".");
  if (labels.length < 2 || labels.some((label) =>
    !label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  )) return false;
  return /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,})$/.test(labels[labels.length - 1]);
}
function localDateToIcs(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}
function decimalToUnits(value, decimals) {
  const raw = String(value || "").trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const parts = raw.split(".");
  if ((parts[1] || "").length > decimals) return null;
  const whole = BigInt(parts[0] || "0");
  const fraction = BigInt(((parts[1] || "") + "0".repeat(decimals)).slice(0, decimals) || "0");
  return (whole * (10n ** BigInt(decimals)) + fraction).toString();
}
function bech32Polymod(values) {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let checksum = 1;
  for (const value of values) {
    const top = checksum >>> 25;
    checksum = ((checksum & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) checksum ^= generators[i];
    }
  }
  return checksum >>> 0;
}
function convertBech32Bits(data, fromBits, toBits, pad) {
  let accumulator = 0, bits = 0;
  const result = [], maxValue = (1 << toBits) - 1;
  const maxAccumulator = (1 << (fromBits + toBits - 1)) - 1;
  for (const value of data) {
    if (value < 0 || (value >>> fromBits)) return null;
    accumulator = ((accumulator << fromBits) | value) & maxAccumulator;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      result.push((accumulator >>> bits) & maxValue);
    }
  }
  if (pad) {
    if (bits) result.push((accumulator << (toBits - bits)) & maxValue);
  } else if (bits >= fromBits || ((accumulator << (toBits - bits)) & maxValue)) {
    return null;
  }
  return result;
}
function validBech32Witness(address, expectedHrp) {
  if (!address || address.length < 14 || address.length > 90) return false;
  const lower = address.toLowerCase(), upper = address.toUpperCase();
  if (address !== lower && address !== upper) return false;
  const separator = lower.lastIndexOf("1");
  if (separator < 1 || separator + 7 > lower.length || lower.slice(0, separator) !== expectedHrp) return false;
  const alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  const data = [];
  for (const character of lower.slice(separator + 1)) {
    const value = alphabet.indexOf(character);
    if (value < 0) return false;
    data.push(value);
  }
  const expandedHrp = [];
  for (const character of expectedHrp) expandedHrp.push(character.charCodeAt(0) >>> 5);
  expandedHrp.push(0);
  for (const character of expectedHrp) expandedHrp.push(character.charCodeAt(0) & 31);
  const checksum = bech32Polymod(expandedHrp.concat(data));
  const witnessVersion = data[0];
  if (witnessVersion > 16) return false;
  if (witnessVersion === 0 ? checksum !== 1 : checksum !== 0x2bc830a3) return false;
  const program = convertBech32Bits(data.slice(1, -6), 5, 8, false);
  if (!program || program.length < 20 || program.length > 40) return false;
  return witnessVersion !== 0 || program.length === 20 || program.length === 32;
}
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
];
function sha256Bytes(input) {
  const bytes = Array.from(input);
  const bitLength = BigInt(bytes.length) * 8n;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  bytes.push(0x80);
  while (bytes.length < paddedLength - 8) bytes.push(0);
  for (let shift = 56n; shift >= 0n; shift -= 8n) {
    bytes.push(Number((bitLength >> shift) & 0xffn));
  }

  const state = [
    0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,
    0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19
  ];
  const rotateRight = (value, bits) => (value >>> bits) | (value << (32 - bits));

  for (let offset = 0; offset < bytes.length; offset += 64) {
    const words = new Uint32Array(64);
    for (let i = 0; i < 16; i++) {
      const p = offset + i * 4;
      words[i] = ((bytes[p] << 24) | (bytes[p + 1] << 16) | (bytes[p + 2] << 8) | bytes[p + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const x = words[i - 15], y = words[i - 2];
      const sigma0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3);
      const sigma1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10);
      words[i] = (words[i - 16] + sigma0 + words[i - 7] + sigma1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = state;
    for (let i = 0; i < 64; i++) {
      const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choose + SHA256_ROUND_CONSTANTS[i] + words[i]) >>> 0;
      const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    state[0] = (state[0] + a) >>> 0;
    state[1] = (state[1] + b) >>> 0;
    state[2] = (state[2] + c) >>> 0;
    state[3] = (state[3] + d) >>> 0;
    state[4] = (state[4] + e) >>> 0;
    state[5] = (state[5] + f) >>> 0;
    state[6] = (state[6] + g) >>> 0;
    state[7] = (state[7] + h) >>> 0;
  }

  const digest = new Uint8Array(32);
  state.forEach((word, index) => {
    digest[index * 4] = word >>> 24;
    digest[index * 4 + 1] = (word >>> 16) & 0xff;
    digest[index * 4 + 2] = (word >>> 8) & 0xff;
    digest[index * 4 + 3] = word & 0xff;
  });
  return digest;
}
function base58CheckVersion(address) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  if (!/^[1-9A-HJ-NP-Za-km-z]{26,35}$/.test(address)) return null;
  let number = 0n;
  for (const character of address) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) return null;
    number = number * 58n + BigInt(digit);
  }
  const decoded = [];
  while (number > 0n) {
    decoded.push(Number(number & 0xffn));
    number >>= 8n;
  }
  decoded.reverse();
  const leadingZeros = (address.match(/^1*/) || [""])[0].length;
  const bytes = Array(leadingZeros).fill(0).concat(decoded);
  if (bytes.length !== 25) return null;
  const body = bytes.slice(0, 21);
  const checksum = sha256Bytes(sha256Bytes(body)).slice(0, 4);
  if (!checksum.every((byte, index) => byte === bytes[21 + index])) return null;
  return bytes[0];
}

function validCryptoAddress(currency, address) {
  if (!address || /\s/.test(address)) return false;
  if (currency === "BTC") {
    const version = base58CheckVersion(address);
    return version === 0x00 || version === 0x05 || validBech32Witness(address, "bc");
  }
  if (currency === "LTC") {
    const version = base58CheckVersion(address);
    return version === 0x30 || version === 0x32 || validBech32Witness(address, "ltc");
  }
  if (currency === "ETH") return /^0x[a-fA-F0-9]{40}$/.test(address);
  return false;
}

function utf8ByteLength(value) {
  return new TextEncoder().encode(String(value)).length;
}

function buildContentPayload() {
  const readRaw = (id) => {
    const element = $(id);
    return element ? String(element.type === "checkbox" ? element.checked : element.value) : "";
  };
  const read = (id) => readRaw(id).trim();
  const fail = (fieldId, error) => ({ error, fieldId });
  const missing = (fieldId, label) => ({
    missing: true,
    missingLabel: label || fieldId
  });
  const config = CONTENT_TYPES.find((item) => item.id === currentContentType) || CONTENT_TYPES[0];
  for (const field of config.fields) {
    if (field.required && !read(field.id)) return missing(field.id, field.label);
  }
  const urlResult = (id, title) => {
    const normalized = normalizeUrl(read(id));
    if (!normalized) return fail(id, "Introduce una dirección web válida.");
    const parsed = new URL(normalized);
    return {
      payload: normalized,
      summary: parsed.hostname,
      caption: normalized,
      status: title + " listo. El QR abrirá la dirección indicada."
    };
  };

  let payload = "", summary = "", caption = "", status = "Código QR generado correctamente.";
  switch (currentContentType) {
    case "url": return urlResult("targetUrl", "Enlace");
    case "dynamic": return urlResult("dynamicUrl", "Enlace dinámico");
    case "landing": return urlResult("landingUrl", "Página de destino");
    case "pdf": return urlResult("pdfUrl", "Enlace al PDF");

    case "text": {
      payload = readRaw("qrText");
      summary = "Texto · " + payload.length + " caracteres";
      caption = payload.length > 70 ? payload.slice(0, 67) + "…" : payload;
      status = "QR de texto listo. La información queda guardada dentro del código.";
      break;
    }

    case "vcard": {
      const first = read("vFirstName"), last = read("vLastName");
      const full = (first + " " + last).trim();
      const lines = [
        "BEGIN:VCARD", "VERSION:3.0",
        "N:" + escapeVCard(last) + ";" + escapeVCard(first) + ";;;",
        "FN:" + escapeVCard(full)
      ];
      if (read("vOrg")) lines.push("ORG:" + escapeVCard(readRaw("vOrg")));
      if (read("vTitle")) lines.push("TITLE:" + escapeVCard(readRaw("vTitle")));
      if (read("vPhone")) {
        const phone = normalizePhone(read("vPhone"), 7, 15);
        if (!phone) return fail("vPhone", "Escribe un teléfono válido, solo con números y separadores.");
        lines.push("TEL;TYPE=CELL:" + escapeVCard(phone.international));
      }
      if (read("vEmail")) {
        if (!validEmail(read("vEmail"))) return fail("vEmail", "Escribe un correo válido.");
        lines.push("EMAIL:" + escapeVCard(read("vEmail")));
      }
      if (read("vWebsite")) {
        const site = normalizeUrl(read("vWebsite"));
        if (!site) return fail("vWebsite", "Introduce una página web válida.");
        lines.push("URL:" + escapeVCard(site));
      }
      if (read("vAddress")) lines.push("ADR;TYPE=WORK:;;" + escapeVCard(readRaw("vAddress")) + ";;;;");
      lines.push("END:VCARD");
      payload = lines.join("\r\n");
      summary = full;
      caption = "Contacto: " + full;
      status = "vCard listo. El QR contiene la ficha del contacto.";
      break;
    }

    case "email": {
      const to = read("emailTo");
      if (!validEmail(to)) return fail("emailTo", "Escribe un correo destinatario válido.");
      const params = [];
      if (read("emailSubject")) params.push("subject=" + encodeURIComponent(readRaw("emailSubject")));
      if (read("emailBody")) params.push("body=" + encodeURIComponent(readRaw("emailBody")));
      payload = "mailto:" + to + (params.length ? "?" + params.join("&") : "");
      summary = to;
      caption = "Correo a " + to;
      status = "QR de correo listo. El envío se confirma desde la aplicación de correo.";
      break;
    }

    case "whatsapp": {
      const phone = normalizePhone(read("waPhone"), 8, 15, true);
      if (!phone) return fail("waPhone", "Escribe el número internacional con indicativo. Ejemplo: +57 300 123 4567.");
      payload = "https://wa.me/" + phone.digits;
      if (read("waMessage")) payload += "?text=" + encodeURIComponent(readRaw("waMessage"));
      summary = "WhatsApp · " + phone.international;
      caption = "WhatsApp " + phone.international;
      status = "QR de WhatsApp listo. Al escanearlo se abrirá la conversación.";
      break;
    }

    case "wifi": {
      const ssid = readRaw("wifiSsid");
      const security = read("wifiSecurity") || "WPA";
      const password = readRaw("wifiPassword");
      if (!["WPA", "WEP", "nopass"].includes(security)) return fail("wifiSecurity", "Selecciona un tipo de seguridad válido.");
      const ssidBytes = utf8ByteLength(ssid);
      if (!ssid || ssidBytes > 32) return fail("wifiSsid", "El nombre de la red debe tener entre 1 y 32 bytes UTF-8.");
      if (security === "WPA") {
        if (!password) return missing("wifiPassword", "la contraseña de la red");
        const passwordBytes = utf8ByteLength(password);
        if (!((passwordBytes >= 8 && passwordBytes <= 63) || /^[a-fA-F0-9]{64}$/.test(password))) {
          return fail("wifiPassword", "La contraseña WPA debe tener entre 8 y 63 bytes, o ser una clave hexadecimal de 64 caracteres.");
        }
      } else if (security === "WEP") {
        const passwordBytes = utf8ByteLength(password);
        if (!([5, 13].includes(passwordBytes) || ([10, 26].includes(password.length) && /^[a-fA-F0-9]+$/.test(password)))) {
          return fail("wifiPassword", "La clave WEP debe tener 5 o 13 caracteres, o 10 o 26 dígitos hexadecimales.");
        }
      } else if (password) {
        return fail("wifiPassword", "Una red sin contraseña debe dejar este campo vacío.");
      }
      payload = "WIFI:T:" + security + ";S:" + escapeWifi(ssid) + ";P:" + escapeWifi(password) + ";H:" + ($("wifiHidden").checked ? "true" : "false") + ";;";
      summary = "Wi-Fi · " + ssid;
      caption = "Red Wi-Fi: " + ssid;
      status = "QR Wi-Fi listo. Comprueba que los datos coincidan con tu router.";
      break;
    }

    case "phone": {
      const phone = normalizePhone(read("phoneNumber"), 7, 15);
      if (!phone) return fail("phoneNumber", "Escribe un teléfono válido de 7 a 15 dígitos.");
      payload = "tel:" + phone.international;
      summary = phone.international;
      caption = "Llamar a " + phone.international;
      status = "QR telefónico listo. El teléfono abrirá el marcador.";
      break;
    }

    case "sms": {
      const phone = normalizePhone(read("smsPhone"), 7, 15);
      if (!phone) return fail("smsPhone", "Escribe un teléfono válido de 7 a 15 dígitos.");
      payload = "SMSTO:" + phone.international + ":" + readRaw("smsMessage");
      summary = "SMS · " + phone.international;
      caption = "SMS a " + phone.international;
      status = "QR de SMS listo. El mensaje deberá confirmarse en el teléfono.";
      break;
    }

    case "calendar": {
      const startValue = read("eventStart"), endValue = read("eventEnd");
      const start = localDateToIcs(startValue), end = localDateToIcs(endValue);
      if (!start) return fail("eventStart", "Selecciona una fecha y hora de inicio válida.");
      if (!end) return fail("eventEnd", "Selecciona una fecha y hora final válida.");
      if (new Date(endValue).getTime() <= new Date(startValue).getTime()) {
        return fail("eventEnd", "La finalización debe ser posterior al inicio.");
      }
      const lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0",
        "PRODID:-//Toolbox Online//QR Creator//ES", "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT", "UID:" + Date.now() + "@toolbox-online",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"),
        "DTSTART:" + start, "DTEND:" + end,
        "SUMMARY:" + escapeCalendar(read("eventTitle"))
      ];
      if (read("eventLocation")) lines.push("LOCATION:" + escapeCalendar(readRaw("eventLocation")));
      if (read("eventDescription")) lines.push("DESCRIPTION:" + escapeCalendar(readRaw("eventDescription")));
      lines.push("END:VEVENT", "END:VCALENDAR");
      payload = lines.join("\r\n");
      summary = read("eventTitle");
      caption = "Evento: " + read("eventTitle");
      status = "QR de calendario listo. Un dispositivo compatible podrá agregar el evento.";
      break;
    }

    case "geo": {
      const latText = read("geoLat"), lngText = read("geoLng");
      const lat = Number(latText), lng = Number(lngText);
      if (!latText || !Number.isFinite(lat) || lat < -90 || lat > 90) return fail("geoLat", "La latitud debe estar entre -90 y 90.");
      if (!lngText || !Number.isFinite(lng) || lng < -180 || lng > 180) return fail("geoLng", "La longitud debe estar entre -180 y 180.");
      payload = "geo:" + lat + "," + lng;
      if (read("geoLabel")) payload += "?q=" + lat + "," + lng + "(" + encodeURIComponent(read("geoLabel")) + ")";
      summary = read("geoLabel") || (lat + ", " + lng);
      caption = "Ubicación: " + summary;
      status = "QR de geolocalización listo.";
      break;
    }

    case "crypto": {
      const currency = read("cryptoCurrency") || "BTC";
      const address = read("cryptoAddress");
      const amount = read("cryptoAmount");
      if (!["BTC", "ETH", "LTC"].includes(currency)) return fail("cryptoCurrency", "Selecciona una criptomoneda válida.");
      if (!validCryptoAddress(currency, address)) {
        return fail("cryptoAddress", "La dirección no tiene un formato válido para " + currency + ".");
      }
      if (amount) {
        const decimals = currency === "ETH" ? 18 : 8;
        const units = decimalToUnits(amount, decimals);
        if (units === null || BigInt(units) <= 0n) {
          return fail("cryptoAmount", "La cantidad debe ser mayor que cero y tener máximo " + decimals + " decimales.");
        }
      }
      if (currency === "BTC") {
        payload = "bitcoin:" + address + (amount ? "?amount=" + amount : "");
      } else if (currency === "LTC") {
        payload = "litecoin:" + address + (amount ? "?amount=" + amount : "");
      } else {
        const wei = amount ? decimalToUnits(amount, 18) : null;
        payload = "ethereum:" + address + (wei ? "?value=" + wei : "");
      }
      summary = currency + " · " + address.slice(0, 10) + "…";
      caption = "Recepción " + currency + ": " + address.slice(0, 18) + "…";
      status = "QR de criptomoneda listo. Verifica la dirección, la red y el destinatario antes de compartirlo.";
      break;
    }

    case "social": {
      const network = read("socialNetwork") || "instagram";
      const profile = read("socialProfile");
      const hosts = {
        instagram: ["instagram.com", "www.instagram.com", "m.instagram.com"],
        facebook: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.com"],
        tiktok: ["tiktok.com", "www.tiktok.com", "m.tiktok.com"],
        youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
        x: ["x.com", "www.x.com", "twitter.com", "www.twitter.com"],
        linkedin: ["linkedin.com", "www.linkedin.com"],
        telegram: ["t.me", "telegram.me", "www.telegram.me"]
      };
      const handleRules = {
        instagram: /^(?!.*\.\.)[A-Za-z0-9._]{1,30}$/,
        facebook: /^[A-Za-z0-9.]{5,50}$/,
        tiktok: /^(?!.*\.\.)[A-Za-z0-9._]{2,24}$/,
        youtube: /^[A-Za-z0-9._-]{3,30}$/,
        x: /^[A-Za-z0-9_]{1,15}$/,
        linkedin: /^[A-Za-z0-9-]{3,100}$/,
        telegram: /^[A-Za-z0-9_]{5,32}$/
      };
      if (!hosts[network]) return fail("socialNetwork", "Selecciona una red social válida.");
      const looksLikeUrl = /^(?:https?:\/\/|\/\/|www\.)/i.test(profile) ||
        /^(?:[a-z0-9-]+\.)+[a-z]{2,}[/:?#]/i.test(profile) ||
        hosts[network].includes(profile.toLowerCase());
      let url = "";
      if (looksLikeUrl) {
        url = normalizeUrl(profile);
        if (!url) return fail("socialProfile", "Introduce un enlace de perfil válido.");
        const parsed = new URL(url);
        if (!hosts[network].includes(parsed.hostname.toLowerCase())) {
          return fail("socialProfile", "El enlace no corresponde a la red social seleccionada.");
        }
        const segments = parsed.pathname.split("/").filter(Boolean);
        if (!segments.length || (segments.length === 1 && segments[0] === "@")) {
          return fail("socialProfile", "El enlace debe incluir un perfil o canal, no solo la página principal.");
        }
      } else {
        const handle = profile.replace(/^@/, "").trim();
        if (!handleRules[network].test(handle)) {
          return fail("socialProfile", "Escribe un usuario válido para la red social seleccionada.");
        }
        const paths = {
          instagram: "https://www.instagram.com/" + handle + "/",
          facebook: "https://www.facebook.com/" + handle,
          tiktok: "https://www.tiktok.com/@" + handle,
          youtube: "https://www.youtube.com/@" + handle,
          x: "https://x.com/" + handle,
          linkedin: "https://www.linkedin.com/in/" + handle,
          telegram: "https://t.me/" + handle
        };
        url = paths[network];
      }
      payload = url;
      summary = network.charAt(0).toUpperCase() + network.slice(1);
      caption = summary + ": " + url;
      status = "QR de redes sociales listo. El código abrirá el perfil indicado.";
      break;
    }

    default:
      return { missing: true, missingLabel: "los campos de esta modalidad" };
  }
  return { payload, summary, caption, status };
}

function renderContentTypePicker() {
  const grid = $("contentTypeGrid");
  closeContentTypeHelp();
  grid.innerHTML = "";

  CONTENT_TYPES.forEach((type) => {
    const card = document.createElement("div");
    card.className = "content-type-card";

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "content-type-option";
    selectButton.dataset.contentType = type.id;
    selectButton.setAttribute("aria-pressed", String(type.id === currentContentType));
    selectButton.classList.toggle("active", type.id === currentContentType);

    const icon = document.createElement("span");
    icon.className = "content-type-icon";
    icon.textContent = type.icon;

    const label = document.createElement("span");
    label.className = "content-type-label";
    label.textContent = type.label;

    selectButton.append(icon, label);
    selectButton.addEventListener("click", () => {
      closeContentTypeHelp();
      setContentType(type.id);
    });

    const helpButton = document.createElement("button");
    helpButton.type = "button";
    helpButton.className = "content-type-help-button";
    helpButton.textContent = "?";
    helpButton.setAttribute("aria-label", "¿Para qué sirve " + type.label + "?");
    helpButton.setAttribute("aria-expanded", "false");
    helpButton.setAttribute("aria-controls", "contentTypeHelpPanel");
    helpButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleContentTypeHelp(type, helpButton);
    });

    card.append(selectButton, helpButton);
    grid.appendChild(card);
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeTypeHelp) closeContentTypeHelp();
});

function renderContentFields(){
 const config=CONTENT_TYPES.find((item)=>item.id===currentContentType)||CONTENT_TYPES[0],container=$("contentFields");
 container.innerHTML="";
 config.fields.forEach((field)=>{
  const wrapper=document.createElement("div");wrapper.className="field content-field"+(field.full?" field-full":"");
  let input;
  if(field.type==="checkbox"){
   const checkboxLabel=document.createElement("label");checkboxLabel.className="content-checkbox-label";
   input=document.createElement("input");input.type="checkbox";input.id=field.id;input.name=field.id;
   checkboxLabel.append(input,document.createTextNode(field.label));wrapper.appendChild(checkboxLabel);wrapper.classList.add("checkbox-field");
  }else{
   const label=document.createElement("label");label.htmlFor=field.id;label.textContent=field.label+(field.required?" *":" (opcional)");wrapper.appendChild(label);
   if(field.type==="textarea"){input=document.createElement("textarea");input.rows=3;}
   else if(field.type==="select"){
    input=document.createElement("select");
    (field.options||[]).forEach((option)=>{const item=document.createElement("option");item.value=option[0];item.textContent=option[1];input.appendChild(item);});
    input.value=field.value||(field.options[0]&&field.options[0][0])||"";
   }else{input=document.createElement("input");input.type=field.type||"text";}
   input.id=field.id;input.name=field.id;if(field.placeholder)input.placeholder=field.placeholder;
   if(field.required)input.required=true;if(field.step)input.step=field.step;
   if(field.type==="number")input.inputMode="decimal";if(field.type==="email")input.autocomplete="email";if(field.type==="tel")input.autocomplete="tel";
   wrapper.appendChild(input);
  }
  const error=document.createElement("small");error.className="field-error";error.id=field.id+"Error";wrapper.appendChild(error);
  container.appendChild(wrapper);
 });
 $("contentTypeDescription").textContent=config.description;
 $("contentTypeNote").textContent=config.note;
 $("contentTypeName").textContent=config.label;
}
function setContentType(typeId){
 if(!CONTENT_TYPES.some((item)=>item.id===typeId))return;
 currentContentType=typeId;renderContentTypePicker();renderContentFields();updatePreview();
}
$("contentFields").addEventListener("input",updatePreview);
$("contentFields").addEventListener("change",updatePreview);

function setStatus(message, isError = false) {
  const status = $("qrStatus");
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function has3DOutput() {
  return currentMode === "3d";
}

function setMode(mode) {
  if (!["digital", "product", "3d"].includes(mode)) return;
  currentMode = mode;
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
  $("threeDOptions").classList.toggle("hidden", !wants3D);
  $("downloadStl").classList.toggle("hidden", !wants3D);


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
  const isPhysical = currentMode === "product" || currentMode === "3d";
  const productLabel = isPhysical ? ($("productName").value || $("productSku").value) : "";
  const raw = productLabel || ("qr-" + currentContentType + "-" + currentMode);
  const safe = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return safe || "codigo-qr";
}

function getQuietZone() {
  return has3DOutput() ? getDimensions().quiet : 4;
}

function escapeSvgText(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function buildQrSvg(matrix, quiet = 4, cell = 16, physicalMm = null, labelText = "") {
  const count = matrix.length;
  const qrSize = (count + quiet * 2) * cell;
  const label = String(labelText || "").trim();
  const labelHeight = label ? cell * 2.4 : 0;
  const viewHeight = qrSize + labelHeight;
  let path = "";

  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!matrix[row][col]) continue;
      const x = (col + quiet) * cell;
      const y = (row + quiet) * cell;
      path += "M" + x + " " + y + "h" + cell + "v" + cell + "h-" + cell + "z";
    }
  }

  const physicalWidth = physicalMm ? 'width="' + physicalMm + 'mm"' : 'width="' + qrSize + '"';
  const physicalHeight = physicalMm
    ? 'height="' + (physicalMm * viewHeight / qrSize).toFixed(2) + 'mm"'
    : 'height="' + viewHeight + '"';
  const labelSvg = label
    ? '<text x="' + (qrSize / 2) + '" y="' + (qrSize + cell * 1.65) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="' + (cell * 1.05) + '" font-weight="600" fill="#111" textLength="' + (qrSize - cell * 2) + '" lengthAdjust="spacingAndGlyphs">' + escapeSvgText(label) + '</text>'
    : "";
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + qrSize + " " + viewHeight + '" ' + physicalWidth + " " + physicalHeight + ' shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + path + '" fill="#111"/>' + labelSvg + "</svg>";
}

function show2DPreviewFallback() {
  if (!currentMatrix.length) return;
  $("preview3dPanel").classList.add("hidden");
  $("qrCard").classList.remove("hidden");
  $("qrPreview").innerHTML = buildQrSvg(currentMatrix, getQuietZone(), 12);
}

function updateModeLabels() {
  const isProduct = currentMode === "product";
  const wants3D = has3DOutput();
  const productLabel = $("productName").value.trim() || $("productSku").value.trim();
  $("qrProductName").textContent = productLabel;
  $("qrProductName").classList.toggle("hidden", !isProduct || !productLabel);

  if (wants3D) {
    const d = getDimensions();
    const side = (currentMatrix.length + d.quiet * 2) * d.module;
    $("physicalSummary").textContent = side.toFixed(1) + " × " + side.toFixed(1) + " mm";
  } else {
    $("physicalSummary").textContent = isProduct
      ? clampNumber($("printWidth").value, 10, 500, 35) + " mm de ancho"
      : "Digital";
  }
}

function clearQrOutput(message, isError = false) {
  currentPayload = "";
  currentCaption = "";
  currentContentSummary = "";
  currentMatrix = [];
  meshCache = null;
  stopAnimationLoop();
  $("emptyPreview").classList.remove("hidden");
  $("emptyPreview").textContent = message;
  $("qrCard").classList.add("hidden");
  $("preview3dPanel").classList.add("hidden");
  $("qrPreview").innerHTML = "";
  $("qrProductName").textContent = "";
  $("qrProductName").classList.add("hidden");
  $("destinationSummary").textContent = "Sin definir";
  $("qrResolution").textContent = "—";
  $("physicalSummary").textContent = has3DOutput() ? "Pendiente 3D" : currentMode === "product" ? "Pendiente" : "Digital";
  $("downloadPng").disabled = true;
  $("downloadSvg").disabled = true;
  $("downloadStl").disabled = true;
  $("copyUrl").disabled = true;
  setStatus(message, isError);
}

function updatePreview() {
  const result = buildContentPayload();
  currentPayload = result.payload || "";
  currentCaption = result.caption || "";
  currentContentSummary = result.summary || "";
  $("contentFields").querySelectorAll(".field").forEach((field) => field.classList.remove("invalid"));
  $("contentFields").querySelectorAll(".field-error").forEach((field) => field.textContent = "");

  if (!currentPayload) {
    const message = result.error || ("Completa " + (result.missingLabel || "los campos obligatorios") + " para generar el QR.");
    clearQrOutput(message, !!result.error);
    if (result.fieldId) {
      const input = $(result.fieldId);
      const wrapper = input && input.closest(".field");
      if (wrapper) {
        wrapper.classList.add("invalid");
        const error = $(result.fieldId + "Error");
        if (error) error.textContent = result.error || message;
      }
    }
    return;
  }

  if (typeof qrcode !== "function") {
    clearQrOutput("No se cargó la librería QR. Comprueba tu conexión e inténtalo de nuevo.", true);
    return;
  }

  try {
    const qr = qrcode(0, "M");
    if (/[^\x00-\x7F]/.test(currentPayload)) qr.addData(26, "ECI");
    qr.addData(currentPayload, "Byte");
    qr.make();
    const count = qr.getModuleCount();
    if (!Number.isInteger(count) || count < 1 || count > 177) {
      throw new Error("La librería QR devolvió una matriz fuera del rango permitido.");
    }

    currentMatrix = Array.from({ length: count }, (_, row) =>
      Array.from({ length: count }, (_, col) => !!qr.isDark(row, col))
    );
    if (!currentMatrix.length || currentMatrix.some((row) => row.length !== count)) {
      throw new Error("La matriz QR no tiene dimensiones válidas.");
    }

    $("emptyPreview").classList.add("hidden");
    $("destinationSummary").textContent = currentContentSummary || CONTENT_TYPES.find((item) => item.id === currentContentType).label;
    $("qrResolution").textContent = count + " × " + count;
    $("downloadPng").disabled = false;
    $("downloadSvg").disabled = false;
    $("copyUrl").disabled = false;

    if (has3DOutput()) {
      if (currentMatrix.length > MAX_3D_MATRIX_SIZE) {
        meshCache = null;
        $("downloadStl").disabled = true;
        updateModeLabels();
        show2DPreviewFallback();
        setStatus(
          "Este QR tiene " + currentMatrix.length + " módulos por lado. Para proteger el rendimiento, el modelo 3D/STL admite hasta " + MAX_3D_MATRIX_SIZE + " módulos. El QR sigue disponible en PNG y SVG; usa un enlace más corto o reduce el contenido para crear el STL.",
          true
        );
        return;
      }
      try {
        meshCache = buildSolidTriangles();
        if (!meshCache.triangles.length) throw new Error("La geometría 3D está vacía.");
        $("downloadStl").disabled = false;
      } catch (meshError) {
        console.error("QR 3D mesh:", meshError);
        meshCache = null;
        $("downloadStl").disabled = true;
        updateModeLabels();
        show2DPreviewFallback();
        setStatus("El QR se generó, pero no se pudo preparar el modelo 3D. Aún puedes descargar PNG o SVG.", true);
        return;
      }

      updateModeLabels();
      const rendered3D = render3D();
      if (rendered3D) {
        $("qrCard").classList.add("hidden");
        $("preview3dPanel").classList.remove("hidden");
        startAnimationLoop();
        setStatus(result.status + " Vista 3D lista para girar y exportar a STL.");
      } else {
        show2DPreviewFallback();
        setStatus("Este navegador no pudo mostrar la vista 3D. El QR 2D y la descarga STL siguen disponibles.", true);
      }
    } else {
      meshCache = null;
      stopAnimationLoop();
      $("preview3dPanel").classList.add("hidden");
      $("qrCard").classList.remove("hidden");
      $("qrPreview").innerHTML = buildQrSvg(currentMatrix, getQuietZone(), 12);
      $("downloadStl").disabled = true;
      updateModeLabels();
      setStatus(result.status);
    }
  } catch (error) {
    console.error("QR generation:", error);
    clearQrOutput("No se pudo generar este QR. Reduce el contenido o revisa los datos.", true);
  }
}

function downloadBlob(blob, filename) {
  if (!blob) {
    setStatus("No fue posible preparar el archivo para descargar.", true);
    return false;
  }
  try {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return true;
  } catch (error) {
    console.error("QR download:", error);
    setStatus("El navegador no permitió preparar la descarga.", true);
    return false;
  }
}

function downloadQr(type) {
  if (!currentMatrix.length || !currentPayload || !["png", "svg"].includes(type)) return;
  const quiet = getQuietZone();
  let physicalMm = null;
  if (currentMode === "product" && !has3DOutput()) {
    physicalMm = clampNumber($("printWidth").value, 10, 500, 35);
  } else if (has3DOutput()) {
    const dimensions = getDimensions();
    physicalMm = (currentMatrix.length + dimensions.quiet * 2) * dimensions.module;
  }

  const productLabel = currentMode === "product"
    ? ($("productName").value.trim() || $("productSku").value.trim())
    : "";
  const svgText = buildQrSvg(currentMatrix, quiet, 24, type === "svg" ? physicalMm : null, productLabel);
  const stem = getFileStem();

  if (type === "svg") {
    if (downloadBlob(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), stem + ".svg")) {
      setStatus(physicalMm
        ? "SVG preparado. El QR tiene un ancho físico de " + physicalMm + " mm."
        : "Archivo SVG vectorial preparado.");
    }
    return;
  }

  let objectUrl = "";
  try {
    const image = new Image();
    objectUrl = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml" }));
    image.onload = () => {
      const imageWidth = image.naturalWidth || image.width;
      const imageHeight = image.naturalHeight || image.height;
      if (!imageWidth || !imageHeight) {
        URL.revokeObjectURL(objectUrl);
        setStatus("No se pudo calcular el tamaño de la imagen PNG.", true);
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(imageWidth * 2);
      canvas.height = Math.ceil(imageHeight * 2);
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
        if (!blob) {
          setStatus("El navegador no pudo convertir el QR a PNG.", true);
          return;
        }
        if (downloadBlob(blob, stem + ".png")) setStatus("Archivo PNG preparado.");
      }, "image/png");
    };
    image.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setStatus("No se pudo convertir el QR a PNG.", true);
    };
    image.src = objectUrl;
  } catch (error) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    console.error("QR PNG:", error);
    setStatus("Ocurrió un error al preparar la imagen PNG.", true);
  }
}

function addTriangle(triangles, a, b, c) {
  triangles.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

function addQuad(triangles, a, b, c, d) {
  addTriangle(triangles, a, b, c);
  addTriangle(triangles, a, c, d);
}

function buildSolidTriangles() {
  const { module, base, raised, quiet } = getDimensions();
  const qrSize = currentMatrix.length;
  const gridSize = qrSize + quiet * 2;
  const triangles = [];
  const bevelMm = Math.min(module * .06, .12);
  const bevel = bevelMm / module;
  const point = (x, y, z) => [x * module, y * module, z];

  const cellPoints = (x, y, z) => [
    point(x + bevel, y, z),
    point(x + 1 - bevel, y, z),
    point(x + 1, y + bevel, z),
    point(x + 1, y + 1 - bevel, z),
    point(x + 1 - bevel, y + 1, z),
    point(x + bevel, y + 1, z),
    point(x, y + 1 - bevel, z),
    point(x, y + bevel, z)
  ];

  const fillOctagon = (points, z) => {
    const center = [
      points.reduce((sum, p) => sum + p[0], 0) / 8,
      points.reduce((sum, p) => sum + p[1], 0) / 8,
      z
    ];
    for (let i = 0; i < 8; i++) {
      addTriangle(triangles, center, points[i], points[(i + 1) % 8]);
    }
  };

  const addCornerRing = (x, y, z, points) => {
    const p0 = point(x, y, z);
    const p1 = point(x + 1, y, z);
    const p2 = point(x + 1, y + 1, z);
    const p3 = point(x, y + 1, z);
    addTriangle(triangles, p0, points[0], points[7]);
    addTriangle(triangles, p1, points[2], points[1]);
    addTriangle(triangles, p2, points[4], points[3]);
    addTriangle(triangles, p3, points[6], points[5]);
  };

  const isRaised = (gridX, gridY) => {
    const row = gridY - quiet;
    const col = gridX - quiet;
    return row >= 0 && row < qrSize && col >= 0 && col < qrSize && !!currentMatrix[row][col];
  };

  // The underside is one continuous base. The upper base is left open only
  // beneath raised modules, so diagonal QR modules cannot create edge-only contacts.
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const a = point(x, y, 0);
      const b = point(x + 1, y, 0);
      const c = point(x + 1, y + 1, 0);
      const d = point(x, y + 1, 0);
      addQuad(triangles, a, b, c, d);

      const topBase = cellPoints(x, y, base);
      addCornerRing(x, y, base, topBase);
      if (!isRaised(x, y)) fillOctagon(topBase, base);
    }
  }

  // Raised octagonal modules. Shared walls between adjacent raised modules
  // are omitted; small corner bevels separate diagonally touching modules.
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (!isRaised(x, y)) continue;
      const lower = cellPoints(x, y, base);
      const upper = cellPoints(x, y, base + raised);
      fillOctagon(upper, base + raised);

      for (let side = 0; side < 8; side++) {
        if (side === 0 && isRaised(x, y - 1)) continue;
        if (side === 2 && isRaised(x + 1, y)) continue;
        if (side === 4 && isRaised(x, y + 1)) continue;
        if (side === 6 && isRaised(x - 1, y)) continue;
        addQuad(
          triangles,
          lower[side],
          lower[(side + 1) % 8],
          upper[(side + 1) % 8],
          upper[side]
        );
      }
    }
  }

  // External vertical walls of the base. Their upper edges use the same
  // bevel vertices as the top surface; their lower edges remain unsplit.
  const addOuterWall = (lowerA, lowerB, upperA, upperB, upperMid1, upperMid2) => {
    const polygon = [lowerA, lowerB, upperB, upperMid2, upperMid1, upperA];
    for (let i = 1; i < polygon.length - 1; i++) {
      addTriangle(triangles, polygon[0], polygon[i], polygon[i + 1]);
    }
  };

  for (let i = 0; i < gridSize; i++) {
    const north = cellPoints(i, 0, base);
    const south = cellPoints(i, gridSize - 1, base);
    const east = cellPoints(gridSize - 1, i, base);
    const west = cellPoints(0, i, base);

    addOuterWall(
      point(i, 0, 0), point(i + 1, 0, 0),
      point(i, 0, base), point(i + 1, 0, base),
      north[0], north[1]
    );
    addOuterWall(
      point(i, gridSize, 0), point(i + 1, gridSize, 0),
      point(i, gridSize, base), point(i + 1, gridSize, base),
      south[5], south[4]
    );
    addOuterWall(
      point(gridSize, i, 0), point(gridSize, i + 1, 0),
      point(gridSize, i, base), point(gridSize, i + 1, base),
      east[2], east[3]
    );
    addOuterWall(
      point(0, i, 0), point(0, i + 1, 0),
      point(0, i, base), point(0, i + 1, base),
      west[7], west[6]
    );
  }

  const mesh = {
    triangles,
    width: gridSize * module,
    height: gridSize * module,
    totalHeight: base + raised,
    base,
    raised,
    bevel: bevelMm
  };

  // Compact orientation pass: typed adjacency arrays avoid one object per face edge.
  const faceCount = triangles.length / 9;
  const maximumVertices = faceCount * 3 + 1;
  const vertexIds = new Map();
  let nextVertexId = 0;
  const vertexIdAt = (offset) => {
    const x = Math.round(triangles[offset] * 1e6);
    const y = Math.round(triangles[offset + 1] * 1e6);
    const z = Math.round(triangles[offset + 2] * 1e6);
    const key = x + "," + y + "," + z;
    let id = vertexIds.get(key);
    if (id === undefined) {
      id = nextVertexId++;
      vertexIds.set(key, id);
    }
    return id;
  };

  const adjacency = new Uint32Array(faceCount * 3);
  adjacency.fill(0xffffffff);
  const sameDirection = new Uint8Array(faceCount * 3);
  const edgeMap = new Map();
  const pairedFlag = 0x80000000;

  for (let face = 0; face < faceCount; face++) {
    const offset = face * 9;
    const ids = [vertexIdAt(offset), vertexIdAt(offset + 3), vertexIdAt(offset + 6)];
    for (let edge = 0; edge < 3; edge++) {
      const from = ids[edge], to = ids[(edge + 1) % 3];
      const minimum = Math.min(from, to), maximum = Math.max(from, to);
      const key = minimum * maximumVertices + maximum;
      const direction = from < to ? 1 : 0;
      const edgeSlot = face * 3 + edge;
      const code = edgeSlot * 2 + direction;
      const previous = edgeMap.get(key);
      if (previous === undefined) {
        edgeMap.set(key, code);
        continue;
      }
      if (previous >= pairedFlag) {
        throw new Error("La malla 3D contiene una arista compartida por más de dos caras.");
      }
      const previousSlot = Math.floor(previous / 2);
      const previousFace = Math.floor(previousSlot / 3);
      const previousDirection = previous % 2;
      adjacency[previousSlot] = face;
      adjacency[edgeSlot] = previousFace;
      const same = previousDirection === direction ? 1 : 0;
      sameDirection[previousSlot] = same;
      sameDirection[edgeSlot] = same;
      edgeMap.set(key, previous + pairedFlag);
    }
  }

  for (const encoded of edgeMap.values()) {
    if (encoded < pairedFlag) {
      throw new Error("La malla 3D contiene una arista abierta.");
    }
  }

  const flips = new Int8Array(faceCount);
  const queue = new Int32Array(faceCount);
  for (let start = 0; start < faceCount; start++) {
    if (flips[start]) continue;
    let head = 0, tail = 0;
    flips[start] = 1;
    queue[tail++] = start;
    while (head < tail) {
      const current = queue[head++];
      const currentOffset = current * 3;
      for (let edge = 0; edge < 3; edge++) {
        const slot = currentOffset + edge;
        const neighbor = adjacency[slot];
        if (neighbor === 0xffffffff) throw new Error("La malla 3D tiene una arista sin pareja.");
        const expected = sameDirection[slot] ? -flips[current] : flips[current];
        if (flips[neighbor] === 0) {
          flips[neighbor] = expected;
          queue[tail++] = neighbor;
        } else if (flips[neighbor] !== expected) {
          throw new Error("La orientación de la malla 3D no es coherente.");
        }
      }
    }
  }

  for (let face = 0; face < faceCount; face++) {
    if (flips[face] < 0) {
      const offset = face * 9;
      for (let axis = 0; axis < 3; axis++) {
        const second = triangles[offset + 3 + axis];
        triangles[offset + 3 + axis] = triangles[offset + 6 + axis];
        triangles[offset + 6 + axis] = second;
      }
    }
  }

  // Reflect Y and ensure that all exterior normals point away from the solid.
  let signedVolume = 0;
  for (let offset = 0; offset < triangles.length; offset += 9) {
    const ax = triangles[offset], ay = mesh.height - triangles[offset + 1], az = triangles[offset + 2];
    const bx = triangles[offset + 3], by = mesh.height - triangles[offset + 4], bz = triangles[offset + 5];
    const cx = triangles[offset + 6], cy = mesh.height - triangles[offset + 7], cz = triangles[offset + 8];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) < 1e-9) {
      throw new Error("La malla 3D contiene triángulos degenerados.");
    }
    signedVolume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  if (!Number.isFinite(signedVolume) || Math.abs(signedVolume) < 1e-8) {
    throw new Error("La malla 3D tiene un volumen inválido.");
  }
  if (signedVolume < 0) {
    for (let offset = 0; offset < triangles.length; offset += 9) {
      for (let axis = 0; axis < 3; axis++) {
        const second = triangles[offset + 3 + axis];
        triangles[offset + 3 + axis] = triangles[offset + 6 + axis];
        triangles[offset + 6 + axis] = second;
      }
    }
  }
  mesh.triangles = new Float32Array(triangles);

  return mesh;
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
    if (Object.values(renderer.attributes).some((location) => location < 0)) {
      throw new Error("El navegador no expuso todos los atributos necesarios para dibujar el modelo.");
    }
    if (Object.values(renderer.uniforms).some((location) => location === null)) {
      throw new Error("El navegador no expuso todos los parámetros necesarios para dibujar el modelo.");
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
      show2DPreviewFallback();
      setStatus("La vista 3D perdió el contexto gráfico. Se muestra el QR 2D mientras el navegador la recupera.", true);
    });
    canvas.addEventListener("webglcontextrestored", () => {
      webglRenderer = null;
      if (render3D()) {
        $("qrCard").classList.add("hidden");
        $("preview3dPanel").classList.remove("hidden");
        setStatus("La vista 3D se recuperó correctamente.");
        if (autoRotateEnabled) startAnimationLoop();
      } else {
        show2DPreviewFallback();
        setStatus("No fue posible recuperar la vista 3D. El QR 2D y el archivo STL siguen disponibles.", true);
      }
    });
    return renderer;
  } catch (error) {
    console.error("QR WebGL:", error);
    return null;
  }
}

function uploadWebGLMesh(mesh) {
  if (!webglRenderer || !mesh) return;
  const gl = webglRenderer.gl;
  const triangles = mesh.triangles;
  const positions = new Float32Array(triangles.length);
  const normals = new Float32Array(triangles.length);
  const colors = new Float32Array(triangles.length);

  const colorForFace = (normalZ, averageZ) => {
    if (normalZ > .7) {
      return averageZ > mesh.base + mesh.raised * .55
        ? [0.149, 0.208, 0.176]
        : [0.961, 0.953, 0.918];
    }
    if (normalZ < -.7) return [0.31, 0.37, 0.28];
    return [0.443, 0.51, 0.40];
  };

  for (let offset = 0; offset < triangles.length; offset += 9) {
    const ax = triangles[offset] - mesh.width / 2;
    const ay = mesh.height / 2 - triangles[offset + 1];
    const az = triangles[offset + 2] - mesh.totalHeight / 2;
    const bx = triangles[offset + 3] - mesh.width / 2;
    const by = mesh.height / 2 - triangles[offset + 4];
    const bz = triangles[offset + 5] - mesh.totalHeight / 2;
    const cx = triangles[offset + 6] - mesh.width / 2;
    const cy = mesh.height / 2 - triangles[offset + 7];
    const cz = triangles[offset + 8] - mesh.totalHeight / 2;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    const normal = [nx / length, ny / length, nz / length];
    const color = colorForFace(normal[2], (triangles[offset + 2] + triangles[offset + 5] + triangles[offset + 8]) / 3);

    for (const vertexOffset of [offset, offset + 3, offset + 6]) {
      const x = vertexOffset === offset ? ax : vertexOffset === offset + 3 ? bx : cx;
      const y = vertexOffset === offset ? ay : vertexOffset === offset + 3 ? by : cy;
      const z = vertexOffset === offset ? az : vertexOffset === offset + 3 ? bz : cz;
      positions[vertexOffset] = x;
      positions[vertexOffset + 1] = y;
      positions[vertexOffset + 2] = z;
      normals[vertexOffset] = normal[0];
      normals[vertexOffset + 1] = normal[1];
      normals[vertexOffset + 2] = normal[2];
      colors[vertexOffset] = color[0];
      colors[vertexOffset + 1] = color[1];
      colors[vertexOffset + 2] = color[2];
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
  if (!has3DOutput() || !currentMatrix.length || currentMatrix.length > MAX_3D_MATRIX_SIZE) return false;
  try {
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
      if (!webglRenderer) return false;
    }

    const renderer = webglRenderer;
    const gl = renderer.gl;
    if (gl.isContextLost && gl.isContextLost()) return false;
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
    return true;
  } catch (error) {
    console.error("QR 3D render:", error);
    stopAnimationLoop();
    webglRenderer = null;
    return false;
  }
}

function startAnimationLoop() {
  if (animationFrame || !webglRenderer || !has3DOutput() || !currentMatrix.length || currentMatrix.length > MAX_3D_MATRIX_SIZE || !autoRotateEnabled) return;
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
      if (!render3D()) {
        stopAnimationLoop();
        show2DPreviewFallback();
        setStatus("La vista 3D dejó de estar disponible. El QR 2D y el archivo STL siguen disponibles.", true);
        return;
      }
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
  if (!has3DOutput() || !currentMatrix.length || !currentPayload) return;
  if (currentMatrix.length > MAX_3D_MATRIX_SIZE) {
    setStatus("Este QR supera el límite de " + MAX_3D_MATRIX_SIZE + " módulos para exportar STL. El QR digital sigue disponible en PNG/SVG.", true);
    return;
  }
  try {
    if (!meshCache) meshCache = buildSolidTriangles();
    const triangles = meshCache.triangles;
    const triangleCount = triangles.length / 9;
    if (!triangleCount || !Number.isInteger(triangleCount)) throw new Error("La malla está vacía o tiene dimensiones incorrectas.");
    const buffer = new ArrayBuffer(84 + triangleCount * 50);
    const view = new DataView(buffer);
    new Uint8Array(buffer, 0, 32).set(new TextEncoder().encode("Toolbox Online - QR Creator 3D"));
    view.setUint32(80, triangleCount, true);

    let offset = 84;
    for (let i = 0; i < triangles.length; i += 9) {
      const ax = triangles[i], ay = meshCache.height - triangles[i + 1], az = triangles[i + 2];
      const bx = triangles[i + 3], by = meshCache.height - triangles[i + 4], bz = triangles[i + 5];
      const cx = triangles[i + 6], cy = meshCache.height - triangles[i + 7], cz = triangles[i + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz);
      if (length < 1e-9) throw new Error("La geometría contiene una cara degenerada.");
      for (const value of [nx / length, ny / length, nz / length, ax, ay, az, bx, by, bz, cx, cy, cz]) {
        view.setFloat32(offset, value, true);
        offset += 4;
      }
      view.setUint16(offset, 0, true);
      offset += 2;
    }
    if (offset !== buffer.byteLength) throw new Error("El tamaño binario STL no coincide con el número de caras.");

    if (downloadBlob(new Blob([buffer], { type: "model/stl" }), getFileStem() + "-qr-3d.stl")) {
      setStatus("Modelo STL binario generado. La malla está cerrada y lista para un laminador compatible.");
    }
  } catch (error) {
    console.error("STL generation:", error);
    setStatus("No se pudo generar un STL válido. Revisa las medidas del modelo e inténtalo de nuevo.", true);
  }
}

$("copyUrl").addEventListener("click", async () => {
  if (!currentPayload) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(currentPayload);
      setStatus("Contenido del QR copiado al portapapeles.");
      return;
    }
    throw new Error("Clipboard API no disponible en este contexto.");
  } catch (error) {
    const fallback = document.createElement("textarea");
    fallback.value = currentPayload;
    fallback.setAttribute("readonly", "");
    fallback.style.position = "fixed";
    fallback.style.opacity = "0";
    fallback.style.pointerEvents = "none";
    document.body.appendChild(fallback);
    fallback.select();
    fallback.setSelectionRange(0, fallback.value.length);
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (copyError) {
      console.warn("Clipboard fallback:", copyError);
    }
    fallback.remove();
    setStatus(
      copied
        ? "Contenido del QR copiado al portapapeles."
        : "El navegador bloqueó la copia automática. Selecciona y copia el contenido desde el QR.",
      !copied
    );
  }
});

$("downloadPng").addEventListener("click", () => downloadQr("png"));
$("downloadSvg").addEventListener("click", () => downloadQr("svg"));
$("downloadStl").addEventListener("click", downloadStl);
["productName","productSku","printWidth"].forEach((id) => {
  $(id).addEventListener("input", () => {
    updateModeLabels();
  });
});

["moduleMm","baseMm","raisedMm","quietZone"].forEach((id) => {
  $(id).addEventListener("input", () => {
    if (has3DOutput() && currentPayload && currentMatrix.length <= MAX_3D_MATRIX_SIZE) {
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
  if (!has3DOutput() || !currentMatrix.length) return;
  if (currentMatrix.length > MAX_3D_MATRIX_SIZE) {
    show2DPreviewFallback();
    return;
  }
  if (!render3D()) {
    show2DPreviewFallback();
    setStatus("La vista 3D no está disponible en este momento. El QR 2D y el STL siguen disponibles.", true);
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopAnimationLoop();
  else if (has3DOutput() && currentMatrix.length <= MAX_3D_MATRIX_SIZE && autoRotateEnabled) startAnimationLoop();
});

renderContentTypePicker();
renderContentFields();
updateRotationButton();
setMode("digital");
