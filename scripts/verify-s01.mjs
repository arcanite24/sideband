import { access } from 'node:fs/promises';
import { constants } from 'node:fs';

const requiredFiles = [
  'package.json',
  'tsconfig.json',
  'vitest.config.ts',
  'src/main.ts',
  'src/preload.ts',
  'src/shared/runtime-contract.ts',
  'src/host/runtime.ts',
  'src/host/summon-service.ts',
  'src/host/input/chord-detector.ts',
  'src/host/diagnostics.ts',
  'src/renderer/main.tsx',
  'src/renderer/App.tsx',
  'src/renderer/components/OverlayShell.tsx',
  'tests/host/runtime.test.ts',
  'tests/host/chord-detector.test.ts',
  'tests/renderer/overlay-shell.test.tsx',
];

const missing = [];

for (const file of requiredFiles) {
  try {
    await access(file, constants.F_OK);
  } catch {
    missing.push(file);
  }
}

if (missing.length > 0) {
  console.error('Missing required S01 files:');
  for (const file of missing) {
    console.error(`- ${file}`);
  }
  process.exit(1);
}

console.log(`S01 verification passed: ${requiredFiles.length} required files present.`);
