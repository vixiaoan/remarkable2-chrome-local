import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const configDir = path.join(
  os.homedir(),
  ".config",
  "remarkable2-chrome-local",
);
const configPath = path.join(configDir, "config.json");

const defaultConfig = {
  port: 8787,
  host: "192.168.88.108",
  user: "root",
  targetFolderName: "Chrome",
  restartXochitl: true,
  sshOptions: ["-o", "ConnectTimeout=8"],
  remoteXochitlPath: "/home/root/.local/share/remarkable/xochitl",
};

export function getConfigPath() {
  return configPath;
}

export function loadConfig() {
  if (!fs.existsSync(configPath)) {
    fs.mkdirSync(configDir, { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2));
    return defaultConfig;
  }

  const userConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  return { ...defaultConfig, ...userConfig };
}

export function saveConfig(config) {
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  return config;
}
