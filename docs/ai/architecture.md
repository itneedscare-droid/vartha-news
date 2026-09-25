# Vartha AI Newsroom — System Architecture

## 1. Overview & Principles
The **Vartha AI Newsroom** (Phase 5) is designed to empower Kannada journalists, reporters, and editors with assistive AI tools while strictly maintaining human editorial supremacy.

### Core Editorial Principles
- **No Autonomous Publishing**: AI cannot publish, approve, or schedule articles.
- **Separation of Concerns**: AI jobs (`ai_jobs`), outputs (`ai_outputs`), and document sources (`ai_document_sources`) are physically stored in dedicated tables, separate from authoritative editorial records (`articles`, `profiles`, `media`).
- **Human Review Mandatory**: All AI outputs default to `PENDING_REVIEW` status. A staff member must explicitly choose to `[Use]`, `[Edit]`, or `[Reject]` an AI recommendation.
- **Auditable & Traceable**: Every AI output applied to an article triggers an `AI_OUTPUT_APPLIED` audit event in `audit_log` and generates a snapshot in `article_versions`.
- **Factual Integrity**: The system strictly distinguishes `SOURCE FACT` from `AI INFERENCE` and `AI SUGGESTION`.

---

## 2. Architectural Flow
```
Web CMS / Flutter Reporter App
              │
              ▼
   Authenticated AI Request (Supabase JWT)
              │
              ▼
    Server-Side AI Job Queue (`ai_jobs`)
              │
              ▼
   Universal Provider Abstraction (`AIProvider`)
       ├── MockAIProvider (Deterministic, Local/CI)
       └── GeminiAIProvider (Configurable via GEMINI_MODEL, e.g. Gemini 3.8 Flash)
              │
              ▼
    Isolated AI Output Storage (`ai_outputs`)
       Status: `PENDING_REVIEW`
              │
              ▼
    Human Editorial Review (`[Use]` / `[Edit]` / `[Reject]`)
              │
              ▼
   Atomic Database Procedure (`apply_ai_output_to_article`)
       ├── Applies fields to `articles`
       ├── Creates `article_versions` snapshot
       └── Logs `AI_OUTPUT_APPLIED` audit entry
```

---

## 3. Data Model

### `ai_jobs` Table
Tracks job submission, execution status, idempotency, and retries.
- `id`: UUID primary key.
- `requested_by`: Foreign key to `profiles.id`.
- `article_id`: Nullable foreign key to `articles.id`.
- `job_type`: `headline`, `summary`, `translation`, `seo_metadata`, `tags`, `document_facts`, `ocr_text`, `transcription`, `review_warnings`, `duplicate_similarity`.
- `status`: `QUEUED` -> `PROCESSING` -> `COMPLETED` / `FAILED` / `CANCELLED`.
- `provider`: Provider identifier (`mock`, `gemini`).
- `idempotency_key`: Prevents duplicate executions of identical requests.

### `ai_outputs` Table
Stores structured AI generation separately from editorial drafts.
- `id`: UUID primary key.
- `job_id`: Foreign key to `ai_jobs.id`.
- `review_status`: `PENDING_REVIEW`, `ACCEPTED`, `REJECTED`, `PARTIALLY_APPLIED`.
- `structured_output`: JSONB containing headline options, summary bundles, translation bundles, etc.
- `confidence_metadata`: Qualitative confidence (`HIGH`, `MEDIUM`, `LOW`, `UNKNOWN`).
- `accepted_by`: Staff member who applied the output.

### `ai_document_sources` Table
Maintains source traceability for ingested documents, press releases, and OCR-extracted text.
