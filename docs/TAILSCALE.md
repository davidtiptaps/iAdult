# Tailscale: the only way in

iAdult listens on `127.0.0.1` only. `tailscale serve` publishes it to **your tailnet** with a real HTTPS certificate on a MagicDNS name. That https name is required for iPhone Home Screen apps, service workers and push.

> **Never use `tailscale funnel`.** Funnel exposes the server to the whole internet. iAdult never needs it, and no script in this repo calls it. If `tailscale serve status` ever shows "Funnel on", run `tailscale serve reset` (or `tailscale funnel reset`).

## One-time setup (on the server machine)

1. In the Tailscale admin console, open **DNS** and make sure **MagicDNS** and **HTTPS Certificates** are enabled.
2. Decide the machine name (it becomes part of the URL and of every passkey). This laptop is `tiptap`, so the URL is `https://tiptap.tail5b0c9d.ts.net`. Renaming later means a new URL, so passkeys and Home Screen apps must be set up again.
3. Start iAdult, then publish it:
   ```powershell
   tailscale serve --bg 8787
   tailscale serve status
   ```
   `status` should show `https://<machine>.<tailnet>.ts.net` proxying to `http://127.0.0.1:8787` and **tailnet only**.
4. Put the URL in `.env` as `PUBLIC_URL=https://<machine>.<tailnet>.ts.net` and restart iAdult. The server then warns in its log if a request arrives under any other host name.
5. Check: `powershell -ExecutionPolicy Bypass -File scripts\verify.ps1`.

Stop publishing: `tailscale serve reset`.

## On each phone

1. Install the Tailscale app and sign in to the same tailnet (or use a node share, below). Leave the VPN switch on.
2. Open the https URL in **Safari** (iOS only installs web apps from Safari).
3. Share button, **Add to Home Screen**. Open iAdult from the new icon.

## A second household member

Pick one:

- **Same tailnet.** They sign in to Tailscale with the same account, or you invite them as a user from the admin console (Users, Invite). They can then reach every device in the tailnet unless you restrict it with ACLs.
- **Node share (recommended).** In the admin console, Machines, the server machine, **Share**, and send the link. They get their own free tailnet and can reach **only** this machine. Their phone uses the same https URL.

## The name outlives the machine

Phones use the MagicDNS **name**, not an IP, so IP changes do not matter. When the server moves to Linux, give the new machine the same name (see `docs/MIGRATE-LAPTOP-TO-LINUX.md`) and nothing on the phones changes.
