# PRD — Pehchaan (WhatsApp medicine keeper for Indian families)

> Synthesized from five sources:
> - the @almostadultt Instagram reel on cut medicine strips (transcript and frame notes in `../research/01_reel_analysis.md`);
> - the deep-research report `../research/Cut medicine strip identification India.md` (competitors, regulation, market, consumer voices);
> - the brainstorm in `../research/02_brainstorm.md`;
> - the scored partner list `../business/Pehchaan_leads.xlsx` (local only, gitignored: contains contact details);
> - the hero and dashboard mockups (`../design/mockups/Pehchaan_hero.png`, `../design/mockups/Pehchaan_dashboard.png`).
>
> This is a greenfield build: no existing repo, glossary or ADRs. The stack follows Vansh's working stack: TypeScript/Node, Supabase, Cloudflare R2, Razorpay, GCP Cloud Run, Gemini vision, and Python for the ML pieces. Product name and pricing are working assumptions (see *Still open*).

## Problem Statement

In India, chemists cut blister strips to sell partial quantities, and families cut them at home, so the printed name, strength, batch and expiry often end up on a piece that has been thrown away. Elderly patients are hit hardest. Roughly 50M+ Indians over 60 take five or more medicines, 37% have low vision and 56% never went to school, so even an intact label is hard for them to read. Adult children, often in another city, field "which tablet is this?" calls, scribble "subah–shaam 2 baar" on foil, and can't see whether an expired piece is still in the drawer. Manufacturers and regulators are moving slowly. The DCC labelling sub-committee was formed in 2025 and per-pocket printing is reported for a single brand. Even if that work finishes, it won't fix the stock already in homes, help users who can't read, or attach personal dosing instructions. Nobody connects the physical strip to the patient's schedule. Strip-scanning apps are hobby projects, reminder apps need hand-typed names, and pill boxes strip tablets of their foil identity altogether.

From the user's perspective: *"I want to photograph Ma's medicine once and know that every piece in her drawer, cut or not, stays identifiable, gets taken at the right time, and gets thrown out before it expires — without making her install an app."*

## Solution

A WhatsApp-first service built around a **Household**. Each household has one or more **Caregivers** (adult children, who pay) and one or more **Patients** (parents, who need no app and only use WhatsApp). The Household holds a **Cabinet** of **Medicines**.

**Capture.** A caregiver or patient forwards a photo of a full strip, box or prescription to the Pehchaan WhatsApp number. A vision **Extraction** pipeline reads brand, salt, strength, batch, expiry and manufacturer. It matches the result against a **Drug Catalogue** and asks for a one-tap **Confirmation**. The caregiver then sets a **Schedule** (time slots, before or after food, duration) by tapping WhatsApp buttons. The original photos are kept as **Reference Images** of that exact strip.

**What Pehchaan returns.**
- **Label Sheets**: printable A4 PDFs, or thermal-roll output. Each label is large-type, in the patient's language (Bangla, Hindi or English), with time-of-day icons, the expiry date and a **QR** code that resolves to the medicine's page.
- **Reminders**: WhatsApp messages to the patient, with a regional-language voice note and a photo of the exact strip. The patient replies 👍, which becomes a **Dose Event**.
- **Alerts**: expiry and refill alerts, plus a weekly **Digest** to caregivers.

**Identification.** A patient can photograph any loose piece and ask "এটা কোনটা?". The **Closed-Set Identifier** compares the photo only against the reference images of that household's own cabinet. It replies with the best match when confidence is above a threshold, and otherwise says "ask your chemist". It never guesses from all medicines in India.

**Web views.** Caregivers get a web **Dashboard** with today's doses, the cabinet, asked photos, alerts and a label preview.

**Phase 2: chemist counter.** A **Chemist Counter** web app with thermal-printer support lets a **Pharmacy** print a label for every cut piece at billing. The QR adds the medicine to the customer's cabinet, and refill reminders route back to that pharmacy.

**Phase 3: care homes.** A **Care Home** workspace manages many residents.

