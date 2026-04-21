import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { createDefaultRuntimeSnapshot } from '../../src/shared/runtime-contract.js';
import {
  FileRuntimeDiagnosticsPersistence,
  createDefaultRuntimeDiagnosticsPath,
} from '../../src/host/file-diagnostics-persistence.js';

const createdDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    createdDirs.splice(0).map(async (directory) => {
      const { rm } = await import('node:fs/promises');
      await rm(directory, { recursive: true, force: true });
    }),
  );
  delete process.env.SIDEBAND_STATE_DIR;
  delete process.env.HANDHELD_HELPER_STATE_DIR;
});

describe('FileRuntimeDiagnosticsPersistence', () => {
  it('round-trips persisted diagnostics snapshots on disk', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'sideband-'));
    createdDirs.push(root);

    const filePath = path.join(root, 'runtime-diagnostics.json');
    const persistence = new FileRuntimeDiagnosticsPersistence(filePath);
    const snapshot = {
      version: 1 as const,
      state: {
        ...createDefaultRuntimeSnapshot(),
        lifecycle: {
          phase: 'running' as const,
          message: 'Resident host running',
          lastFailure: null,
        },
        recovery: {
          persistedAt: '2026-04-21T00:00:00.000Z',
          lastRecoveredAt: null,
          lastShutdownAt: null,
          restartCount: 2,
          hydratedFromPersistence: false,
          lastRecoveredFailure: null,
        },
      },
    };

    await persistence.save(snapshot);

    await expect(persistence.load()).resolves.toEqual(snapshot);
    await expect(readFile(filePath, 'utf8')).resolves.toContain('"restartCount": 2');
  });

  it('returns null when the persistence file does not exist yet', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'sideband-'));
    createdDirs.push(root);

    const persistence = new FileRuntimeDiagnosticsPersistence(path.join(root, 'missing.json'));

    await expect(persistence.load()).resolves.toBeNull();
  });

  it('uses the configured state directory override for the default path', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'sideband-'));
    createdDirs.push(root);
    process.env.SIDEBAND_STATE_DIR = root;

    expect(createDefaultRuntimeDiagnosticsPath()).toBe(path.join(root, 'runtime-diagnostics.json'));
  });

  it('throws on malformed persistence payloads instead of silently ignoring them', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'sideband-'));
    createdDirs.push(root);

    const filePath = path.join(root, 'runtime-diagnostics.json');
    await writeFile(filePath, '{"version":2}', 'utf8');

    const persistence = new FileRuntimeDiagnosticsPersistence(filePath);
    await expect(persistence.load()).rejects.toThrow(/malformed/i);
  });
});
