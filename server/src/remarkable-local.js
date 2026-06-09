import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { Client } from "ssh2";

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      ...options
    });
    const timeoutMs = options.timeoutMs || 15000;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`${command} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${command} exited with ${code}: ${stderr || stdout}`));
      }
    });
  });
}

function remote(config) {
  return `${config.user}@${config.host}`;
}

function sshArgs(config, command) {
  return [...config.sshOptions, "-o", "BatchMode=yes", remote(config), command];
}

function scpArgs(config, localPath, remotePath) {
  return [...config.sshOptions, "-o", "BatchMode=yes", localPath, `${remote(config)}:${remotePath}`];
}

function connectWithPassword(config) {
  return new Promise((resolve, reject) => {
    const client = new Client();
    client
      .on("ready", () => resolve(client))
      .on("error", reject)
      .connect({
        host: config.host,
        username: config.user,
        password: config.password,
        readyTimeout: 8000
      });
  });
}

async function runSsh(config, command) {
  if (!config.password) {
    return run("ssh", sshArgs(config, command));
  }

  const client = await connectWithPassword(config);
  try {
    return await new Promise((resolve, reject) => {
      client.exec(command, (error, stream) => {
        if (error) {
          reject(error);
          return;
        }

        let stdout = "";
        let stderr = "";
        stream.on("data", (chunk) => {
          stdout += chunk;
        });
        stream.stderr.on("data", (chunk) => {
          stderr += chunk;
        });
        stream.on("close", (code) => {
          if (code === 0) {
            resolve({ stdout, stderr });
          } else {
            reject(new Error(`ssh command exited with ${code}: ${stderr || stdout}`));
          }
        });
      });
    });
  } finally {
    client.end();
  }
}

async function uploadFile(config, localPath, remotePath) {
  if (!config.password) {
    await run("scp", scpArgs(config, localPath, remotePath));
    return;
  }

  const client = await connectWithPassword(config);
  try {
    await new Promise((resolve, reject) => {
      client.sftp((error, sftp) => {
        if (error) {
          reject(error);
          return;
        }
        sftp.fastPut(localPath, remotePath, (putError) => {
          if (putError) {
            reject(putError);
          } else {
            resolve();
          }
        });
      });
    });
  } finally {
    client.end();
  }
}

function nowMs() {
  return String(Date.now());
}

function sanitizeName(name) {
  return String(name || "Untitled")
    .replace(/[\u0000-\u001f/\\:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "Untitled";
}

async function writeJson(filePath, data) {
  await fs.writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

async function ensureFolder(config, tmpDir) {
  const folderName = sanitizeName(config.targetFolderName);
  if (!folderName) {
    return "";
  }

  const escaped = folderName.replace(/'/g, "'\\''");
  const findCommand = `cd '${config.remoteXochitlPath}' && for f in *.metadata; do [ -e "$f" ] || continue; grep -q '"type"[[:space:]]*:[[:space:]]*"CollectionType"' "$f" && grep -q '"visibleName"[[:space:]]*:[[:space:]]*"${escaped}"' "$f" && printf '%s' "\${f%.metadata}" && exit 0; done`;
  const found = await runSsh(config, findCommand).catch(() => ({ stdout: "" }));

  if (found.stdout.trim()) {
    return found.stdout.trim();
  }

  const id = crypto.randomUUID();
  const metadata = {
    deleted: false,
    lastModified: nowMs(),
    lastOpened: "",
    lastOpenedPage: 0,
    metadatamodified: false,
    modified: false,
    parent: "",
    pinned: false,
    synced: false,
    type: "CollectionType",
    version: 1,
    visibleName: folderName
  };
  const content = {
    fileType: "",
    pageCount: 0
  };

  const metadataPath = path.join(tmpDir, `${id}.metadata`);
  const contentPath = path.join(tmpDir, `${id}.content`);
  await writeJson(metadataPath, metadata);
  await writeJson(contentPath, content);
  await uploadFile(config, metadataPath, `${config.remoteXochitlPath}/${id}.metadata`);
  await uploadFile(config, contentPath, `${config.remoteXochitlPath}/${id}.content`);

  return id;
}

export async function uploadPdf(config, { pdfPath, title, pageCount }) {
  const id = crypto.randomUUID();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "remarkable-local-"));

  try {
    const parent = await ensureFolder(config, tmpDir);
    const metadata = {
      deleted: false,
      lastModified: nowMs(),
      lastOpened: "",
      lastOpenedPage: 0,
      metadatamodified: false,
      modified: false,
      parent,
      pinned: false,
      synced: false,
      type: "DocumentType",
      version: 1,
      visibleName: sanitizeName(title)
    };
    const content = {
      dummyDocument: false,
      extraMetadata: {},
      fileType: "pdf",
      fontName: "",
      lastOpenedPage: 0,
      lineHeight: -1,
      margins: 100,
      pageCount: pageCount || 1,
      textAlignment: "justify",
      textScale: 1,
      transform: {}
    };

    const metadataPath = path.join(tmpDir, `${id}.metadata`);
    const contentPath = path.join(tmpDir, `${id}.content`);
    const pagedataPath = path.join(tmpDir, `${id}.pagedata`);

    await writeJson(metadataPath, metadata);
    await writeJson(contentPath, content);
    await fs.writeFile(pagedataPath, "");

    await uploadFile(config, pdfPath, `${config.remoteXochitlPath}/${id}.pdf`);
    await uploadFile(config, metadataPath, `${config.remoteXochitlPath}/${id}.metadata`);
    await uploadFile(config, contentPath, `${config.remoteXochitlPath}/${id}.content`);
    await uploadFile(config, pagedataPath, `${config.remoteXochitlPath}/${id}.pagedata`);

    if (config.restartXochitl) {
      await runSsh(config, "systemctl restart xochitl");
    }

    return { id, parent };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

export async function testConnection(config) {
  const result = await runSsh(config, `printf 'connected'; test -d '${config.remoteXochitlPath}'`);
  return {
    ok: true,
    stdout: result.stdout.trim(),
    stderr: result.stderr.trim()
  };
}
