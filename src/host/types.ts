export type HostLifecyclePhase = 'idle' | 'starting' | 'running' | 'startup-failed';
export type SummonPhase = 'idle' | 'pending' | 'summoned' | 'failed';
export type SessionPhase = 'unknown' | 'inactive' | 'active';
export type SessionAvailability = 'unavailable' | 'degraded' | 'available';
export type SessionSource = 'host-session-probe' | 'synthetic-fixture';

export interface SessionContext {
  phase: SessionPhase;
  availability: SessionAvailability;
  source: SessionSource;
  message: string;
  activeSession: {
    title: string;
  } | null;
}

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

export interface SessionStateEvent extends DiagnosticsEventBase {
  type: 'session-state';
  session: SessionContext;
}

export interface PluginRuntimeEvent extends DiagnosticsEventBase {
  type: 'plugin-runtime';
  plugins: PluginRuntimeSnapshotEntry[];
}

export type DiagnosticsEvent =
  | LifecycleEvent
  | SummonAttemptEvent
  | OverlayFocusEvent
  | StartupFailureEvent
  | SessionStateEvent
  | PluginRuntimeEvent;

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
  session: SessionContext;
  plugins: PluginRuntimeSnapshotEntry[];
}
