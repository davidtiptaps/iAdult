iAdult 04 - Household & Users

Pack position: 04. Inside this document, "Doc 1" means 03 Server and "Doc 3" means 05
Layout & Backend. Build the household and user system only: first-run setup, sign-in, roles
and the permission function with tests, visibility rules, invites, and devices. Ask David the
questions you need about roles and privacy before building. When done, run the Finish
Protocol in 00 and ask David for 05 - Layout & Backend Functions.

Prompt-ready brief for a coding AI. Defines how one household with several people is
modeled, how people sign in, who can see and do what, and how new people and devices
are added. Companion docs: Doc 1 (Server Setup) and Doc 3 (Layout & Backend
Functions).

1. Goal

iAdult is one household, many users. One server instance serves exactly one household.
Everyone in it signs in as themselves on their own devices, shares the household's data by
default, and can keep some things private.

2. Core concepts

Concept    Meaning
Household
           The single space on this server. Holds all shared
User       data, settings, custom fields, and templates.
Role       Created on first run.
Device
Session    A real person with a name, avatar color, initials, and
Invite     sign-in methods. Belongs to the household.

           What a user may do: Owner, Adult, Member, Viewer
           (section 4).

           A phone or browser a user has signed in on. Each
           has a name and can be revoked.

           A signed-in period on one device.

           A one-time, expiring link that lets a new person join
           the household.

                                                                   1 / 8
Concept     Meaning
Visibility
            Per item: Household (everyone), Private (only me),
            or Selected people.

The schema still carries a householdId on every row, so a future multi-household version
is possible, but v1 enforces exactly one household and hides any household switcher.

3. First-run setup (the very first person)

  1. The server starts with no users and prints a one-time setup link to the console (valid
     24 hours, single use).

  2. Opening it in Safari or a browser shows Create your household: household name, your
     name, initials, avatar color.

  3. The person registers a passkey (Face ID or Touch ID on iPhone) and sets a recovery
     code (section 7).

  4. This person becomes the Owner. The setup link then stops working.
  5. A short checklist appears on the home screen: add the app to the Home Screen,

     enable notifications, invite someone, set the household timezone and units (miles or
     km, currency).

If the setup link is lost, iadult reset-setup regenerates it, but only while no user exists.

4. Roles and permissions

Capability                   Owner  Adult  Member               Viewer
See Household-visible items  Yes    Yes    Yes                  Yes
Create and edit items        Yes    Yes    Own and              No
                                           assigned only
Complete chores and          Yes    Yes    Yes                  No

reminders assigned to them

Delete shared items          Yes    Yes    Own only             No

Upload documents             Yes    Yes    Yes (Household       No

                                           or Private)

                                                                                          2 / 8
Capability                 Owner  Adult           Member      Viewer
Mark items Private         Yes    Yes             Yes         No
Create custom fields and   Yes    Yes             No          No
templates                                         No
Invite and remove users,   Yes    No              If granted  No
change roles                                      No
See Sensitive documents    Yes    If granted      No          If
                                                              granted
Server settings, backups,  Yes    No                          No
restore
Export all data            Yes    Yes (household              No

                                  items only)

Notes:

     Owner is the person who can do everything. There must always be at least one Owner.
     Ownership can be transferred, never left empty.
     Adult is a full partner: same daily power, no user or server management.
     Member suits a teen or housemate: sees what is shared, handles their own tasks.
     Viewer is read-only, for example a family member who only needs to see the
     emergency card.
     Permissions are enforced on the server for every request. The UI hiding a button is
     not security.

5. Visibility rules

     Every item has visibility : household (default), private , or shared with a list of
     user IDs.
     Private means private from other users, including Owners, in the app and in search
     results. The Owner can still reach raw files on disk, so the docs must say this plainly
     and not overpromise.
     Linked items inherit the most restrictive visibility the user can see. A shared car
     shows a private document only to its owner, with a placeholder like "1 private
     attachment" for others.

                                                                                              3 / 8
     Sensitive documents (passport scans and similar) have a separate sensitive flag.
     They are encrypted at rest, hidden from the global search snippets, and need a fresh
     unlock (Face ID or PIN) to open.
     Activity logs never leak private item titles to other users.

6. Assignment and shared responsibility

     Reminders, chores, and tasks have an assignee (one user), optional watchers, and
     optional rotation (alternate weekly among chosen users).
     Notifications go to the assignee. A watcher gets a quieter notice only when
     something is overdue.
     The home screen's avatar row filters the dashboard by person: tap an avatar to see
     only that person's items. A Household chip shows everything.
     Each user has personal notification preferences: quiet hours, which categories
     notify, and the daily digest time.
     Reassigning an item notifies both people.

7. Authentication

     Passkeys (WebAuthn) are the default sign-in. Each user can register several (phone,
     laptop).
     Fallback: a 6 to 8 digit PIN per user, stored only as an Argon2id hash, with rate limiting
     and lockout after repeated failures.
     Recovery code: shown once at registration (a long random phrase). It lets a user
     regain access if all devices are lost. Stored only as a hash.
     Owner recovery: if the Owner loses everything, iadult reset-owner on the server
     machine issues a new setup link. This is possible only with local access to the server,
     which is the intended trust anchor.
     App lock: after a configurable idle time, the PWA requires Face ID or PIN again.
     Sensitive documents ask every time.
     Sessions: secure cookies ( HttpOnly , Secure , SameSite=Strict ), 30-day sliding
     expiry on trusted devices, 12 hours otherwise.

                                                                                                                                                                                                                                                            4 / 8
