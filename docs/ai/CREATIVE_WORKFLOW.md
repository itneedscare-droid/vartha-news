# AI Creative Workflow & Editorial Approval

## Step-by-Step Lifecycle

```
[Reporter / Editor]
       │
       ▼
1. Prompt & Aspect Ratio Selection (ThumbnailSelectorModal)
       │
       ├── Rate Limit Check (Max 10 jobs/user/hour)
       ├── Sensitive Category Warning Scan (Crime, Accident, Politics, Disaster)
       │
       ▼
2. AI Generation via AIImageProvider
       │
       ├── 1–4 Visual Variants Generated
       └── Saved to 'ai-creatives' private storage bucket
       │
       ▼
3. Multi-Variant Editorial Review
       │
       ├── Editor inspects variants (V1, V2, V3)
       ├── Editor selects preferred variant
       └── Preview non-destructive Kannada headline & category overlay
       │
       ▼
4. Human Approval Action
       │
       ├── Editor approves or rejects creative
       │
       ▼
5. Atomic Article Attachment
       │
       ├── Calls stored procedure: apply_ai_creative_to_article(...)
       ├── Creates media record (is_ai_generated = true, ai_creative_id = ...)
       ├── Updates articles.thumbnail_url and thumbnail_original_id
       └── STRICT CHECK: articles.status is NEVER published or modified
```

## RBAC Permissions
- `ai.creative.use`: Access thumbnail selector and stage creative requests (Reporters, Editors, Chief Editors).
- `ai.creative.generate`: Trigger new multi-variant generation jobs (Reporters, Editors, Chief Editors).
- `ai.creative.review`: Review, inspect, and reject creative candidates (Editors, Chief Editors).
- `ai.creative.approve`: Formally approve creative assets for article use (Editors, Chief Editors).
- `ai.creative.delete`: Remove creative assets and underlying storage files (Chief Editors).
