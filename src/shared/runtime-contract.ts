import type { HostRuntimeState } from '../host/types.js';
import type { PluginActionResult } from '../plugins/manifest.js';

export type RuntimeSnapshot = HostRuntimeState;
export type RuntimePluginSnapshot = RuntimeSnapshot['plugins'][number];

export interface RuntimeStatusApi {
  getState(): RuntimeSnapshot;
  subscribe(listener: (state: RuntimeSnapshot) => void): () => void;
}

export interface RuntimeActionApi {
  runPluginAction(pluginId: string, actionId: string): Promise<PluginActionResult>;
}

export const runtimeStatusChannel = 'sideband:runtime-status';

export function createDefaultRuntimeSnapshot(): RuntimeSnapshot {
  return {
    lifecycle: {
      phase: 'idle',
      message: 'Resident host idle',
      lastFailure: null,
    },
    summon: {
      phase: 'idle',
      lastSource: null,
      error: null,
    },
    overlay: {
      focused: false,
    },
    session: {
      phase: 'unknown',
      availability: 'unavailable',
      source: 'host-session-probe',
      message: 'Moonlight session detection is not available in this environment yet.',
      activeSession: null,
    },
    plugins: [],
    recovery: {
      persistedAt: null,
      lastRecoveredAt: null,
      lastShutdownAt: null,
      restartCount: 0,
      hydratedFromPersistence: false,
      lastRecoveredFailure: null,
    },
  };
}
