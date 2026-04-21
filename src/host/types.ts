import type { PluginRuntimeSnapshotEntry } from '../plugins/manifest.js';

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

export interface RuntimeRecoveryState {
  persistedAt: string | null;
  lastRecoveredAt: string | null;
  lastShutdownAt: string | null;
  restartCount: number;
  hydratedFromPersistence: boolean;
  lastRecoveredFailure: string | null;
}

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
  recovery: RuntimeRecoveryState;
}

export interface PersistedDiagnosticsSnapshot {
  version: 1;
  state: HostRuntimeState;
}

export interface RuntimeDiagnosticsPersistence {
  load(): Promise<PersistedDiagnosticsSnapshot | null>;
  save(snapshot: PersistedDiagnosticsSnapshot): Promise<void>;
}

export interface RuntimeRestartMetadata {
  recordedAt: string;
  restartCount: number;
  hydratedFromPersistence: boolean;
  recoveredAt: string | null;
  recoveredFailure: string | null;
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

export interface DiagnosticsHydratedEvent extends DiagnosticsEventBase {
  type: 'diagnostics-hydrated';
  persistedAt: string | null;
  lastShutdownAt: string | null;
  restartCount: number;
  recoveredFailure: string | null;
}

export interface RuntimeRestartEvent extends DiagnosticsEventBase {
  type: 'runtime-restart';
  restartCount: number;
  hydratedFromPersistence: boolean;
  recoveredAt: string | null;
  recoveredFailure: string | null;
}

export interface RuntimeShutdownEvent extends DiagnosticsEventBase {
  type: 'runtime-shutdown';
  restartCount: number;
}

export interface RecoverySuccessEvent extends DiagnosticsEventBase {
  type: 'recovery-success';
  message: string;
}

export type DiagnosticsEvent =
  | LifecycleEvent
  | SummonAttemptEvent
  | OverlayFocusEvent
  | StartupFailureEvent
  | SessionStateEvent
  | PluginRuntimeEvent
  | DiagnosticsHydratedEvent
  | RuntimeRestartEvent
  | RuntimeShutdownEvent
  | RecoverySuccessEvent;