8. Inviting and removing people

Invite flow (Owner only):
  1. Settings  Household  Invite person. Choose name, role, and optional starting
     visibility.
  2. The server creates a single-use invite token valid for 72 hours and shows a link plus a
     QR code.
  3. The invited person first needs Tailscale access (the app shows these steps on the
     invite page: install Tailscale, accept the node share or tailnet invite).
  4. They open the link, create their passkey and recovery code, and land on a short
     welcome tour.
  5. The Owner sees the invite as "Pending" until accepted, and can revoke it.

Removing or changing a person:
     Change role at any time; effective immediately on their next request.
     Deactivate a user: all sessions end, they cannot sign in, but their history and authored
     items stay. Items they own are listed for the Owner to reassign.
     Delete a user only after reassigning or archiving their items. Private items of a deleted
     user are removed after a 30-day grace period and the Owner is warned beforehand.
     Never allow the last Owner to be demoted or removed.

9. Devices

     Settings  My devices lists each device with name, last seen, and "This device".
     Any user can sign out one of their own devices. The Owner can sign out any device.
     A new device sign-in sends a notification to the user's other devices ("New sign-in on
     iPad. Not you?") with a one-tap revoke.
     Push subscriptions are tied to a device and removed when it is revoked.

                                                                                                                                                                                                                                                            5 / 8
10. Data model additions

users(id, householdId, name, initials, color, role,

status[active|invited|deactivated],

pinHash?, recoveryHash?, locale, timezone?, createdAt, lastSeenAt)

user_prefs(userId, quietHoursStart, quietHoursEnd, digestTime, categories

JSON, units JSON)

passkeys(id, userId, credentialId, publicKey, counter, deviceLabel,

createdAt)

devices(id, userId, label, userAgent, lastSeenAt, revokedAt?)

sessions(id, userId, deviceId, expiresAt, createdAt)

invites(id, householdId, name, role, tokenHash, expiresAt, createdBy,

acceptedAt?, revokedAt?)

item_access(itemId, userId, level[view|edit])  -- for visibility = shared

items + ownerId, visibility, sensitive, assigneeId?, watcherIds JSON

audit_log(id, actorId, action, targetType, targetId, at, metaRedacted JSON)

Sync rows (see Doc 3) must carry visibility and ownerId . The sync endpoint returns
only rows the signed-in user is allowed to see; changes to visibility produce tombstones
for users who lose access.

11. API outline for users

      POST /setup/complete (only valid with the setup token and no users)
      POST /auth/passkey/register/options|verify , POST

      /auth/passkey/login/options|verify

      POST /auth/pin , POST /auth/logout , POST /auth/recover
      GET /me , PATCH /me , GET/PATCH /me/prefs
      GET /household , PATCH /household (name, timezone, units, currency)
      GET /users , PATCH /users/:id (role, status), DELETE /users/:id
      POST /invites , GET /invites , DELETE /invites/:id , POST

      /invites/:token/accept

      GET /me/devices , DELETE /me/devices/:id , GET /devices (Owner)

Every handler goes through one authorize(user, action, resource) function, with a
unit test for each cell of the permissions table.

                                                                                          6 / 8
12. UI screens needed (match the existing mockup style)

     Welcome / create household (first run), Sign in (passkey button, PIN fallback),
     Recovery.
     Household settings: members list with avatar, role chip, last seen, add-person button.
     Invite person: role picker, link and QR, pending state.
     My profile: name, avatar color, notification preferences, devices, app lock.
     Visibility picker: a small sheet used on every item (Household, Only me, Choose
     people).
     Assignee picker and rotation editor on chores and reminders.
     Avatar filter row on the home dashboard.

13. Edge cases the AI must handle

     Two people edit the same item offline, then sync: use field-level last-write-wins and
     show a small "edited by X" note.
     A user is demoted while holding a Private item: the item stays private to them; they
     can still see it as owner.
     An assignee is deactivated: their open reminders go to the Owner with a notice.
     An invite link is opened twice: the second attempt fails with a friendly message.
     Clock skew between phones: the server stamps authoritative time, clients only order
     their own edits.

14. Tests and acceptance criteria

     Table-driven tests for the permission matrix and visibility rules, including search, links,
     sync, and file download endpoints (private files must return 404 to others, not 403).
     Integration test: first-run setup, invite, accept, role change, deactivate, reset.
     A second user on a second iPhone can be invited, signs in with Face ID, sees shared
     items, cannot see the first user's Private items, and receives a push when assigned a
     chore.
     The last Owner cannot be removed or demoted.

                                                                                                                                                                                                                                                            7 / 8
15. Prompt to give the coding AI

   Read this whole document. List any questions first. Then implement in this order:
   schema and migrations, authorize() with tests, setup flow and passkey auth,
   sessions and devices, invites, visibility on items and sync filtering, assignment and
   notification preferences, then the UI screens. After each step, run the tests and show
   me how to check it by hand with two accounts.

                                                                                                                                                                                                                                                            8 / 8
