# Copy review

Medicine, dose and safety wording needs sign-off from a pharmacist or doctor in all three languages before launch. Production refuses to start while any key below is `pending`, unless `ALLOW_UNREVIEWED_COPY=true` (closed pilot only). Source: `packages/shared/src/i18n/messages.ts`.

To sign off: set the key to `review: "reviewed"` and fill in the reviewer and date here.

| Key | English text | Reviewer | Date |
|---|---|---|---|
| `retake_cut_piece` | This piece is already cut and the name or expiry is missing. Send the box or a full strip, or ask your chemist. | | |
| `confirm_summary` | {name} / Batch {batch} · Expires {expiry} / Is this right? | | |
| `ask_slots` | Saved {name}. When should it be taken? | | |
| `ask_food` | Before or after food? | | |
| `schedule_saved` | Done. I'll remind {patient}: {slots}, {food}. / Patti Pehchaan repeats what you entered. It does not decide doses. | | |
| `reminder` | {slot} medicines for {patient}: / {list} / Tap Taken when done. | | |
| `dose_skipped_ack` | Noted as skipped. Your family will see this. | | |
| `escalate_caregiver` | {patient} hasn't confirmed the {slot} medicines yet: / {list} / Please check in with them. | | |
| `expiry_30` | {name} (batch {batch}) expires at the end of {expiry}. Finish or replace it before then. | | |
| `expiry_7` | {name} (batch {batch}) expires in a few days, at the end of {expiry}. | | |
| `expired` | {name} (batch {batch}) expired at the end of {expiry}. Don't use it. Set it aside to throw away. | | |
| `refill_low` | {name} has about {days} days left. Time to buy more. | | |
| `identify_answer` | This looks like {name}, from your cabinet. / {schedule} / If you're unsure, check with your chemist. | | |
| `identify_answer_expired` | This looks like {name}, but that strip expired at the end of {expiry}. Don't take it. | | |
| `identify_ask_chemist` | I'm not sure which medicine this is. Please ask your chemist or your family before taking it. | | |
| `identify_not_in_cabinet` | This doesn't look like any medicine in your cabinet. Don't take it until your chemist checks it. | | |
| `identify_empty_cabinet` | Your cabinet has no photographed strips yet, so I can't check pieces. Please ask your chemist. | | |
| `digest_weekly` | This week for {patient}: {taken} of {total} doses confirmed, {missed} missed. / {extra} | | |
| `consent` | Patti Pehchaan keeps photos of your medicines, their names, batch and expiry, and the schedule you set, so it can label them and remind you. Only family members you add can see them. Is that okay? | | |
| `consent_declined` | Okay, nothing is saved. Send Hi any time if you change your mind. | | |
| `duplicate_salt_warning` | {name} has the same medicine ({salt}) as {other}, already in your cabinet. Please check with your doctor that both are meant to be taken. | | |
| `schedule_line` | Your schedule: {slots}, {food}. | | |

22 keys pending.
