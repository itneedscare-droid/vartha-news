# Vartha AI Newsroom — Testing & Verification Guide

## 1. Testing Philosophy
The Phase 5 test suite is **100% deterministic**. It does not make live third-party network requests or consume API quotas during CI/CD.

---

## 2. Test Execution Commands

### Dedicated Phase 5 Automated Suite
```bash
node scripts/test-phase5.mjs
```
Verifies:
- Migration integrity and RLS policy enforcement.
- Role-based permissions matrix (Reporter vs Editor vs Chief Editor).
- Controlled job lifecycle (`QUEUED` -> `PROCESSING` -> `COMPLETED`/`FAILED`).
- Idempotency and duplicate prevention.
- Separation of AI output and human review transitions (`ACCEPTED`, `REJECTED`).
- Atomic article updates and `AI_OUTPUT_APPLIED` audit logging.
- Document fact extraction, OCR, and transcription abstractions.
- Failure resilience and provider-unavailable handling.

### Flutter Reporter App AI Tests
```bash
cd apps/reporter_app
flutter test test/ai_newsroom_test.dart
flutter analyze
```

### Full Multi-Phase Regression Suite
```bash
node scripts/test-phase1.mjs
node scripts/test-phase2.mjs
node scripts/test-phase3.mjs
node scripts/test-phase4.mjs
node scripts/test-phase5.mjs
npm run type-check
npm run build
```
