# 0003 Schedules come only from caregiver taps

Status: accepted, 28 Nov 2026

Decision
- Dose times, food rules and quantities are set only by the caregiver tapping slot and food options in WhatsApp (later, the dashboard).
- Text read off a strip, box or prescription photo is never turned into a schedule.
- `schedules.author_member_id` records who set it.

Why
- Printed text can be misread, and an image can carry instructions nobody meant. The family, guided by their doctor, decides dosing.

Consequences
- Prescription parsing, if added later, can only pre-fill options for the caregiver to confirm.
