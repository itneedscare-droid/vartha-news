# Vartha AI Newsroom — Provider Configuration Guide

## 1. Provider Abstraction Architecture
Vartha implements a swappable `AIProvider` interface. The core CMS and Reporter App business logic does not depend on any vendor-specific SDK, response format, or hardcoded model identifier.

### Supported Providers
1. **`MockAIProvider`** (Local Development & Testing ONLY):
   - Deterministic, zero-dependency, reproducible provider.
   - Strictly permitted for local development and automated CI/CD test suites (`npm test`, `scripts/test-phase5.mjs`).
   - Produces authentic, idiomatic Kannada and English test fixtures.
   - **CRITICAL SAFETY GUARDRAIL**: `MockAIProvider` is **strictly forbidden** from running in staging and production (`NODE_ENV=production` or `APP_ENV=production/staging`). It will never fabricate fake newsroom output in production.

2. **`GeminiAIProvider`** (Live AI Production Provider):
   - Server-side REST integration with Google Gemini Generative AI.
   - Configuration-driven model via `GEMINI_MODEL` (defaults to current stable `gemini-3.8-flash`).
   - Intended text-AI production configuration: `GEMINI_MODEL=gemini-3.8-flash`.
   - Gated by `GEMINI_API_KEY` (stored strictly server-side).
   - Strict 15-second AbortController timeout on all external API requests.
   - Sampling parameters (temperature, top_p, top_k, candidate_count) omitted per Gemini 3.8 specification.

3. **`UnavailableAIProvider`** (Safety Fallback for Production/Staging):
   - When no valid live provider key exists in staging or production, the system activates `UnavailableAIProvider`.
   - Explicitly reports `isAvailable() === false`.
   - All generation attempts fail with explicit `ProviderUnavailableError`.
   - The UI displays an unambiguous `AI UNAVAILABLE` badge and disables actions.

---

## 2. Environment Configuration

In `.env.local` (Server-side ONLY; never commit or expose to client):

```env
# AI Provider Selection: 'mock' (local dev only) or 'gemini' (live)
AI_PROVIDER=gemini

# Current Supported Gemini Model (Configuration-Driven, not hardcoded)
# Recommended production model: gemini-3.8-flash
GEMINI_MODEL=gemini-3.8-flash

# Gemini API Key (Server-side ONLY; NEVER prefix with NEXT_PUBLIC_)
# GEMINI_API_KEY=AIzaSy...
```

---

## 3. Environment Safety & Fallback Matrix

| Environment | Configured Provider | API Key Present? | Active Provider | UI State | Output Action |
|---|---|:---:|---|---|---|
| **Development / Test** | `mock` or unconfigured | N/A | `MockAIProvider` | `🧪 MOCK / DEVELOPMENT` | Deterministic Fixtures |
| **Development / Test** | `gemini` | Yes | `GeminiAIProvider` | `🟢 LIVE AI` | Real Gemini Output |
| **Development / Test** | `gemini` | No | `GeminiAIProvider` | `🔴 AI UNAVAILABLE` | Blocked / Error |
| **Staging / Production** | `gemini` | Yes | `GeminiAIProvider` | `🟢 LIVE AI` | Real Gemini Output |
| **Staging / Production** | `gemini` | No | `UnavailableAIProvider` | `🔴 AI UNAVAILABLE` | Blocked (No Mock Fabrications) |
| **Staging / Production** | `mock` | N/A | `UnavailableAIProvider` | `🔴 AI UNAVAILABLE` | Blocked (Mock Prohibited) |

---

## 4. UI Distinction
The CMS Editor and Mobile Reporter interfaces strictly distinguish:
- **`🟢 LIVE AI`**: Verified live connection to Google Gemini.
- **`🧪 MOCK / DEVELOPMENT`**: Local deterministic test fixture with clear warning disclaimers.
- **`🔴 AI UNAVAILABLE`**: Live AI unconfigured; actions disabled to protect journalistic integrity.
