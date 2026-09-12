# AI Thumbnail & Social Creative Studio Architecture

## Overview
Phase 6 introduces the **AI Thumbnail & Social Creative Studio** for the Vartha Kannada news platform. It provides an AI-assisted visual asset creation and management pipeline operating under strict human editorial supervision.

---

## 1. Architectural Guardrails
1. **Human Editorial Supremacy**:
   - AI visual generation produces *staging candidates*, never automatic publications.
   - An editor or reporter must explicitly choose and select a variant.
   - Attaching an AI thumbnail to an article strictly preserves the article's existing status (`draft`, `submitted`, `in_review`) and **NEVER** publishes the article.
2. **Provider Abstraction**:
   - Application business logic communicates strictly through the `AIImageProvider` abstraction.
   - Live AI is configuration-driven. Recommended production default:
     `GEMINI_IMAGE_MODEL=gemini-3.1-flash-image`
   - Configurable override via environment variable: `process.env.GEMINI_IMAGE_MODEL`.
   - No hardcoded model names in business logic.
   - No Imagen dependencies or legacy endpoints.
3. **Sensitive Category Guardrails**:
   - Sensitive news topics (crime, accidents, natural disasters, active political events) require verified photojournalism.
   - AI synthetic realism is guarded with prominent warnings and explicit human symbolic-intent confirmation.
4. **Non-Destructive Text Overlays**:
   - Generative models cannot reliably render Kannada typography.
   - All text overlays (headlines, categories, brand marks) are rendered client-side and saved as structured JSON (`text_overlay`), leaving underlying visual assets clean and editable.

---

## 2. Standard Aspect Ratio Specifications
| Format | Aspect Ratio | Resolution | Purpose |
|---|---|---|---|
| `ARTICLE_THUMBNAIL` | 16:9 | 1200 × 675 px | Web article header & grid card |
| `FACEBOOK_LANDSCAPE` | 16:9 | 1200 × 675 px | Facebook link feed card |
| `INSTAGRAM_SQUARE` | 1:1 | 1080 × 1080 px | Instagram grid post |
| `INSTAGRAM_PORTRAIT` | 4:5 | 1080 × 1350 px | High-engagement social feed |
| `STORY_REEL_COVER` | 9:16 | 1080 × 1920 px | Vertical mobile story & reel cover |
| `X_LANDSCAPE` | 16:9 | 1200 × 675 px | X (Twitter) card preview |

---

## 3. Database Schema
Defined in `supabase/migrations/00026_ai_creative_studio.sql`:
- `ai_creatives`: Parent generation request record containing prompt, aspect ratio, status (`draft`, `generated`, `approved`, `rejected`), creator, and metadata.
- `ai_creative_variants`: 1 to 4 generated visual variants per creative job with storage paths, resolutions, seeds, and selection state.
- `ai_creative_templates`: Presets for social and article dimensions.
- Storage bucket: `ai-creatives` (private, 20MB file limit, staff-restricted RLS).
- Stored Procedure: `apply_ai_creative_to_article(p_article_id, p_creative_id, p_variant_id, p_user_id)` atomically associates the chosen asset to `articles.thumbnail_url` while preserving article status.
