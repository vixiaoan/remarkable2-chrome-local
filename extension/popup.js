const DEFAULT_SERVER_URL = "http://127.0.0.1:8787";
const titleEl = document.getElementById("pageTitle");
const statusEl = document.getElementById("status");
const sendButton = document.getElementById("sendButton");
const selectButton = document.getElementById("selectButton");
const startButton = document.getElementById("startButton");
const optionsButton = document.getElementById("optionsButton");
const managerButton = document.getElementById("managerButton");
const serviceDot = document.getElementById("serviceDot");
const serviceText = document.getElementById("serviceText");
const startCommandEl = document.getElementById("startCommand");
let serverUrl = DEFAULT_SERVER_URL;
const START_COMMAND = "cd /Users/yinyanan/文件/DevProject/remarkable2-chrome-local/server && npm start";

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
}

function normalizeServerUrl(value) {
  return String(value || DEFAULT_SERVER_URL).trim().replace(/\/+$/, "");
}

async function loadServerUrl() {
  const data = await chrome.storage.sync.get({ serverUrl: DEFAULT_SERVER_URL });
  serverUrl = normalizeServerUrl(data.serverUrl);
}

function setServiceState(online, message) {
  serviceDot.className = `dot ${online ? "online" : "offline"}`;
  serviceText.textContent = message;
  sendButton.disabled = !online;
  selectButton.disabled = !online;
  startButton.hidden = online;
}

async function checkService() {
  try {
    const response = await fetch(`${serverUrl}/health`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    setServiceState(true, `Service online: ${serverUrl}`);
    startCommandEl.hidden = true;
    return true;
  } catch (error) {
    setServiceState(false, `Service offline: ${serverUrl}`);
    startCommandEl.textContent = `Start service:\n${START_COMMAND}`;
    startCommandEl.hidden = false;
    return false;
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function extractPage() {
  const selection = window.getSelection()?.toString().trim();
  const source = selection
    ? `<p>${selection.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\n", "</p><p>")}</p>`
    : "";

  const article = document.querySelector("article");
  const main = document.querySelector("main");
  const contentRoot = article || main || document.body;

  const cloned = contentRoot.cloneNode(true);
  cloned.querySelectorAll("script, style, noscript, iframe, svg, canvas, nav, header, footer, form, button").forEach((node) => node.remove());

  return {
    title: document.title || location.hostname,
    url: location.href,
    content: source || cloned.innerHTML
  };
}

function startElementSelection(serverUrl) {
  if (window.__remarkableLocalSelecting) {
    return;
  }
  window.__remarkableLocalSelecting = true;

  const overlay = document.createElement("div");
  const hint = document.createElement("div");
  const style = document.createElement("style");
  let currentElement = null;

  style.textContent = `
    .remarkable-local-selection-box {
      position: fixed;
      z-index: 2147483646;
      pointer-events: none;
      border: 3px solid #111827;
      background: rgba(17, 24, 39, .08);
      box-shadow: 0 0 0 99999px rgba(255, 255, 255, .18);
    }
    .remarkable-local-selection-hint {
      position: fixed;
      top: 14px;
      right: 14px;
      z-index: 2147483647;
      max-width: 360px;
      padding: 10px 12px;
      border: 1px solid #c9d0d4;
      border-radius: 6px;
      color: #111827;
      background: #fff;
      font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      box-shadow: 0 10px 24px rgba(15, 23, 42, .18);
    }
  `;
  overlay.className = "remarkable-local-selection-box";
  hint.className = "remarkable-local-selection-hint";
  hint.textContent = "Click content to send. Press Esc to cancel.";
  document.documentElement.append(style, overlay, hint);

  function cleanHtml(element) {
    const cloned = element.cloneNode(true);
    cloned.querySelectorAll("script, style, noscript, iframe, svg, canvas, nav, header, footer, form, button").forEach((node) => node.remove());
    return cloned.innerHTML;
  }

  function cleanup() {
    window.__remarkableLocalSelecting = false;
    overlay.remove();
    hint.remove();
    style.remove();
    document.removeEventListener("mousemove", onMouseMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKeyDown, true);
  }

  function setMessage(message, type) {
    hint.textContent = message;
    hint.style.color = type === "error" ? "#b42318" : "#111827";
  }

  function pickContentElement(element) {
    let node = element;
    while (node && node !== document.body) {
      const rect = node.getBoundingClientRect();
      const text = node.textContent?.trim() || "";
      if (text.length > 120 && rect.width > 240 && rect.height > 80) {
        return node;
      }
      node = node.parentElement;
    }
    return element;
  }

  function moveOverlay(element) {
    const rect = element.getBoundingClientRect();
    overlay.style.left = `${Math.max(0, rect.left)}px`;
    overlay.style.top = `${Math.max(0, rect.top)}px`;
    overlay.style.width = `${Math.max(0, rect.width)}px`;
    overlay.style.height = `${Math.max(0, rect.height)}px`;
  }

  function onMouseMove(event) {
    const target = event.target;
    if (!(target instanceof Element) || target === overlay || target === hint) {
      return;
    }
    currentElement = pickContentElement(target);
    moveOverlay(currentElement);
  }

  async function onClick(event) {
    event.preventDefault();
    event.stopPropagation();

    if (!currentElement) {
      return;
    }

    setMessage("Sending selected content...");
    const title = currentElement.querySelector("h1, h2, h3")?.textContent?.trim() || document.title || location.hostname;
    const payload = {
      title,
      url: location.href,
      content: cleanHtml(currentElement)
    };

    try {
      const response = await fetch(`${serverUrl}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Send failed");
      }
      setMessage("Selected content sent to reMarkable.");
      setTimeout(cleanup, 1200);
    } catch (error) {
      setMessage(error.message, "error");
    }
  }

  function onKeyDown(event) {
    if (event.key === "Escape") {
      cleanup();
    }
  }

  document.addEventListener("mousemove", onMouseMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeyDown, true);
}

async function readCurrentPage() {
  const tab = await getActiveTab();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: extractPage
  });
  return result.result;
}

async function init() {
  await loadServerUrl();
  const tab = await getActiveTab();
  titleEl.textContent = tab.title || tab.url || "Current page";
  await checkService();
}

sendButton.addEventListener("click", async () => {
  sendButton.disabled = true;
  setStatus("Preparing page...");

  try {
    const page = await readCurrentPage();
    setStatus("Sending to local service...");

    const response = await fetch(`${serverUrl}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(page)
    });
    const data = await response.json();

    if (!response.ok || !data.ok) {
      throw new Error(data.error || "Send failed");
    }

    setStatus("Sent to reMarkable.", "success");
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    sendButton.disabled = false;
  }
});

selectButton.addEventListener("click", async () => {
  selectButton.disabled = true;
  setStatus("Select content on the page...");

  try {
    const tab = await getActiveTab();
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: startElementSelection,
      args: [serverUrl]
    });
    window.close();
  } catch (error) {
    setStatus(error.message, "error");
    selectButton.disabled = false;
  }
});

optionsButton.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

managerButton.addEventListener("click", () => {
  chrome.tabs.create({ url: serverUrl });
});

startButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(START_COMMAND);
    setStatus("Start command copied. Paste it into Terminal.", "success");
    startCommandEl.textContent = `Start service:\n${START_COMMAND}`;
    startCommandEl.hidden = false;
  } catch (error) {
    setStatus(error.message, "error");
  }
});

init().catch((error) => {
  setStatus(error.message, "error");
});
