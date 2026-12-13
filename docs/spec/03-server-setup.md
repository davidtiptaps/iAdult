iAdult 03 - Server Setup & Hosting

Pack position: 03. Inside this document, "Doc 2" means 04 Household & Users and "Doc 3"
means 05 Layout & Backend. Build the server foundations only: config and data folder,
migrations, health check, backup and restore, laptop auto-start, Tailscale setup, and the
Linux migration notes. Ask David before installing anything, and never use Tailscale
Funnel. When done, run the Finish Protocol in 00 and ask David for 04 - Household &
Users.
Prompt-ready brief for a coding AI. Covers how the iAdult server runs on a laptop today
and moves to a dedicated Linux home server later with no rewrite. Companion docs: Doc 2
(Household & Users) and Doc 3 (Layout & Backend Functions).

1. Goal

Build and document the iAdult server so that:
  1. It runs reliably on a laptop now (Windows 11 assumed; the setup must also work on
     macOS or Linux).
  2. It can be moved to a dedicated Linux home server later by copying one data folder
     and one config file, with no code changes.
  3. Phones reach it only over Tailscale. Nothing is exposed to the public internet.
  4. Data is safe: automatic backups, tested restore, versioned migrations.

2. Design principles

     Portable by default. No OS-specific code paths. All paths come from config. Use
      node:path , never hard-coded separators.
     One folder holds all state. Everything the server needs to restore itself lives in a
     single DATA_DIR : database, uploaded files, backups, and keys. Config lives in one
      .env file outside the repo.
     No Docker required on the laptop. Docker Desktop is heavy and can be blocked on
     locked-down Windows setups. The server must run with just Node. A Dockerfile
     and compose.yaml are provided as an optional path for the Linux server.
     Avoid native add-ons where possible. Prefer Node's built-in node:sqlite (Node
     22.5+) so no compiled binaries are needed, which avoids Windows Smart App Control
     and antivirus prompts. If you use better-sqlite3 , document that it ships a compiled

                                                                                                                                                                                                                                                            1 / 7
.node file and what to do if Windows blocks it.
Boring and observable. Structured logs, a /health endpoint, clear startup errors.

3. Stack (server side)

Concern         Choice
Runtime
HTTP            Node.js 22 LTS, TypeScript (strict), ESM
Database
                Fastify
Validation
                SQLite ( node:sqlite , fallback better-sqlite3 ),
Scheduler       WAL mode, Drizzle or Kysely for typed queries,
Push            SQL migrations checked into the repo
Static hosting
                Zod schemas shared with the web app
Logging         ( packages/shared )

                croner in-process

                web-push (VAPID)

                The server also serves the built PWA, so one
                process serves everything

                pino , JSON to a rotating file in DATA_DIR/logs
                plus pretty output in dev

                                                                                   2 / 7
4. Folder and config layout

iadult/              (git repo, can live anywhere)

apps/server apps/web packages/shared

DATA_DIR/            (default: Windows %USERPROFILE%\iAdultData, Linux
/var/lib/iadult)
                     (uploaded documents, content-addressed)
   db/iadult.sqlite  (nightly snapshots)
   files/            (VAPID keys, encryption key material)
   backups/
   keys/
   logs/

.env                 (kept next to the repo or in DATA_DIR, never
committed)

.env keys, with a committed .env.example :

DATA_DIR=
PORT=8787
BIND_ADDRESS=127.0.0.1
PUBLIC_URL=https://<machine>.<tailnet>.ts.net
VAPID_PUBLIC_KEY= / VAPID_PRIVATE_KEY= / VAPID_SUBJECT=
SESSION_SECRET=
BACKUP_KEEP_DAYS=30
TIMEZONE=
LOG_LEVEL=info

On first run the server creates DATA_DIR , generates missing secrets and VAPID keys,
runs migrations, and prints a one-time setup link (see Doc 2) to the console.

5. Networking with Tailscale

     The server binds to 127.0.0.1 and is published to the tailnet with tailscale serve ,
     which provides HTTPS with a real certificate on a MagicDNS name. This is required for
     iOS service workers and web push.
     Never use tailscale funnel (public exposure). Document this explicitly.
     Each person installs the Tailscale app on their phone and joins the tailnet. A second
     household member either joins the same tailnet (same Tailscale account or invited
     user) or receives a node share for the server machine only. Document both options.

                                                                                      3 / 7
     Because the address is the MagicDNS name, the machine's IP can change and
     moving to the Linux server later just means giving the new machine the same Tailscale
     name, or updating PUBLIC_URL and re-adding the app to the Home Screen.
     Add a startup check that logs a warning if the request Host is not the expected
      PUBLIC_URL host.

6. Running on the laptop (Windows 11 first)

Deliver a README section and scripts for each step.
  1. Prerequisites: Node 22 LTS, pnpm, Git, Tailscale.
  2. Install and build: pnpm install , pnpm build , pnpm --filter server start .
  3. Auto-start without extra installers: a PowerShell script scripts/windows/install-
     autostart.ps1 that registers a Task Scheduler task ("At log on" and "At startup" if
     admin), runs Node hidden, restarts on failure, and writes logs to DATA_DIR/logs . Do
     not require unsigned third-party service wrappers. Offer pm2 as an optional
     alternative.
  4. Laptop-specific hazards, each with a fix in the README:
           Sleep and lid close: set the power plan so the machine stays awake on AC power,
           or accept that the phone works offline and syncs later.
           Battery and heat: keep the process light (idle CPU near zero, scheduler wakes
           once a minute).
           Windows Update reboots: the task must start again on boot.
           Network changes: Tailscale reconnects on its own; the server must not depend on
           an IP.
           Firewall: no inbound rules are needed because Tailscale and localhost only.
  5. Tailscale: tailscale serve --bg https / http://127.0.0.1:8787 , then verify from
     the phone.
  6. Smoke test script scripts/verify.ps1 that checks: server healthy, DB migrated,
     VAPID keys present, Tailscale URL reachable, backup folder writable.

