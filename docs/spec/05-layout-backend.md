iAdult 05 - Layout & Backend Functions

Pack position: 05. Inside this document, "Doc 1" means 03 Server, "Doc 2" means 04
Household, and "Doc 4" means 02 Testing. Before starting, ask David to export the five
mockup screens as PNG files and attach them or save them in docs/mockups/ . Build only
the v0.1 slice first (Today screen, items, one reminder, document upload, the app shell and
navigation), following section 8 in order, then run the v0.1 acceptance scenario from
document 02 together with David on his iPhone. After v0.1 is confirmed, ask David which
feature comes next, and request new mockups before building any screen that has none.

Also ask David for his app icon file (the dark rounded square with the silver outlined
house) before building the app shell, and save it as docs/assets/icon-source.png . See
section 11 of this document and section 11 of document 00. Use a plain placeholder icon
until it arrives.

Prompt-ready brief for a coding AI. Describes the look, the screens from the approved
mockups, and every backend function each screen needs to work. Companion docs: Doc 1
(Server Setup) and Doc 2 (Household & Users). The visual reference is the "iAdult -
Dashboard Mockups v1" canvas: https://claude.ai/artifact/W8nJ1ikhSZ25uRxDEee2bF

1. Goal

Build the iAdult PWA so each screen matches the approved mockups, and build the server
functions behind each screen so everything works offline-first and syncs. Do not invent a
different visual style. Match the mockups.

2. Visual language (from the mockups)

Inspired by a smart-home dashboard: soft, calm, rounded, tile-based.

Token                Value
Page background
Card background      #E8E9EE

Dark highlight card  #F3F3F6 , radius 24px, soft shadow 0 6px 14px
Primary text         rgba(120,125,145,.15) , padding 16px
                     #2B2D3A , white text, secondary text #C4C7D4
                     #1D1F2A ; secondary text #5B5F6B

                                                                      1 / 10
Token          Value
Accent         Orange #FF8A1F (add button, active tab underline,
               switch on a dark card, star)
Hero gradient  #2A6FD6 to #2F95C4 , white text
Warning        Yellow #FFD23F (icon tile and attention card),
               amber chip #FFE9A8 on #7A4A00
Toggle on      #15161C , off #C9CBD3 , knob white, 52x30px
Font           Inter 400/500/600/700
Page padding   24px; gap between blocks 16px; tile gap 12px
Touch targets  At least 44px

Implement these as CSS variables and Tailwind theme tokens, plus a dark theme with the
same structure (do not hard-code hex values in components). Icons are a consistent 1.8px-
stroke line icon set (use lucide-react ). No emoji in the UI. Respect safe areas and
reduced motion.

3. Navigation

     Bottom floating pill bar: Today, Items, Add (orange circle), Search, Docs.
     Header pattern: large title, small subtitle, circular icon button on the right (settings)
     or a back button on the left for detail screens.
     Category tabs (All, Car, Home, Money, Documents) are a horizontally scrollable text-
     tab row with an orange underline on the active tab.
     Routes: / Today, /items , /items/:type , /item/:id , /docs , /chores ,
      /vehicles/:id , /settings , /settings/fields , /settings/household , /add ,
      /search .

4. Screens and the functions behind them

For each screen: layout, data it needs, user actions, and backend functions. All reads
come from the local Dexie store; all writes go to the local outbox and sync.

                                                                                                2 / 10
4.1 Home dashboard (Today)

Layout, top to bottom: greeting and subtitle ("3 things need you this week"), settings
button; two hero cards side by side (gradient "Next up" card and light "Expiring" card with
yellow icon tile); category tabs; a 2x2 grid of reminder tiles (icon circle, title, subtitle,
On/Off toggle; one pinned tile is the dark highlighted style with an orange star and orange
switch); footer row with today's date and household avatars; floating bottom bar.
Backend functions:

      getDashboard(userId, filter) returns { nextUp, expiring, tiles[], counts
     }.

            nextUp is the soonest due reminder (by date or projected usage) the user can
           see.
            expiring is documents and contracts with an expiry in the next N days (default
           180), count plus the nearest.
            tiles are pinned and upcoming reminder rules, ordered pinned first, then due
           date.
            counts drives the subtitle (overdue plus due this week).
      setReminderEnabled(ruleId, enabled) toggles a rule on or off (the tile switch).
      pinItem(itemId, pinned) for the star.
      listCategories() returns the tab list, built from item types that exist plus custom
     categories.
     Household avatar tap calls getDashboard with filter.assigneeId .
     All of the above are computed client-side from synced data so the screen works
     offline. The server provides the same function for push and digests.

