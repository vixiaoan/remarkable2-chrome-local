# Send to reMarkable Local

Chrome extension + local server for sending the current browser page to a reMarkable 2 over local SSH.

This project does not use reMarkable Cloud. It writes PDF documents directly into the tablet's local `xochitl` storage.

## Requirements

- macOS with Node.js
- Chrome or Chromium
- reMarkable 2 with SSH access enabled
- SSH access from this Mac to the tablet

USB default host:

```bash
10.11.99.1
```

## Install

```bash
cd /Users/yinyanan/文件/DevProject/remarkable2-chrome-local/server
npm install
npx playwright install chromium
```

## Configure

Start once to create the config file:

```bash
npm start
```

Config path:

```text
~/.config/remarkable2-chrome-local/config.json
```

Default config:

```json
{
  "port": 8787,
  "host": "10.11.99.1",
  "user": "root",
  "targetFolderName": "Chrome",
  "restartXochitl": true,
  "sshOptions": ["-o", "ConnectTimeout=8"],
  "remoteXochitlPath": "/home/root/.local/share/remarkable/xochitl"
}
```

Using an SSH key is recommended.

## Run

```bash
cd /Users/yinyanan/文件/DevProject/remarkable2-chrome-local/server
npm start
```

## macOS background service

Install and start:

```bash
cp /Users/yinyanan/文件/DevProject/remarkable2-chrome-local/launchd/com.yinyanan.remarkable2-chrome-local.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.yinyanan.remarkable2-chrome-local.plist
launchctl enable gui/$(id -u)/com.yinyanan.remarkable2-chrome-local
launchctl kickstart -k gui/$(id -u)/com.yinyanan.remarkable2-chrome-local
```

Stop:

```bash
launchctl bootout gui/$(id -u)/com.yinyanan.remarkable2-chrome-local
```

Logs:

```text
/Users/yinyanan/文件/DevProject/remarkable2-chrome-local/logs/service.out.log
/Users/yinyanan/文件/DevProject/remarkable2-chrome-local/logs/service.err.log
```

Management page:

```text
http://127.0.0.1:8787/
```

The management page supports entering the reMarkable root password. The password is kept only in the running server process and is not written to `config.json`. Restarting the server clears it.

## Load the Chrome extension

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click "Load unpacked".
4. Select:

```text
/Users/yinyanan/文件/DevProject/remarkable2-chrome-local/extension
```

Extension settings:

- Open the extension popup and click "Settings".
- Configure the local service URL, reMarkable address, username, password, target folder, and xochitl path.
- The password is sent to the running local service only and is not stored by the extension.
- The popup shows local service status. If the service is offline, "Start service" copies the startup command for Terminal.

## Usage

1. Keep the local server running.
2. Connect to the reMarkable by USB or Wi-Fi.
3. Open a web page in Chrome.
4. Click the extension.
5. Choose one action:
   - "Send current page" sends selected text first, otherwise the page's main content.
   - "Select page content" lets you click a content block on the page and sends only that block.

In selection mode, press `Esc` to cancel.

## Notes

The server writes these files to `/home/root/.local/share/remarkable/xochitl/`:

- `{uuid}.pdf`
- `{uuid}.metadata`
- `{uuid}.content`
- `{uuid}.pagedata`

It then restarts `xochitl` by default so the new document appears on the tablet.
