import type {
  DiagnosticsEvent,
  HostRuntimeState,
  HostLifecyclePhase,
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

export class DiagnosticsStore {
  private readonly events: DiagnosticsEvent[] = [];
  private readonly listeners = new Set<(state: HostRuntimeState) => void>();

  private state: HostRuntimeState = {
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
  };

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
    this.emit();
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
    this.emit();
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
    this.emit();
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
    this.emit();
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
    this.emit();
  }

  recordSessionState(session: SessionContext) {
    this.state = {
      ...this.state,
      session: structuredClone(session),
    };

    this.events.push({
      type: 'session-state',
      timestamp: isoNow(),
      session: structuredClone(session),
    });
    this.emit();
  }

  recordPluginRuntime(plugins: PluginRuntimeSnapshotEntry[]) {
    this.state = {
      ...this.state,
      plugins: structuredClone(plugins),
    };

    this.events.push({
      type: 'plugin-runtime',
      timestamp: isoNow(),
      plugins: structuredClone(plugins),
    });
    this.emit();
  }

  subscribe(listener: (state: HostRuntimeState) => void) {
    this.listeners.add(listener);
    listener(this.getState());

    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): HostRuntimeState {
    return structuredClone(this.state);
  }

  getEvents(): DiagnosticsEvent[] {
    return structuredClone(this.events);
  }

  private emit() {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
