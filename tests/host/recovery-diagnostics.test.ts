import { describe, expect, it } from 'vitest';

import { InMemoryRuntimeDiagnosticsPersistence } from '../../src/host/diagnostics.js';
import { ResidentRuntime } from '../../src/host/runtime.js';
import type { InputSnapshot } from '../../src/host/input/chord-detector.js';
import type { InputAdapter, SummonPort } from '../../src/host/summon-service.js';
import type { SessionContext } from '../../src/host/types.js';

class FakeInputAdapter implements InputAdapter {
  private listener: ((snapshot: InputSnapshot) => void) | null = null;

  subscribe(listener: (snapshot: InputSnapshot) => void) {
    this.listener = listener;
    return () => {
      this.listener = null;
    };
  }
}

const quietPort: SummonPort = {
  openOverlay: async () => {},
  focusOverlay: async () => {},
};

function activeSession(overrides: Partial<SessionContext> = {}): SessionContext {
  return {
    phase: 'active',
    availability: 'available',
    source: 'synthetic-fixture',
    message: 'Moonlight session detected.',
    activeSession: { title: 'Living Room PC' },
    ...overrides,
  };
}

describe('recovery diagnostics persistence', () => {
  it('persists startup failure metadata and hydrates it into the next runtime instance', async () => {
    const persistence = new InMemoryRuntimeDiagnosticsPersistence();

    const failingRuntime = new ResidentRuntime({
      diagnosticsPersistence: persistence,
      input: new FakeInputAdapter(),
      port: quietPort,
      startup: async () => {
        throw new Error('controller stack unavailable');
      },
    });

    await expect(failingRuntime.start()).rejects.toThrow('controller stack unavailable');

    const restartedRuntime = new ResidentRuntime({
      diagnosticsPersistence: persistence,
      input: new FakeInputAdapter(),
      port: quietPort,
    });

    await restartedRuntime.start();

    expect(restartedRuntime.getState()).toMatchObject({
      lifecycle: {
        phase: 'running',
        lastFailure: 'controller stack unavailable',
      },
      recovery: {
        hydratedFromPersistence: true,
        restartCount: 0,
        lastRecoveredFailure: null,
        lastRecoveredAt: expect.any(String),
      },
    });

    expect(restartedRuntime.diagnostics.getEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'diagnostics-hydrated',
          recoveredFailure: 'controller stack unavailable',
        }),
        expect.objectContaining({
          type: 'runtime-restart',
          hydratedFromPersistence: true,
          recoveredFailure: 'controller stack unavailable',
        }),
        expect.objectContaining({
          type: 'recovery-success',
          message: 'Resident host recovered successfully',
        }),
      ]),
    );
  });

  it('keeps plugin failure visibility after restart and records shutdown restart metadata', async () => {
    const persistence = new InMemoryRuntimeDiagnosticsPersistence();
    let actionCalls = 0;

    const runtime = new ResidentRuntime({
      diagnosticsPersistence: persistence,
      input: new FakeInputAdapter(),
      port: quietPort,
      getCapabilityStatus: () => 'ready',
      executeSpeedhack: async ({ session }) => {
        actionCalls += 1;

        if (actionCalls === 1) {
          throw new Error(`speedhack bridge unavailable for ${session.title}`);
        }

        return {
          status: 'ok',
          message: `Speedhack toggled for ${session.title}.`,
        };
      },
    });

    runtime.publishSessionState(activeSession());
    await runtime.start();

    const failure = await runtime.runPluginAction('session-pack', 'speedhack.toggle');
    expect(failure).toEqual({
      status: 'error',
      message: 'speedhack bridge unavailable for Living Room PC',
    });

    await runtime.stop();

    const restartedRuntime = new ResidentRuntime({
      diagnosticsPersistence: persistence,
      input: new FakeInputAdapter(),
      port: quietPort,
      getCapabilityStatus: () => 'ready',
      executeSpeedhack: async ({ session }) => ({
        status: 'ok',
        message: `Speedhack toggled for ${session.title}.`,
      }),
    });
    restartedRuntime.publishSessionState(activeSession());

    await restartedRuntime.start();

    expect(restartedRuntime.getState()).toMatchObject({
      recovery: {
        hydratedFromPersistence: true,
        restartCount: 1,
        lastRecoveredFailure: null,
        lastShutdownAt: expect.any(String),
        persistedAt: expect.any(String),
      },
      plugins: expect.arrayContaining([
        expect.objectContaining({
          pluginId: 'session-pack',
          lastError: null,
        }),
      ]),
    });

    expect(restartedRuntime.diagnostics.getEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'diagnostics-hydrated',
          recoveredFailure: 'session-pack: speedhack bridge unavailable for Living Room PC',
        }),
        expect.objectContaining({
          type: 'runtime-restart',
          restartCount: 1,
          hydratedFromPersistence: true,
          recoveredFailure: 'session-pack: speedhack bridge unavailable for Living Room PC',
        }),
        expect.objectContaining({
          type: 'recovery-success',
          message: 'Resident host recovered successfully',
        }),
      ]),
    );
  });

  it('clears recovered failure after a successful restart while preserving restart history', async () => {
    const persistence = new InMemoryRuntimeDiagnosticsPersistence();

    const failingRuntime = new ResidentRuntime({
      diagnosticsPersistence: persistence,
      input: new FakeInputAdapter(),
      port: quietPort,
      startup: async () => {
        throw new Error('resident boot dependency timed out');
      },
    });

    await expect(failingRuntime.start()).rejects.toThrow('resident boot dependency timed out');

    const recoveredRuntime = new ResidentRuntime({
      diagnosticsPersistence: persistence,
      input: new FakeInputAdapter(),
      port: quietPort,
    });

    await recoveredRuntime.start();

    expect(recoveredRuntime.getState().recovery).toMatchObject({
      hydratedFromPersistence: true,
      lastRecoveredFailure: null,
      lastRecoveredAt: expect.any(String),
    });
    expect(recoveredRuntime.diagnostics.getEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'recovery-success',
          message: 'Resident host recovered successfully',
        }),
      ]),
    );
  });
});
