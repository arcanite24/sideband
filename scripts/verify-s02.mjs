import { access } from 'node:fs/promises';
import { constants } from 'node:fs';

const requiredPaths = [
  'src/host/types.ts',
  'src/host/diagnostics.ts',
  'src/host/runtime.ts',
  'src/shared/runtime-contract.ts',
  'src/main.ts',
  'src/renderer/components/OverlayShell.tsx',
  'src/renderer/components/ControllerShell.tsx',
  'src/renderer/layout/handheld-layout.ts',
  'tests/host/runtime.test.ts',
  'tests/host/session-state.test.ts',
  'tests/renderer/overlay-shell.test.tsx',
  'tests/renderer/handheld-layout.test.tsx',
];

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

const missing = [];
for (const path of requiredPaths) {
  if (!(await exists(path))) {
    missing.push(path);
  }
}

if (missing.length > 0) {
  console.error('S02 verification failed. Missing required artifacts:');
  for (const path of missing) {
    console.error(`- ${path}`);
  }
  process.exit(1);
}

console.log('S02 verification passed: session-aware runtime and handheld shell artifacts are present.');
