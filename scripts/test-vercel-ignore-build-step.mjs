#!/usr/bin/env node
/**
 * Test suite for scripts/vercel-ignore-build-step.sh
 * Verifies that the Vercel deployment guard accurately decides when to
 * skip or proceed with builds across all required test cases.
 */

import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const scriptPath = path.resolve(repoRoot, 'scripts', 'vercel-ignore-build-step.sh');
const webDir = path.resolve(repoRoot, 'apps', 'web');

// Locate bash binary
let bashBin = 'bash';
const winBashCandidates = [
  'C:\\src\\flutter\\bin\\bash.exe',
  'C:\\src\\flutter\\usr\\bin\\bash.exe',
  'C:\\Program Files\\Git\\bin\\bash.exe',
  'C:\\Program Files\\Git\\usr\\bin\\bash.exe'
];

for (const candidate of winBashCandidates) {
  if (fs.existsSync(candidate)) {
    bashBin = candidate;
    break;
  }
}

function runGuard({ prevSha, currSha, cwd = webDir }) {
  const env = {
    ...process.env,
    VERCEL_GIT_PREVIOUS_SHA: prevSha !== undefined ? prevSha : '',
    VERCEL_GIT_COMMIT_SHA: currSha !== undefined ? currSha : ''
  };

  const result = spawnSync(bashBin, ['../../scripts/vercel-ignore-build-step.sh'], {
    cwd,
    env,
    encoding: 'utf8'
  });

  return {
    exitCode: result.status,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim()
  };
}

console.log('================================================================');
console.log('VERCEL IGNORED BUILD STEP GUARD VERIFICATION SUITE');
console.log(`Script:   ${scriptPath}`);
console.log(`CWD:      ${webDir}`);
console.log(`Bash bin: ${bashBin}`);
console.log('================================================================\n');

const testCases = [
  {
    id: 1,
    name: 'Reporter-only commit (25629ae)',
    prev: '66e8a9d66e6d492d3c1f3b2321bf5a3aaeeb0faf',
    curr: '25629ae6fe6f7c52672acbb2ce433abb14e6a00b',
    expectedExit: 0,
    expectedAction: 'SKIP DEPLOYMENT'
  },
  {
    id: 2,
    name: 'Root scheduled-publisher test script commit (66e8a9d)',
    prev: 'c01384fbddffe4a519c5a1bc301239fdfa4003f6',
    curr: '66e8a9d66e6d492d3c1f3b2321bf5a3aaeeb0faf',
    expectedExit: 0,
    expectedAction: 'SKIP DEPLOYMENT'
  },
  {
    id: 3,
    name: 'Combined pending commits (origin/main..HEAD)',
    prev: 'c01384fbddffe4a519c5a1bc301239fdfa4003f6',
    curr: '25629ae6fe6f7c52672acbb2ce433abb14e6a00b',
    expectedExit: 0,
    expectedAction: 'SKIP DEPLOYMENT'
  },
  {
    id: 4,
    name: 'Web application change (c01384f)',
    prev: '9f0a8f220e64ea3aeb646df768f312f51e657db6',
    curr: 'c01384fbddffe4a519c5a1bc301239fdfa4003f6',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  },
  {
    id: 5,
    name: 'Shared workspace package change (e3316d2)',
    prev: '74ef8bed600d6c48a7a654e1ecbcd1bfcfd00e53',
    curr: 'e3316d21bd720fb10719403eb0c4f2132678007e',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  },
  {
    id: 6,
    name: 'Root build/deploy configuration change (0d5f74a)',
    prev: '9a41a5d25952f1d3473fb825d0b9b70ea9430544',
    curr: '0d5f74a20b75cf58256df57027b24cd4560960f4',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  },
  {
    id: 7,
    name: 'Missing previous SHA (VERCEL_GIT_PREVIOUS_SHA="")',
    prev: '',
    curr: '25629ae6fe6f7c52672acbb2ce433abb14e6a00b',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  },
  {
    id: 8,
    name: 'Missing current SHA (VERCEL_GIT_COMMIT_SHA="")',
    prev: 'c01384fbddffe4a519c5a1bc301239fdfa4003f6',
    curr: '',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  },
  {
    id: 9,
    name: 'Equal SHAs (manual redeployment trigger)',
    prev: '25629ae6fe6f7c52672acbb2ce433abb14e6a00b',
    curr: '25629ae6fe6f7c52672acbb2ce433abb14e6a00b',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  },
  {
    id: 10,
    name: 'Invalid / unavailable previous SHA (shallow clone limit)',
    prev: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
    curr: '25629ae6fe6f7c52672acbb2ce433abb14e6a00b',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  },
  {
    id: 11,
    name: 'Invalid / unavailable current SHA',
    prev: 'c01384fbddffe4a519c5a1bc301239fdfa4003f6',
    curr: 'badf00dbadf00dbadf00dbadf00dbadf00dbadf00d',
    expectedExit: 1,
    expectedAction: 'PROCEED WITH BUILD'
  }
];

let passed = 0;
let failed = 0;

for (const t of testCases) {
  const res = runGuard({ prevSha: t.prev, currSha: t.curr });
  const isMatch = res.exitCode === t.expectedExit;

  if (isMatch) {
    passed++;
    console.log(`[PASS] Case ${t.id}: ${t.name}`);
  } else {
    failed++;
    console.log(`[FAIL] Case ${t.id}: ${t.name}`);
  }

  console.log(`       Expected Exit: ${t.expectedExit} (${t.expectedAction})`);
  console.log(`       Actual Exit:   ${res.exitCode}`);
  console.log(`       Output:        ${res.stdout || res.stderr}\n`);
}

console.log('----------------------------------------------------------------');
console.log(`RESULTS: ${passed} passed, ${failed} failed out of ${testCases.length} total.`);

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
