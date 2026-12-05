# Conversation state machine

Source: `apps/api/src/conversation/engine.ts` (`STATES`, `route`, `onboarding`, `action`). State lives in `conversations.state` with `conversations.context` (JSON) and `conversations.language`, one row per WhatsApp number.

The same machine serves English, Hindi and Bangla. Language only changes the words: every message key exists in `en`, `hi` and `bn` (`packages/shared/src/i18n/messages.ts`, a test checks placeholder parity), and button or list ids are language-free (`ACTION` in `packages/shared/src/whatsapp.ts`). Transition labels name buttons in words; the exact ids are in the table below.

```mermaid
stateDiagram-v2
  direction TB
  [*] --> new: first message from an unknown number

  new --> awaiting_language: any message / send lang_prompt with 3 language buttons
  awaiting_language --> awaiting_language: anything but a lang tap / resend lang_prompt
  awaiting_language --> awaiting_consent: tap a language button / save language, send consent with agree and decline
  awaiting_consent --> awaiting_consent: anything else / resend consent
  awaiting_consent --> new: tap decline / consent_declined, nothing stored
  awaiting_consent --> idle: tap agree / create household, owner member, patient, consent_records, send welcome

  idle --> awaiting_confirm: strip photo read / draft medicine + strip + reference image, send confirm_summary
  idle --> idle: strip photo unreadable / retake message, photo dropped
  idle --> idle: free plan at 3 medicines / limit_reached
  awaiting_confirm --> awaiting_slots: tap confirm / medicine active, maybe duplicate_salt_warning, send ask_slots list
  awaiting_confirm --> awaiting_fix: tap fix / send fix_prompt
  awaiting_confirm --> awaiting_confirm: text like expiry 08/2027 / apply fix, resend confirm_summary
  awaiting_fix --> awaiting_confirm: valid fix on a draft / fix_saved, resend confirm_summary
  awaiting_fix --> idle: valid fix on an active medicine / fix_saved
  awaiting_fix --> awaiting_fix: text not understood / fix_unknown
  awaiting_slots --> awaiting_food: pick a slots row / send ask_food with before, after, any
  awaiting_slots --> idle: pick Not now / schedule_skipped
  awaiting_food --> idle: tap a food button / save schedule, expand today, queue reminders, schedule_saved

  idle --> awaiting_identify_photo: text what is this / identify_prompt
  awaiting_identify_photo --> idle: photo / identify then answer, ask_chemist or not_in_cabinet
  idle --> idle: photo captioned what is this / identify in one step

  idle --> idle: text labels or tap Print labels / queue label.render, labels_queued, PDF follows as a document

  idle --> stopped: STOP / stopped, reminders paused
  awaiting_confirm --> stopped: STOP
  awaiting_slots --> stopped: STOP
  awaiting_food --> stopped: STOP
  awaiting_fix --> stopped: STOP
  awaiting_identify_photo --> stopped: STOP
  stopped --> stopped: anything else / silence
  stopped --> idle: START, household exists / restarted
  stopped --> new: START, no household yet / restarted

  note right of idle
    Stateless in every signed-up state:
    the Taken, Later and Skip dose buttons,
    a bare thumbs up confirms the latest open dose group,
    help shows help_menu, an old confirm or slots button still works.
  end note
```

## Words the engine understands

| Intent | English | Hindi | Bangla | Where |
|---|---|---|---|---|
| Identify a piece | what is this, which one, identify, kaunsi, kaun si | यह कौन सी है, ये कौन सी है, कौन सी | এটা কোনটা, কোনটা, eta konta | `IDENTIFY_KEYWORDS` |
| Print labels | labels, label | लेबल | লেবেল | `LABEL_KEYWORDS` |
| Help | help, menu | मदद | সাহায্য | `HELP_KEYWORDS` |
| Stop | stop | रुको | বন্ধ | `STOP_KEYWORDS` |
| Start again | start | start | start | `START_KEYWORDS` |
| Taken | 👍, ✅, ok, done, taken | ले ली, ले लिया | খেয়েছি | `THUMBS` in engine.ts |
| Fix a field | expiry, exp, batch, lot, name, pieces, tablets | एक्सपायरी, समाप्ति, बैच, नाम, गोलियाँ, टुकड़े | মেয়াদ, এক্সপায়ারি, ব্যাচ, নাম, পিস, ট্যাবলেট | `parseFix` in fix.ts |

Expiry text accepts `08/2027`, `8-27`, `08.2027`, `Aug 2027`, `DEC. 26`. A full date such as `12/08/2027` is refused, because strips print a month.

## Button and list ids

| Id | Sent with | Meaning |
|---|---|---|
| `lang:en` `lang:hi` `lang:bn` | `lang_prompt` | choose language |
| `consent:yes` `consent:no` | `consent` | data consent |
| `confirm:MID` `fix:MID` | `confirm_summary` | MID = medicines.id |
| `slots:MID:morning,night` or `slots:MID:none` | `ask_slots` list | comma list of morning, afternoon, night |
| `food:MID:SLOTS:before` `after` `any` | `ask_food` | completes the schedule |
| `labels:PID` | `schedule_saved` | PID = patients.id; queues a label sheet, copies per medicine = strip pieces_count else 10 |
| `dose:taken:DID` `dose:later:DID` `dose:skip:DID` | `reminder`, template `dose_reminder` | DID = any dose_events.id of the group |

WhatsApp limits enforced by tests: 3 reply buttons, button title 20 characters, 10 list rows, row title 24 characters (`WA_LIMITS`).
