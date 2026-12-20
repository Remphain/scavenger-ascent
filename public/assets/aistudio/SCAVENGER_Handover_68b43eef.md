# SCAVENGER Handover: Menu Categories and Tea Room

Paste this whole document into the builder. The owner is not an engineer, so every reply should explain changes in very simple words.

## 1. Starting point

- File reviewed: index__14_.html, one built file of about 5.6 MB, labelled SCAVENGER v10.2.1.
- It is built output from a React project. The source path shows /app/applet/src, so make changes in the project source if it is available, not by editing the built file.
- Inside, the file also says 10.2.0 and 11.4.0, so the version number is unclear.
- Review was done by reading the code only. It has not been tested on a phone.

## 2. Main problem

The app is too busy. About 14 areas sit side by side (upgrades, sources, chronology, report, overview, evidence, adre, narrative, apk, wit, globe, audio, audit, archive). The owner says "everything is everywhere" and that scrolling shows many pages that belong in categories.

## 3. Change A: category menu

Replace the flat list with 5 main categories. Tapping one shows only its own pages. Nothing is deleted.

- **Investigate:** sources, evidence, chronology, narrative, audit, archive
- **Report:** overview, report, globe
- **Learn:** Andre tutor and the ADRE tools
- **Tools:** audio, WIT claim-checker, upgrades
- **Settings and More:** APK, setup, rarely used items

Any page that does not fit goes under More, never dropped.

## 4. Change B: Tea Room (new)

The Tea Room is not in this build. Add it as a new area under Tools.

- Merge the WIT claim-checker into it.
- It listens to live speech or audio and playfully flags false claims, in a light "pants on fire" style.
- Start with audio. Later, use the same claim-checking for any investigation.
- Keep the tone playful. Real findings must still be recorded properly in the evidence area.

## 5. Change C: one clear version number

Show a single version number in one place (for example in Settings). Remove the conflicting 10.2.0 and 11.4.0 labels.

## 6. Change D: check what works without a server

The code calls server addresses (/api/...) over 100 times. The Android APK has no server. List which features work offline and which do nothing, and show the owner a short plain-language list. Fix or hide anything that silently fails.

## 7. Wishes already requested (do after A to D)

- The floating guide button is movable, and the owner can rearrange rooms and screens. Make this a user choice, possibly offered as a theme.
- Adult material must not show for children, with age-related protection. The app should open more challenge when a child is very capable.

## 8. Rules that must not break

- Harmful how-to content (weapons, bombs) stays blocked. Victim-focused and exposure content stays allowed.
- Any AI-generated picture is labelled as AI-made and kept out of the evidence area.
- Works on a phone, in short sessions, on free-tier AI services (Gemini, OpenRouter).
- No passwords or API keys stored inside the file.
- Existing investigations, JSON export/import and the Upgrade Centre keep working.

## 9. How to deliver

- One complete single-file HTML. No cut-off code and no placeholders.
- Give a short plain-language list of what changed and what still needs testing.
- Do not add new features beyond this list.
