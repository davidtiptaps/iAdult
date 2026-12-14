#!/bin/sh
# iadult update: pull, install, build, back up, restart (migrations run on start, after an automatic copy).
set -eu
APP=/opt/iadult
cd "$APP"
sudo -u iadult git pull --ff-only
sudo -u iadult pnpm install --frozen-lockfile
sudo -u iadult pnpm build
echo "== backup"; iadult backup
echo "== restart"; systemctl restart iadult
sleep 3; systemctl --no-pager --lines=5 status iadult || true
curl -fsS http://127.0.0.1:8787/health && echo
