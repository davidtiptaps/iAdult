# Setup on a Linux home server

Debian/Ubuntu commands. Node 22 or newer. Nothing listens except `127.0.0.1`; Tailscale Serve is the only way in.

## Option A: systemd (recommended)
```sh
sudo useradd --system --home /var/lib/iadult --shell /usr/sbin/nologin iadult
sudo install -d -o iadult -g iadult -m 700 /var/lib/iadult
sudo git clone https://github.com/davidtiptaps/iAdult.git /opt/iadult
sudo chown -R iadult:iadult /opt/iadult
sudo npm install -g pnpm@12.29.0   # once, build tool only
cd /opt/iadult && sudo -u iadult pnpm install --frozen-lockfile && sudo -u iadult pnpm build
sudo install -d -m 755 /etc/iadult
sudo install -m 600 deploy/linux/iadult.env.example /etc/iadult/iadult.env   # then edit PUBLIC_URL
sudo install -m 755 deploy/linux/iadult /usr/local/bin/iadult
sudo cp deploy/linux/iadult.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now iadult
curl http://127.0.0.1:8787/health
sudo tailscale serve --bg 8787
```
The unit runs as the `iadult` user with `ProtectSystem=strict` and `ReadWritePaths=/var/lib/iadult`, and restarts on failure. Logs: `journalctl -u iadult` and `/var/lib/iadult/logs`.

Commands: `iadult backup`, `iadult restore <folder> [--replace]`, `iadult doctor`, `iadult update`.

## Option B: Docker (optional)
```sh
sudo install -d -m 700 -o 10001 -g 10001 /var/lib/iadult
export PUBLIC_URL=https://iadult.<tailnet>.ts.net
docker compose up -d --build
sudo tailscale serve --bg 8787
```
The image is multi-stage and runs as a non-root user. `compose.yaml` uses host networking so the server stays on the host's loopback. **These Docker files have not been built or run yet** (no Docker daemon was available when they were written); test with `docker compose build` before relying on them.

## Hardening checklist
- [ ] Unattended security updates (`sudo apt install unattended-upgrades`, `dpkg-reconfigure -plow unattended-upgrades`)
- [ ] Firewall allows only Tailscale: `sudo ufw default deny incoming; sudo ufw allow in on tailscale0; sudo ufw enable`
- [ ] SSH only over Tailscale (`tailscale up --ssh`, or bind sshd to the Tailscale address) and no password logins
- [ ] Full-disk encryption (LUKS), with a plan for entering the key after power loss
- [ ] UPS or safe shutdown on power loss (`apcupsd` or `nut`)
- [ ] SMART monitoring (`smartmontools`, `smartd` mail or notification on failure)
- [ ] `/etc/iadult/iadult.env` is mode 600; `/var/lib/iadult` is mode 700, owned by `iadult`
- [ ] A backup mirror on a different disk or machine (`BACKUP_MIRROR_DIR`)
