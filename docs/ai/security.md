# Vartha AI Newsroom — Security & RBAC Controls

## 1. Zero Trust Principles
- **No Client Secrets**: API keys (e.g., `GEMINI_API_KEY`) are strictly managed server-side. No client-side browser bundle, mobile APK, or public code repository contains credentials.
- **Server-Side Identity Validation**: Client-provided roles, user IDs, and permissions are never trusted. All requests are authenticated via Supabase JWT session tokens and verified against the PostgreSQL database.
- **Row Level Security (RLS)**: RLS is forced on all AI tables (`ai_jobs`, `ai_outputs`, `ai_document_sources`) via `FORCE ROW LEVEL SECURITY`.

---

## 2. Granular AI Permissions
The system defines 9 dedicated AI permissions in the `permissions` table:

| Permission Code | Description | Role Mapping |
|---|---|---|
| `ai.use` | General AI newsroom access | Reporter (L1), Editor (L2), Chief Editor (L3) |
| `ai.transcribe` | Audio recording transcription | Reporter (L1), Editor (L2), Chief Editor (L3) |
| `ai.generate_headline` | Suggest alternative headlines | Reporter (L1), Editor (L2), Chief Editor (L3) |
| `ai.generate_summary` | Generate article summary & dek | Reporter (L1), Editor (L2), Chief Editor (L3) |
| `ai.document_analyze` | Document ingestion & OCR facts | Editor (L2), Chief Editor (L3) |
| `ai.translate` | Kannada ↔ English translation | Editor (L2), Chief Editor (L3) |
| `ai.generate_seo` | Suggest SEO title, meta & slug | Editor (L2), Chief Editor (L3) |
| `ai.detect_duplicates` | Similarity search across news | Editor (L2), Chief Editor (L3) |
| `ai.review_article` | Editorial review warnings | Editor (L2), Chief Editor (L3) |

---

## 3. Privacy & Document Protection
- **Private Storage**: Uploaded source documents (PDFs, official notifications) and reporter voice memos are saved to the private `media-originals` bucket.
- **Data Minimization**: GPS coordinates, device EXIF data, and unrelated metadata are stripped before submitting content to AI analysis.
- **No Model Training**: Production prompts and API requests specify zero-retention / non-training parameters with AI vendors.
