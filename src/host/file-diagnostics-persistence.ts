import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { PersistedDiagnosticsSnapshot, RuntimeDiagnosticsPersistence } from './types.js';

const defaultStateFileName = 'runtime-diagnostics.json';

export class FileRuntimeDiagnosticsPersistence implements RuntimeDiagnosticsPersistence {
  constructor(private readonly filePath: string) {}

  async load(): Promise<PersistedDiagnosticsSnapshot | null> {
    try {
      const content = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(content) as PersistedDiagnosticsSnapshot;

      if (parsed.version !== 1 || !parsed.state) {
        throw new Error('Runtime diagnostics persistence file is malformed.');
      }

      return parsed;
    } catch (error) {
      if (isMissingFileError(error)) {
        return null;
      }

      throw error;
    }
  }

  async save(snapshot: PersistedDiagnosticsSnapshot): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });

    const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
    await writeFile(tempPath, JSON.stringify(snapshot, null, 2), 'utf8');
    await rename(tempPath, this.filePath);
  }
}

export function createDefaultRuntimeDiagnosticsPath() {
  const stateDir = (process.env.SIDEBAND_STATE_DIR ?? process.env.HANDHELD_HELPER_STATE_DIR)?.trim();
  if (stateDir) {
    return path.join(stateDir, defaultStateFileName);
  }

  return path.join(os.homedir(), '.sideband', defaultStateFileName);
}

export function createDefaultRuntimeDiagnosticsPersistence() {
  return new FileRuntimeDiagnosticsPersistence(createDefaultRuntimeDiagnosticsPath());
}

function isMissingFileError(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
