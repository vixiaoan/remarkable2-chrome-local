import express from "express";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, saveConfig, getConfigPath } from "./config.js";
import { createPdf } from "./pdf.js";
import { testConnection, uploadPdf } from "./remarkable-local.js";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "..", "public");
let config = loadConfig();

app.use(express.json({ limit: "20mb" }));
app.use(express.static(publicDir));

app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.get("/start-command", (req, res) => {
  res.json({
    ok: true,
    command: "cd /Users/yinyanan/文件/DevProject/remarkable2-chrome-local/server && npm start"
  });
});

app.get("/config", (req, res) => {
  const { password, ...publicConfig } = config;
  const safeConfig = { ...publicConfig, hasPassword: Boolean(password), configPath: getConfigPath() };
  res.json(safeConfig);
});

app.post("/config", (req, res) => {
  const currentPassword = config.password;
  const nextConfig = {
    ...config,
    host: String(req.body.host || "").trim() || config.host,
    user: String(req.body.user || "").trim() || config.user,
    targetFolderName: String(req.body.targetFolderName || "").trim() || config.targetFolderName,
    remoteXochitlPath: String(req.body.remoteXochitlPath || "").trim() || config.remoteXochitlPath,
    restartXochitl: Boolean(req.body.restartXochitl)
  };
  delete nextConfig.password;

  config = {
    ...saveConfig(nextConfig),
    password: currentPassword
  };
  const { password, ...publicConfig } = config;
  res.json({
    ok: true,
    config: { ...publicConfig, hasPassword: Boolean(password), configPath: getConfigPath() }
  });
});

app.post("/password", (req, res) => {
  const password = String(req.body.password || "");
  config = {
    ...config,
    password: password || undefined
  };
  res.json({ ok: true, hasPassword: Boolean(config.password) });
});

app.post("/test-connection", async (req, res) => {
  try {
    const result = await testConnection(config);
    res.json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

async function sendPage({ title, url, content }) {
  if (!content || typeof content !== "string") {
    throw new Error("content is required");
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "remarkable-send-"));
  const pdfPath = path.join(tmpDir, "page.pdf");

  try {
    const pdf = await createPdf({ title, url, content }, pdfPath);
    const upload = await uploadPdf(config, {
      pdfPath,
      title,
      pageCount: pdf.pageCount
    });

    return {
      ok: true,
      id: upload.id,
      parent: upload.parent,
      pdfSize: pdf.size,
      pageCount: pdf.pageCount
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

app.post("/send-test", async (req, res) => {
  try {
    const result = await sendPage({
      title: "Chrome Local Test",
      url: "",
      content: "<p>This is a test document from the reMarkable local sync manager.</p>"
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.post("/send", async (req, res) => {
  try {
    const result = await sendPage(req.body || {});
    res.json(result);
  } catch (error) {
    const status = error.message === "content is required" ? 400 : 500;
    res.status(status).json({ ok: false, error: error.message });
  }
});

app.listen(config.port, "127.0.0.1", () => {
  console.log(`reMarkable local sync server listening on http://127.0.0.1:${config.port}`);
  console.log(`config: ${getConfigPath()}`);
});