**Billing and safety.** Billing runs through **Razorpay**: a free tier capped by medicine count, a Family plan per household, and a Chemist plan per counter. Every patient-facing instruction repeats what the caregiver or chemist entered. The system never generates medical advice. Health data is handled under the **DPDP Act**, with explicit consent, purpose limitation and one-tap deletion.

## User Stories

### Onboarding, identity, consent
1. As a caregiver, I want to start by sending "Hi" to the Pehchaan WhatsApp number, so that I don't have to install anything.
2. As a caregiver, I want to be asked my preferred language (English, Hindi, Bangla) on first message, so that every later message is readable to me.
3. As a caregiver, I want to create a household named after my parent ("Ma's cabinet"), so that medicines are grouped by who takes them.
4. As a caregiver, I want to add my parent's WhatsApp number as a patient, so that reminders and answers go to them directly.
5. As a patient, I want to receive a single, plain-language consent message in my language that I accept with one button, so that I know what is stored and why.
6. As a patient, I want to decline consent and still let my child manage the cabinet without messages to me, so that I'm not pushed into something I don't want.
7. As a caregiver, I want to manage a patient who has no WhatsApp (feature phone), so that labels and the dashboard still work even without reminders.
8. As a caregiver, I want to add a second patient (Baba) to the same household, so that I manage both parents in one place.
9. As a caregiver, I want to invite a sibling as co-caregiver, so that we share responsibility.
10. As a caregiver, I want to see and edit each patient's language, time zone and meal times, so that reminders match their routine.
11. As a caregiver, I want to log into the web dashboard with a WhatsApp OTP or magic link, so that I don't need a password.
12. As any user, I want to type "help" at any time and get a short menu, so that I'm never stuck.

### Medicine capture
13. As a caregiver, I want to forward a photo of a full strip, so that Pehchaan reads the medicine details for me.
14. As a caregiver, I want to send both sides of a strip in one go, so that front (brand) and back (batch/expiry) are both captured.
15. As a caregiver, I want to photograph the outer box instead of the strip, so that I can capture medicines whose strip print is faded.
16. As a caregiver, I want to photograph a prescription and get every listed medicine as a draft, so that I add a whole regimen at once.
17. As a caregiver, I want each extracted field (name, salt, strength, batch, expiry, manufacturer) shown back to me for one-tap confirmation, so that nothing wrong enters the cabinet silently.
18. As a caregiver, I want to correct a misread field by replying with the right value, so that fixing errors is quick.
19. As a caregiver, I want Pehchaan to ask for a clearer photo when the image is blurry, glare-heavy or cropped, so that bad captures are caught early.
20. As a caregiver, I want to be told when a photo shows a piece that has already been cut and is missing details, so that I know to capture the box or ask the chemist.
21. As a caregiver, I want the system to scan a Schedule H2 QR code when present, so that batch and expiry are read exactly.
22. As a caregiver, I want to add a medicine by typing its name if I have no photo, so that I'm not blocked.
23. As a caregiver, I want a warning when two medicines in the cabinet share the same salt, so that I can check with the doctor about double-dosing.
24. As a caregiver, I want to add a second strip of the same medicine with a different batch/expiry, so that each physical strip keeps its own dates.
25. As a caregiver, I want to record how many pieces I have, so that refill tracking works.
26. As a caregiver, I want to mark a medicine as stopped, so that it leaves reminders but stays in history.
27. As a caregiver, I want each captured strip's photos kept as reference images, so that loose pieces can be identified later.
28. As a caregiver, I want to add extra reference photos (cut piece, loose tablet), so that identification gets more accurate.

