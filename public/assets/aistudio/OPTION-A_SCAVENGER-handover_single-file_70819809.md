# SCAVENGER — AI HANDOVER FOR GOOGLE AI STUDIO (MERGED)

Handover date: 21 December 2026
Project: SCAVENGER (currently running as SCAV Ledger / CORVUS inside Google AI Studio)
Current working file: SCAVENGER-school-auto-import.html

> HOW THIS FILE IS ORGANISED
> PART 1 (sections 0-12 and Appendices A-C) is the original handover written in the DeepSeek session. It is kept in full and is still authoritative for the build scope.
> PART 2 (section 13 onward) was written later by Claude. It describes the extra work Claude built and tested, the rules of the pack validator, and corrections to Part 1. Read both parts. Where Part 2 corrects Part 1, Part 2 wins (see section 13.1).

Status: single browser-based HTML application running in AI Studio proxy mode. It has NOT been rebuilt for distribution to other phones. The Android APK packaging route is retained in Appendix B as reference only.

---

# PART 1 — ORIGINAL HANDOVER

## 0. How to read this handover

This document communicates two things:

A. **What was designed and built for the education, designation, user-vs-self routing, omission auditing and self-learning layer** (sections 2–6). This is what the receiving AI must integrate into the School / Importer / Narrative & Omission / Upgrade Studio features.

B. **The mandatory build scope** from the user's two technical documents, summarised in sections 7–10, and the constraints in section 11:
   - "SCAVENGER — GOOGLE AI STUDIO TECHNICAL HANDOVER: School Content Intelligence, Automatic Import and Folder Ingestion"
   - "CRITICAL ADDENDUM — SCAVENGER ARCHIVE ENGINE AND FEATURE PRESERVATION"

Those two documents remain authoritative. The summary here is for continuity; do not substitute it for reading them.

---

## 1. Final directive

SCAVENGER should behave like an intelligent educational material librarian:

- The user supplies the material.
- SCAVENGER does the sorting, reading, classification and organisation.
- It receives unorganised material, investigates what each item contains, establishes its likely educational context, preserves its origin, and places it where it belongs.
- Do not make the user do the work the application is being built to do.
- **Central objective:** the user should be able to select one large educational folder and let SCAVENGER do the organising.

Evidence-first principle remains: generating an answer is not the same as proving it is true. Apply this to educational content. Distinguish source text, inferred metadata, AI-generated content, curriculum-verified material, and uncertain/unverified material. Never silently turn uncertain extraction into verified educational material.

---

## 2. App facts confirmed in this session

- Running at `aistudio.google.com/app` — status **Full Mode · Proxy connected** (`/api/health` succeeds there).
- App title: **SCAV Ledger**. Module shown: **CORVUS**. Navigation panels: **Sources (FORAGER)**, **Evidence & Graph**, **Chronology & Squeeze**, **Narrative & Omission**.
- **Buu Updater** screen exists and is locked ("Server mode only — Run `npm start`"). It requires an Express server and child process; in AI Studio proxy mode and in standalone/APK mode it stays locked. JSON Upgrade Studio is the working live-upgrade path.
- **Sources & Ingestion** UI:
  - `Autonomous Database & News Query` → `Ingest All`
  - `Ingest Specific Article or Filing URL` → `Fetch URL` (`https://...`)
  - Auto-refresh option (60 min)
  - Allowlisted proxy adapters: SEC EDGAR, CourtListener, OpenCorporates
  - No visible local file-upload button — local PDFs/XLSX need a public URL, or pasted excerpt if supported.
- **Declarative JSON Upgrade Studio** UI:
  - Buttons: `Import JSON Pack / Bundle`, `Export All Packs`, `Paste JSON / Stream`, `Build Pack in UI`, `Download starter JSON examples`
  - Pack types shown: `Custom HTTPS Research Connector`, `Custom Investigation Checklist`, `Custom NLP Framing & Omission Wordlist`
  - Also confirmed pack type from an existing file: `teaching-module`
  - "Installed Upgrade Packs (13)" — 13 packs already present
- **Confirmed `scavenger-pack` schema** (from `for deepseekandclaude-teaching-assembly (1).json`):

```json
{
  "format": "scavenger-pack",
  "packageVersion": 1,
  "id": "corvus-teaching-assembly-guide",
  "name": "CORVUS Teaching Upgrade — How to Put It All Together",
  "version": "1.0.0",
  "type": "teaching-module",
  "data": {
    "title": "...",
    "subtitle": "...",
    "lessons": [
      {
        "title": "...",
        "tab": "...",
        "objective": "...",
        "steps": ["..."],
        "whyItMatters": "...",
        "pitfall": "..."
      }
    ],
    "practicePrompts": [
      {
        "question": "...",
        "correct": "...",
        "distractors": ["..."],
        "explanation": "..."
      }
    ],
    "learningConcepts": [
      {
        "term": "...",
        "subject": "...",
        "level": "...",
        "def": "..."
      }
    ]
  }
}
```

- **Standalone detection** in the HTML shell:

```js
window.__SCAV_STANDALONE__ = window.location.protocol === 'file:';
// otherwise: fetch('/api/health', {method:'HEAD'}) → ok = server mode, fail = standalone
// dispatches CustomEvent 'scav-runtime-mode-changed'
```

- **Native model limitation:** CORVUS is an investigative/evidence workbench (cases, sources, quotes, entities, omissions, timelines). It has no native quiz/mastery/LMS engine and no native designation fields. Tutor logic must live in data-only packs (teaching-module, checklists, NLP wordlists, prompt templates) plus IndexedDB/persisted state, unless the app's code is extended.

---

## 3. What I built — inventory of deliverables

Four layered JSON specs plus copy-paste-ready pack payloads:

| Deliverable | Version | Purpose |
|---|---|---|
| `scavenger-tutor-robot-v1` | 1.0.0 | Concept graph, syllabus units, seed quiz items, omission flags, ingest instructions |
| `scavenger-tutor-robot-learning` | 1.1.0 | Learner state, salience routing (user/self/dual/quarantine), self-curriculum metrics, inspection cycles, findings, upgrade proposals, update rules, audit log |
| Capability reframe (inline v1.2) | — | `goal_scope`, capability tree (`owner: user|self`), teaching + self-verification as real blockers |
| `scavenger-designation` | 1.3.0 | Stage/faculty/subject/language/level taxonomy, classification rules, designations for the SA files + theory books |
| Pack conversion (v1.4) | — | `scavenger-pack` teaching module + NLP Framing & Omission Wordlist + Investigation Checklist (copy-paste ready) |

Nothing had yet been imported into the app when this handover was written. The packs are ready to be applied through Declarative JSON Upgrade Studio (`Paste JSON / Stream` or `Import JSON Pack / Bundle`).
(See Part 2: the school and university packs were later built as real files and tested; the five specs above remain design documents.)

---

## 4. JSON spec details to preserve

### 4.1 `scavenger-tutor-robot-v1` (1.0.0) — Tutor / Concept Spec

- **`sources`**:
  - `szepesvari-rl` — *Algorithms for Reinforcement Learning*, Csaba Szepesvári, 2010, role: control
  - `lindholm-sml` — *Supervised Machine Learning*, Lindholm / Wahlström / Lindsten / Schön, 2022, role: perception
  - optional third from a pasted blurb: `bonabeau-swarm` — *Swarm Intelligence: From Natural to Artificial Systems*, Bonabeau / Dorigo / Theraulaz, 1999, role: multi_agent
  - None of the PDFs were ever provided; `quote`/`page` fields must stay `null` and `status: pending_ingest` until real text is ingested.
- **`concepts`** (23): `mdp`, `value-function`, `bellman-operator`, `policy-evaluation`, `value-iteration`, `policy-iteration`, `td-learning`, `q-learning`, `sarsa`, `actor-critic`, `policy-gradient`, `exploration`, `bandit`, `function-approximation`, `linear-regression`, `regularisation`, `logistic-regression`, `gradient-descent`, `maximum-likelihood`, `bias-variance`, `cross-validation`, `classification`, `overfitting`. Each has `focus_terms`, `definition`, `depends_on`, `confidence: seed`.
- **`concept_edges`** (22): prerequisite / contrast / related.
- **`syllabus_units`** (8): u1 Estimation foundations → u8 Bridge: ML to control.
- **`quiz_items`** (7 synthetic seeds, `quote: null`, `status: seed`).
- **`omission_flags`** (o1–o10): kinematics/dynamics, classical control (PID/state-space/MPC), actuators/motors, sensors/signal conditioning, simulation (MuJoCo/PyBullet/Gazebo), embedded/firmware, mechanical/CAD, safety/certification, ROS/middleware, power/batteries.
- **`ingest_instructions`**: merge by id; promote to verified only on verbatim quote; match `focus_terms` to sentences; flag zero-hit omissions.

### 4.2 `scavenger-tutor-robot-learning` (1.1.0) — Learning & Self-Audit Spec

- `actors`: `user:primary`, `agent:self`, `human:reviewer`.
- `learner_state`: per actor×concept — `mastery 0..1`, `attempts`, `correct`, `decay_rate`, `confidence`.
- `salience_rules`: weights (`user_relevance 0.5`, `self_relevance 0.3`, `centrality 0.2`); routes `user`, `self`, `dual`, `quarantine` (below 0.2).
- `self_curriculum` metrics + thresholds:
  - `sc:coverage` (≥3 verified quotes per concept; 0.7 target)
  - `sc:citation_integrity` (1.0)
  - `sc:quiz_accuracy` (0.8)
  - `sc:mastery_calibration` (0.5)
  - `sc:omission_recall` (0.8)
  - `sc:sentence_match_precision` (0.85)
- `inspection_cycle` (8 checks): `coverage_gap` (on_ingest), `citation_missing` (on_session_start), `quiz_leak`, `mastery_stagnation`, `difficulty_miscalibration`, `omission_drift`, `contradiction`, `self_regression`.
- `findings` — append-only; status open/resolved/wontfix.
- `upgrade_proposals` (6 seeded): scope `state|content|config|code`; code requires human approval.
- `update_rules`:
  - mastery update: correct `+0.25*(1−m)`, wrong `−0.35*m`
  - nightly decay
  - difficulty calibration
  - importance reweight
  - quote binding on ingest
  - omission recheck on ingest
  - golden capture on disputed answers
- `generation_rules`: user items must map to syllabus + citation; self items derived from audit log/findings; golden tests from prediction errors; review gate for synthetic/unconfident/uncited.
- `audit_log` — append-only.

### 4.3 Capability reframe (inline v1.2)

- `goal_scope`: `software_agents | swarm | embodied | hybrid`.
- `capabilities` (owner user): perception_estimation, decision_under_uncertainty, learning_generalisation, coordination (scope-conditioned).
- `capabilities` (owner self): `cap:teaching`, `cap:verification` — flagged as real blockers (spec-derived, not in books).
- Extra cycles: `ic:capability_gap`, `ic:self_capability_gap`.
- Hardware omissions downgraded to `optional_embodiment` when goal_scope is software_agents.
- Focus is capabilities, not physical robot-building.

### 4.4 `scavenger-designation` (1.3.0) — Grade/Faculty Taxonomy & Routing

- Taxonomy dimensions: `stage` (grade10/11/12, tertiary), `faculty` (commerce, sciences, languages, humanities, technology, computing), `subject`, `language`, `language_level`.
- Aliases + `authority_terms` (from the DBE Grade 12 catalogue).
- Designations assigned to the four SA files + theory books:

