const DEFAULT_SERVER_URL = "http://127.0.0.1:8787";

const fields = {
  serverUrl: document.getElementById("serverUrl"),
  host: document.getElementById("host"),
  user: document.getElementById("user"),
  password: document.getElementById("password"),
  targetFolderName: document.getElementById("targetFolderName"),
  remoteXochitlPath: document.getElementById("remoteXochitlPath"),
  restartXochitl: document.getElementById("restartXochitl")
};
const statusEl = document.getElementById("status");

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = type;
}

function normalizeServerUrl(value) {
  return String(value || DEFAULT_SERVER_URL).trim().replace(/\/+$/, "");
}

async function getServerUrl() {
  const data = await chrome.storage.sync.get({ serverUrl: DEFAULT_SERVER_URL });
  return normalizeServerUrl(data.serverUrl);
}

async function request(path, options = {}) {
  const serverUrl = normalizeServerUrl(fields.serverUrl.value);
  const response = await fetch(`${serverUrl}${path}`, options);
  const data = await response.json();
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

async function savePasswordIfTyped() {
  if (!fields.password.value) {
    return;
  }
  await request("/password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: fields.password.value })
  });
  fields.password.value = "";
  fields.password.placeholder = "Password set for this server session";
}

async function loadConfig() {
  fields.serverUrl.value = await getServerUrl();

  try {
    const config = await request("/config");
    fields.host.value = config.host || "";
    fields.user.value = config.user || "";
    fields.targetFolderName.value = config.targetFolderName || "";
    fields.remoteXochitlPath.value = config.remoteXochitlPath || "";
    fields.restartXochitl.checked = Boolean(config.restartXochitl);
    fields.password.placeholder = config.hasPassword ? "Password set for this server session" : "Kept only in the running server";
    setStatus("Service is online.", "ok");
  } catch (error) {
    setStatus(`Service is offline or unreachable.\n${error.message}`, "error");
  }
}

document.getElementById("save").addEventListener("click", async () => {
  try {
    const serverUrl = normalizeServerUrl(fields.serverUrl.value);
    await chrome.storage.sync.set({ serverUrl });
    fields.serverUrl.value = serverUrl;

    const config = await request("/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        host: fields.host.value,
        user: fields.user.value,
        targetFolderName: fields.targetFolderName.value,
        remoteXochitlPath: fields.remoteXochitlPath.value,
        restartXochitl: fields.restartXochitl.checked
      })
    });
    await savePasswordIfTyped();
    setStatus(`Saved.\n${JSON.stringify(config.config, null, 2)}`, "ok");
  } catch (error) {
    setStatus(error.message, "error");
  }
});

document.getElementById("test").addEventListener("click", async () => {
  try {
    await savePasswordIfTyped();
    setStatus("Testing connection...");
    const data = await request("/test-connection", { method: "POST" });
    setStatus(`Connected.\n${JSON.stringify(data, null, 2)}`, "ok");
  } catch (error) {
    setStatus(error.message, "error");
  }
});

document.getElementById("openManager").addEventListener("click", () => {
  chrome.tabs.create({ url: normalizeServerUrl(fields.serverUrl.value) });
});

loadConfig();