### Schedule
29. As a caregiver, I want to set dose times by tapping Morning / Afternoon / Night buttons, so that scheduling takes seconds.
30. As a caregiver, I want to set before/after food and quantity per dose, so that the label and reminder are complete.
31. As a caregiver, I want to set a course duration ("for 5 days") or "ongoing", so that short courses end automatically.
32. As a caregiver, I want weekly or alternate-day schedules (e.g. Vitamin D3 every Sunday), so that non-daily medicines work.
33. As a caregiver, I want to copy the schedule text exactly as the doctor wrote it into a free-text note, so that nothing is lost in translation.
34. As a caregiver, I want the schedule to show who entered it and when, so that changes are traceable.
35. As a caregiver, I want a clear statement that Pehchaan repeats my instructions and does not decide doses, so that I understand the responsibility.

### Labels
36. As a caregiver, I want an A4 PDF of labels sized to stick on cut pieces, so that every piece carries its identity.
37. As a caregiver, I want labels in the patient's language with large type, so that Ma can read them without glasses.
38. As a low-literacy patient, I want time-of-day icons (sun, half-sun, moon) and food icons on the label, so that I understand without reading.
39. As a caregiver, I want each label to show expiry prominently, so that expired pieces are obvious.
40. As a caregiver, I want each label to carry a QR that opens that medicine's page, so that anyone (a nurse, a sibling) can check it.
41. As a caregiver, I want to choose how many labels to print per medicine, so that I match the number of pieces.
42. As a caregiver, I want cut guides (perforation dots) on the sheet, so that labels are easy to cut out.
43. As a caregiver, I want to reprint labels after editing a schedule, so that labels never go stale.
44. As a caregiver, I want labels of expired medicines to be visually distinct (red band) if printed for disposal, so that they aren't confused.
45. As a caregiver, I want to get the label PDF as a WhatsApp document and as a dashboard download, so that I can print from anywhere.
46. As a caregiver abroad, I want to send the label PDF to a local print shop or a sibling, so that someone near Ma can print it.

### Reminders and dose confirmation
47. As a patient, I want a WhatsApp reminder at each dose time listing exactly which medicines to take, so that I don't have to remember.
48. As a patient, I want each reminder to include a photo of the exact strip, so that I can match by sight.
49. As a patient, I want a short voice note in my language with each reminder, so that I don't need to read.
50. As a patient, I want to reply 👍 or tap "Taken" to confirm, so that my child knows I took it.
51. As a patient, I want to tap "Later" to snooze 30 minutes, so that I'm reminded again.
52. As a patient, I want to tap "Skip" with an optional reason, so that skipped doses are honest data.
53. As a caregiver, I want to be notified if a dose isn't confirmed within a set window, so that I can call.
54. As a caregiver, I want to set quiet hours and a maximum number of nudges, so that Ma isn't spammed.
55. As a caregiver, I want reminder times to follow the patient's meal times, so that before/after-food instructions make sense.
56. As a patient, I want reminders to keep working inside WhatsApp's messaging rules (templates outside the 24-hour window), so that they're never silently dropped.

### "What is this piece?" (closed-set identification)
57. As a patient, I want to photograph a loose piece and ask "what is this?" in my language, so that I know before I take it.
58. As a patient, I want the answer to name the medicine and repeat my schedule for it, so that I know what to do.
59. As a patient, I want Pehchaan to say "not sure — ask your chemist or your child" when confidence is low, so that it never guesses.
60. As a caregiver, I want to see every asked photo, the match and its confidence on the dashboard, so that I can verify.
61. As a caregiver, I want to mark a match as wrong and pick the right medicine, so that the system learns from corrections.
62. As a patient, I want to be told when a piece looks like none of my medicines, so that I know it may not be mine.
63. As a caregiver, I want an alert when the matched piece is expired, so that it gets thrown out.
64. As a caregiver, I want the identifier to consider only my household's cabinet, so that answers are scoped to what Ma actually owns.

### Expiry and refills
65. As a caregiver, I want an alert 30 days and 7 days before any strip expires, so that I can finish or replace it.
66. As a caregiver, I want expired strips flagged red on the dashboard and in digests, so that they're removed.
67. As a caregiver, I want refill alerts based on pieces left and schedule, so that we never run out.
68. As a caregiver, I want refill alerts to name the usual chemist, so that reordering is one call.
69. As a caregiver, I want to mark a refill as bought by forwarding the new strip photo, so that stock and dates update.
70. As a caregiver, I want a weekly WhatsApp digest (doses confirmed, missed, expiring, running low), so that I stay informed without opening the dashboard.