4.2 Vehicle detail

Layout: back button, name and year and plate; gradient "Next service" card with progress
bar ("Oil change in 12 days", "3,200 mi or Dec 22, whichever first"); two stat tiles
(Odometer, Insurance renewal); Maintenance list (task and next date); Custom fields card
with Edit link; dashed "+ Add custom field" button.
Backend functions:

      getVehicle(id) returns the vehicle, its next-due summary, linked reminder rules,
     linked documents, and field values with definitions.

                                                                                                                                                                                                                                                          3 / 10
      logOdometer(vehicleId, value, date) appends a reading, updates the current
     value, and re-evaluates usage-based rules.
      projectUsageDue(rule, readings) estimates the due date from average distance
     per day over the last 90 days, used for the "whichever first" progress.

       completeService(ruleId, { date, odometer, cost, notes, attachments })

     records history, resets the rule's next due (interval from the completion date or
     odometer), and writes an activity entry.
      addMaintenanceRule(vehicleId, template | custom) with presets (oil change 6
     months or 5,000 mi, tire rotation, inspection, registration, insurance).
      setCustomFieldValue(itemId, fieldKey, value) validates against the definition.

4.3 Documents vault

Layout: title, rounded search field, amber or yellow "Needs attention" card, category tabs,
2-column grid of document cards (preview area, name, expiry or renewal chip with
warning style when close), full-width orange "Scan or upload document" button.

Backend functions:
      uploadFile(file, meta) streams to DATA_DIR/files , stores a content hash, size,
     type, thumbnail (PDF first page or image), and returns a file ID. Resumable for large
     files. Max size configurable (default 50 MB).

       createDocument({ title, category, fileIds[], expiresAt?, tags[],

     sensitive?, visibility }) creates the item and auto-creates an expiry reminder
     rule (default 90 and 30 days before, configurable per category).
      searchDocuments(query, filters) uses SQLite FTS5 over title, tags, notes, and
     custom text fields; never indexes the contents of sensitive documents.
      getDocumentFile(fileId, userId) checks visibility, then streams with safe
     headers; sensitive files require a recent unlock token.
      listAttention(userId) returns items needing action (expired, expiring soon,
     missing expiry on ID-type documents).
      renewDocument(docId, { newFileId, newExpiry }) archives the old version as
     history and creates the next reminders.
     Camera capture on iOS: <input type="file" accept="image/*" capture> with
     client-side resize and JPEG compression before upload, and an optional multi-page
     scan that merges into one PDF.

                                                                                                                                                                                                                                                          4 / 10
4.4 Home and chores

