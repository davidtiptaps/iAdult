# v0.1 acceptance run (document 02, section 10)

David does the clicks; Claude watches the results. Do these in order.

## A. One-time: let the iPhone reach the laptop (about 10 minutes)

1. On the laptop, double-click **Start iAdult Server** (the start window stays open).
2. Open **PowerShell** (Start menu, type PowerShell) and paste, one at a time:
   - `tailscale serve --bg 8787`
   - `tailscale serve status`
   It should show `https://tiptap.tail5b0c9d.ts.net` and "tailnet only". If it says "Funnel on", paste `tailscale serve reset` and tell Claude.
3. On the iPhone: Tailscale app on, signed in to the same account.
4. In **Safari** open `https://tiptap.tail5b0c9d.ts.net`.

## B. Scenario

| # | Do this | You should see |
|---|---|---|
| 1 | Safari, Share, **Add to Home Screen**, open from the new icon. Create the household (Face ID passkey). | Full screen, the house icon, the name "iAdult", no stray corners. |
| 2 | On the laptop browser, open Settings, People, invite a second person; open the link on a second device. | They sign in and see the same household. |
| 3 | Add a reminder "Test smoke alarms", repeat monthly, assign to the second person, due today. | The second person gets a notice; tapping it opens the item; **Mark done** moves it to next month. |
| 4 | Docs, **Scan or upload document**, take a photo, set an expiry 20 days out. | It appears in **Needs attention** and the photo is resized. |
| 5 | Airplane mode on, add three items, close and reopen the app, airplane mode off. | Items stay; they appear on the second device within a minute. |
| 6 | Reboot the laptop, start the server again. | Nothing is lost. |
| 7 | Run `iadult backup`, restore into a fresh folder (docs/BACKUP-RESTORE.md). | All of the above is present, including the document file. |

## C. Device checklist additions (document 02 section 7)

- [ ] Home Screen icon is correct, edges are clean (no black or white corners), the name reads "iAdult". If you had an older icon, remove it and add the app again (iOS caches icons).
- [ ] Sensitive document asks for Face ID or PIN every time it is opened.
- [ ] Today looks like the mockup in light and dark (Settings, Appearance follows the phone).