### Caregiver dashboard (web)
71. As a caregiver, I want a Today view showing each dose slot and its confirmation state, so that I see adherence at a glance.
72. As a caregiver, I want a Cabinet grid with each medicine's strip photo, name, purpose (in patient language), schedule, expiry and pieces left, so that I know the drawer's contents.
73. As a caregiver, I want a Needs-you panel with expiries, refills and unconfirmed doses, so that I act on what matters.
74. As a caregiver, I want an Asked-photos log, so that I can review identifications.
75. As a caregiver, I want a label preview before printing, so that I can check what will print.
76. As a caregiver, I want to switch between patients in the sidebar, so that I manage both parents.
77. As a caregiver, I want an empty state that tells me to forward my first strip photo on WhatsApp, so that a new account isn't confusing.
78. As a caregiver, I want a printable medicine list for doctor visits, so that the doctor sees the full regimen.
79. As a caregiver, I want an audit history per medicine (added, edited, stopped, by whom), so that changes are accountable.

### Family and roles
80. As the owner caregiver, I want roles (owner, co-caregiver, viewer), so that I control who edits.
81. As a co-caregiver, I want to add and edit medicines, so that I share the work.
82. As a viewer (e.g. a nurse), I want read-only access to the cabinet and schedule, so that I can help without changing anything.
83. As the owner, I want to remove a member and revoke access instantly, so that access stays current.
84. As the owner, I want to transfer ownership, so that the household survives a change of payer.

### Chemist counter (Phase 2)
85. As a chemist, I want to sign up my pharmacy with its drug licence number, so that my counter is verified.
86. As a chemist, I want to print a 50×25 mm label for a cut strip in under 10 seconds at billing, so that I can cut strips safely.
87. As a chemist, I want to pick the medicine by typing or scanning the strip/H2 QR, so that the label data is exact.
88. As a chemist, I want to enter dose instructions with one-tap presets, so that labels carry the doctor's instructions.
89. As a chemist, I want labels to print through a standard thermal label printer from the browser, so that I don't need special software.
90. As a chemist, I want the label's QR to let the customer add the medicine to their Pehchaan cabinet, so that I offer something extra.
91. As a chemist, I want refill reminders for my customers to name my shop, so that repeat business comes back to me.
92. As a chemist, I want an optional CSV/clipboard import from my billing software (Marg), so that I don't type twice.
93. As a chemist, I want to see how many labels I've printed this month, so that I can track usage against my plan.
94. As a chemist association (e.g. BCDA), I want a pilot dashboard showing member adoption, so that I can report results to members and regulators.

### Care homes (Phase 3)
95. As a care-home manager, I want a workspace with many residents, each with their own cabinet, so that I manage medications centrally.
96. As a care-home nurse, I want a per-round checklist of doses by resident, so that rounds are fast.
97. As a resident's family member, I want a read-only view of my parent's cabinet in the care home, so that I stay informed.

### Billing and plans
98. As a caregiver, I want a free tier (one patient, up to 3 medicines, labels and reminders), so that I can try before paying.
99. As a caregiver, I want to upgrade via a Razorpay link inside WhatsApp (UPI, cards), so that paying is easy.
100. As a caregiver, I want monthly or yearly billing and a clear receipt, so that I know what I pay.
101. As a caregiver, I want my data and labels kept if I downgrade, with reminders paused beyond free limits, so that nothing is lost.
102. As a chemist, I want a per-counter monthly plan with label rolls as an add-on, so that cost matches use.
103. As an operator, I want failed payments to retry and notify before downgrading, so that families aren't cut off suddenly.

