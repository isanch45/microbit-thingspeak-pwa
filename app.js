const BAUD_RATE = 115200;
const MIN_INTERVAL_MS = 15000;
const MICROBIT_VENDOR_ID = 0x0D28;

let port = null;
let reader = null;
let keepReading = false;
let lastSendAt = 0;

const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const detailEl = $("detail");
const logEl = $("log");
const lastDataEl = $("lastData");
const lastSentDataEl = $("lastSentData");
const lastSentTimeEl = $("lastSentTime");
const lastSentStatusEl = $("lastSentStatus");
const apiKeyEl = $("apiKey");
const cloudModeEl = $("cloudMode");
const disableCloudEl = $("disableCloud");

function log(msg) {
  const stamp = new Date().toLocaleTimeString();
  logEl.textContent = (`[${stamp}] ${msg}\n` + logEl.textContent).slice(0,16000);
}

function setStatus(title, detail = "", kind = "") {
  statusEl.textContent = title;
  detailEl.textContent = detail;
  statusEl.className = "status " + kind;
}

function describeSerialConnectionError(err) {
  // Chrome hides the operating system's exact cause, so a port can be
  // unavailable for several reasons. Don't incorrectly blame the API key.
  const name = err?.name || "";
  const message = String(err?.message || err || "");
  if (name === "NetworkError" || /failed to open serial port/i.test(message)) {
    return {
      title: "No es pot obrir el port de la micro:bit",
      detail: "És possible que una altra aplicació faci servir el port USB. Tanca el connector de Windows, MakeCode, Thonny i les altres pestanyes de connexió sèrie; desconnecta i reconnecta la micro:bit, i torna a prémer «Connecta micro:bit». Si continua fallant, prova un altre cable o port USB."
    };
  }
  if (name === "InvalidStateError") {
    return {
      title: "El port ja està obert",
      detail: "La micro:bit pot estar connectada en una altra pestanya. Tanca les altres connexions, desconnecta-la i torna-la a connectar."
    };
  }
  if (name === "SecurityError" || name === "NotAllowedError") {
    return {
      title: "Accés al port sèrie bloquejat",
      detail: "Comprova els permisos de Chrome. Si és un Chromebook gestionat pel centre, la política del dispositiu pot impedir la connexió Web Serial."
    };
  }
  return { title: "Error connectant", detail: message };
}

function getApiKey() {
  return localStorage.getItem("thingspeakWriteKey") || "";
}

function renderCloudMode(message = "") {
  const active = Boolean(getApiKey());
  cloudModeEl.dataset.state = active ? "active" : "local";
  cloudModeEl.textContent = message || (active
    ? "Enviament al núvol activat."
    : "Mode local · enviament desactivat.");
  disableCloudEl.disabled = !active;
}

function loadApiKey() {
  apiKeyEl.value = getApiKey();
  renderCloudMode();
}

function saveApiKey() {
  const key = apiKeyEl.value.trim();
  if (!key) {
    renderCloudMode("Introdueix una Write API Key per activar l'enviament.");
    return false;
  }
  const oldKey = getApiKey();
  localStorage.setItem("thingspeakWriteKey", key);
  cloudChanged(oldKey,key);
  renderCloudMode();
  log("Write API Key desada en aquest dispositiu.");
  return true;
}

function disableCloud() {
  const oldKey = getApiKey();
  localStorage.removeItem("thingspeakWriteKey");
  cloudChanged(oldKey,"");
  apiKeyEl.value = "";
  renderCloudMode();
  log("Enviament a ThingSpeak desactivat.");
}

function isLikelyMicrobit(p) {
  try {
    const info = p.getInfo();
    return info && info.usbVendorId === MICROBIT_VENDOR_ID;
  } catch {
    return false;
  }
}

async function autoConnectGrantedPort() {
  if (!("serial" in navigator)) {
    setStatus(
      "Web Serial no disponible",
      "Obre aquesta app amb Chrome des d'una adreça HTTPS.",
      "err"
    );
    return;
  }

  try {
    const ports = await navigator.serial.getPorts();
    if (!ports.length) {
      setStatus(
        "Preparat",
        "Prem «Connecta micro:bit» i selecciona el port USB.",
        ""
      );
      return;
    }

    const preferred = ports.find(isLikelyMicrobit) || ports[0];
    log("S'ha trobat un port prèviament autoritzat. Intentant reconnectar…");
    await openPort(preferred);
  } catch (err) {
    const info = describeSerialConnectionError(err);
    setStatus(info.title, info.detail, "warn");
    log("Autoconnexió: " + err);
  }
}

