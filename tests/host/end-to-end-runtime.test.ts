import { describe, expect, it } from 'vitest';

import { createRuntimeAssemblyHarness } from '../../src/host/assembly-harness.js';
import type { RuntimeSnapshot } from '../../src/shared/runtime-contract.js';
import type { SessionContext } from '../../src/host/types.js';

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

async function flushAsyncWork(times = 4) {
  for (let index = 0; index < times; index += 1) {
    await Promise.resolve();
  }
}

function captureSnapshots(harness: ReturnType<typeof createRuntimeAssemblyHarness>) {
  const snapshots: RuntimeSnapshot[] = [];
  const unsubscribe = harness.subscribe((state) => {
    snapshots.push(state);
  });

  return {
    snapshots,
    unsubscribe,
  };
}

describe('final assembly runtime harness', () => {
  it('starts the real runtime, processes summon, executes speedhack, and survives plugin action failure', async () => {
    let actionCalls = 0;
    const harness = createRuntimeAssemblyHarness({
      session: activeSession(),
      getCapabilityStatus: () => 'ready',
      executeSpeedhack: async ({ session }) => {
        actionCalls += 1;

        if (actionCalls === 1) {
          return {
            status: 'ok',
            message: `Speedhack toggled for ${session.title}.`,
          };
        }

        throw new Error('speedhack bridge unavailable');
      },
    });
    const { snapshots, unsubscribe } = captureSnapshots(harness);

    try {
      await harness.start();
      harness.emitDefaultSummonChord();
      await flushAsyncWork();

      expect(harness.getSnapshot()).toMatchObject({
        lifecycle: {
          phase: 'running',
          message: 'Resident host running',
        },
        summon: {
          phase: 'summoned',
          lastSource: 'controller-default-chord',
          error: null,
        },
        overlay: {
          focused: true,
        },
      });

      const success = await harness.runPluginAction('session-pack', 'speedhack.toggle');
      expect(success).toEqual({
        status: 'ok',
        message: 'Speedhack toggled for Living Room PC.',
      });
      expect(harness.getSnapshot().plugins).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            pluginId: 'session-pack',
            health: 'healthy',
            lastAction: expect.objectContaining({
              actionId: 'speedhack.toggle',
              status: 'ok',
              message: 'Speedhack toggled for Living Room PC.',
            }),
          }),
        ]),
      );

      const failure = await harness.runPluginAction('session-pack', 'speedhack.toggle');
      expect(failure).toEqual({
        status: 'error',
        message: 'speedhack bridge unavailable',
      });

      const finalSnapshot = harness.getSnapshot();
      expect(finalSnapshot).toMatchObject({
        lifecycle: {
          phase: 'running',
        },
        summon: {
          phase: 'summoned',
          error: null,
        },
        overlay: {
          focused: true,
        },
      });
      expect(finalSnapshot.plugins).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            pluginId: 'session-pack',
            lifecycle: 'ready',
            health: 'failed',
            lastError: 'speedhack bridge unavailable',
            lastAction: expect.objectContaining({
              actionId: 'speedhack.toggle',
              status: 'error',
              message: 'speedhack bridge unavailable',
            }),
          }),
        ]),
      );

      expect(snapshots).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            summon: expect.objectContaining({ phase: 'summoned' }),
          }),
          expect.objectContaining({
            plugins: expect.arrayContaining([
              expect.objectContaining({
                pluginId: 'session-pack',
                lastAction: expect.objectContaining({ status: 'ok' }),
              }),
            ]),
          }),
          expect.objectContaining({
            plugins: expect.arrayContaining([
              expect.objectContaining({
                pluginId: 'session-pack',
                health: 'failed',
                lastAction: expect.objectContaining({ status: 'error' }),
              }),
            ]),
          }),
        ]),
      );
    } finally {
      unsubscribe();
      harness.stop();
    }
  });
});