Layout: title; gradient weekly progress card ("4 of 7 done" with bar); room tabs; list card
of chores (round checkbox, title, frequency and due text, assignee avatar; completed
ones struck through with a dark check); dark "Seasonal checklist" card with progress ("3 /
6") and next step.
Backend functions:

      listChores({ roomId?, assigneeId?, range }) returns chores with computed
     next occurrence.
      completeChore(choreId, { by, at }) records a completion, computes the next
     occurrence by recurrence rule (fixed schedule or "X days after done"), applies
     rotation to choose the next assignee, and updates weekly progress.
      undoCompletion(completionId) within 10 minutes.
      getWeeklyProgress(userId?, weekStart) returns done and total for the progress
     card.
      createChore and updateChore with recurrence (daily, weekly on days, every N
     months, seasonal windows), room, assignee, rotation list.
      getChecklist(id) , toggleChecklistItem(checklistId, itemId) ,
      cloneChecklistTemplate(templateId) (winter prep, spring cleaning, moving, and so
     on).
      addRoom , renameRoom , reorderRooms .

4.5 Custom field editor

Layout: back button, title "Custom fields" with subtitle; entity tabs (Vehicle, Document,
Chore, Bill...); list card of fields (drag handle, label, type chip); highlighted "New field" card
with label input, type chips (Text, Number, Date, Choice, File, Link, Secret), a "Remind me
before this date" option chip; bottom buttons Save as template and Add field.

Backend functions:
      listFieldDefinitions(entityType, templateId?) .
      createFieldDefinition(def) , updateFieldDefinition(id, patch) ,
      reorderFields(entityType, orderedIds[]) , archiveField(id) , deleteField(id,
     { confirmValuesLost }) .
      validateFieldValue(def, value) used identically on client and server (from
      packages/shared ).

                                                                                                                                                                                                                                                          5 / 10
      createFieldReminderRule(fieldId, { daysBefore }) makes every item's date
     field produce reminders automatically; new values create or move the reminder.
      saveTemplate(name, entityType, fieldIds[]) , applyTemplate(itemId,
     templateId) .
      secret fields: encrypted at rest, masked in the UI, reveal requires unlock.
     Only Owner and Adult roles can modify definitions (Doc 2).

4.6 Add (quick capture)

A bottom sheet with large choices: Reminder, Document, Chore, Vehicle log, Bill, Note,
Item from template. Selecting one opens a minimal form with smart defaults and a "More
details" expander. Functions: createItem(type, data) , suggestDefaults(type,
context) (for example choosing oil change suggests every 6 months or 5,000 mi),
quickCaptureDocument(photo) .

4.7 Search

Global search across all item types, with type chips and recent searches. Functions:
searchAll(query, filters) runs locally on Dexie with FlexSearch for offline, and on the
server with FTS5 for completeness; results respect visibility.

4.8 Settings

Household, people, notifications, devices, custom fields, templates, backups, sync status,
appearance (light, dark, system), units, about. Functions come from Doc 1 and Doc 2.

5. Shared backend services

5.1 Reminder engine

     Rule types: date (fixed or from a field), interval (every N days, months, years from
     last completion), usage (every N units of a counter such as odometer), window
     (seasonal).
      evaluateRules(now) runs every minute on the server and on app open on the client.
     It creates reminder_events (due, overdue) and sends push to the assignee, honoring
     quiet hours.
     Notification actions: Done, Snooze 1 day, Snooze 1 week, mapped to
      completeReminder and snoozeReminder .

                                                                                                                                                                                                                                                          6 / 10
     Daily digest at the user's chosen time with overdue and next-7-days items.
     Escalation: if overdue by N days, notify watchers or the Owner (configurable).

5.2 Sync

      POST /sync/push (batch of mutations with client IDs and hybrid logical clock
     stamps) and GET /sync/pull?since=cursor .
     Field-level last-write-wins; tombstones for deletes; visibility-filtered pulls (Doc 2).
     Idempotent mutations by client mutation ID; the server returns accepted, rejected
     with reason, and the new cursor.
     Files sync separately; a per-file "keep offline" flag controls device caching.

5.3 Items, links, attachments, activity

      createItem , updateItem , archiveItem , restoreItem , softDeleteItem with a 30-
     day recycle bin.
      linkItems(a, b, kind) and listLinks(itemId) (a car links to its policy and
     manual).
      attachFile(itemId, fileId) .
      logActivity(actor, action, target) for each change, with private titles redacted
     for other users.

5.4 Export, import, backup

      exportHousehold() creates a ZIP of JSON plus files, excluding other users' Private
     items unless the Owner explicitly includes them with each person's consent noted.
      importHousehold(zip) with a dry-run preview.
     Backups per Doc 1.

6. Data the dashboard tiles need (minimum shape)

  Tile { id, kind: 'reminder'|'document'|'bill'|'chore', title, subtitle,
               icon, pinned, enabled, dueAt?, status: 'ok'|'soon'|'overdue',
               assigneeId?, href }

  NextUp { itemId, title, subtitle, dueAt, progress?: number } // progress
  0..1
  Expiring { count, nearest: { title, dueAt } }

                                                                                                                                                                                                                                                          7 / 10