| File | Stage | Faculty | Subject | Language | Level | Confidence |
|---|---|---|---|---|---|---|
| `1a MTG Accounting AF 18 Sept 2014.pdf` | Grade 12 | Commerce | Accounting | Afrikaans | — | 0.99 |
| `Afrikaans HL P1 May-June 2026 MG.pdf` | Grade 12 | Languages | Afrikaans HL | Afrikaans | HL | 0.98 |
| `Afrikaans SAL P2 May-June 2026 EC.pdf` | Grade 12 | Languages | Afrikaans SAL | Afrikaans | SAL | 0.98 |
| `szepesvari-rl` | Tertiary | Computing | RL Algorithms | English | — | 0.95 |
| `lindholm-sml` | Tertiary | Computing | Supervised ML | English | — | 0.95 |
| `bonabeau-swarm` (optional) | Tertiary | Computing | Swarm Intelligence | English | — | 0.95 |

- `classification_rules` in priority order:
  - `cr:override_manual` (0) → `cr:isbn` (1) → `cr:filename` (2) → `cr:title_fuzzy` (3) → `cr:language_signal` (4) → `cr:keyword_signal` (5)
  - Stop at first ≥ 0.9; otherwise `ambiguous` → human:reviewer.
- `salience_hook` (the concrete link between designation and user-vs-self routing):
  - course match = 1.0
  - same faculty = 0.5
  - tertiary-to-Grade12 learner = 0.1
- `ingest_instructions`: authority-first — ingest DBE catalogue into ISBN + alias index; designations from `cr:isbn` are exact; everything else is a guess below 0.9; ambiguous → reviewer; material_items inherit designation from parent source unless overridden; concepts inherit subject/faculty but never stage.

### 4.5 Design principles to preserve

1. **Honesty of quotes** — never fabricate verbatim quotes/pages; quote/page stay `null` with `status: pending_ingest` until real text is ingested.
2. **Citation integrity gate** — verified ⇒ verbatim quote + page; otherwise demote to `pending_ingest`.
3. **Salience routing** — Grade 12 CAPS material → user course track; tertiary RL/ML/Swarm → self/agent development unless `goal_scope` includes it for user; `dual` where a worked example also serves as a regression test.
4. **Omission auditing** — flag absent domains (hardware + teaching + self-verification); update flags when corpus later covers them. The gap-inspector is also the verification tool for the concept list.
5. **Safe upgrades** — data-only JSON packs; code-scope proposals human-gated (`human:reviewer`); never auto-overwrite confirmed human designations.
6. **Concept list unverified** — the 23 concepts were seeded from general knowledge of the two books, not from their text. Expect `ic:coverage_gap` to reveal mismatches after ingest; treat that as the system working, not a bug.

---

## 5. Copy-paste-ready payloads for the app

### 5.1 Custom NLP Framing & Omission Wordlist

Pack Name: `Grade12-Tertiary Designation & Omission`

Loaded Framing Terms:

```
Markov decision process, MDP, value function, Bellman operator, policy evaluation, value iteration, policy iteration, temporal difference, Q-learning, SARSA, actor-critic, policy gradient, exploration, exploitation, bandit, function approximation, linear regression, logistic regression, gradient descent, maximum likelihood, bias-variance, cross-validation, classification, overfitting, reinforcement learning, supervised learning, swarm intelligence, self-organisation, stigmergy, division of labour, decentralised control, emergent behaviour, Grade 12, Graad 12, Grade 11, Grade 10, Tertiary, Accounting, Rekeningkunde, Afrikaans Huistaal, Afrikaans Home Language, Afrikaans Tweede Addisionele Taal, Afrikaans Second Additional Language, Mathematics, Wiskunde, Reinforcement Learning, Supervised Machine Learning, Swarm Intelligence, Commerce, Sciences, Languages, Humanities, Technology, Computing, Home Language, First Additional Language, Second Additional Language
```

Omission / Baseline Watch Keywords:

```
kinematics, dynamics, actuator, motor, torque, encoder, IMU, PID, state-space, MPC, MuJoCo, PyBullet, Gazebo, firmware, microcontroller, CAD, fabrication, emergency stop, certification, ROS, battery, power budget, teaching, pedagogy, self-verification, calibration, citation, quote, page number
```

Tap **Validate & Activate Pack**.

### 5.2 Custom Investigation Checklist

```
Every verified claim must have a verbatim quote and page number; else demote to pending_ingest.
Flag any concept with fewer than 3 verified quotes as coverage_gap.
Re-run omission keywords after ingest; if a previously missing domain now has hits, update omission flag.
Check conflicting verified quotes on the same concept and route to reviewer.
Designate every source to Stage, Faculty, Subject, Language, Language Level using the DBE catalogue as authority; mark ambiguous as needs_review.
Route Grade 12 course material to user and Tertiary RL/ML/Swarm to self unless goal_scope includes it.
Flag teaching/pedagogy capability gap and self-verification gap as blockers.
Track user capabilities vs targets; list weakest concepts when below target.
```

### 5.3 Custom HTTPS Research Connector — OpenAlex

- Pack Name: `OpenAlex Academic Search`
- URL: `https://api.openalex.org/works?search={query}&per-page=5`
- Items Array Path: `results`
- Title Field: `title`
- URL Field: `id`
- Text / Snippet Field: `title` (**caveat:** OpenAlex returns `abstract_inverted_index` as an object, not a plain-text abstract — using `title` avoids breakage)

### 5.4 Teaching Module (`scavenger-pack`, `type: "teaching-module"`)

Pack ID: `corvus-grade-designation-tutor`
Name: `Grade/Faculty Designation, Omission Audit & Self-Verification Guide`
Version: `1.0.0`
Schema: matches the confirmed `scavenger-pack` shape (see section 2).
Contents (all written in this session; full JSON was produced in chat):
- 4 lessons:
  1. Designate Every Source: Stage, Faculty, Subject, Language, Level
  2. Route User Course Material vs Self/Agent Material
  3. Inspect What Is Lacking: Omission & Coverage Audit
  4. Capability Targets: User vs Self
- 4 practice prompts (SA designation; Szepesvári routing; missing citation; self-capability blockers)
- 4 learning concepts (Designation Tuple; Salience Routing; Omission Baseline Check; Citation Integrity Gate)

---

## 6. Integration map: where this layer plugs into the app

| Existing UI / feature | What my layer supplies |
|---|---|
| `Sources & Ingestion` (FORAGER) | Designation rules from `scavenger-designation` applied after each file extraction; OpenAlex connector for academic queries |
| `Narrative & Omission` (ASCENT) | Omission wordlist (`focus_terms` + omission keywords); checklist items from section 5.2 |
| `Evidence & Graph` | Concept graph (`concepts`, `concept_edges`); citation integrity gate |
| `Chronology & Squeeze` (PANOPTIC) | Not covered by my specs — remains for the technical handover's folder/import design |
| `Inspect` / `Guide` | Teaching-module lessons; practice prompts; learning concepts |
| `Declarative JSON Upgrade Studio` | Direct import target for all packs in section 5 |
| `inferMeta()` / School classification (from technical handover) | `stage`, `faculty`, `subject`, `language`, `language_level` taxonomy and aliases; `classification_rules` priority order |
| `saveSchoolSources()` / IndexedDB | Designation record + extraction status + evidence; per-source designation should persist alongside source record |
| `Buu Updater` | Self-verification / upgrade proposals — but only usable in server mode; for now keep as spec-only |

**Concrete link between designation and user-vs-self routing** (what the user asked for): designation feeds `salience_rules.user_relevance` — course match 1.0, same faculty 0.5, tertiary-to-Grade12 learner 0.1. This is how the app tells "material for the user's course" apart from "material for its own development".

---

## 7. Mandatory build scope (summarised from the user's technical handover)

These are the user's explicit build requirements; they are mandatory and come from the two attached documents. The receiving AI must follow them in full.

### Priority order

1. **Whole-folder selection** — immediate priority. Browser-supported directory selection: `<input type="file" webkitdirectory multiple>`, `webkitRelativePath`, File System Access API where supported; check Android browser/WebView compatibility; graceful fallback.
2. **Recursive folder scanning** — enumerate nested subfolders; preserve relative paths as provenance; do not trust folder names.
3. **Automatic classification** — improve existing `inferMeta()`; grade 1–12, phases (Foundation 1–3, Intermediate 4–6, Senior 7–9, FET 10–12), subjects listed, document types, language inference (English, Afrikaans, isiXhosa, isiZulu, Sesotho, Sepedi), topic hints, confidence, review-required flag.
4. **Reliable document extraction** — TXT, MD, CSV, HTML, XML, JSON, RTF; PDF.js; OCR (Tesseract) for scanned PDFs/images; Office parser for DOCX/PPTX/XLSX. Extraction statuses: `text-extracted`, `no-text-layer-detected`, `needs-extraction-review`.
5. **Large-import reliability** — batch processing, progress indicators, background-friendly, memory-aware, duplicate detection, retry, pause/resume, persistent import state, clear failure report.
6. **Archive compatibility** — the addendum (section 8) raises encrypted 7z to critical priority.
7. **Curriculum verification** — connect to genuine CAPS/NSC material; do not invent weightings; prefer SBA 25% / Final exam 75% as discussed; do not infer from SBA alone.
8. **Lesson generation and organisation** — structured lessons from verified source material, retaining provenance and distinguishing generated explanations from source content.

### Expected deliverable (first pass)

A complete updated HTML application preserving existing SCAVENGER functionality, including:
1. Whole-folder selection
2. Recursive scanning
3. Automatic per-file classification
4. Automatic School routing
5. Extraction status reporting
6. Import progress
7. Duplicate protection
8. Persistent storage
9. Graceful handling of unsupported files
10. Clear report of what succeeded/failed

Include a concise technical changelog. Explain which features were actually tested and on which environment. If a feature cannot be implemented reliably, explain the limitation rather than pretending it works.

---

## 8. Critical addendum — archive engine (mandatory)

### 8.1 Encrypted 7z support — critical priority

SCAVENGER must accept, inspect, decrypt and extract password-protected `.7z` archives, target ≥ 300 MB. User flow: select `.7z` → enter password when requested → inspect → decrypt/extract accessible contents → scan all folders/subfolders → auto-classify and route → report successful/failed/unsupported/unreadable.

Do not require the user to manually extract with another app first.

Use a reliable 7z-compatible decoder with encryption support (7z AES). Investigate an open-source 7z-capable WebAssembly implementation subject to its actual encryption/format support. The existing native ZIP reader cannot handle 7z.

### 8.2 Strict HTML file-size requirement

Do not increase the actual size of the existing HTML file to embed a massive archive-decoding library. Preserve the existing HTML file size as closely as technically possible.

Use modular architecture:
- Keep main HTML lean.
- Load archive decoder as a separate module or asset.
- Prefer a locally packaged decoder.
- Avoid depending exclusively on unreliable external CDNs.
- Keep decoder separate from main HTML source.
- Ensure the Android APK packaging process includes required decoder assets.

Distinction: keeping HTML unchanged in size does not mean the decoder can have zero size. Decoder assets may increase overall package size but must not be injected into the HTML file.

### 8.3 Large archive handling