### Safety, privacy, compliance
104. As any user, I want every patient-facing instruction to come from what a caregiver or chemist entered, so that the system never invents medical advice.
105. As any user, I want an identification answer to always show its confidence and the fallback "ask your chemist", so that uncertainty is visible.
106. As a user, I want to delete a medicine, a patient or my whole household with all photos, so that my data leaves when I ask.
107. As a user, I want to export my household data, so that I own it.
108. As a patient, I want to withdraw consent by replying STOP, so that messages to me end immediately.
109. As an operator, I want health data encrypted at rest and photos in private storage with short-lived signed URLs, so that leaks are contained.
110. As an operator, I want a consent and processing record per patient, so that we meet DPDP obligations.
111. As an operator, I want all model calls logged without storing raw photos in third-party logs, so that provider logging doesn't leak data.

### Admin and operations
112. As an operator, I want an admin view of extraction failures and low-confidence identifications, so that I can improve the pipeline.
113. As an operator, I want to review and approve new Drug Catalogue entries created from user confirmations, so that the catalogue stays clean.
114. As an operator, I want per-household message and model-cost metrics, so that unit economics are visible.
115. As an operator, I want feature flags per household (voice notes, identification), so that I can roll out gradually.
116. As an operator, I want WhatsApp template approval status visible, so that reminders don't fail on unapproved templates.

### Cross-cutting
117. As any user, I want every message under 3 short lines plus buttons, so that WhatsApp stays readable.
118. As a low-vision user, I want the dashboard to meet WCAG AA contrast and support 200% zoom, so that I can use it.
119. As any user, I want Bangla, Hindi and English supported end-to-end (messages, voice, labels), so that language never blocks use.
120. As a user on a slow connection, I want label PDFs under 1 MB, so that they download over WhatsApp quickly.

## Implementation Decisions

### Tech stack (decided)
| Concern | Choice | Notes |
|---|---|---|
| Messaging channel | **WhatsApp Business Cloud API** (Meta) | Primary UI for caregivers and patients. Needs approved templates for messages outside the 24-hour session window; interactive buttons and lists for one-tap flows. |
| Backend API | **TypeScript** on **Node 22**, **Hono** (or Express) | Matches the existing stack. Webhook receiver, REST for the dashboard, admin. |
| ML services | **Python** (FastAPI) | Extraction post-processing, embeddings, identifier, catalogue matching. Python is Vansh's strongest language. |
| DB / auth | **Supabase** (Postgres + Auth + RLS) | Row-level security by household. OTP/magic-link login. |
| Queue / scheduler | **pg-boss** on Postgres | Reminder fan-out, digests, expiry scans. No Redis. |
| Object storage | **Cloudflare R2** (private buckets) | Strip and reference photos, label PDFs. Signed URLs only. |
| Vision extraction | **Gemini** multimodal (structured JSON output) | Reads strip, box and prescription. Prompt plus JSON schema; confirmation step catches errors. |
| Image similarity | Multimodal **embeddings** (Vertex AI multimodal embeddings or open SigLIP) + **pgvector** | Closed-set kNN over the household's reference images only. |
| QR / barcode | **zxing**-based decoder | Reads Schedule H2 codes when present. |
| Voice notes | **Google Cloud TTS** (bn-IN, hi-IN, en-IN) | Cached per medicine + slot. |
| Label rendering | Server-side **PDF** (Typst or pdfkit) + **TSPL/ESC-POS** for thermal | A4 sheet and 50×25 mm roll from one label model. |
| Chemist printing | **WebUSB** / local print bridge (e.g. QZ Tray) | Browser-to-thermal printing without installs where possible. |
| Frontend | **Next.js** | Caregiver dashboard, chemist counter, admin. Visual language from the mockups ("Foil Cartography"). |
| Payments | **Razorpay** (Subscriptions + Payment Links) | UPI-first; links sent inside WhatsApp. |
| Deploy / CI | **GCP Cloud Run** (asia-south1) + **GitHub Actions** | Data stays in India region. |

