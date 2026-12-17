# Changelog

Plain-language notes for each release.

## [Unreleased]

- 2.4.0: every item (reminder, bill, note, chore, document, car, thing) now opens as a simple read page with an Edit button, like checklists. Cars and things can be edited and deleted. All Back buttons are the same round button, Settings included. Settings is reachable from Search and Docs too. Car maintenance has an "Other…" type where you type your own (with optional months/miles), also in the + Vehicle log. The Docs page's own upload button is gone; use the orange +.
- 2.3.3: walkthrough fixes. The app no longer says Offline right after opening. Ticked checklist steps show an orange tick on the dark card. Marking a chore done from its page now counts in This week and the rotation. A new chore opens the Chores page. The Pin to Today switch has its own label. Bills show and edit their amount. Edit chore has labels on every field. Car page: odometer and insurance get full-width boxes. Search shows dates like 18 Dec and its filter chips are visible. Today tabs read Reminders, Chores, Bills. Buttons no longer wrap onto two lines. "Every 1 months" reads "every month".
- 2.3.2: in the orange + menu, Checklist now sits right next to Note.
- 2.3.1: the chore form under the orange + now has a Room field (suggests your existing rooms).
- 2.3.0: new Home tab replaces Items, with sections for Chores (tick them off right there), Checklists, Cars & things, and Reminders, bills & notes, each with See all. Checklists have their own page (same dark cards). The orange + in the tab bar is now the only add button: it opens on the right type when tapped from a section, and the new item opens after you save.
- 2.2.14: checklist page now has the original dark card layout (progress bar, next step, step names); Edit is a button under it; step names show when editing too.
- 2.2.13: tapping a checklist now opens just the checklist (title and tickable steps); an Edit button opens the full editing page.
- 2.2.12: a checklist now shows its steps on its detail page (tick them off, add more); steps are kept when you set a due date or edit it.

- 2.2.11: "New checklist" now lives in the + Add sheet (tab bar) and is gone from the Today/Chores page; the Winter prep, Spring cleaning and Moving ready-made checklists are no longer offered.
- 2.2.10: removed the extra + button at the top of the Items page (the + in the tab bar does the same thing).
- 2.2.9: you can now make your own checklist (name + steps) and add as many as you like; any checklist, including the ready-made ones, can be deleted after a confirm.
- 2.2.8: a little more space under the tab bar; removed the layout numbers from About.
- 2.2.7: status bar style set to "default" like the Time app (fixes the tab bar gap on iPhone); Settings > About shows layout numbers.
- 2.2.6: undid the 2.2.5 screen-height change (it pushed the tab bar off the bottom).

- 2.2.4: tab bar bottom spacing capped so it sits right above the home indicator.
- 2.2.3: the bottom tab bar sits flush at the bottom of the screen again (no empty band above the home indicator).
- 2.2.2: the car insurance renewal date (and all date fields) now look like the other fields on iPhone.
- 2.2.1: Sign out (this device or another) and Revoke invite now ask "are you sure?" first.
- 2.2.0: Settings is now a short list (Household and people, Notifications, Appearance, Security and devices, Sync and backups, About and updates). Tap a row to open its own page; your profile is at the top.
- 2.1.6: screens now start at the top of the phone (the top gap was counted twice), the "Getting started" box is gone, and on Today the date, sync status and people buttons moved to the top instead of the bottom.




- 2.1.5: every delete (item, chore, custom field) now asks "Are you sure?" in a sheet that matches the app, with Delete and Keep it buttons.
- 2.1.3: templates made simple. "From template" on the Add sheet is now "Checklist" (pick Winter prep, Spring cleaning or Moving, with a one-line explanation) and those lists now show up on the Chores page. Removed the confusing "Checklist templates" shortcut in Settings and the "Templates" box on Custom fields.
- 2.1.2: on a car's page you can now tap Edit on a maintenance item to change when it was last done and the miles, and tap a service history line to change its date, miles, cost and notes.
- 2.1.1: fixes opening the app when the laptop server is off (it now opens signed in from what the phone remembers, instead of the sign-in page with no people), shows "Can't reach iAdult" instead of a broken sign-in, and reconnects by itself when the server is back.

- 2.1.0: the app now has a version number (shown in Settings and in the update banner, e.g. "Update to 2.1.0"), a nicer floating update banner, and a tidier Settings page grouped into Household, You, Preferences and App.

- New look: soft, rounded dashboard style with light and dark themes, a floating bottom bar (Today, Items, Add, Search, Docs) and a new app icon.
- Today screen built from your real reminders: next up, expiring documents, reminder tiles with on/off switches, pins and a household filter.
- Everything is saved on the phone first and syncs when online, so adding and editing works in airplane mode.
- Reminders: a notice on the due day, overdue notices (respecting the switch and snooze), Done and Snooze.
- Documents: upload photos or PDFs, "Needs attention" for expiring documents, expiry reminders at 90 and 30 days, renewal with history, and encrypted sensitive documents that need Face ID or your PIN to open.

- Added four environments (dev, test, staging, prod) with a safety check that stops dev and test from touching real data.
- Added a repeatable demo-data script and a release script skeleton.
- The server now serves the app and the API from one address, keeps everything in one data folder, and only listens on this laptop (Tailscale is the way in).
- Added automatic nightly backups with checksums, a restore command that refuses unsafe restores, and a doctor check.
- Added Windows scripts (verify, optional auto-start), Linux service and Docker files, and setup, backup, Tailscale and migration guides.
- Fixed the Start iAdult Server window when pnpm is not installed.
- 2.1.4: the app now opens instantly from what the phone remembers when the server is off, instead of waiting; it gives up on the server after 5 seconds and keeps trying again in the background.
