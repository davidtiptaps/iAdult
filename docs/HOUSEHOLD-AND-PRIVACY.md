# Household, people and privacy (doc 04)

One server = one household. Everyone signs in as themselves, on their own devices.

## Roles
| Role | In short |
|---|---|
| Owner | Everything, including people, backups and settings. There is always at least one. |
| Adult | Full partner for daily use. Cannot manage people or the server. |
| Member | Sees what is shared; edits and deletes only their own items; completes what is assigned to them. |
| Viewer | Read-only. |

Every request is checked on the server by one function (`authorize` in `apps/server/src/auth/permissions.ts`), with a test for each cell of the table. Hiding a button in the app is not security.

## What "Private" really means (please read)
- **Private** items are hidden from every other person in the app, search and lists, **including the Owner**. Other people get "not found" (404), never "forbidden", so an item's existence does not leak.
- It is **not** protection against someone with access to the server computer. The Owner can still open the database and the files folder on disk (`C:\iAdultData`, backups included). Anyone who can read that computer can read everything. Private is a household courtesy, not encryption.
- **Sensitive** documents (passports and similar) are a separate flag: hidden from others unless the Owner grants that person access, never shown in search snippets, and they need a fresh Face ID or PIN each time. (Encrypting them at rest arrives with documents in doc 05.)

## Signing in
- First person: open the setup link the server prints when it starts (valid 24 hours, works once). Lost it? Run `scripts\windows\iadult.cmd reset-setup` (only works while nobody has set up).
- Daily: passkey (Face ID or Touch ID). Backup: a 6 to 8 digit PIN (5 wrong tries locks that person out for 15 minutes). Last resort: the recovery code shown once at sign-up.
- Owner lost everything: on the server computer run `scripts\windows\iadult.cmd reset-owner` and open the link it prints. Old devices are signed out. This needs access to the server computer, which is the intended trust anchor.
- Sessions last 30 days on a trusted device (sliding) or 12 hours otherwise. Passkeys belong to the Tailscale name (`tiptap`); renaming it means registering passkeys again.

## Inviting people
Settings, People, Add person. Pick a name and role, send the link or QR code (single use, 72 hours). They must first have Tailscale access. Pending invites can be revoked.

## Check it by hand with two accounts
1. Sign in as the Owner on one browser. Settings, Add person, create an invite for "Sam" as Adult.
2. Open the invite link in a private window, follow the steps, create a PIN (or passkey).
3. As Sam: Add, title "Surprise", set "Who can see" to Only me, save.
4. As the Owner: Items does not list "Surprise". As Sam: it is there.
5. As the Owner: Add a chore, assign it to Sam. Sam's Today shows it.
6. Owner: Settings, People, Manage Sam, Deactivate. Sam is signed out at once.

## Not yet
- Documents, file download and global search do not exist yet (doc 05). The rule for them is already in place: items the caller may not see return 404.
- Real push to iPhones needs `tailscale serve` (HTTPS) and the app on the Home Screen. The server side is built and tested with a stand-in sender.