### Domain model (core entities)
- **Household**: the tenant. Plan, billing customer, members, patients. Every row below is scoped to a household and protected by RLS.
- **Member**: user ↔ household with a role (owner, co-caregiver, viewer). Identified by phone number, with language preference.
- **Patient**: belongs to a household. Name, phone (optional), language, meal times, consent state, quiet hours.
- **Medicine**: belongs to a patient's cabinet. Catalogue link, display name, salt(s), strength, purpose label (patient language), status (active, stopped).
- **Strip** (physical unit): belongs to a medicine. Batch, expiry, manufacturer, pieces count, source (caregiver photo, chemist label, manual), reference images.
- **ReferenceImage**: belongs to a strip. R2 key, view type (front, back, piece, loose tablet), embedding vector.
- **Schedule**: belongs to a medicine. Slots (time-of-day + food relation + quantity), frequency rule, start/end, author, free-text doctor note.
- **DoseEvent**: patient × slot × date. Status (pending, taken, skipped, missed, snoozed), confirmed_at, channel.
- **LabelJob**: medicine(s) → rendered PDF/thermal payload, count, language, created_by.
- **IdentificationRequest**: patient photo → candidates with scores, chosen answer, threshold outcome, caregiver feedback.
- **Alert**: type (expiry_30, expiry_7, expired, refill, unconfirmed_dose, duplicate_salt), target, state.
- **CatalogueEntry**: brand, salts, strength, form, manufacturer, aliases, review state (seeded, user-proposed, approved).
- **Pharmacy** (Phase 2): drug licence no., address, counters, plan. **CounterLabel**: pharmacy × medicine × customer phone (optional) → QR token.
- **ConsentRecord**: patient, version, accepted/withdrawn timestamps, channel.

### Modules / services
- **Conversation Engine**: WhatsApp webhook → state machine per phone number (onboarding, capture, confirm, schedule, ask, help). Template/session-window aware. Built in TS on Hono with pg-boss for delayed sends.
- **Extraction Service** (deep module): `extract(images[]) → {fields, confidences, needs_retake_reason}`. Gemini structured output + H2 QR decode + catalogue match. Pure input/output, so it can be tested with fixture photos.
- **Catalogue Service**: fuzzy brand/salt lookup, alias learning from confirmations, admin review queue. Seeded from public lists (NPPA price lists, Jan Aushadhi product list) plus confirmed user entries.
- **Closed-Set Identifier** (deep module): `identify(photo, household_id) → ranked candidates + decision (answer | ask_chemist | not_in_cabinet)`. Embedding kNN over the household's reference images, re-ranked by a Gemini pairwise check, with a calibrated threshold. Python service.
- **Schedule & Reminder Service**: expands schedules into DoseEvents. Fans out reminders with voice and photo, handles replies, escalates unconfirmed doses, runs quiet hours.
- **Label Renderer** (deep module): `render(label_model[], format: a4|roll_50x25, lang) → bytes`. Deterministic layout; language fonts (Noto Bengali/Devanagari) embedded.
- **Alerts & Digest Service**: daily expiry/refill scan, weekly digest composition.
- **Dashboard API + Web**: Today, Cabinet, Asked photos, Needs-you, label preview, members.
- **Chemist Counter** (Phase 2): pharmacy onboarding, quick label flow, printer bridge, refill routing, usage metering.
- **Billing Service**: Razorpay subscriptions, entitlement checks (patients, medicines, voice, counters), dunning.
- **Privacy Service**: consent records, export, cascade delete (DB + R2 + embeddings), retention jobs.
- **Admin**: extraction/identification review, catalogue approvals, template status, cost metrics, feature flags.

