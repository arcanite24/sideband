import { describe, expect, it } from 'vitest';

import { InMemoryRuntimeDiagnosticsPersistence } from '../../src/host/diagnostics.js';
import { createMainRuntime, createRuntimeStatusApi } from '../../src/main.js';
import type { RuntimeSnapshot } from '../../src/shared/runtime-contract.js';
import { ResidentRuntime } from '../../src/host/runtime.js';
import type { InputAdapter, SummonPort } from '../../src/host/summon-service.js';
import type { SessionContext } from '../../src/host/types.js';

class SilentInputAdapter implements InputAdapter {
  subscribe() {
    return () => {};
  }
}

function createRuntime() {
  const port: SummonPort = {
    openOverlay: async () => {},
    focusOverlay: async () => {},
  };

  return new ResidentRuntime({
    input: new SilentInputAdapter(),
    port,
  });
}

describe('session-aware runtime state', () => {
  it('publishes explicit unknown session context by default instead of inventing an active session', async () => {
    const runtime = createRuntime();
    await runtime.start();

    expect(runtime.getState().session).toEqual({
      phase: 'unknown',
      availability: 'unavailable',
      source: 'host-session-probe',
      message: 'Moonlight session detection is not available in this environment yet.',
      activeSession: null,
    });
  });

  it('allows the host to publish inactive capability-oriented session context', async () => {
    const runtime = createRuntime();
    await runtime.start();
    const inactive: SessionContext = {
      phase: 'inactive',
      availability: 'degraded',
      source: 'synthetic-fixture',
      message: 'Moonlight is installed but no active streaming session is currently detected.',
      activeSession: null,
    };

    runtime.publishSessionState(inactive);

    expect(runtime.getState().session).toEqual(inactive);
    expect(runtime.diagnostics.getEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'session-state',
          session: inactive,
        }),
      ]),
    );
  });

  it('streams active session updates through RuntimeStatusApi subscribers without exposing external identifiers', async () => {
    const runtime = createRuntime();
    await runtime.start();
    const api = createRuntimeStatusApi(runtime);
    const seen = [api.getState()];
    const unsubscribe = api.subscribe((state) => {
      seen.push(state);
    });

    runtime.publishSessionState({
      phase: 'active',
      availability: 'available',
      source: 'synthetic-fixture',
      message: 'Moonlight session detected and ready for shell-aware actions.',
      activeSession: {
        title: 'Living Room PC',
      },
    });

    unsubscribe();

    expect(seen.at(-1)?.session).toEqual({
      phase: 'active',
      availability: 'available',
      source: 'synthetic-fixture',
      message: 'Moonlight session detected and ready for shell-aware actions.',
      activeSession: {
        title: 'Living Room PC',
      },
    });
    expect(seen.every((state) => !('id' in (state.session.activeSession ?? {})))).toBe(true);
  });

  it('seeds the main runtime with an honest synthetic unknown session state', () => {
    const runtime = createMainRuntime({
      diagnosticsPersistence: new InMemoryRuntimeDiagnosticsPersistence(),
    });

    expect(runtime.getState().session).toEqual({
      phase: 'unknown',
      availability: 'unavailable',
      source: 'host-session-probe',
      message: 'Moonlight session detection is not available in this environment yet.',
      activeSession: null,
    });
  });

  it('publishes built-in plugin diagnostics through the shared runtime snapshot', async () => {
    const runtime = createMainRuntime({
      diagnosticsPersistence: new InMemoryRuntimeDiagnosticsPersistence(),
    });
    await runtime.start();

    const snapshot: RuntimeSnapshot = runtime.getState();

    expect(snapshot.plugins).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          pluginId: 'session-pack',
          lifecycle: 'ready',
          health: 'healthy',
          actions: expect.arrayContaining([expect.objectContaining({ id: 'speedhack.toggle' })]),
        }),
      ]),
    );
  });
});
