export type HostLifecyclePhase = 'idle' | 'starting' | 'running' | 'startup-failed';
export type SummonPhase = 'idle' | 'pending' | 'summoned' | 'failed';

export interface DiagnosticsEventBase {
  timestamp: string;
}

export interface LifecycleEvent extends DiagnosticsEventBase {
  type: 'resident-lifecycle';
  phase: HostLifecyclePhase;
  message: string;
  error?: string;
}

export interface SummonAttemptEvent extends DiagnosticsEventBase {
  type: 'summon-attempt';
  source: string;
  allowed: boolean;
  reason: 'accepted' | 'already-pending';
}

export interface OverlayFocusEvent extends DiagnosticsEventBase {
  type: 'overlay-focus';
  focused: boolean;
}

export interface StartupFailureEvent extends DiagnosticsEventBase {
  type: 'startup-failure';
  stage: string;
  error: string;
}

export type DiagnosticsEvent =
  | LifecycleEvent
  | SummonAttemptEvent
  | OverlayFocusEvent
  | StartupFailureEvent;

export interface HostRuntimeState {
  lifecycle: {
    phase: HostLifecyclePhase;
    message: string;
    lastFailure: string | null;
  };
  summon: {
    phase: SummonPhase;
    lastSource: string | null;
    error: string | null;
  };
  overlay: {
    focused: boolean;
  };
}
