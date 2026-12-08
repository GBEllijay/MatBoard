# Advantage export packets

One packet system for every kind of Advantage data. A person exports one file and imports that same file. Student Edition is the first kind that reads and writes the file. Advantage Pro (academy) and Instructor Edition use the same envelope. Media is still designed here.

## One system, not a format per screen

Per-type files are how the student export works today: a journal JSON, a spreadsheet, a progress PDF, and a self-assessment PDF. Only the JSON restores the phone, and the self-assessment, index cards, and several other local stores are easy to leave behind or to handle as a second upload.

A shared packet means the manifest, the checksums, the preview, and the merge-or-replace choice are written once. A new kind adds a section list and an apply function. It does not add a new file extension or a new restore screen.

## File format

The file is one JSON document with the extension `.advantage` and the type `application/vnd.advantage.packet+json`.

A zip would store video bytes more tightly, and a later media packet can put large binaries in a zip while keeping this manifest. This version stays a single JSON envelope:

- The app already restores JSON text. There is no zip library in the client.
- Checksums are hashes of each section's canonical JSON. Import can verify them before it shows a preview.
- Photos and optional video bytes already travel as text in the student backup, with the same 48 MB video cap.
- A spreadsheet is a text section inside the same file, so Excel users still have the rows without a second required download.

Canonical JSON sorts object keys at every level and keeps array order. Each checksum is `sha256:` plus the hex digest of that text. Every section key has one checksum, and every checksum names a section. A mismatch, a missing section, or an extra checksum refuses the file. Nothing is written.

## Manifest

```json
{
  "format": "advantage-packet",
  "version": 1,
  "kind": "student",
  "createdAt": "2026-11-10T20:00:00.000Z",
  "appVersion": "1.0.0",
  "profileId": "default",
  "accountId": "00000000-0000-4000-8000-000000000000",
  "checksums": { "scope": "sha256:…", "bundle:default": "sha256:…" },
  "sections": {}
}
```

`kind` is `student`, `instructor`, `academy`, or `media`. `profileId` and `accountId` are omitted when the device does not have them. `accountId` is the support reference already shown in the app. It is not a token and it does not restore a purchase.

`version` 1 is the only version this build reads. A higher version is refused with a message to update Advantage. An older journal backup (`advantage: "student-journal-backup"`, version 1) is not this envelope. Restore still accepts that file.

## Import

1. Parse the JSON and read the manifest.
2. Refuse a bad version, an unknown kind, a checksum mismatch, or a forbidden secret field.
3. Show a preview: kind, date, app version, profile names, and counts for each data type (journal cards, self-assessment check-ins, rank and promotion records, index cards, spreadsheet, video files).
4. Write only after an explicit choice. Merge keeps records that exist only on this phone. Replace writes the packet over the profiles named in the file. Profiles on the phone that are not in the file are left in place. Cancel writes nothing.

## What a packet never contains

Activation flags, entitlement tokens, parent-gate PIN hashes, inbox passwords, academy license ids, student upload codes, Drive or OneDrive tokens, Stripe ids, and license-redemption secrets. Scan-to-login QR tokens are not in this file: they last two minutes, they are single-use, and only a hash is stored in D1 (`login_qr_tokens`). They are not user data, so backup export and import leave them out. A packet key named `loginQrToken` is stripped on export and refused on import.

The builder does not read those stores. As a backstop it drops forbidden field names (`pinHash`, `accessToken`, `inboxPass`, and the same class of key) before it checksums the file. Import refuses a file that still contains one. A packet does not unlock an edition and does not reconnect a cloud account.

## Student packet (implemented)

The main control is **Download student packet (.advantage)** on Backup & Print (`/student/backup`) and on Connections (`/student/connections`).

The open family profile is the file by default. **Include every profile on this phone** writes one bundle per profile in `matboard.studentEdition.profiles.v1`. The default profile keeps the unsuffixed keys. Other profiles use the `::profile:` suffix those keys already use.

Each bundle holds:

| Section | What it is |
| --- | --- |
| journal | Progress file: journal, rank, stripes, promotion history, belt progress, competitor data, weight, tournaments |
| assessment | Self-assessment check-ins |
| scouting | Opponent cards |
| rankPhotos, bracketPhotos | Promotion and bracket pictures stored on the phone |
| films, filmFiles | Video library metadata. Bytes only when **Include video files** is on, same 48 MB cap |
| coachPlan, coachFeedback | Coach plan and feedback saved on this phone |
| indexCards | Index cards |
| portrait, gymLogo | Profile photo and the student's gym logo, when they are on the phone |
| csv | Spreadsheet rows, including self-assessment, scouting, and filmed-video rows |
| extras | Other student-local values: podium photos, profile-mark switches, competitor switch, streak target, unsaved game drafts, photo flag, stable student id, weight-share choice, coach overlay, coach update ledger, coach file snapshot, coach outbox, glossary additions, D8 branches and stage height, scouting-share choice, check-ins sent, coach updates waiting |

