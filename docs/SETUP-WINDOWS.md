# Setup on Windows 11

Goal: a working app on an iPhone in under 30 minutes.

## 1. Prerequisites
Node.js 22 LTS or newer, Git, Tailscale (signed in). pnpm is only needed for developing (`pnpm check`); running the server does not need it.

## 2. Install and build
```powershell
git clone https://github.com/davidtiptaps/iAdult.git   # or use the existing folder
cd iAdult
pnpm install
pnpm build
```
Copy `.env.example` to `.env` and set `APP_ENV=prod` and `PUBLIC_URL` (see `docs/TAILSCALE.md`). Production data goes to `C:\iAdultData` unless `DATA_DIR` says otherwise.

## 3. Run
Development (what David uses today): double-click **Start iAdult Server.cmd**. It runs the dev server on 8787 and the web app on 5173 with data in `.data\`, and closing the window stops both.

Production-style, one process serving app and API:
```powershell
$env:APP_ENV='prod'; pnpm --filter @iadult/server start
```
Open http://127.0.0.1:8787.

## 4. Publish to your phone
Follow `docs/TAILSCALE.md` (`tailscale serve --bg 8787`), then run `scripts\verify.ps1`.

## 5. Start automatically (optional, off by default)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1 -WhatIf   # preview
powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1           # install
powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1 -Remove   # uninstall
```
It creates a Task Scheduler task that runs Node hidden, restarts it on failure, and appends output to `DATA_DIR\logs\service.log`. It starts **at log on**; from an administrator window it also starts **at startup**, so the server is back after a reboot even before anyone signs in. No third-party service wrapper is needed. `pm2` is an alternative (`npm i -g pm2`, `pm2 start apps/server/dist/server.js --name iadult`, `pm2 save`) but needs extra setup to start at boot on Windows, so the Task Scheduler route is the default.

## Laptop hazards and fixes

| Hazard | Fix |
|---|---|
| Sleep or lid close stops the server | Settings, System, Power: set "When plugged in, put my device to sleep after" to **Never**, and the lid action to **Do nothing** on AC. Or accept that the phone works offline and syncs when the laptop is awake. |
| Battery and heat | The server idles near 0% CPU and wakes once a minute. Keep the laptop plugged in and ventilated. |
| Windows Update reboots | With the autostart task the server returns after the reboot (at log on, or at startup when installed as admin). |
| Network changes | Tailscale reconnects by itself. iAdult never depends on an IP address. |
| Firewall | No inbound rule is needed: the server listens on localhost only and Tailscale makes the outbound connection. |
| Smart App Control or antivirus blocks a file | The server uses `better-sqlite3`, which ships one compiled file (`better_sqlite3.node`). If Windows blocks it, allow that file in Windows Security, Protection history, or run `pnpm rebuild better-sqlite3`. |

## Check
`scripts\verify.ps1` checks: server healthy, database migrated, VAPID keys present, Tailscale URL reachable, backup folder writable, last backup age.
