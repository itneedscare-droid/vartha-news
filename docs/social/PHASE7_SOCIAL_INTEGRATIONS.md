# Social Media Integrations - Phase 7

## Overview
Phase 7 adds social media integrations for Facebook, Instagram, X, and YouTube, following a human-in-the-loop workflow with strict role separation.

## Execution Contexts
1. **Browser / Flutter**: Authenticated JWT client. Calls human-authorized functions.
2. **Next.js Server**: Validates session, uses authenticated client for human functions or admin client for worker functions.
3. **Worker**: Uses `CRON_SECRET` and `SUPABASE_SECRET_KEY` for background execution.
4. **External Provider**: Interacts with platforms via decrypted OAuth credentials.

## Scheduling Requirement
- **Vercel Hobby**: Not suitable for minute-level social publishing (Hobby plan limits cron jobs to daily execution).
- **Vercel Pro / Enterprise**: Required for once-per-minute cron execution (`* * * * *`) needed by the scheduled publishing worker.

## Row Level Visibility
- L1 sees own posts.
- L2 sees own posts and any post awaiting review.
- L3 sees all posts.
