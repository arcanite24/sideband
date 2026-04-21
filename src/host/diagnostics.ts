import type {
  DiagnosticsEvent,
  HostRuntimeState,
  HostLifecyclePhase,
  PersistedDiagnosticsSnapshot,
  RuntimeDiagnosticsPersistence,
  RuntimeRestartMetadata,
  SessionContext,
  SummonPhase,
} from './types.js';
import type { PluginRuntimeSnapshotEntry } from '../plugins/manifest.js';

function isoNow() {
  return new Date().toISOString();
}

function createDefaultSessionContext(): SessionContext {
  return {
    phase: 'unknown',
    availability: 'unavailable',
    source: 'host-session-probe',
    message: 'Moonlight session detection is not available in this environment yet.',
    activeSession: null,
  };
}

function createDefaultState(): HostRuntimeState {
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
    session: createDefaultSessionContext(),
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

function cloneState<T>(value: T): T {
  return structuredClone(value);
}

function summarizeFailure(state: HostRuntimeState): string | null {
  if (state.lifecycle.lastFailure) {
    return state.lifecycle.lastFailure;
  }

  if (state.summon.error) {
    return state.summon.error;
  }

  for (const plugin of state.plugins) {
    if (plugin.lastError) {
      return `${plugin.pluginId}: ${plugin.lastError}`;
    }
  }

  return null;
}

function toPersistedSnapshot(state: HostRuntimeState): PersistedDiagnosticsSnapshot {
  return {
    version: 1,
    state: cloneState(state),
  };
}

export class InMemoryRuntimeDiagnosticsPersistence implements RuntimeDiagnosticsPersistence {
  private snapshot: PersistedDiagnosticsSnapshot | null = null;

  async load() {
    return this.snapshot ? cloneState(this.snapshot) : null;
  }

  async save(snapshot: PersistedDiagnosticsSnapshot) {
    this.snapshot = cloneState(snapshot);
  }
}

export class DiagnosticsStore {
  private readonly events: DiagnosticsEvent[] = [];
  private readonly listeners = new Set<(state: HostRuntimeState) => void>();
  private persistencePromise: Promise<void> = Promise.resolve();

  private state: HostRuntimeState = createDefaultState();

  constructor(private readonly persistence?: RuntimeDiagnosticsPersistence) {}

  async hydrateFromPersistence() {
    if (!this.persistence) {
      return null;
    }

    const persisted = await this.persistence.load();
    if (!persisted) {
      return null;
    }

    const recoveredAt = isoNow();
    const persistedState = cloneState(persisted.state);

    this.state = {
      ...persistedState,
      overlay: {
        focused: false,
      },
      recovery: {
        persistedAt: persistedState.recovery.persistedAt,
        lastShutdownAt: persistedState.recovery.lastShutdownAt,
        lastRecoveredAt: recoveredAt,
        restartCount: persistedState.recovery.restartCount,
        hydratedFromPersistence: true,
        lastRecoveredFailure: summarizeFailure(persistedState),
      },
    };

    this.events.push({
      type: 'diagnostics-hydrated',
      timestamp: recoveredAt,
      persistedAt: persistedState.recovery.persistedAt,
      lastShutdownAt: persistedState.recovery.lastShutdownAt,
      restartCount: persistedState.recovery.restartCount,
      recoveredFailure: this.state.recovery.lastRecoveredFailure,
    });
    this.emit();

    return cloneState(this.state.recovery);
  }

  recordLifecycle(phase: HostLifecyclePhase, message: string, error?: string) {
    this.state = {
      ...this.state,
      lifecycle: {
        phase,
        message,
        lastFailure: phase === 'startup-failed' ? error ?? message : this.state.lifecycle.lastFailure,
      },
    };

    this.events.push({
      type: 'resident-lifecycle',
      timestamp: isoNow(),
      phase,
      message,
      error,
    });
    this.emitAndPersist();
  }

  recordStartupFailure(stage: string, error: string) {
    this.state = {
      ...this.state,
      lifecycle: {
        phase: 'startup-failed',
        message: `Startup failed during ${stage}`,
        lastFailure: error,
      },
    };

    this.events.push({
      type: 'startup-failure',
      timestamp: isoNow(),
      stage,
      error,
    });
    this.emitAndPersist();
  }

  recordSummonAttempt(source: string, allowed: boolean, reason: 'accepted' | 'already-pending') {
    this.state = {
      ...this.state,
      summon: {
        phase: allowed ? 'pending' : this.state.summon.phase,
        lastSource: source,
        error: allowed ? null : this.state.summon.error,
      },
    };

    this.events.push({
      type: 'summon-attempt',
      timestamp: isoNow(),
      source,
      allowed,
      reason,
    });
    this.emitAndPersist();
  }

  recordSummonResult(phase: Extract<SummonPhase, 'summoned' | 'failed'>, source: string, error?: string) {
    this.state = {
      ...this.state,
      summon: {
        phase,
        lastSource: source,
        error: phase === 'failed' ? error ?? 'Unknown summon failure' : null,
      },
    };
    this.emitAndPersist();
  }

  recordOverlayFocus(focused: boolean) {
    this.state = {
      ...this.state,
      overlay: {
        focused,
      },
    };

    this.events.push({
      type: 'overlay-focus',
      timestamp: isoNow(),
      focused,
    });
    this.emitAndPersist();
  }

  recordSessionState(session: SessionContext) {
    this.state = {
      ...this.state,
      session: cloneState(session),
    };

    this.events.push({
      type: 'session-state',
      timestamp: isoNow(),
      session: cloneState(session),
    });
    this.emitAndPersist();
  }

  recordPluginRuntime(plugins: PluginRuntimeSnapshotEntry[]) {
    this.state = {
      ...this.state,
      plugins: cloneState(plugins),
    };

    this.events.push({
      type: 'plugin-runtime',
      timestamp: isoNow(),
      plugins: cloneState(plugins),
    });
    this.emitAndPersist();
  }

  recordRestartMetadata(metadata: RuntimeRestartMetadata) {
    this.state = {
      ...this.state,
      recovery: {
        ...this.state.recovery,
        restartCount: metadata.restartCount,
        lastRecoveredAt: metadata.hydratedFromPersistence ? metadata.recoveredAt : this.state.recovery.lastRecoveredAt,
        hydratedFromPersistence: metadata.hydratedFromPersistence,
        lastRecoveredFailure: metadata.recoveredFailure,
      },
    };

    this.events.push({
      type: 'runtime-restart',
      timestamp: metadata.recordedAt,
      restartCount: metadata.restartCount,
      hydratedFromPersistence: metadata.hydratedFromPersistence,
      recoveredAt: metadata.recoveredAt,
      recoveredFailure: metadata.recoveredFailure,
    });
    this.emitAndPersist();
  }

  recordShutdown() {
    const timestamp = isoNow();
    const nextRestartCount = this.state.recovery.restartCount + 1;
    this.state = {
      ...this.state,
      overlay: {
        focused: false,
      },
      recovery: {
        ...this.state.recovery,
        lastShutdownAt: timestamp,
        persistedAt: timestamp,
        restartCount: nextRestartCount,
      },
    };

    this.events.push({
      type: 'runtime-shutdown',
      timestamp,
      restartCount: nextRestartCount,
    });
    this.emitAndPersist();
  }

  recordRecoverySuccess(message = 'Resident host recovered successfully') {
    this.state = {
      ...this.state,
      recovery: {
        ...this.state.recovery,
        lastRecoveredFailure: null,
      },
    };

    this.events.push({
      type: 'recovery-success',
      timestamp: isoNow(),
      message,
    });
    this.emitAndPersist();
  }

  subscribe(listener: (state: HostRuntimeState) => void) {
    this.listeners.add(listener);
    listener(this.getState());

    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): HostRuntimeState {
    return cloneState(this.state);
  }

  getEvents(): DiagnosticsEvent[] {
    return cloneState(this.events);
  }

  flushPersistence() {
    return this.persistencePromise;
  }

  private emitAndPersist() {
    this.emit();
    this.queuePersist();
  }

  private emit() {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private queuePersist() {
    const persistence = this.persistence;
    if (!persistence) {
      return;
    }

    this.persistencePromise = this.persistencePromise.then(async () => {
      const persistedAt = isoNow();
      this.state = {
        ...this.state,
        recovery: {
          ...this.state.recovery,
          persistedAt,
        },
      };
      await persistence.save(toPersistedSnapshot(this.state));
    });
  }
}
