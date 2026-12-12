# AI Session Logs (`prompts/`)

This directory contains the complete, unedited AI engineering record for the **Event Ticket Booking System (TDD Kata)** repository, built using **Antigravity** backed by **Gemini** models.

## Included Files

| File | Description | Scope |
| :--- | :--- | :--- |
| [`antigravity-full-session-transcript.jsonl`](antigravity-full-session-transcript.jsonl) | Complete chronological JSONL conversation export (user inputs, model reasoning/responses, tool invocations, and command outputs). | `2026-12-10` through `2026-12-12` (`2,096` events) |
| [`session-prompts.md`](session-prompts.md) | Cleanly indexed, **100% verbatim and untruncated** archive of every user prompt sent during development, with clickable milestone links. | `92` prompts |

## Integrity & Redaction Policy

- **No Summarization or Editing:** Prompt wording, errors, follow-ups, code reviews, and adversarial audits are preserved exactly as submitted.
- **Allowed Redactions Only:** Local workstation home directory paths (`/Users/...` → `<USER_HOME>`) and `.env` secrets (`DATABASE_URL` → `<REDACTED_DATABASE_URL>`, `JWT_SECRET` → `<REDACTED_JWT_SECRET>`) were replaced cleanly so no credentials leak into version control.
- **Git Attribution:** AI-assisted commits include `Co-authored-by: Gemini <gemini@google.com>` and `Co-authored-by: Antigravity <noreply@google.com>` trailers.

