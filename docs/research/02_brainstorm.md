# Brainstorm: cut medicine strips → a clear solution

Method: the product-brainstorming skill (frame → explore the problem → diverge → provoke → converge → capture). Evidence comes from the research notes in `Cut medicine strip identification India.md` (same folder).

---

## 1. Frame
- **What we're exploring:** making medicines stay identifiable and correctly taken once they enter an Indian home, especially for elderly patients on several drugs.
- **Why now:**
  - The reel reached about 577k plays, 36.7k likes and 335 comments (Sep 2026).
  - The DCC (India's drug consultative committee) set up a labelling sub-committee in Jun 2025. In Apr 2026 it sent it the "won't cut strips", blind-readability and labelling items.
  - Several LinkedIn and Instagram posts (Jun–Jul 2026) say Mankind Pharma started printing on every pocket. No press release was found, so treat this as reported, not confirmed.
- **What we know:**
  - 149M Indians are 60+ (2022), rising to 347M by 2050.
  - Roughly 34–49% of the elderly take 5+ medicines.
  - LASI (India's national ageing survey) finds 37% with low vision and 56.5% who never went to school.
  - About 97% of medicine sales go through offline chemists, of which there are 12.4 lakh.
  - The law has no per-cell printing rule and no patient-label requirement.
- **Constraints:**
  - Solo founder (Vansh) in Kolkata, with a TS/Python, WhatsApp and Gemini-vision skill set.
  - Can't change pharma packaging directly.
  - Must not give medical advice.
  - Wants to ship fast.
- **What a great outcome looks like:** one solution, the riskiest assumption named, and a test for it costing under ₹5k that can run in 2 weeks.

## 2. Problem exploration

**Who has it, and what do they do today?**

| Actor | Pain | What they do today |
|---|---|---|
| Elderly patient (65+, 5+ meds, low vision or literacy) | Can't tell which piece is which, or whether it's expired | Asks family, goes by colour or shape, writes on the foil, or skips the dose |
| Adult-child caregiver (often in another city) | Can't see what the parent is taking, makes "which tablet is this?" calls, worries about expired stock | Photos on WhatsApp, video calls, pill boxes, sometimes a nurse (Emoha/Samarth at ₹3–10k/month) |
| Chemist | Cutting erases batch and expiry, creating recall and liability risk. Refusing to cut forces customers to buy a whole strip, and customers get angry | Cuts anyway, or refuses (the Kunal Bahl case). AIOCD (the chemists' federation) is asking manufacturers to print on every segment |
| Manufacturer | Per-cell printing costs money. Regulatory pressure is rising | Mankind reportedly moved first. Others are waiting for the DCC |
| Regulator | Patient safety and complaints about forced whole-strip purchases | Sub-committee stage. A mandate is probably 1–2+ years away |

**Five whys: why can't Dadi identify this piece?**
1. The text she needs isn't on that piece.
2. The strip prints the information once per strip, and the strip was cut.
3. The pack size (10 or 15) doesn't match the prescription (say 6), so the chemist cuts.
4. India has no patient-specific dispensing label, unlike US and UK pharmacies, so nothing replaces the lost information.
5. Even uncut strips carry tiny English text on shiny foil and no personal dosing instructions.

**Structural root cause:** packaging is designed for the supply chain (batch and recall), not for the patient at home, and nothing in India carries the patient's information once the medicine leaves the counter. The reel calls it "not a memory problem, a packaging problem". More precisely, it is an information-handoff problem: the information exists at the point of sale and is lost after it.

**Symptoms vs root:** an unidentifiable piece, an expired dose, a double dose and handwriting on the foil are all symptoms. The root cause is that no patient-facing record of the medicine survives past the counter.

**What happens if we do nothing?**
- Factory per-pocket printing slowly spreads, starting with Mankind and driven by AIOCD pressure.
- That fixes batch and expiry on future strips.
- It still does not give personalised dosing, help low-literacy or low-vision users, cover stock already in homes, or give a remote caregiver any visibility.
- So the factory fix shrinks the "identify" pain over 2–4 years but leaves "take it correctly" and "caregiver visibility" wide open.

**Awareness, ability or motivation?** Mostly ability. Families know there is a problem but have no tool at the moment it matters, which is the chemist counter.

**Segments:**
- The acute segment is remote caregivers of parents on 5+ chronic meds.
- The secondary segment is any household medicine drawer (expiry waste).
- The institutional segment is old-age homes and home-nursing agencies, which give out many medicines a day.

**How might we… (HMW):**
1. HMW keep a medicine's identity attached to every piece after it leaves the counter?
2. HMW capture the information at the moment it still exists (a full strip or the box) with zero extra effort?
3. HMW let a parent with low vision and limited English know "which one now" without reading foil?
4. HMW give a remote child confidence that Ma's drawer is safe?
5. HMW make cutting strips safe for the chemist, so they stop refusing?
6. HMW identify a blank piece without an open-world pill database?

**Jobs to be done (JTBD):**
- **Caregiver:** "When my parent's medicines change, I want to be sure they're taking the right thing at the right time, so I can stop worrying and stop the 9 PM 'which tablet?' calls."
  - Emotional job: feel in control from far away.
  - Today they hire WhatsApp photos, phone calls and a pill box. The pill box has the same identity problem once tablets come out of the strip.
- **Chemist:** "When a customer needs 6 tablets, I want to cut the strip without creating a liability or an argument, so I keep the customer and stay compliant."

## 3. Diverge (8 options)
| # | Option | Lever | Scope |
|---|---|---|---|
| A | **Per-pocket packaging design kit** sold or lobbied to pharma (the reel's idea) | Policy/industry | Big, slow |
| B | **Consumer scan app**: scan a strip, build a digital medicine cabinet, get reminders and a caregiver view | Product | Medium |
| C | **Chemist counter labels**: a sticker printed at billing with name, strength, batch, expiry, a dose grid in Hindi or Bangla, and a QR code | Process + product | Medium |
| D | **WhatsApp-first assistant**: send a photo of the strip, prescription or box and get labels, reminders and expiry alerts. No app install | Product (low-friction) | Small to start |
| E | **India PillPack**: pre-sorted pouches by date and time, delivered (Caredose tried this in 2016–18) | Operations-heavy service | Big |
| F | **Remove the cut**: push prescription-quantity packs or perforated unit-dose packs (manufacturer or regulator) | Policy | Big |
| G | **Inversion: the medicine announces itself.** A household QR sticker kit: scan the full strip once, then stick a tag on every piece | Physical + digital | Small |
| H | **Closed-set "what is this piece?"**: photograph a blank cut piece and match it only against the family's own cabinet (5–15 medicines), not every drug in India | AI feature | Small, and the key unlock |

**Reverse brainstorm, "make it worse":** tiny English text, one print per strip, shiny foil, no space for instructions, chemists cutting at random, no record kept at home, a caregiver 1,500 km away. Each one reversed gives: big regional-language text, every piece tagged, a matte sticker, a dosing panel, cuts that keep the identity, a home record, and a remote view. Options C, D, G and H together reverse almost all of them.

## 4. Provoke
- **"Mankind already prints on every pocket, so the problem is solved."** Only for batch and expiry on new strips from one company. It doesn't help low literacy or low vision, give personal dosing, cover stock already at home, cover the other ~3,000 manufacturers, or help remote caregivers. Lean into what printing can never do: dosing and caregiving.
- **"Open-world pill identification is impossible without a huge database."** True, which is why H works on a closed set. We photograph the full strip when it enters the home, so later we only have to choose among about 10 candidates. That is tractable today with Gemini vision plus the household's own reference photos.
- **"Families won't do an extra step at the counter."** This is the riskiest assumption. Answer: make the step happen naturally. The chemist does it (C), or the photo is one WhatsApp forward the caregiver already sends ("Ma, send me a photo of the new medicines").
- **"Who would hate this?"** Chemists, if it slows billing. Elderly users, if it needs an app. So no app for the parent (WhatsApp voice and printed labels only), and the chemist flow must take under 10 seconds.
- **"10x version":** India's patient-dispensing-label standard, a QR on every dispensed medicine linked to a household cabinet. That becomes the data layer for adherence, recalls, generic substitution (your price-transparency idea) and insurers.

## 5. Converge
Scored on user impact, ability to ship solo in 2–4 weeks, strength of evidence and moat (1–5 each).

| Option | Impact | Ship-ability | Evidence | Moat | Total |
|---|---|---|---|---|---|
| A packaging kit | 4 | 1 | 4 | 2 | 11 |
| B scan app | 3 | 3 | 3 | 2 | 11 |
| C chemist labels | 4 | 3 | 4 (Dr. Venugopalan's proposal, AIOCD) | 4 (distribution) | 15 |
| **D WhatsApp assistant** | 4 | 5 | 3 | 2 | 14 |
| E pouches | 5 | 1 | 2 | 3 | 11 |
| F remove the cut | 4 | 1 | 3 | 1 | 9 |
| G sticker kit | 3 | 4 | 2 | 2 | 11 |
| **H closed-set ID** | 4 | 4 | 3 | 4 (data) | 15 |

### Decision: **D + H now, C next.** Working name: **Pehchaan** ("recognition")
**One-liner:** *Scan once, every piece stays identifiable. A WhatsApp medicine keeper for Indian families, with chemist-printed labels.*

**Phase 1 (weeks 1–4): B2C, WhatsApp-first, for remote caregivers**
1. The caregiver or parent forwards a photo of the full strip, box or prescription to the Pehchaan WhatsApp number.
2. A vision LLM extracts name, salt, strength, batch, expiry and MRP. It matches against a scraped Indian drug catalogue, and the user confirms with one tap.
3. The medicine goes into the household **cabinet**, together with reference photos of the strip, front and back.
4. The caregiver sets the dosing with taps: morning/afternoon/night, before/after food, and number of days.
5. Pehchaan sends three things:
   - **A printable label sheet:** A4 or thermal, large font in Hindi, Bangla or English, sun and moon icons, a QR code and the expiry. Cut it out and stick one on each piece.
   - **WhatsApp reminders to the parent,** with a regional-language voice note and a photo of the exact strip ("the white one with the blue stripe"). The parent replies 👍 to confirm the dose.
   - **Expiry alerts and a weekly caregiver digest.**
6. **"What is this piece?" (closed-set identification):** the parent sends a photo of any piece and gets back the best match from their own cabinet, with a confidence score. If confidence is low, it says "ask your chemist". It never guesses.

**Phase 2 (months 2–3): chemist counter, Kolkata pilot through BCDA (Bengal Chemists & Druggists Association, ~40k members)**
- A web app plus a ₹3–5k thermal label printer. At billing, the chemist picks the medicine (or imports it from Marg) and prints a 50×25 mm label with name, strength, batch, expiry, a dose grid and a QR code. The customer scans the QR to add the medicine to their Pehchaan cabinet.
- What the chemist gets: safe cutting, which ends the "won't cut" fights; readiness for the DCC labelling rules; a free customer-retention channel through refill reminders that route back to the same chemist.
- This turns the chemist into the acquisition channel for B2C.

**Phase 3:** the household cabinet plus the strip-image dataset become the scan-to-composition engine for generic and price alternatives (merging with your medicine-price-transparency concept). Later: insurer and pharma adherence programmes, and supplying per-pocket design data to manufacturers.

**Business model (hypotheses):**
- **Free:** 3 medicines, labels and reminders.
- **Family plan:** ₹149/month or ₹1,199/year, for unlimited medicines, two parents, caregiver digest and voice notes.
- **Chemist:** ₹299/month SaaS plus label rolls, or free with a refill-reminder revenue share.
- **B2B:** old-age homes and home-nursing agencies, priced per resident.

### Assumptions and cheapest tests
| # | Assumption | Confidence | Cheapest test (≤2 weeks, ≤₹5k) |
|---|---|---|---|
| 1 | **Caregivers will capture each new medicine** (photo-forward) | Low. **Riskiest** | Concierge-MVP: run 20 families from the reel comments and LinkedIn by hand on WhatsApp (Vansh plus a Gemini script). Measure the share of new medicines captured within 48h. Kill threshold: under 50% |
| 2 | Closed-set identification of cut pieces is accurate enough (≥90% top-1 among ≤15) | Medium | Collect 15 strips at home, cut them, photograph 150 pieces, and run Gemini plus reference-photo matching |
| 3 | Caregivers will pay ₹149/month | Low–medium | Landing page with a Razorpay ₹1 pre-order (refundable), via the reel-comment outreach. Target: 5% of 300 visitors |
| 4 | Elderly parents will engage with WhatsApp reminders | Medium | Measure the 👍 reply rate in the concierge pilot. Target: ≥60% of doses confirmed |
| 5 | Chemists will print labels if it takes under 10s | Medium | Spend 2 hours at 3 Kolkata chemists with a laptop and borrowed printer. Time 20 transactions |
| 6 | Legal: a label is information, not medical advice | Medium | Copy only the prescriber's or chemist's instructions, add a disclaimer, consult a pharmacist adviser. Keep a DPDP-compliant consent record (India's data protection law) |

### Set aside (interesting, not now)
- **A, the per-pocket packaging kit:** regulation and pharma are moving there on their own. Revisit as a data or insights product.
- **E, PillPack-style pouches:** heavy on operations and licensing (a pharmacy licence is needed).
- **F, prescription-quantity packs:** this is the regulator's lever.
- **A native mobile app:** WhatsApp first. Build the app only once retention is proven.
- **Open-world pill identification:** wait until the closed-set data has grown.

### Next actions
1. DM the top 6 outreach targets: Dr. Venugopalan, Varun Singhi, @almostadultt, SafeDose, Aman Aggarwal and BCDA (Kolkata). Book 8 interviews.
2. Run the identification accuracy test (assumption #2) at home this weekend.
3. Launch the concierge pilot and the ₹1 pre-order page.
