#!/usr/bin/env bash
# ==============================================================================
# Vartha News Platform — Vercel Ignored Build Step Guard
# ==============================================================================
# Runs during Vercel's Ignored Build Step to determine whether a web deployment
# should proceed or be safely skipped.
#
# Configured Root Directory: apps/web
# Dashboard Command: bash ../../scripts/vercel-ignore-build-step.sh
#
# Vercel Exit Codes:
#   0 = Skip deployment (no monitored web or shared dependencies changed)
#   1 = Proceed with deployment (changes detected or comparison uncertain)
# ==============================================================================

set -o pipefail

PREV="${VERCEL_GIT_PREVIOUS_SHA}"
CURR="${VERCEL_GIT_COMMIT_SHA}"

# 1. Require both environment variables
if [ -z "$PREV" ] || [ -z "$CURR" ]; then
  echo "[-] Missing VERCEL_GIT_PREVIOUS_SHA or VERCEL_GIT_COMMIT_SHA. Proceeding with build."
  exit 1
fi

# 2. Allow manual redeployments (previous SHA equals current SHA)
if [ "$PREV" = "$CURR" ]; then
  echo "[-] Previous SHA equals current SHA (manual redeployment). Proceeding with build."
  exit 1
fi

# 3. Locate repository root and ensure execution from apps/web
REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"
if [ -z "$REPO_ROOT" ]; then
  echo "[-] Not a git repository. Proceeding with build."
  exit 1
fi

cd "$REPO_ROOT/apps/web" || {
  echo "[-] Unable to change directory to apps/web. Proceeding with build."
  exit 1
}

# 4. Verify both SHAs exist as valid commit objects in local Git history
# Strictly reject without fallback to HEAD~1
if ! git rev-parse -q --verify "$PREV^{commit}" >/dev/null 2>&1; then
  echo "[-] Previous SHA ($PREV) cannot be verified as a Git commit. Proceeding with build."
  exit 1
fi

if ! git rev-parse -q --verify "$CURR^{commit}" >/dev/null 2>&1; then
  echo "[-] Current SHA ($CURR) cannot be verified as a Git commit. Proceeding with build."
  exit 1
fi

# 5. Evaluate differences across monitored web paths
git diff --quiet "$PREV" "$CURR" -- \
  . \
  ../../packages/shared \
  ../../package.json \
  ../../package-lock.json \
  ../../turbo.json \
  ../../vercel.json \
  ../../.vercelignore

DIFF_STATUS=$?

if [ $DIFF_STATUS -eq 0 ]; then
  echo "[+] No changes detected in monitored web paths. Skipping deployment."
  exit 0
elif [ $DIFF_STATUS -eq 1 ]; then
  echo "[+] Changes detected in monitored web paths. Proceeding with deployment."
  exit 1
else
  echo "[-] Git diff failed with status $DIFF_STATUS. Failing safe and proceeding with deployment."
  exit 1
fi
