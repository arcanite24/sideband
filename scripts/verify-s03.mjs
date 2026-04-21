import { spawnSync } from 'node:child_process';

const result = spawnSync('npm', ['test', '--', '--run', 'tests/host/verify-s03.test.ts'], {
  cwd: process.cwd(),
  stdio: 'inherit',
});

if (result.status !== 0) {
  throw new Error(`S03 verification failed with exit code ${result.status ?? 'unknown'}.`);
}

console.log('S03 verification passed: plugin diagnostics are published in the host runtime snapshot.');