A 300 MB archive must not freeze or exhaust memory. Implement worker-based extraction where supported, streaming/incremental where the decoder permits, batch extraction, memory-aware processing, progress reporting, cancellation/recovery, temporary storage management, duplicate detection, persistent import state, password error handling. Do not load every extracted file into memory simultaneously. If the device cannot safely process the archive, report the real limitation and preserve the original archive. Never silently discard files.

### 8.4 Password and security handling

- Ask for the archive password when required.
- Never attempt to bypass archive encryption.
- Do not save passwords in ordinary application storage.
- Do not log passwords.
- Do not transmit archive passwords to external services.
- Clear temporary password data when no longer needed.
- Do not execute scripts or other active content found inside extracted archives.
- If a password is incorrect, explain clearly without corrupting the source archive.

### 8.5 Preserve the entire existing SCAVENGER application

Do not turn SCAVENGER into a School-only application. Before modifying the HTML, inspect the complete application and produce an inventory of existing features. Preserve all existing modules, interfaces, storage, navigation and functionality unless the user explicitly authorises a change.

Do not overlook (and do not assume this is the only list):
- Tea Room
- School and educational functions
- Archive Vault
- Existing import and extraction functionality
- Homework photograph and OCR functionality
- Existing AI Engine
- FORAGER
- ASCENT
- PANOPTIC
- CORVUS
- Evidence and source-management tools
- Existing reports and investigation functionality
- Existing user settings and persistent data

**Tea Room — explicit preservation requirement:** must not disappear, be renamed, be replaced, or have its functionality silently removed. Locate its existing implementation, identify dependencies, verify it still works after modifications. If it is a conversational/collaborative area, preserve existing behaviour and integrations rather than creating a generic replacement. Do not assume an absent item in a proposed feature list is permission to delete it.

### 8.6 Regression testing before delivery

After implementing the archive engine and folder importer:
1. Compare original and updated feature inventories.
2. Verify Tea Room remains present.
3. Verify existing modules still open.
4. Verify existing IndexedDB data remains accessible.
5. Verify Archive Vault still works.
6. Test ordinary ZIP extraction.
7. Test password-protected 7z extraction.
8. Test archives exceeding 300 MB where suitable test files and hardware are available.
9. Test nested folder scanning.
10. Test interrupted imports and recovery.
11. Confirm the main HTML file has not grown because of an embedded decoder.
12. Report actual HTML file size before and after modification.

Do not claim large-archive support is working unless tested with an appropriately sized encrypted archive.

---

## 9. Homework and lesson structure (from technical handover)

- **Homework photograph and OCR** feature direction (already part of development direction): photograph homework → OCR → display recognised text for review → save submission → track submission status (`Submitted`, `Not assessed`). No reward/voucher system in this version. Do not use handwriting as biometric identity verification. OCR is not proof of independent completion. Distinguish submitted photograph from assessed/verified work.
- **Educational lesson structure** (School Upgrade Centre accepts separate lesson files, up to 12 lessons per file): lesson title, learning aim, grade, phase, subject, language, topic, assessment level, key points, worked examples, practice questions, source references, verification status. Auto-populate metadata where possible; show a review request with best proposed classification where confidence is insufficient.
- **Initial content priorities** — Grade 12 first: Mathematics, English, Physical Sciences; then expand to Grades 10–11, then 7–9, then 1–6. Chemistry is normally a strand within Physical Sciences unless the underlying schema explicitly supports a separate subject. Do not invent examination weightings.

---

## 10. Storage and data integrity

- Preserve existing IndexedDB architecture unless there is a clear technical reason to change it.
- Preserve imported source records; avoid duplicate imports; preserve filenames and relative paths; preserve extracted text and metadata; record extraction failures; maintain import history.
- Do not erase existing School content during upgrades; make import operations recoverable after browser restart; avoid replacing the application with a new empty database.
- The user prefers incremental JSON upgrades and modular functionality rather than repeatedly replacing the entire application.
- If a database schema change is needed, implement a versioned migration with a backup or rollback strategy.

---

## 11. Constraints and do-nots

### Constraints
- User has limited budget. Prefer free/open-source, browser-native capabilities, local processing, existing dependencies, no compulsory subscriptions, no paid API required for basic importing.
- AI may improve classification and lesson generation, but the importer must retain useful offline or non-AI functionality.
- Respect document access restrictions and copyright. Do not bypass passwords, access controls or licensing restrictions.
- Mobile-only: user has no PC. Working paths are AI Studio web (proxy mode) + Declarative JSON Upgrade Studio, and optionally Termux (F-Droid) or GitHub Codespaces if a Node/Express server is ever needed.

### Do not
- Rebuild SCAVENGER from scratch.
- Replace the existing application with a generic school app.
- Remove existing modules (especially Tea Room).
- Discard IndexedDB data.
- Claim that the user's archive has been successfully inspected when it has not.
- Invent curriculum content or examination weightings.
- Claim OCR is always accurate.
- Treat inferred metadata as verified fact.
- Require the user to manually organise their entire collection.
- Make the user repeat work already completed.
- Add unnecessary paid infrastructure.
- Bloat the HTML file to embed a decoder.

The existing app must be extended, not casually replaced.

---

## 12. Open items for the receiving AI

1. Convert the v1.0/v1.1/v1.2/v1.3 specs into exact `scavenger-pack` JSON per pack type (checklist/wordlist field keys and length limits — split packs if the validator truncates). **[Part 2: partly done, see 13.4 and 13.5]**
2. Finish activating the OpenAlex connector (URL contains `{query}`; items path `results`; title `title`; URL `id`; text `title`). **[Part 2: connector format confirmed and tested, see 13.6]**
3. Provide a mobile workflow to get the four SA files into the corpus (public URL → `Fetch URL`, or excerpt-paste).
4. Decide persistence for learner_state / findings / audit_log given no native LMS engine (exported case JSON backup / IndexedDB / pack-driven prompt instructions).
5. Wire designation into `inferMeta()` and School routing so that selecting one large folder triggers auto-classification per file (section 7 priority order).
6. Add the archive engine as specified in section 8 (encrypted 7z, worker-based, separate asset, no HTML bloat).
7. Preserve Tea Room and every existing module; run the regression checklist in section 8.6 before reporting done.
8. After real ingestion of the theory PDFs, validate the 23-concept list against the actual books and add the optional `bonabeau-swarm` branch if `goal_scope` includes swarm.

---

## Appendix A — files seen in this project

- `1a MTG Accounting AF 18 Sept 2014.pdf` — Grade 12 / Commerce / Accounting / Afrikaans
- `Afrikaans HL P1 May-June 2026 MG.pdf` — Grade 12 / Languages / Afrikaans HL
- `Afrikaans SAL P2 May-June 2026 Eastern Cape.pdf` — Grade 12 / Languages / Afrikaans SAL
- `Consolidated Revised Grade 12 Catalogue 7 April 2025 (1).xlsx` — authority table (dedupe on ISBN; repeated headers mid-sheet; duplicate publisher blocks)
- `SCAVENGER-school-auto-import (1).html` — React 19.3.1 / Vite single-file SPA shell; text provided was truncated inside react-dom, so app UI/logic beyond the shell was not visible in that text
- `READ-ME-FIRST.txt` — APK build instructions (Appendix B)
- `for deepseekandclaude-teaching-assembly (1).json` — confirmed `scavenger-pack` teaching-module schema example

## Appendix B — how the Android APK build was done (reference only; not part of current build)

From `READ-ME-FIRST.txt`:
1. Create private GitHub repo `scavenger`.
2. Upload `app/`, `.github/`, `build.gradle`, `settings.gradle`, `gradle.properties` — keep folders as-is.
3. Actions tab → "Build SCAVENGER APK" → Run workflow.
4. Wait 3–5 minutes for green tick.
5. Download `SCAVENGER-apk` artifact.
6. Unzip → install `app-debug.apk`.

Wrapper is Gradle/Capacitor-style webview. In APK / `file://` mode, `window.__SCAV_STANDALONE__` is true, `/api/health` is not consulted, and the Buu Updater (server-mode only) stays locked. Declarative JSON Upgrade Studio works in both modes.

## Appendix C — designation table for the SA files (quick reference)

| File | Stage | Faculty | Subject | Language | Level |
|---|---|---|---|---|---|
| 1a MTG Accounting AF | Grade 12 | Commerce | Accounting | Afrikaans | — |
| Afrikaans HL P1 2026 | Grade 12 | Languages | Afrikaans HL | Afrikaans | Home Language |
| Afrikaans SAL P2 2026 | Grade 12 | Languages | Afrikaans SAL | Afrikaans | Second Additional Language |
| Catalogue xlsx | — (authority) | all | all | all | all |

For a Grade 12 learner, the theory books (Szepesvári / Lindholm / Bonabeau) route as **self/agent** material; `user_relevance` drops to 0.1; `self_relevance` is high — the same mechanism as the salience routing in section 4.2.

---

# PART 2 — WORK BUILT AND TESTED BY CLAUDE (after Part 1)

Part 2 describes what was actually built and tested in a later session (Claude, Android phone, headless-browser testing). Treat the AI Studio source as UNCHANGED: everything below was done by editing a built HTML copy and by writing JSON packs. Re-create it properly in the source code (React 19 + Vite; source paths seen in the bundle include /app/applet/src/App.tsx and components/BusinessRetailIntelligenceTab.tsx), then the user will rebuild the APK.
User note: the user is not an engineer. Give very simple steps and short explanations.

## 13.1 Corrections and clarifications to Part 1 (Part 2 wins)
1. "Custom Investigation Checklist" is the `framework` pack type. In the app it is ONLY a passive tick-box list. Ticks do nothing and are not saved. Do not treat section 5.2 as an active audit engine.
2. Pack types `guided-workflow` and `source-preset` pass the validator but no code applying them was found.
3. The only pack type that acts on documents is `nlp-ruleset`: "Scan Case Docs" lists, per document, which loadedTerms and omissionKeywords occur (lowercase substring match). `research-connector` ingests documents. `template` puts its prompt in the question box. `teaching-module` feeds the coach.
4. In the HTML build examined: "Tea Room" exists (about 8 references, including `tea_room`), so the preservation rule in section 8.5 is real. No `webkitdirectory` code exists yet (folder import must be built from scratch). The strings "Archive Vault" and "School Upgrade" were NOT found in that build; verify against the real source before relying on those names. The build is a development build (jsxDEV, about 5.6 MB), which can feel slow on a phone.
5. The app already has a "University & College" panel with a built-in faculty directory (12 faculties, 80+ departments) and a paper search. Reuse it; do not create a second faculty list if avoidable.

## 13.2 Facts about the JSON pack system (read from the code)
Import: Settings and More > Upgrade Centre & Packs > Import JSON Pack / Bundle. Storage key `scavenger_declarative_packs_v1` (localStorage). Other keys: `scav_ledger_workspace_v1`, `scav_ledger_theme`, `scav_business_retail_v1`.

Pack: `{format:"scavenger-pack", packageVersion:1, id, name, version, type, data}`. id must match `^[a-z0-9][a-z0-9._-]{1,63}$`. Max 250,000 bytes per pack.
Bundle: `{format:"scavenger-pack-bundle", packageVersion:1, bundleName, packages:[...]}` (import tested with 11 and 16 packs).

