# Moving from the laptop to the Linux server

You copy **one data folder's backup and one settings file**. No code changes.

## On the laptop
1. Stop the server (close its window, or `Stop-ScheduledTask -TaskName 'iAdult Server'`).
2. `scripts\windows\iadult.cmd backup`, then note the newest folder in `C:\iAdultData\backups\`.
3. Copy that dated folder and your `.env` to a USB drive or with `scp`.
4. `tailscale serve reset` (stop publishing).

## On the Linux server
1. Install the server following `docs/SETUP-LINUX.md` up to, but not including, `systemctl enable --now`.
2. Put the copied `.env` values into `/etc/iadult/iadult.env`. Leave `DATA_DIR` out (the unit sets `/var/lib/iadult`). Keep `PUBLIC_URL` if the name stays the same.
3. Restore:
   ```sh
   sudo iadult restore /path/to/2026-12-14
   ```
   It verifies every checksum first. Then `sudo systemctl enable --now iadult`.
4. Run `iadult doctor`. The goal is **"Doctor found no problems."** It checks the schema version, that file names match their checksums, and the latest backup.
5. Tailscale: join the machine to the tailnet. To keep the phones untouched, give it the **same name** as the laptop's node: first remove the old laptop node in the admin console (Machines, the laptop, Remove) or rename it, then run `sudo tailscale up --hostname=<same name>` and `sudo tailscale serve --bg 8787`.
6. If the name changed, set the new `PUBLIC_URL`, restart, and re-add the app to each phone's Home Screen (passkeys are tied to the name).
7. Push notifications are tied to the web address. If the address changed, the app shows a one-tap "re-enable notifications" banner when the old subscription is rejected (the banner arrives with push, in a later document).
8. Run `scripts/verify.ps1` equivalent: `curl http://127.0.0.1:8787/health` and open the app from a phone.

## Afterwards
Keep the laptop's `C:\iAdultData` untouched and **read-only for a week** as a fallback, and do not run the laptop server at the same time (two servers would diverge). After a week, delete it.

## Notes
- Windows and Linux backups are interchangeable: paths in the backup use `/`, and the database is the same file format.
- `.env` is not part of the backup. Keep a copy somewhere safe.
- The laptop keeps `C:\iAdultData`; Linux uses `/var/lib/iadult`. Neither path is stored inside the data.
