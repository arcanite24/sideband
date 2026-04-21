import type {
  DiagnosticsEvent,
  HostRuntimeState,
  HostLifecyclePhase,
  SummonPhase,
} from './types.js';

function isoNow() {
  return new Date().toISOString();
}

export class DiagnosticsStore {
  private readonly events: DiagnosticsEvent[] = [];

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
  }

  getState(): HostRuntimeState {
    return structuredClone(this.state);
  }

  getEvents(): DiagnosticsEvent[] {
    return structuredClone(this.events);
  }
}