Validator limits confirmed:
- `template`: data.title, data.prompt (max 5000 chars).
- `framework`: data.title, data.stages (1-30 items, each max 300 chars).
- `nlp-ruleset`: data.title, data.loadedTerms (1-100 strings, each max 80), data.omissionKeywords (count not checked).
- `teaching-module`: lessons 1-12 (steps max 8, each max 300), practicePrompts max 16, learningConcepts max 24.
- `research-connector`: data.endpointUrl (https, contains `{query}`), itemsPath, titleField, textField, optional urlField/dateField, category. The app uses the first 8 items and strips HTML. The Connector Test Query box text becomes `{query}`.
- GOTCHA: the whole pack JSON is tested with `/<script\b|javascript:|on\w+\s*=/i`. Any text such as `publicationTypes=` or `minCitationCount=` (contains "onTypes=" / "onCount=") is REJECTED. Avoid URL parameters whose name contains "on" followed by letters then "=".

## 13.3 Packs built (all tested for import)
School (Grade 10-12): scav-designation-rules, scav-user-vs-self-routing, scav-self-audit-checklist (framework, passive), scav-omission-wordlist (nlp-ruleset), scav-designation-tutor (teaching-module).
University: scav-uni-designation-rules, scav-uni-faculty-map, scav-uni-routing, scav-uni-tutor.
Bundles: scav-designation-scanners-bundle (11 nlp-ruleset scanners), scav-content-sources-bundle (16 research connectors).
Their full JSON is in Appendix E of the single-file version, or in the packs/ folder of the zip version.

Logic carried by the designation and routing packs:
- School labels: STAGE (grade10/11/12/tertiary), FACULTY, SUBJECT, LANGUAGE, LANGUAGE LEVEL (HL/FAL/SAL). University labels: LEVEL (undergrad-1..3, honours, masters, doctoral), FACULTY, DEPARTMENT, SUBJECT, LANGUAGE, TYPE.
- Decision order, stop at the first clear answer: A user's own label, B ISBN or course code (letters = department, first digit = year), C file-name clues (MTG, P1/P2, HL/FAL/SAL, exam session), D title match, E language and keywords. If clues disagree: `needs_review`.
- Routing: USER, ADJACENT (support subject or nearby department), SELF, BOTH, QUARANTINE. A Grade 12 learner does not get tertiary theory as homework.
- University faculty map used: Commerce/EMS, Natural and Agricultural Sciences, Engineering and Built Environment, IT and Computing, Health Sciences, Humanities and Arts, Law, Education, Theology, Veterinary Science, each with departments.

## 13.4 Scanners and the three code changes

### 13.4.1 Scanner bundle (11 nlp-ruleset packs)
School stage, University level, Commerce, Natural Sciences, Engineering, IT and Computing, Health, Humanities, Law/Education/Theology, App Self-Development, Missing Evidence.
Extra optional fields added to nlp-ruleset data (validator ignores unknown fields): `faculty` (string) and `departments` (string[]).
Rules: terms lowercase and at least 4 characters (shorter ones match inside other words); course-code lists must contain a digit (for example `acc1`, `ecs2`).

### 13.4.2 Code change A: show faculty and departments in scan results
In the NLP scan handler (branch `type === "nlp-ruleset"`) each document result also returns `faculty: n.faculty` and `deptHits: (n.departments||[]).filter(d => text.includes(String(d).toLowerCase()))`. The result header shows `NLP Ruleset Scan Results — <packName> · FACULTY: <faculty> · DEPARTMENTS: <all departments>` and, if there are no documents, ` · No ingested documents to scan yet`. Each document line adds ` · FACULTY: x · DEPARTMENTS FOUND: a, b` (or "none matched"). Before the scan result state is set, call the hook `window.__scavScan && window.__scavScan(pack.name, n.faculty, n.departments, matches)`.
Why: with no documents the original UI showed nothing, so the user saw no faculties.

### 13.4.3 Code change B: Scan All + scanned status
- A floating green "Scan All" button on the Upgrade Centre & Packs screen when scanner packs exist. It runs every "Scan Case Docs" one after another (about 260 ms apart).
- After scanning, each scanner shows "✓ Scanned" (data attribute + CSS `::after`, so React does not remove it).
- A full-screen results sheet shows: (1) Best faculty for each document: score each faculty scanner as loadedHits + omissionHits + 3 x departmentHits; show the winner, departments found and the runner-up. (2) Scanners list with tick, faculty, document count, total hits. (3) Empty states: "No faculty scanners installed. Import scav-designation-scanners-bundle first." or "No documents to scan yet...". (4) A "Got it" button.
In React: build a ScanAllPanel component and call the scan handlers directly instead of clicking buttons.

### 13.4.4 Code change C: "Andre" guide (guided tour / walkthrough / coach marks)
A speech bubble at the bottom of the screen, avatar "A", name Andre, six steps with progress dots and "Step n of 6":
1 Tap Settings and More. 2 Tap Upgrade Centre & Packs. 3 Import the scanner bundle. 4 Press Scan All (bubble also has "Scan All now"). 5 Read the results, press "Got it". 6 Add documents (Ingest or Search & Ingest), then Scan All again.
- Each step completes automatically when its condition is true (menu item visible; "Installed Upgrade Packs" visible; "Scan: Commerce" visible; 3+ scanners logged; results sheet closed; a scan with documents), but not before 1.5 s on that step.
- The button to press pulses with an orange outline.
- When a step finishes the bubble "cracks": a red crack line draws (about 0.3 s), the bubble splits into two jagged halves (CSS clip-path) that fall and fade (0.55 s), then the next bubble pops in.
- Buttons: "I did it" (skip), "Hide" (shrinks to a round "A"). After step 6 the "A" restarts the guide. Progress saved in localStorage `andre_step` / `andre_hidden`.
- Colours come from the app's CSS variables (--card, --fg, --ac, --bd, --ok, --bad) with fallbacks, so theme packs restyle it.
Full working reference code: Appendix D (plain JavaScript injected before `</body>`). Port it into React components with the same texts and timings.

### 13.4.5 Safe-storage fix (why it exists)
Opening the HTML in a sandboxed preview (iframe without `allow-same-origin`) crashed the app with "Failed to read the 'localStorage' property... sandboxed", then "Service worker is disabled...". Fix: a tiny script at the TOP of `<head>` that tests localStorage/sessionStorage and, if they throw, swaps in in-memory objects; and, if `navigator.serviceWorker` throws, defines a stub (register rejects, getRegistrations resolves []). Nothing is saved in that mode (fine for previews). In source: wrap every storage and service-worker access in try/catch with an in-memory fallback, and skip service-worker registration when unavailable. Reference code: Appendix D.

## 13.5 Content sources (scav-content-sources-bundle, 16 research connectors)
- School: Simple English Wikipedia, Wikibooks, Afrikaans Wikipedia (MediaWiki search `action=query&list=search&srsearch={query}&srlimit=8&format=json&origin=*`, itemsPath `query.search`, title `title`, text `snippet`), Open Library (`docs`).
- University by level: Crossref `type:book` and `type:book-chapter` (itemsPath `message.items`, urlField `URL`); OpenAlex reviews `filter=type:review` and highly cited `filter=cited_by_count:%3E50` (itemsPath `results`, title `title`, urlField `id`).
- University by faculty (8): Semantic Scholar `fieldsOfStudy` filter (Commerce: Business,Economics; Natural Sciences; Engineering; Computer Science; Medicine; Humanities and Arts; Law; Education), itemsPath `data`, with abstracts.
- Tested with MOCKED API responses only (no live network was available): import, ingest of one source each, and Scan All assigning documents to the right faculty all worked. NOT tested against the real websites.
- School sources are general, not CAPS. Official CAPS papers, memos and guides must come through "Fetch URL" with public links.
- Not built yet: "Fetch All" for connectors; linking scanners to the built-in University & College faculty list.

## 13.6 Test status (honest summary)
Tested in headless Chrome on a desktop: app loads without errors; bundles import; scanners run; faculty header shows; Scan All and results sheet work; Andre steps advance and crack on completion (step changes confirmed; the animation was not watched by eye); sandboxed-frame crash fixed. NOT tested: on the user's phone/APK, with real documents beyond mocked ones, and against live websites.

## 13.7 OPEN ITEMS added by Part 2
1. Business & Retail section not visible to the user. It exists: sub-tab key `business_retail`, label "Business & Retail" (flagged starter) inside the "Unified" group and the "ASCENT" group; component BusinessRetailIntelligenceTab; it renders when `s.has('business_retail')`; storage key `scav_business_retail_v1`. In a headless test of the Settings and More menu it was not listed. Find out why it is hidden on the phone (menu filter, mode switch or missing entry) and make it reachable.
2. The user asked for a JSON that changes "profession requirements" to "progression requirements". No on-screen label with that text was found. The only match is a command-palette search keyword string for "Learn · Investigation Academy" (`...courses tests exams profession requirements`). A JSON pack cannot rename arbitrary UI text; do it as a source edit and ask the user where they see the wrong words.
3. The three theory PDFs and the Grade 12 PDFs/catalogue are not ingested (the app has no local file upload). Use public links or pasted text; build folder import as in section 7.
4. Combine Part 1 section 12 items with the above.

## 13.8 Delivery files that accompany this handover
packs/ (all pack and bundle JSON), andre-guide-and-scan-all.js, storage-shim.js, index-with-faculties.html (the patched build, for comparison only). In the single-file version the code and packs are embedded in Appendices D and E.


---

## Appendix D — reference code (plain JavaScript)

### D1. storage-shim.js (put inside a <script> at the top of <head>)

```js
/*scav-storage-shim*/(function(){function mk(){var d={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}
['localStorage','sessionStorage'].forEach(function(n){var ok=true;try{var s=window[n];s.setItem('__scavt','1');s.removeItem('__scavt')}catch(e){ok=false}
if(!ok){try{Object.defineProperty(window,n,{value:mk(),configurable:true})}catch(e){}}});try{navigator.serviceWorker;}catch(e){try{var sw={register:function(){return Promise.reject(new Error('sw off'))},getRegistrations:function(){return Promise.resolve([])},getRegistration:function(){return Promise.resolve(undefined)},addEventListener:function(){},removeEventListener:function(){},ready:new Promise(function(){}),controller:null};Object.defineProperty(Navigator.prototype,'serviceWorker',{get:function(){return sw},configurable:true})}catch(e2){}}
try{window.indexedDB}catch(e){}})();
```

### D2. andre-guide-and-scan-all.js (Scan All + Andre; inject before </body>; it expects the scan hook window.__scavScan from change A)