async function requestAndConnect() {
  if (!("serial" in navigator)) {
    setStatus("Web Serial no disponible", "Cal Chrome compatible amb Web Serial i HTTPS.", "err");
    return;
  }

  try {
    const selected = await navigator.serial.requestPort();
    await openPort(selected);
  } catch (err) {
    if (err && err.name === "NotFoundError") {
      log("Selecció de port cancel·lada.");
      return;
    }
    const info = describeSerialConnectionError(err);
    setStatus(info.title, info.detail, "err");
    log("Connexió: " + err);
  }
}

async function openPort(selectedPort) {
  await disconnect(false);
  port = selectedPort;

  try {
    await port.open({ baudRate: BAUD_RATE });
  } catch (err) {
    // Pot passar si ja estava obert per una altra pestanya/app.
    port = null;
    throw err;
  }

  resetData();
  keepReading = true;
  window.MicrobitWakeLock?.setConnected(true);
  window.SensorDashboard?.beginSession();
  setStatus("✅ Micro:bit connectada", "Esperant dades per USB…", "ok");
  log("Port obert a 115200 baud.");

  const activePort = selectedPort;
  readLoop().catch((err) => {
    setStatus("Connexió interrompuda", String(err), "warn");
    log("Lectura: " + err);
  }).finally(() => {
    // No alliberis un bloqueig d'una connexió USB posterior.
    if (port === activePort) {
      keepReading = false;
      window.MicrobitWakeLock?.setConnected(false);
    }
  });
}

async function disconnect(showStatus = true) {
  keepReading = false;
  resetData();
  window.MicrobitWakeLock?.setConnected(false);

  try {
    if (reader) {
      await reader.cancel();
    }
  } catch {}

  try {
    if (reader) {
      reader.releaseLock();
    }
  } catch {}

  reader = null;

  try {
    if (port && port.readable) {
      await port.close();
    }
  } catch {}

  port = null;

  if (showStatus) {
    setStatus("Desconnectat", "Prem «Connecta micro:bit» per tornar-hi.", "");
    log("Port desconnectat.");
  }
}

async function readLoop() {
  const decoder = new TextDecoder();
  let buffer = "";
  let resync = true;

  while (port && port.readable && keepReading) {
    reader = port.readable.getReader();

    try {
      while (keepReading) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;

        buffer += decoder.decode(value, { stream: true });

        let idx;
        while ((idx = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, idx).replace(/\r/g, "").trim();
          buffer = buffer.slice(idx + 1);

          if (resync) {resync=false;continue;}
          if (line && line.length <= 512) await handleLine(line);
        }
        if (buffer.length > 512) {buffer="";resync=true;}
      }
    } finally {
      try { reader.releaseLock(); } catch {}
      reader = null;
    }
  }
}

function showLastSubmission(fields, timestamp, state) {
  if (!lastSentDataEl || !lastSentTimeEl || !lastSentStatusEl) return;
  lastSentDataEl.replaceChildren();
  fields.forEach(([name, value]) => {
    const row = document.createElement("div");
    const label = document.createElement("span");
    const val = document.createElement("strong");
    label.textContent = name;
    val.textContent = value;
    row.append(label, val);
    lastSentDataEl.append(row);
  });
  lastSentTimeEl.textContent = new Date(timestamp).toLocaleString("ca-ES");
  lastSentStatusEl.dataset.state = state === "confirmed" ? "sent" : state;
  lastSentStatusEl.textContent = state === "confirmed"
    ? "Entrada confirmada per ThingSpeak"
    : state === "error" ? "Error d'enviament" : "Enviant…";
}

async function handleLine(line) {
  if(!ingestProtocol(line)) {log("Trama descartada: "+line.slice(0,120));return;}
  lastDataEl.textContent = "Rebut: " + line;
  log("Rebut: " + line);
  if(port && keepReading) setStatus("Micro:bit connectada","Rebent dades per USB.","ok");
}

$("saveKey").addEventListener("click", saveApiKey);
disableCloudEl.addEventListener("click", disableCloud);

$("connect").addEventListener("click", requestAndConnect);
$("disconnect").addEventListener("click", () => disconnect(true));

navigator.serial?.addEventListener("disconnect", (event) => {
  if (port && event.target === port) {
    setStatus("Micro:bit desconnectada", "Torna-la a connectar.", "warn");
    log("El dispositiu USB s'ha desconnectat.");
    window.MicrobitWakeLock?.setConnected(false);
    port = null;
    keepReading=false;
    resetData();
  }
});

window.addEventListener("load", async () => {
  loadApiKey();

  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("service-worker.js");
    } catch (err) {
      log("Service worker no registrat: " + err);
    }
  }

  await autoConnectGrantedPort();
});