The packet also has a `device` section, once per file, not per profile. It carries the technique tree and glossary card links (`matboard.coach.techniqueTree.v1` and `matboard.coach.techniqueTree.glossaryBase.v1`). Student Edition and Instructor Edition share those keys on the phone. An older packet without the `device` section does not wipe a tree already on the phone.

**Download spreadsheet (.csv)** remains a secondary button for Excel or Sheets. It cannot restore the phone. The progress PDF and the self-assessment PDF stay as printable copies. Their data is already in the packet.

Drive copy, when a folder is connected, uploads the one packet the student just downloaded.

## Backup key registry (owner rule)

Every new piece of saved data goes into the matching edition's backup. `src/lib/backup/registry.ts` is the one list: each `matboard.*` / `advantage.*` localStorage key is either backed up by an edition (`academy` = Advantage Pro, `instructor` = Instructor Edition, `student` = Student Edition packet; a key may list more than one edition when they share the store) or `excluded` with a reason (secret, session, connection, cache, ui, ephemeral, media, legacy, dev). IndexedDB databases are listed in the same file.

`src/lib/backup/registryGuard.test.ts` scans `src` and fails when a key string has no line in the registry. A new feature adds one line and its edition's backup picks it up: academy and instructor keys are copied as-is, a student key with `via: 'extras'` rides in each profile bundle's extras, and a `via: 'device'` key (the technique tree) rides in the student packet's `device` section.

## Advantage Pro and Instructor Edition packets (implemented)

**Download backup / Restore from backup** on Advantage Pro (`/pro/backup`) and on Instructor Edition (`/coach/backup`, also linked from the Pro instructor hub).

Sections:

| Section | What it is |
| --- | --- |
| schema | `{ edition: "academy" \| "instructor", schemaVersion: 1 }`. Edition tag and schema version. |
| academy | Pro only. `{ keys }`: every registry key with `edition: 'academy'` (profile, lineage, name, logo, roster, cards, private coach notes, competitors, brackets, rankings, schedule, event log, instructor seats and permissions, gallery approval, skins and scoreboard/timer settings). |
| instructor | Instructor file, or the Pro owner's own teaching data when included: character sheet, D12, journal and goals, technique tree, lesson plans, competition curriculum, received self-assessments. |
| assets | Pro only. Class schedule logo and QR picture (gym art). |
| student | Optional. A Student Edition packet for every profile on the device, with pictures and video left out. Restore merges it, so photos on the phone stay. |
| omitted | Count of pictures left out. |

Each value is stored as `{ json }` (or `{ text }` when it is not JSON) so the secret check sees every field.

Never in the file: unlock flags, entitlement and license tokens, activation and invite codes, sessions, OAuth tokens, Drive/OneDrive/Photos bindings, Stripe or Cloud credentials. Instructor seats keep id, email, status, preset and permissions; the invite token is dropped, so a seat that is not already on the device is listed as "reissue from Instructors". Student and kid photos and video are never embedded: picture data inside a value is dropped and ids and references stay. The gym logo, academy profile art and the instructor's own photo are kept.

Restore:

1. Parse the packet, check checksums, the edition tag (a Pro file on the Instructor page is refused with where to go) and the schema version (newer is refused; older migrates forward).
2. Refuse any forbidden field.
3. Show what each part replaces, adds or already matches, seats that need reissuing, and the Student journal inside.
4. Before writing, save a snapshot of every key the restore can touch (`matboard.backup.rollback.v1`). If the browser is out of room, the snapshot downloads as a file. **Undo restore** puts every value back.
5. Write. Pictures already on the device are kept when the file left them out. Seat permissions update seats already on the device and never change their invite link.

The older roster backup (`advantage-roster-backup.json`) still imports on the Pro page as a merge that never overwrites.

## Media packet (designed)

Planned sections: the local Media Console library (gallery items, shop slides, event slides) and the console settings stored on the device.

Plus Cloud owners keep the bytes in the cloud account. A later packet may list cloud object ids and names. It does not embed those bytes and it does not include cloud credentials or signed URLs. A separate download can be offered later for an owner who wants the bytes.

## Adding a kind

1. Add the section list to `src/lib/packets/stubs.ts` while it is still a design, or replace the stub with a collector.
2. Call `buildPacket` so the manifest and checksums stay shared.
3. Teach `readRestoreChoice` to preview the kind and, when it is ready, to apply it only after merge or replace.