```js
/*scav-andre-guide*/(function(){
if(window.__andreInit)return;window.__andreInit=true;
var LS=null;try{LS=window.localStorage}catch(e){}
function sget(k){try{return LS?LS.getItem(k):null}catch(e){return null}}
function sset(k,v){try{if(LS)LS.setItem(k,v)}catch(e){}}
var scans={},running=false,resultsOpen=false,resultsClosed=false,animating=false,stepShownAt=Date.now();
window.__scavScan=function(name,faculty,depts,matches){scans[name]={name:name,faculty:faculty||null,departments:depts||[],matches:matches||[],at:Date.now()}};
function $(s){return document.querySelector(s)}
function all(s){return [].slice.call(document.querySelectorAll(s))}
function findEl(txt,exact){txt=txt.toLowerCase();return all('button,label,a,[role=button]').find(function(b){var t=(b.innerText||'').trim().toLowerCase();return exact?t===txt:t.indexOf(txt)===0||t.indexOf(txt)>-1&&t.length<60})}
function bodyHas(t){return (document.body.innerText||'').indexOf(t)>-1}
function onPacks(){return bodyHas('Installed Upgrade Packs')}
function scanButtons(){return all('button').filter(function(b){return (b.innerText||'').trim()==='Scan Case Docs'})}
function cardName(btn){var el=btn;for(var i=0;i<6&&el;i++){el=el.parentElement;if(!el)break;var lines=(el.innerText||'').split('\n').map(function(x){return x.trim()}).filter(Boolean);if(lines.length&&lines.length<14){var f=lines[0];if(scans[f])return f;for(var k in scans){if(lines[0]===k||lines[0].indexOf(k)===0)return k}}}return null}
function score(m){return (m.loadedHits||[]).length+(m.omissionHits||[]).length+3*(m.deptHits||[]).length}
/* ---------- styles ---------- */
var css=document.createElement('style');css.textContent=
'#andre-bubble,.a-half{position:fixed;left:10px;right:10px;bottom:12px;z-index:99990;background:var(--card,#fff);color:var(--fg,#141518);border:2px solid var(--ac,#2962ff);border-radius:18px;box-shadow:0 8px 28px rgba(0,0,0,.28);padding:10px 12px;font:14px/1.35 system-ui,sans-serif;display:flex;gap:10px;max-width:560px;margin:0 auto}'+
'@media(prefers-color-scheme:dark){#andre-bubble,.a-half,#andre-res{background:var(--card,#1e222d);color:var(--fg,#d1d4dc)}}'+
'#andre-bubble.a-pop{animation:aPop .45s cubic-bezier(.2,1.4,.4,1)}'+
'@keyframes aPop{0%{transform:scale(.5) translateY(30px);opacity:0}100%{transform:none;opacity:1}}'+
'.a-av{flex:0 0 38px;height:38px;border-radius:50%;background:var(--ac,#2962ff);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px}'+
'.a-body{flex:1;min-width:0}.a-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.a-step{font-size:11px;opacity:.65}'+
'.a-text{margin:3px 0 6px}.a-dots{display:flex;gap:5px;margin-bottom:7px}.a-dots i{width:18px;height:5px;border-radius:3px;background:var(--bd,#cfd3dc)}.a-dots i.on{background:var(--ok,#089981)}.a-dots i.now{background:var(--ac,#2962ff)}'+
'.a-btns{display:flex;flex-wrap:wrap;gap:6px}.a-btns button{border:1px solid var(--bd,#cfd3dc);background:transparent;color:inherit;border-radius:9px;padding:6px 10px;font-size:13px}.a-btns button.main{background:var(--ac,#2962ff);color:#fff;border-color:var(--ac,#2962ff);font-weight:600}'+
'.a-crack{position:absolute;inset:0;pointer-events:none;border-radius:18px}.a-crack path{fill:none;stroke:var(--bad,#f23645);stroke-width:2.5;stroke-dasharray:400;stroke-dashoffset:400;animation:aDraw .3s forwards}@keyframes aDraw{to{stroke-dashoffset:0}}'+
'.a-half{margin:0 auto;pointer-events:none;transition:transform .55s ease-in,opacity .55s ease-in}'+
'#andre-mini{position:fixed;left:10px;bottom:12px;z-index:99990;width:42px;height:42px;border-radius:50%;background:var(--ac,#2962ff);color:#fff;border:0;font-weight:700;font-size:18px;box-shadow:0 4px 14px rgba(0,0,0,.3)}'+
'.andre-pulse{outline:3px solid #f59e0b!important;outline-offset:2px;animation:aPulse 1s infinite}@keyframes aPulse{50%{outline-color:transparent}}'+
'#andre-scanall{position:fixed;right:10px;bottom:150px;z-index:99980;background:var(--ok,#089981);color:#fff;border:0;border-radius:26px;padding:12px 18px;font-weight:700;font-size:15px;box-shadow:0 4px 14px rgba(0,0,0,.35)}'+
'button[data-andre-scanned]::after{content:" \\2713 Scanned";color:var(--ok,#089981);font-weight:700;margin-left:6px}'+
'#andre-res{position:fixed;inset:0;z-index:99995;background:var(--card,#fff);color:var(--fg,#141518);overflow:auto;padding:16px 14px 90px;font:14px/1.4 system-ui,sans-serif}'+
'#andre-res h2{margin:0 0 4px;font-size:18px}#andre-res h3{margin:16px 0 6px;font-size:14px}#andre-res .row{border:1px solid var(--bd,#cfd3dc);border-radius:10px;padding:8px 10px;margin-bottom:6px}#andre-res .ok{color:var(--ok,#089981);font-weight:700}#andre-res .mut{opacity:.65;font-size:12px}#andre-res .got{position:fixed;left:14px;right:14px;bottom:14px;background:var(--ac,#2962ff);color:#fff;border:0;border-radius:12px;padding:13px;font-weight:700;font-size:15px}';
document.head.appendChild(css);
/* ---------- steps ---------- */
var STEPS=[
{t:"Hi, I'm Andre. I'll show you the way. First tap <b>Settings and More</b>.",hl:function(){return findEl('settings and more')},done:function(){return onPacks()||!!findEl('upgrade centre')}},
{t:"Now tap <b>Upgrade Centre &amp; Packs</b>.",hl:function(){return findEl('upgrade centre')},done:function(){return onPacks()}},
{t:"Add the scanners. Tap <b>Import JSON Pack / Bundle</b> and choose <b>scav-designation-scanners-bundle</b>.",hl:function(){return findEl('import json')},done:function(){return bodyHas('Scan: Commerce')}},
{t:"Press the green <b>Scan All</b> button. I will tick each scanner when it has run.",hl:function(){return $('#andre-scanall')},action:{label:'Scan All now',fn:function(){scanAll()}},done:function(){return Object.keys(scans).length>=3}},
{t:"Look at the results. Each scanner shows a tick. Press <b>Got it</b> when you have read them.",done:function(){return resultsClosed},action:{label:'Show results',fn:function(){showResults()}}},
{t:"Last step: add documents. Tap <b>Ingest</b>, add a source, then come back and press Scan All again to see which faculty each one belongs to.",hl:function(){return findEl('ingest',true)||findEl('ingest')},done:function(){return Object.keys(scans).some(function(k){return scans[k].matches.length>0})}}
];
var step=parseInt(sget('andre_step')||'0',10)||0,hidden=sget('andre_hidden')==='1',finished=step>=STEPS.length;
function save(){sset('andre_step',String(step));sset('andre_hidden',hidden?'1':'0')}
var bubble=null,hlEl=null;
function dots(){var h='';for(var i=0;i<STEPS.length;i++)h+='<i class="'+(i<step?'on':i===step?'now':'')+'"></i>';return h}
function render(pop){
 clearBubble();
 if(finished){mini();return}
 if(hidden){mini();return}
 var s=STEPS[step];bubble=document.createElement('div');bubble.id='andre-bubble';if(pop)bubble.className='a-pop';
 bubble.innerHTML='<div class="a-av">A</div><div class="a-body"><div class="a-top"><b>Andre</b><span class="a-step">Step '+(step+1)+' of '+STEPS.length+'</span></div><div class="a-text">'+s.t+'</div><div class="a-dots">'+dots()+'</div><div class="a-btns"></div></div>';
 var b=bubble.querySelector('.a-btns');
 if(s.action){var a=document.createElement('button');a.className='main';a.textContent=s.action.label;a.onclick=s.action.fn;b.appendChild(a)}
 var d=document.createElement('button');d.textContent='I did it';d.onclick=function(){advance()};b.appendChild(d);
 var h=document.createElement('button');h.textContent='Hide';h.onclick=function(){hidden=true;save();render()};b.appendChild(h);
 document.body.appendChild(bubble);stepShownAt=Date.now();
}
function clearBubble(){all('#andre-bubble,#andre-mini,.a-half').forEach(function(n){n.remove()});bubble=null}
function mini(){var m=document.createElement('button');m.id='andre-mini';m.textContent='A';m.title='Andre';m.onclick=function(){if(finished){step=0;finished=false}hidden=false;save();render(true)};document.body.appendChild(m)}
function advance(){if(animating)return;animating=true;crack(function(){step++;if(step>=STEPS.length)finished=true;save();animating=false;render(true);if(finished)toast('All steps done. Tap the A to restart.')})}
function crack(cb){
 if(!bubble){cb();return}
 var svg='<svg class="a-crack" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="M50 0 L46 9 L54 16 L47 25 L53 32 L49 40"/><path d="M46 9 L36 13 M54 16 L65 19 M47 25 L38 30" /></svg>';
 bubble.style.position='fixed';bubble.insertAdjacentHTML('beforeend',svg);
 setTimeout(function(){
  var A=bubble.cloneNode(true),B=bubble.cloneNode(true);A.id='';B.id='';A.className='a-half';B.className='a-half';
  A.style.clipPath='polygon(0 0,52% 0,46% 22%,54% 40%,47% 62%,53% 80%,49% 100%,0 100%)';
  B.style.clipPath='polygon(52% 0,100% 0,100% 100%,49% 100%,53% 80%,47% 62%,54% 40%,46% 22%)';
  bubble.style.visibility='hidden';document.body.appendChild(A);document.body.appendChild(B);
  requestAnimationFrame(function(){requestAnimationFrame(function(){
   A.style.transform='translate(-70px,110px) rotate(-14deg)';A.style.opacity='0';
   B.style.transform='translate(70px,130px) rotate(12deg)';B.style.opacity='0'})});
  setTimeout(function(){A.remove();B.remove();cb()},600);
 },380);
}
function toast(t){var d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:130px;z-index:99999;background:#222;color:#fff;padding:8px 14px;border-radius:20px;font:13px system-ui';document.body.appendChild(d);setTimeout(function(){d.remove()},2600)}
/* ---------- scan all ---------- */
function scanAll(){
 if(running)return;var btns=scanButtons();
 if(!btns.length){toast('Open Upgrade Centre & Packs first.');return}
 running=true;var pill=$('#andre-scanall');if(pill)pill.textContent='Scanning…';
 var i=0;(function next(){if(i>=btns.length){running=false;if(pill)pill.textContent='Scan All';markScanned();showResults();return}
  try{btns[i].click()}catch(e){}i++;setTimeout(next,260)})();
}
window.__andre={scanAll:scanAll,showResults:function(){showResults()},scans:scans};
function markScanned(){scanButtons().forEach(function(b){var n=cardName(b);if(n&&scans[n])b.setAttribute('data-andre-scanned','1')})}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;')}
function showResults(){
 closeResults();resultsOpen=true;var names=Object.keys(scans),total=scanButtons().length||names.length;
 var h='<h2>Scan All results</h2><div class="mut">'+names.length+' of '+(total||names.length)+' scanners \u2713 scanned</div>';
 var fac=names.filter(function(n){return scans[n].faculty}),docs={};
 fac.forEach(function(n){scans[n].matches.forEach(function(m){(docs[m.docTitle]=docs[m.docTitle]||[]).push({f:scans[n].faculty,s:score(m),d:m.deptHits||[]})})});
 var dk=Object.keys(docs);
 h+='<h3>Best faculty for each document</h3>';
 if(!fac.length)h+='<div class="row mut">No faculty scanners installed. Import scav-designation-scanners-bundle first.</div>';else if(!dk.length)h+='<div class="row mut">No documents to scan yet. Tap Ingest or Search &amp; Ingest, add a source, then press Scan All again.</div>';
 dk.forEach(function(k){var l=docs[k].sort(function(a,b){return b.s-a.s}),t=l[0];h+='<div class="row"><b>'+esc(k)+'</b><br>'+(t.s>0?'\u2192 <b>'+esc(t.f)+'</b> (score '+t.s+')'+(t.d.length?'<br>Departments found: '+esc(t.d.join(', ')):''):'No faculty matched')+(l[1]&&l[1].s>0?'<br><span class="mut">Next best: '+esc(l[1].f)+' ('+l[1].s+')</span>':'')+'</div>'});
 h+='<h3>Scanners</h3>';
 names.forEach(function(n){var sc=scans[n],tot=sc.matches.reduce(function(a,m){return a+score(m)},0);h+='<div class="row"><span class="ok">\u2713 Scanned</span> '+esc(n)+(sc.faculty?'<br><span class="mut">Faculty: '+esc(sc.faculty)+'</span>':'')+'<br><span class="mut">'+sc.matches.length+' document(s) \u00b7 total hits '+tot+'</span></div>'});
 var p=document.createElement('div');p.id='andre-res';p.innerHTML=h+'<button class="got">Got it</button>';
 p.querySelector('.got').onclick=function(){closeResults();resultsClosed=true};
 document.body.appendChild(p);
}
function closeResults(){var p=$('#andre-res');if(p)p.remove();resultsOpen=false}
/* ---------- tick loop ---------- */
function tick(){
 var pill=$('#andre-scanall');
 if(onPacks()&&scanButtons().length){if(!pill){pill=document.createElement('button');pill.id='andre-scanall';pill.textContent='Scan All';pill.onclick=scanAll;document.body.appendChild(pill)}}else if(pill&&!running){pill.remove()}
 markScanned();
 if(hlEl){hlEl.classList.remove('andre-pulse');hlEl=null}
 if(!finished&&!hidden&&STEPS[step]){var s=STEPS[step];try{var el=s.hl&&s.hl();if(el&&!animating){el.classList.add('andre-pulse');hlEl=el}}catch(e){}
  if(!animating&&Date.now()-stepShownAt>1500){try{if(s.done())advance()}catch(e){}}}
}
function start(){render(true);setInterval(tick,500)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();

```