The subtitle strings ("Every 6 mo · 3,200 mi left", "Renews Jan 14") are produced by one
formatDueText(rule, locale, units) function with unit tests, so the same text
appears in the app and in push notifications.

7. Component library to build first

Page , Header , IconButton , Tabs , Card , HeroCard , DarkCard , Tile , Toggle , Chip ,
ProgressBar , ListRow , Avatar , AvatarStack , BottomBar , Sheet , FieldRow ,
TypePicker , EmptyState , Toast , SyncIndicator . Provide a /dev/gallery route
showing each in light and dark. Components are accessible: real buttons and labels,
visible focus rings, aria-pressed on toggles, proper list semantics.

8. Build order

  1. Design tokens, theme, component library, gallery.
  2. App shell, navigation, Dexie store, sync client.
  3. Items, links, attachments (server and client) with generic list and detail screens.
  4. Reminder engine, then Home dashboard (4.1).
  5. Custom fields (4.5), then Vehicle detail (4.2).
  6. Documents vault (4.3).
  7. Chores (4.4), checklists, templates.
  8. Add sheet (4.6), Search (4.7), Settings (4.8).
  9. Dark theme pass, accessibility pass, offline tests.

9. Acceptance criteria

     Each screen visually matches its mockup at 390px width, within normal font and
     spacing tolerance, in light and dark mode.
     Every number and string on the dashboard comes from real data, not hard-coded text.
     Toggling a reminder tile off stops its notifications within one scheduler tick, offline or
     online.
     Completing a chore updates the weekly progress card immediately, even offline, and
     syncs later.
     Adding a custom date field with "remind 30 days before" produces reminders for
     existing and new items.

                                                                                                                                                                                                                                                          8 / 10
Uploading a passport scan with an expiry creates reminders and an entry in the
"Needs attention" card at the right time.

10. Prompt to give the coding AI

   Read this document and open the mockup canvas linked at the top. Do not change
   the visual style. Before coding, list questions and any mockup details that are
   ambiguous. Then follow section 8 in order. For each screen, show me the screen next
   to its mockup and the list of backend functions you added, with their tests. Keep
   sample data in a seed script, never in components.

11. App icon

Design (chosen by David): a near-black rounded square with a very subtle dark gradient,
and a thin, rounded-stroke house outline in light silver-grey, with a smaller arched door
shape inside. Calm, minimal, no text. It matches the dark highlighted cards and the
accent-free silver line icons of the app.

Source file: ask David for icon-source.png (largest size he has, ideally 1024x1024 or
more). Save it to docs/assets/icon-source.png . If it is small, redraw it as
docs/assets/icon.svg and get his approval on a side-by-side comparison.

Important iOS detail: iOS applies its own rounded corners to Home Screen icons. The files
must therefore be full-bleed squares with no transparent or rounded corners; extend
the near-black background to every edge. A pre-rounded icon would show black or white
corners on the phone.

Files to generate (script scripts/make-icons , run by Claude):

File                   Size     Use
                       180x180
apple-touch-icon.png            iPhone Home Screen (also 167 and 152 for
                       192x192  iPad)
icon-192.png           512x512
icon-512.png           512x512  Web app manifest
icon-maskable-512.png
                                Web app manifest

                                Manifest, purpose maskable : keep the
                                house inside the central 80 percent safe
                                zone

                                                                                        9 / 10
File                Size    Use
                            Browser tab
favicon-32.png and  32 and
                    vector
favicon.svg

Link them in the HTML head ( apple-touch-icon , icon , manifest ) and in
manifest.webmanifest with name "iAdult", short_name "iAdult", background_color
and theme_color set to the app's page background and dark card color from the design
tokens, display "standalone".

Notes:

     Home Screen web app icons on iOS have no separate dark-mode variant, and the icon
     is already dark, so one set is enough.
     Show David the generated 180x180 icon on a mock Home Screen tile in the preview
     pane before finishing.
     Test on his phone: remove the old Home Screen icon and re-add the app, since iOS
     caches icons.
     Add the icon check to the manual device checklist in document 02: correct icon, no
     stray corners, name reads "iAdult".

Acceptance: the Home Screen icon on David's iPhone matches his chosen design, with
clean edges and no transparent corners.

                                         10 / 10