### Key contracts / decisions
- **Instruction provenance rule.** Every patient-facing instruction string is rendered from a Schedule authored by a Member or a Pharmacy, never generated by a model. Models may extract and translate labels, never decide doses. Translations of schedule text use fixed templates per language, not free generation.
- **Closed-set only.** Identification searches only the requesting patient's household cabinet. A global open-set "identify any Indian pill" is explicitly not offered.
- **Decision thresholds.** Answer if top score ≥ 0.85 and the margin over the second candidate is ≥ 0.15. Otherwise reply "ask your chemist", or "doesn't look like any of your medicines" when the top score is < 0.5. Thresholds are calibrated on the home test set (see Testing) and stored as config.

  ```
  decision(top, second):
    if top.score >= T_ANSWER and (top.score - second.score) >= MARGIN: ANSWER(top)
    elif top.score < T_NONE: NOT_IN_CABINET
    else: ASK_CHEMIST
  ```
- **Capture before cut.** The core workflow pushes capture at the moment the strip is intact (purchase or chemist counter). Identifying already-blank pieces relies on those reference images.
- **WhatsApp session rules.** Reminders and digests use pre-approved utility templates. Replies inside 24 hours use free-form messages. Template IDs are versioned per language.
- **Label model is shared.** One `LabelModel` (purpose text, display name, strength, icons, expiry, QR token) feeds A4 and thermal renderers, so caregiver labels and chemist labels look the same.
- **QR tokens** are opaque, revocable, and resolve to a minimal public page (name, strength, expiry, a "add to my cabinet" CTA). Schedule and patient name are never on the public page.
- **Data residency and retention.** All storage is in GCP asia-south1 and R2 with a region hint. Raw photos are deleted 90 days after a strip is stopped, keeping only embeddings plus one thumbnail unless the caregiver opts to keep them.
- **Tenancy.** Supabase RLS on `household_id` for every table. Pharmacy data is a separate tenant, linked to households only through explicit QR adds.
- **Languages.** English, Hindi and Bangla at launch. Purpose labels ("প্রেসারের ওষুধ") come from a caregiver-editable field, pre-filled from a vetted per-salt glossary.

### Pricing (reference; final numbers are a product decision)
| Tier | Price | Includes |
|---|---|---|
| Free | ₹0 | 1 patient, 3 medicines, A4 labels, text reminders |
| Family | ₹149/month or ₹1,199/year | 2 patients, unlimited medicines, voice notes, identification, digests, co-caregivers |
| Chemist | ₹299/month per counter | Counter labels, refill routing, usage dashboard; label rolls at cost |
| Care Home | Per resident/month (TBD) | Multi-resident workspace, nurse rounds |

Add-ons: printed label packs mailed to the patient's address (later); chemist label rolls.

## Testing Decisions

- **Test external behavior, not internals.** Assert what the caregiver, patient or chemist sees: WhatsApp messages sent, labels rendered, dashboard API responses. Do not assert private functions or table shapes.
- **Highest seam first.** The primary seam is the HTTP boundary: the WhatsApp webhook in and the outbound message calls out (stubbed), plus the dashboard REST API. Most flows (onboarding, capture → confirm → schedule → reminder → 👍) are provable as API-level integration tests against a test Postgres, with Meta, Gemini, TTS and Razorpay stubbed.
- **Second seam: browser E2E** (Playwright) for the dashboard Today/Cabinet views, label preview/download and the chemist quick-label flow.
- **Modules to test in isolation:** Extraction Service (fixture photos → expected fields), Closed-Set Identifier (labelled image sets → precision/recall at the threshold), Label Renderer (golden PDF snapshots per language), Schedule expansion (DST-free IST, weekly/alternate-day rules), Billing entitlements, Privacy cascade delete.
- **Identifier evaluation set.** 15 strips × 10 cut pieces each, photographed at home in varied light. Target ≥ 90% top-1 among ≤ 15 candidates and ≤ 1% wrong answers above threshold. Re-run on every model or threshold change.
- **Determinism:** stub all LLM, embedding and TTS providers with recorded fixtures. Seed fixed timestamps and IDs. Freeze the clock for reminder tests. No `Date.now()` or random values in assertions.
- **Prior art:** none in a repo yet (greenfield). Adopt Vitest for TS, pytest for Python and Playwright for E2E from day one.

## Out of Scope