---

## Appendix E — all pack JSON (minified; save each as its own .json file to import)

### scav-content-sources-bundle.json

```json
{"format":"scavenger-pack-bundle","packageVersion":1,"bundleName":"SCAVENGER Content Sources: School and University (16)","packages":[{"format":"scavenger-pack","packageVersion":1,"id":"src-school-simple-wiki","name":"School: Simple English Wikipedia","version":"1.0.0","type":"research-connector","data":{"title":"Simple English Wikipedia","endpointUrl":"https://simple.wikipedia.org/w/api.php?action=query&list=search&srsearch={query}&srlimit=8&format=json&origin=*","itemsPath":"query.search","titleField":"title","textField":"snippet","category":"institutional","dateField":"timestamp"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-school-wikibooks","name":"School: Wikibooks (open textbooks)","version":"1.0.0","type":"research-connector","data":{"title":"Wikibooks","endpointUrl":"https://en.wikibooks.org/w/api.php?action=query&list=search&srsearch={query}&srlimit=8&format=json&origin=*","itemsPath":"query.search","titleField":"title","textField":"snippet","category":"institutional","dateField":"timestamp"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-school-afrikaans-wiki","name":"School: Afrikaans Wikipedia","version":"1.0.0","type":"research-connector","data":{"title":"Afrikaanse Wikipedia","endpointUrl":"https://af.wikipedia.org/w/api.php?action=query&list=search&srsearch={query}&srlimit=8&format=json&origin=*","itemsPath":"query.search","titleField":"title","textField":"snippet","category":"institutional","dateField":"timestamp"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-school-openlibrary","name":"School: Open Library (books)","version":"1.0.0","type":"research-connector","data":{"title":"Open Library","endpointUrl":"https://openlibrary.org/search.json?q={query}&limit=8&fields=title,author_name,first_publish_year,key","itemsPath":"docs","titleField":"title","textField":"author_name","category":"institutional","dateField":"first_publish_year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-undergrad-books","name":"University Undergrad: Textbooks (Crossref)","version":"1.0.0","type":"research-connector","data":{"title":"Crossref books","endpointUrl":"https://api.crossref.org/works?query={query}&rows=8&select=title,URL,abstract,issued,type&filter=type:book","itemsPath":"message.items","titleField":"title","textField":"abstract","category":"academic","urlField":"URL"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-undergrad-chapters","name":"University Undergrad: Book chapters (Crossref)","version":"1.0.0","type":"research-connector","data":{"title":"Crossref book chapters","endpointUrl":"https://api.crossref.org/works?query={query}&rows=8&select=title,URL,abstract,issued,type&filter=type:book-chapter","itemsPath":"message.items","titleField":"title","textField":"abstract","category":"academic","urlField":"URL"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-honours-masters-reviews","name":"University Honours/Masters: Review papers","version":"1.0.0","type":"research-connector","data":{"title":"OpenAlex review papers","endpointUrl":"https://api.openalex.org/works?search={query}&per-page=8&filter=type:review","itemsPath":"results","titleField":"title","textField":"title","category":"academic","urlField":"id","dateField":"publication_year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-doctoral-research","name":"University Doctoral: Highly cited research","version":"1.0.0","type":"research-connector","data":{"title":"OpenAlex highly cited","endpointUrl":"https://api.openalex.org/works?search={query}&per-page=8&filter=cited_by_count:%3E50","itemsPath":"results","titleField":"title","textField":"title","category":"academic","urlField":"id","dateField":"publication_year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-commerce","name":"University Faculty: Commerce","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar Commerce","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=Business,Economics","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-natural-sciences","name":"University Faculty: Natural Sciences","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar Natural Sciences","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=Biology,Chemistry,Physics,Mathematics,Geology,Agricultural%20and%20Food%20Sciences","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-engineering","name":"University Faculty: Engineering","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar Engineering","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=Engineering,Materials%20Science","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-computing","name":"University Faculty: IT and Computing","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar IT and Computing","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=Computer%20Science","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-health","name":"University Faculty: Health Sciences","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar Health Sciences","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=Medicine","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-humanities","name":"University Faculty: Humanities and Arts","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar Humanities and Arts","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=History,Philosophy,Linguistics,Sociology,Psychology,Art,Geography,Political%20Science","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-law","name":"University Faculty: Law","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar Law","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=Law","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}},{"format":"scavenger-pack","packageVersion":1,"id":"src-uni-fac-education","name":"University Faculty: Education","version":"1.0.0","type":"research-connector","data":{"title":"Semantic Scholar Education","endpointUrl":"https://api.semanticscholar.org/graph/v1/paper/search?query={query}&limit=8&fields=title,abstract,url,year&fieldsOfStudy=Education","itemsPath":"data","titleField":"title","textField":"abstract","category":"academic","urlField":"url","dateField":"year"}}]}
```