7. Backups and restore

     Nightly job (in-process scheduler) creates a consistent snapshot using SQLite's
     online backup, then copies new files, into DATA_DIR/backups/YYYY-MM-DD/ . Keep
      BACKUP_KEEP_DAYS days.

                                                                                                                                                                                                                                                            4 / 7
     Optional second destination ( BACKUP_MIRROR_DIR ), such as an external drive or a
     NAS share, copied after each run.
      iadult backup and iadult restore <folder> CLI commands. Restore refuses to
     run while the server is up and verifies a checksum manifest first.
     Test the restore in CI with a seeded database.
     Admin screen shows last backup time and size, and warns if the last success is more
     than 36 hours old.

8. Migrating to the Linux home server later

The migration must be a documented, tested runbook, not an afterthought.
  1. On the laptop: stop the server, run iadult backup , copy the backup folder and .env .
  2. On Linux: install Node 22 (or use the Docker image), clone the repo, create the
      iadult system user, place data in /var/lib/iadult , restore, start.
  3. Run iadult doctor , which checks schema version, file checksums, and that every
     file referenced in the database exists.
  4. Join the new machine to Tailscale. Give it the same MagicDNS name (rename or
     remove the old laptop node first) so phones keep working without re-install. If the
     name changes, update PUBLIC_URL .
  5. Re-subscribe push notifications if the origin changed (iOS ties them to the origin).
     The app shows a one-tap "re-enable notifications" banner when the subscription is
     rejected.
  6. Keep the laptop copy read-only for a week as a fallback.

Deliver both runtime options for Linux:
     systemd unit deploy/linux/iadult.service (dedicated user,
      ProtectSystem=strict , ReadWritePaths=/var/lib/iadult , Restart=on-failure ).
     Docker Dockerfile (multi-stage, non-root) and compose.yaml mounting
      /var/lib/iadult , with network_mode: host or a bound localhost port for Tailscale
     Serve.

Also add a Linux hardening checklist: unattended security updates, firewall allowing only
Tailscale, SSH over Tailscale only, disk encryption, UPS or safe shutdown, SMART disk
monitoring.

                                                                                                                                                                                                                                                            5 / 7
9. Updates and versioning

     Semantic versions. The server reports its version at /health .
     On startup, run pending migrations inside a transaction, after taking an automatic
     pre-migration backup.
     The PWA checks for a newer build and shows an "Update ready" toast, never reloading
     mid-edit.
     Server and client share an API version number; the server rejects incompatible old
     clients with a clear message.
      iadult update script: pull, install, build, backup, migrate, restart.

10. Security baseline

     Bind to localhost only; Tailscale is the sole entry.
     Strict CORS (same origin), security headers (CSP, X-Content-Type-Options ,
      Referrer-Policy ), rate limits on auth endpoints.
     Uploaded files are stored under random IDs, never served from guessable paths, and
     always sent with Content-Disposition and a safe type.
     Secrets only in .env and DATA_DIR/keys , with file permissions 600 on Linux.
     Optional encryption at rest for flagged-sensitive documents (details in Doc 3).
     No telemetry, no external calls except Tailscale and Web Push delivery to the browser
     vendors' push services.

11. Observability

      GET /health (public to the tailnet): version, uptime, DB ok, last backup, scheduler
     last tick, queue depth.
     Admin "System" screen in the app showing the same, plus recent errors.
     Optional daily "server digest" notification to the Owner when something is wrong
     (backup failed, disk below 10 percent).

12. Deliverables

     Working server that serves API and PWA from one process.

                                                                                                                                                                                                                                                            6 / 7
      docs/SETUP-WINDOWS.md , docs/SETUP-LINUX.md , docs/MIGRATE-LAPTOP-TO-
     LINUX.md , docs/BACKUP-RESTORE.md , docs/TAILSCALE.md .
     Scripts: Windows autostart and verify, Linux systemd unit, Dockerfile and compose,
     backup/restore/doctor CLI.
     Tests: migration up from empty and from the previous version, backup then restore
     round trip, config validation, health endpoint.

13. Acceptance criteria

     A fresh Windows 11 laptop with Node installed reaches a working app from an iPhone
     in under 30 minutes by following the README.
     After a reboot, the server is back without anyone logging in manually (or after log-on
     if only a user task is allowed, documented).
     A backup taken on Windows restores correctly on Linux, including all documents and
     custom fields.
      iadult doctor reports zero problems after migration.
     No port is open to anything except localhost; tailscale funnel is never used.

14. Prompt to give the coding AI

   Read this whole document. Before coding, list your assumptions and any decision
   you want me to make (for example node:sqlite versus better-sqlite3 ). Then
   implement in this order: config and data-dir bootstrap, migrations, health endpoint,
   static PWA hosting, Windows autostart scripts, backup/restore CLI, Linux systemd
   and Docker files, and finally the migration docs and doctor command. After each
   step, run the tests and show me how to verify it by hand.

                                                                                                                                                                                                                                                            7 / 7
