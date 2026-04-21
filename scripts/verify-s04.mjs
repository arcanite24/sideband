import { spawnSync } from 'node:child_process';

const proofTests = [
  'tests/host/end-to-end-runtime.test.ts',
  'tests/host/recovery-diagnostics.test.ts',
  'tests/renderer/overlay-shell.test.tsx',
];

const result = spawnSync('npm', ['test', '--', '--run', ...proofTests], {
  cwd: process.cwd(),
  stdio: 'inherit',
});

if (result.status !== 0) {
  throw new Error(`S04 verification failed with exit code ${result.status ?? 'unknown'}.`);
}

console.log(`S04 verification passed: final assembly and recovery proof ran ${proofTests.join(', ')}.`);