### scav-designation-rules.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-designation-rules","name":"Grade, Faculty and Language Designation Rules","version":"1.0.0","type":"template","data":{"title":"Designate a Source: Grade, Faculty, Subject, Language, Level","prompt":"For every source I give you, label it with these five fields before anything else:\n1. STAGE: grade10, grade11, grade12 or tertiary.\n2. FACULTY: commerce, sciences, languages, humanities, technology or computing.\n3. SUBJECT: for example Accounting, Afrikaans, Mathematics, Reinforcement Learning.\n4. LANGUAGE: the language the material is written in.\n5. LANGUAGE LEVEL: for language subjects use HL (Home Language), FAL (First Additional) or SAL (Second Additional). Otherwise write n/a.\n\nDecide in this order and stop at the first clear answer:\nA. If I told you the label myself, use it. Never overwrite it.\nB. If an ISBN is given, match it to the DBE Grade 12 catalogue list I pasted.\nC. File name clues: MTG means Mind the Gap (Grade 12). P1 or P2 means exam paper. HL, FAL, SAL give the language level. A year and May-June or Nov give the exam session.\nD. Title match against the catalogue.\nE. Language of the text, then subject words.\nIf two steps disagree, or none is clear, write needs_review and ask me. Do not guess.\n\nAnswer in this shape: STAGE / FACULTY / SUBJECT / LANGUAGE / LEVEL / HOW DECIDED (A to E) / CONFIDENCE (high, medium, low).\nNever invent a quote or page number. If you have not read the text, write pending_ingest."}}
```

### scav-designation-scanners-bundle.json

```json
{"format":"scavenger-pack-bundle","packageVersion":1,"bundleName":"SCAVENGER Designation Scanners (11)","packages":[{"format":"scavenger-pack","packageVersion":1,"id":"scan-stage-school","name":"Scan: School (Grade 10-12)","version":"1.0.0","type":"nlp-ruleset","data":{"title":"School stage signals","loadedTerms":["grade 12","grade 11","grade 10","caps","mind the gap","senior certificate","memorandum","marking guideline","paper 1","paper 2","paper 3","may/june","examination","department of basic education","learner","study guide","past paper","home language","first additional language","second additional language","afrikaans","isixhosa","isizulu","sesotho","setswana","english home language","accounting","mathematics","mathematical literacy","physical sciences","life sciences","geography","business studies","economics","life orientation","tourism","consumer studies","information technology","computer applications technology","engineering graphics","dramatic arts","visual arts","religion studies"],"omissionKeywords":["hl p1","hl p2","fal p1","fal p2","sal p1","sal p2","term 1","term 2","term 3","term 4","eastern cape","western cape","gauteng","kwazulu-natal","limpopo","mpumalanga","free state","northern cape","north west","catalogue"],"faculty":"School, Grade 10 to 12","departments":["Accounting","Mathematics","Mathematical Literacy","Physical Sciences","Life Sciences","Geography","History","Business Studies","Economics","Life Orientation","Tourism","Consumer Studies","Information Technology","Afrikaans","English","isiXhosa","isiZulu","Sesotho"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-stage-university","name":"Scan: University Level","version":"1.0.0","type":"nlp-ruleset","data":{"title":"University level signals","loadedTerms":["undergraduate","honours","masters","doctoral","dissertation","thesis","lecturer","tutorial","semester","credits","prescribed textbook","study guide","lecture notes","research article","abstract","journal","peer reviewed","literature review","methodology","syllabus","examination paper","supplementary exam","department of","faculty of","school of","professor","bachelor of"],"omissionKeywords":["year 1","year 2","year 3","first year","second year","third year","nqf level","course code","module code"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-fac-commerce","name":"Scan: Commerce / Economic and Management","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Commerce faculty signals","loadedTerms":["accounting","auditing","taxation","financial management","finance","economics","microeconomics","macroeconomics","business management","marketing","human resource","logistics","supply chain","public administration","entrepreneurship","financial statements","balance sheet","income statement","cash flow","budget","inflation","supply and demand","investment","tax return","costing","management accounting"],"omissionKeywords":["acc1","acc2","acc3","ecs1","ecs2","ecs3","eco1","eco2","fin1","fin2","mnm1","mar1","hrm1","pad1","tax1"],"faculty":"Commerce / Economic and Management Sciences","departments":["Accounting","Auditing","Taxation","Finance","Economics","Business Management","Marketing","Human Resource","Logistics","Public Administration","Supply Chain"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-fac-natural-sciences","name":"Scan: Natural and Agricultural Sciences","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Natural sciences signals","loadedTerms":["calculus","algebra","mathematics","applied mathematics","statistics","probability","physics","mechanics","thermodynamics","quantum","chemistry","organic chemistry","biochemistry","biology","botany","zoology","microbiology","genetics","geology","ecology","evolution","agriculture","animal science","plant science","soil","environmental science","molecule","enzyme","derivative","integral","matrix"],"omissionKeywords":["mat1","mat2","mat3","sta1","sta2","phy1","phy2","chm1","chm2","bio1","bch1","gen1","geo1","agr1"],"faculty":"Natural and Agricultural Sciences","departments":["Mathematics","Applied Mathematics","Statistics","Physics","Chemistry","Biochemistry","Biology","Botany","Zoology","Microbiology","Genetics","Geology","Agriculture","Animal Science","Plant Science","Environmental Science"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-fac-engineering","name":"Scan: Engineering and Built Environment","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Engineering signals","loadedTerms":["civil engineering","mechanical engineering","electrical engineering","electronic engineering","chemical engineering","industrial engineering","mining engineering","metallurgy","mechatronics","architecture","construction","quantity surveying","structural analysis","fluid mechanics","thermodynamics","circuit","control systems","signal processing","statics","dynamics","materials science","pid controller","kinematics","actuator","sensor","firmware","cad drawing","finite element","power systems","robot"],"omissionKeywords":["eng1","eng2","eng3","mec1","ele1","civ1","che1","ind1"],"faculty":"Engineering and Built Environment","departments":["Civil","Mechanical","Electrical","Electronic","Chemical","Industrial","Mining","Metallurgy","Mechatronics","Architecture","Construction","Quantity Surveying"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-fac-it-computing","name":"Scan: Information Technology and Computing","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Computing signals","loadedTerms":["computer science","information systems","software engineering","data science","artificial intelligence","machine learning","reinforcement learning","supervised learning","neural network","swarm intelligence","cyber security","computer networks","database","algorithm","data structure","operating system","programming","python","javascript","web development","cloud computing","compiler","encryption","big data","regression","classification","overfitting","markov decision process","q-learning"],"omissionKeywords":["cos1","cos2","cos3","inf1","inf2","csc1","csc2","dat1"],"faculty":"Information Technology and Computing","departments":["Computer Science","Information Systems","Software Engineering","Data Science","Artificial Intelligence","Cyber Security","Networks"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-fac-health","name":"Scan: Health Sciences","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Health sciences signals","loadedTerms":["medicine","nursing","pharmacy","dentistry","physiotherapy","occupational therapy","dietetics","radiography","biomedical","public health","anatomy","physiology","pathology","pharmacology","clinical","patient","diagnosis","epidemiology","immunology","surgery","paediatrics","midwifery","community health","medical ethics","histology"],"omissionKeywords":["anat1","phys1","path1","pharm1","nurs1"],"faculty":"Health Sciences","departments":["Medicine","Nursing","Pharmacy","Dentistry","Physiotherapy","Occupational Therapy","Dietetics","Radiography","Biomedical Science","Public Health"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-fac-humanities","name":"Scan: Humanities and Arts","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Humanities signals","loadedTerms":["linguistics","literature","history","philosophy","political science","sociology","anthropology","psychology","religion studies","fine arts","music","drama","media studies","communication","geography","afrikaans","english","isixhosa","isizulu","sesotho","translation","ethics","society","culture","narrative","postcolonial","qualitative","ethnography"],"omissionKeywords":["afr1","eng1","his1","phi1","psy1","soc1","pol1","lin1","com1"],"faculty":"Humanities and Arts","departments":["Linguistics","Afrikaans","English","African Languages","History","Philosophy","Political Science","Sociology","Anthropology","Psychology","Religion Studies","Fine Arts","Music","Drama","Media and Communication","Geography"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-fac-law-education-theology","name":"Scan: Law, Education, Theology","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Law, education and theology signals","loadedTerms":["private law","public law","mercantile law","criminal law","constitutional law","procedural law","international law","jurisprudence","contract","delict","statute","case law","judgment","curriculum studies","educational psychology","language education","school leadership","early childhood","teaching practice","pedagogy","lesson plan","assessment","biblical studies","systematic theology","practical theology","church history","exegesis","hermeneutics"],"omissionKeywords":["edu1","edp1","bed1","the1"],"faculty":"Law, Education and Theology","departments":["Private Law","Public Law","Mercantile Law","Criminal Law","International Law","Curriculum Studies","Educational Psychology","Language Education","Educational Leadership","Early Childhood","Biblical Studies","Systematic Theology","Practical Theology","Church History"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-self-development","name":"Scan: App Self-Development Material","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Self-development signals (route SELF)","loadedTerms":["reinforcement learning","markov decision process","value function","bellman","q-learning","policy gradient","actor-critic","supervised machine learning","regularisation","logistic regression","swarm intelligence","stigmergy","multi-agent","emergent","pedagogy","retrieval practice","spaced repetition","mastery learning","formative assessment","source verification","citation","provenance"],"omissionKeywords":["szepesv","lindholm","bonabeau","theraulaz","algorithms for reinforcement","supervised machine learning","swarm intelligence"],"faculty":"App Self-Development (route SELF)","departments":["Reinforcement Learning","Supervised Learning","Swarm Intelligence","Pedagogy","Source Verification"]}},{"format":"scavenger-pack","packageVersion":1,"id":"scan-missing-evidence","name":"Scan: Missing Quote, Page or Source Details","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Gaps in source quality","loadedTerms":["unverified","unsourced","allegedly","reportedly","sources say","some say","experts agree","studies show","everyone knows","obviously","proven","debunked","so-called","pending_ingest","needs_review","quarantine","placeholder","paraphrase","hearsay","outdated"],"omissionKeywords":["page number","verbatim quote","edition","publication year","exam session","marking guideline","source link","sample size","limitations","counter-evidence","definition","worked example","mark allocation"]}}]}
```

### scav-designation-tutor.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-designation-tutor","name":"Designation and Routing Tutor","version":"1.0.0","type":"teaching-module","data":{"title":"Designate, Route and Self-Check","subtitle":"Learn to label each source, decide who it is for, and spot what is missing.","lessons":[{"title":"1. Label a source with five fields","tab":"sources","objective":"Give any source a stage, faculty, subject, language and level.","steps":["Open the source name or first page.","Write the stage: grade10, grade11, grade12 or tertiary.","Write the faculty, for example commerce or languages.","Write subject and language.","For language subjects add HL, FAL or SAL."],"whyItMatters":"Correct labels mean the right material shows up for the right course.","pitfall":"Guessing a label. If unsure, write needs_review."},{"title":"2. Decide the order of evidence","tab":"sources","objective":"Use the strongest clue first when labelling.","steps":["Use a label you set yourself first.","Then an ISBN match to the catalogue.","Then clues in the file name, such as MTG, P1, HL.","Then the title, then the language of the text.","If clues disagree, mark needs_review."],"whyItMatters":"Stops weak clues from overriding strong ones.","pitfall":"Trusting the file name over the ISBN."},{"title":"3. Route: for me or for the app","tab":"sources","objective":"Separate course learning from the app's own improvement.","steps":["Grade 12 course material goes to USER.","Theory about learning, control or swarms goes to SELF.","Material useful to both goes to BOTH.","Unclear or unsourced material goes to QUARANTINE.","Write one line saying why."],"whyItMatters":"Keeps your study list clean and the app's upgrades honest.","pitfall":"Giving university theory to a Grade 12 learner as homework."},{"title":"4. Keep quotes honest","tab":"sources","objective":"Only mark a claim checked when a real quote and page exist.","steps":["Read the actual text first.","Copy the exact words and the page.","If you have no text yet, write pending_ingest.","Never fill in a quote from memory."],"whyItMatters":"One invented quote ruins trust in everything else.","pitfall":"Paraphrasing and calling it a quote."},{"title":"5. Run the self-audit","tab":"checklist","objective":"Find gaps in coverage, practice and capability.","steps":["Open the Self-Audit checklist.","Go through each question.","List topics with no source or no practice.","Pick the biggest gap.","Propose one small data-only fix."],"whyItMatters":"The app improves by finding what it lacks, not only what it has.","pitfall":"Changing code when a data pack would do."}],"practicePrompts":[{"question":"A file is named Afrikaans SAL P2 May-June 2026. Which language level?","correct":"SAL (Second Additional Language)","distractors":["HL (Home Language)","FAL (First Additional Language)"],"explanation":"SAL in the name marks the Second Additional Language level."},{"question":"You have no text of a book yet. What goes in the quote field?","correct":"pending_ingest","distractors":["A short paraphrase","A quote from memory","The book title"],"explanation":"Quotes are only filled from text you actually read."},{"question":"Reinforcement learning theory for improving the app is routed to:","correct":"SELF","distractors":["USER","QUARANTINE"],"explanation":"It is tertiary theory that improves the app's abilities, not Grade 12 course work."},{"question":"The ISBN and the file name disagree. What do you do?","correct":"Mark needs_review and ask","distractors":["Trust the file name","Pick the newer one","Delete the source"],"explanation":"When strong clues disagree, a person decides."},{"question":"Which clue is strongest when labelling?","correct":"A label you set yourself","distractors":["The language of the text","The file name","A title guess"],"explanation":"Your own label is never overwritten."}],"learningConcepts":[{"term":"Stage","subject":"Designation","level":"basic","def":"The school year or tertiary level the material is meant for."},{"term":"Faculty","subject":"Designation","level":"basic","def":"The broad area: commerce, sciences, languages, humanities, technology or computing."},{"term":"HL / FAL / SAL","subject":"Languages","level":"basic","def":"Home, First Additional and Second Additional Language levels."},{"term":"needs_review","subject":"Designation","level":"basic","def":"A label that is unclear and waits for a person to decide."},{"term":"pending_ingest","subject":"Honesty","level":"basic","def":"Marks a quote or page that is not filled because the text has not been read yet."},{"term":"Route","subject":"Routing","level":"basic","def":"Deciding if material is for the user, the app itself, both, or on hold."},{"term":"Omission","subject":"Audit","level":"basic","def":"Something important that is missing from a source or from your coverage."},{"term":"Quarantine","subject":"Routing","level":"basic","def":"Holding unclear or unsourced material out of use until it is checked."}]}}
```

### scav-omission-wordlist.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-omission-wordlist","name":"Education Source Omission and Framing Wordlist","version":"1.0.0","type":"nlp-ruleset","data":{"title":"Source Quality: Framing Terms and Missing Details","loadedTerms":["unverified","unsourced","allegedly","reportedly","sources say","some say","critics say","experts agree","studies show","it is known","everyone knows","obviously","clearly","undeniably","guaranteed","always","never","proven","debunked","fake","miracle","shocking","explosive","bombshell","slammed","blasted","exposed","scandal","cover-up","propaganda","silenced","narrative","so-called","claimed","admitted","denied","refused","failed to","unclear","pending_ingest","needs_review","quarantine","placeholder","summary only","no page","no quote","paraphrase","secondhand","hearsay","outdated"],"omissionKeywords":["page number","verbatim quote","author","ISBN","edition","publication year","grade","faculty","language level","exam session","memo","marking guideline","source link","date","method","sample size","limitations","counter-evidence","other side","context","definition","prerequisite","worked example","practice question","answer","mark allocation"]}}
```

### scav-self-audit-checklist.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-self-audit-checklist","name":"Omission and Self-Audit Checklist","version":"1.0.0","type":"framework","data":{"title":"Self-Audit: What Am I Missing?","stages":["Coverage: which subjects or topics in my course have no source yet?","Designation: does every source have stage, faculty, subject, language and level? List any needs_review items.","Citation: does every checked claim carry a real quote and page? If not, mark it unverified.","Honesty: have I written any quote or page I did not actually read? Remove it.","Routing: is each item marked USER, SELF, BOTH or QUARANTINE with a reason?","Duplicates: same ISBN or same title listed twice? Keep one.","Practice: do I have questions to test myself on each topic? List topics with none.","Mastery: which topics did I get wrong more than once? Revisit them first.","Contradictions: do two sources disagree? Say which and why.","Language level: is the material at the right level (HL, FAL or SAL) for me?","Capability gaps (software): perception, decision under uncertainty, generalising, coordinating. Which are not covered?","Capability gaps (teaching): can I explain each topic simply? Which topics I cannot?","Capability gaps (checking): can I check my own answers against sources? What is missing?","Hardware gaps, only if a robot is the goal: sensors, motors, control loops, power, safety, software for the robot.","Upgrade proposal: write one small, data-only fix for the biggest gap. No code changes without my approval."]}}
```

### scav-uni-designation-rules.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-uni-designation-rules","name":"University Designation Rules","version":"1.0.0","type":"template","data":{"title":"Designate a University Source: Level, Faculty, Department, Subject","prompt":"For every university-level source, write these fields first:\n1. LEVEL: undergrad-1, undergrad-2, undergrad-3, honours, masters, doctoral or professional.\n2. FACULTY: pick from the Faculty Map.\n3. DEPARTMENT: pick from the Faculty Map under that faculty.\n4. SUBJECT or COURSE: for example Calculus, Microeconomics, Reinforcement Learning.\n5. LANGUAGE of the text.\n6. TYPE: textbook, lecture notes, past paper, research article, thesis, or syllabus.\n\nDecide in this order and stop at the first clear answer:\nA. A label I gave you. Never overwrite it.\nB. Course code, for example MAT1511 or ECS2601. The letters usually name the department, the first digit usually names the year.\nC. ISBN or exact title match to a booklist I pasted.\nD. Words in the title, headings or abstract.\nE. Language and writing style.\nIf two steps disagree, or none is clear, write needs_review and ask me. Do not guess.\n\nAnswer in this shape: LEVEL / FACULTY / DEPARTMENT / SUBJECT / LANGUAGE / TYPE / HOW DECIDED (A to E) / CONFIDENCE (high, medium, low).\nA subject can belong to more than one department (for example Statistics). Give the main one and list the others as ALSO.\nNever invent a quote or page number. If you have not read the text, write pending_ingest."}}
```

### scav-uni-faculty-map.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-uni-faculty-map","name":"University Faculty and Department Map","version":"1.0.0","type":"template","data":{"title":"Faculty Map: Faculties and Their Departments","prompt":"Use this map to choose faculty and department. Names differ between universities, so match the closest one and say so.\n\nCOMMERCE / ECONOMIC AND MANAGEMENT SCIENCES: Accounting, Auditing and Taxation, Finance, Economics, Business Management, Marketing, Human Resource Management, Logistics, Public Administration, Supply Chain.\nNATURAL AND AGRICULTURAL SCIENCES: Mathematics, Applied Mathematics, Statistics, Physics, Chemistry, Biochemistry, Biology, Botany, Zoology, Microbiology, Genetics, Geology, Agriculture, Animal Science, Plant Science, Environmental Science.\nENGINEERING AND BUILT ENVIRONMENT: Civil, Mechanical, Electrical and Electronic, Chemical, Industrial, Mining, Metallurgical, Mechatronics, Architecture, Construction, Quantity Surveying.\nINFORMATION TECHNOLOGY AND COMPUTING: Computer Science, Information Systems, Software Engineering, Data Science, Artificial Intelligence, Cyber Security, Networks.\nHEALTH SCIENCES: Medicine, Nursing, Pharmacy, Dentistry, Physiotherapy, Occupational Therapy, Dietetics, Radiography, Biomedical Science, Public Health, Psychology (clinical).\nHUMANITIES AND ARTS: Languages and Linguistics, Afrikaans, English, African Languages, History, Philosophy, Political Science, Sociology, Anthropology, Psychology, Religion Studies, Fine Arts, Music, Drama, Media and Communication, Geography.\nLAW: Private Law, Public Law, Mercantile Law, Criminal Law, Procedural Law, International Law, Jurisprudence.\nEDUCATION: Curriculum Studies, Educational Psychology, Language Education, Mathematics and Science Education, Educational Leadership, Early Childhood.\nTHEOLOGY: Biblical Studies, Systematic Theology, Practical Theology, Church History.\nVETERINARY SCIENCE: Anatomy, Physiology, Clinical Studies, Production Animal Studies.\n\nIf the material fits no department, write needs_review. Do not force a fit."}}
```

### scav-uni-routing.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-uni-routing","name":"University Material: For Me or For the App","version":"1.0.0","type":"template","data":{"title":"Route University Material","prompt":"First ask me once: what is my faculty, department and year? Remember the answer for this chat.\nThen route each university source:\nUSER: it belongs to my own faculty and department, or a course I am taking. Put it on my study list.\nADJACENT: another department in my faculty, or a support subject (for example Statistics for an Economics student). Useful, lower priority.\nSELF: theory that improves the app's own abilities: machine learning, reinforcement learning, swarm intelligence, teaching methods, source checking. Say which ability it improves.\nBOTH: it helps my course and also the app's abilities.\nQUARANTINE: unclear, unsourced or contradicting another source. Hold it and say why.\nRules:\n- Material one level above mine (for example honours when I am in undergrad-3) is ADJACENT, not USER, unless I ask.\n- Give one line for each: ROUTE and WHY.\n- Keep two lists: LEARNING FOR ME and LEARNING FOR THE APP. Never mix them under one heading.\n- Never invent quotes or pages. Use pending_ingest until the text is read."}}
```

### scav-uni-tutor.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-uni-tutor","name":"University Designation Tutor","version":"1.0.0","type":"teaching-module","data":{"title":"Designate University Material","subtitle":"Learn to place a source in the right faculty and department, and decide who it is for.","lessons":[{"title":"1. Read the course code","tab":"sources","objective":"Use the course code to find department and year.","steps":["Find a code such as MAT1511 or ECS2601.","The letters usually name the department.","The first digit usually shows the year.","Write both down.","If the code is missing, use the title."],"whyItMatters":"Course codes are the quickest and most reliable clue.","pitfall":"Assuming every university uses the same code letters."},{"title":"2. Place it in a faculty","tab":"sources","objective":"Pick the faculty and department from the map.","steps":["Open the Faculty Map.","Find the faculty that fits the subject.","Pick the department under it.","If two fit, name one main and one ALSO.","If none fit, write needs_review."],"whyItMatters":"The right department means the right related material appears together.","pitfall":"Forcing a source into a department that does not fit."},{"title":"3. Set the level","tab":"sources","objective":"Label the level correctly.","steps":["Undergrad years 1 to 3 are first degree years.","Honours comes after a first degree.","Masters then doctoral come next.","Textbooks often show the level in the preface.","If unsure, write needs_review."],"whyItMatters":"Material too far above your level wastes study time.","pitfall":"Giving a research article to a first-year as a basic reading."},{"title":"4. For me, near me, or for the app","tab":"sources","objective":"Decide who the material helps.","steps":["Your own department goes to USER.","A support subject goes to ADJACENT.","Theory that improves the app goes to SELF.","Helps both goes to BOTH.","Unclear goes to QUARANTINE."],"whyItMatters":"Keeps your study list short and the app's upgrades honest.","pitfall":"Mixing the app's learning into your own study list."},{"title":"5. Keep quotes honest","tab":"sources","objective":"Only mark a claim checked when a real quote and page exist.","steps":["Read the actual text.","Copy the exact words and the page.","No text yet means pending_ingest.","Never write a quote from memory."],"whyItMatters":"One invented quote ruins trust in everything else.","pitfall":"Calling a paraphrase a quote."}],"practicePrompts":[{"question":"A source has the code ECS2601. What does the first digit most likely show?","correct":"The year of study","distractors":["The faculty","The language","The number of credits"],"explanation":"The first digit usually shows the year, but check the university."},{"question":"You are an Economics student. Statistics material is routed to:","correct":"ADJACENT","distractors":["USER","SELF","QUARANTINE"],"explanation":"It supports your subject but is not in your own department."},{"question":"A paper on reinforcement learning improves the app's decision skills. Route:","correct":"SELF","distractors":["USER","ADJACENT"],"explanation":"It improves the app's own abilities."},{"question":"The course code and the title point to different departments. What now?","correct":"Mark needs_review and ask","distractors":["Trust the title","Pick the first one","Delete the source"],"explanation":"When clues disagree, a person decides."},{"question":"You have not read a thesis yet. What goes in its quote field?","correct":"pending_ingest","distractors":["A guess","A paraphrase","The abstract"],"explanation":"Quotes come only from text you actually read."}],"learningConcepts":[{"term":"Faculty","subject":"Designation","level":"basic","def":"A large grouping of related departments, such as Commerce or Health Sciences."},{"term":"Department","subject":"Designation","level":"basic","def":"A subject area inside a faculty, such as Accounting or Physics."},{"term":"Honours","subject":"Levels","level":"basic","def":"A one-year level after a first degree and before masters."},{"term":"ADJACENT","subject":"Routing","level":"basic","def":"Useful material from a nearby department or support subject."},{"term":"SELF","subject":"Routing","level":"basic","def":"Material that improves the app's own abilities rather than your course."},{"term":"needs_review","subject":"Designation","level":"basic","def":"A label that is unclear and waits for a person to decide."},{"term":"pending_ingest","subject":"Honesty","level":"basic","def":"Marks a quote or page not filled because the text has not been read yet."},{"term":"Course code","subject":"Designation","level":"basic","def":"Letters and digits that name a course, usually showing department and year."}]}}
```

### scav-user-vs-self-routing.json

```json
{"format":"scavenger-pack","packageVersion":1,"id":"scav-user-vs-self-routing","name":"User Course vs Self-Development Routing","version":"1.0.0","type":"template","data":{"title":"Route Material: For Me or For the App","prompt":"After a source has its five labels, decide who the material is for:\nUSER: Grade 12 CAPS course material (exam papers, memos, study guides, set books). It teaches me.\nSELF: tertiary theory about learning, control, swarms or teaching methods (for example reinforcement learning, supervised machine learning, swarm intelligence). It improves your own abilities.\nBOTH: it helps my course and also your abilities (for example a study-skills or pedagogy text).\nQUARANTINE: unclear, unsourced or contradicting another source. Hold it, do not use it, tell me why.\n\nRules:\n- A Grade 12 learner does not get tertiary theory as course work unless I say it is part of my goal.\n- Self material is used to improve how you teach, check and cite. Say what ability it improves.\n- When you route something, give one line: ROUTE and WHY.\n- Keep a short list called LEARNING FOR ME and another called LEARNING FOR THE APP.\n- Never mix them in one answer without a clear heading."}}
```