- Generating or recommending doses, interactions or medical advice of any kind.
- Open-set identification of arbitrary Indian tablets (no national pill-image database).
- Manufacturer-side packaging redesign (per-pocket printing). Monitored, not built.
- E-pharmacy ordering, delivery or price comparison. The price-transparency idea is a separate concept that can reuse the Extraction Service later.
- PillPack-style pre-sorted pouches (needs a pharmacy licence and heavy operations).
- Native mobile apps for caregivers or patients (WhatsApp plus web only at launch).
- Integrations with smart pill boxes, hospital EMRs or ABDM/ABHA health records (later).
- Languages beyond English, Hindi and Bangla at launch.
- Known research gaps not closed:
  - no Indian study measuring home errors from cut strips;
  - Mankind's per-pocket printing is unconfirmed;
  - Google Lens accuracy on Indian strips is untested;
  - Reddit threads were not read in full.

## Further Notes

- **Evidence:**
  - the research report (149M Indians over 60; about 1 in 3 elderly take 5+ medicines; 54% of medicine sales go through standalone chemists; DCC sub-committee on labelling and cut strips);
  - the outreach table (86 rows);
  - the scored partner list (28 leads; top tier includes @almostadultt, Dr. Ramanujam Venugopalan, Samarth, Age Care Labs/Emoha, SastaSundar, Marg ERP, BCDA and Frank Ross).
- **Build phasing:**
  1. **Validate (weeks 1–2):** a concierge WhatsApp pilot with 20 families, run by hand with a Gemini script; the 150-piece identification accuracy test; a ₹1 Razorpay pre-order page. Kill criterion: fewer than 50% of new medicines captured within 48 hours.
  2. **MVP (weeks 3–6):** Conversation Engine, Extraction, Schedule/Reminders, A4 Labels, Closed-Set Identifier, minimal Dashboard, Family plan billing.
  3. **Chemist pilot (months 2–3):** Chemist Counter plus thermal printing with 3 Kolkata chemists via BCDA; Marg CSV import.
  4. **B2B (month 4+):** care-home workspace; partner white-label for Samarth/Emoha care managers.
- **Deployment convention:** Cloud Run services (api, ml, worker, web) in asia-south1; Supabase in the Mumbai region; R2 private buckets; GitHub Actions on the `unusual9guy` account.
- **Repo/issue tracker:** none exists yet, so this PRD was not published to an issue tracker. When the repo is created, file it as the first issue with the `ready-for-agent` label.

### Decided
- WhatsApp is the only patient interface; caregivers get WhatsApp plus a web dashboard.
- Capture happens while the strip is intact; identification is closed-set against the household's own reference images.
- The system never authors medical instructions; it repeats what a caregiver or chemist entered.
- Below-threshold answers always fall back to "ask your chemist".
- One shared label model powers both A4 home labels and 50×25 mm chemist labels.
- Data stays in Indian regions; consent, export and delete ship in the MVP.
- Kolkata is the first market (in-person chemist pilot), with English, Hindi and Bangla at launch.

### Still open (tuning, non-blocking)
1. Product name ("Pehchaan" is a working title): check trademark and domain availability.
2. Final pricing and the free-tier limits. Validate with the ₹1 pre-order test.
3. Identifier thresholds (T_ANSWER, MARGIN, T_NONE) after the home evaluation set.
4. Choice of embedding model (Vertex multimodal vs self-hosted SigLIP) on cost and latency.
5. Catalogue seeding sources and their licensing (public NPPA/Jan Aushadhi lists vs licensed data). Avoid scraping e-pharmacy catalogues without permission.
6. Whether a pharmacist adviser must review the per-salt purpose glossary before launch.
7. Thermal printer models to support first (TSPL vs ESC/POS), decided with the pilot chemists.
8. Whether B2C caregivers or chemists lead go-to-market. The plan is B2C first, but the concierge pilot and chemist interviews may flip it.
9. Module boundaries and which modules get tests first. These are proposed above, but the user hasn't confirmed them because the build ran unattended.
