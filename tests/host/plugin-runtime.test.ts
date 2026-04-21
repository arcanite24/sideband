import { describe, expect, it, vi } from 'vitest';

import type { SessionContext } from '../../src/host/types.js';
import type { PluginDescriptor } from '../../src/plugins/manifest.js';
import { PluginRuntime } from '../../src/plugins/runtime.js';
import { createBuiltInPluginDescriptors } from '../../src/plugins/session-pack.js';

function createSessionContext(overrides: Partial<SessionContext> = {}): SessionContext {
  return {
    phase: 'unknown',
    availability: 'unavailable',
    source: 'synthetic-fixture',
    message: 'Session context unavailable.',
    activeSession: null,
    ...overrides,
  };
}

describe('PluginRuntime', () => {
  it('loads built-in manifest descriptors and publishes ready plugin snapshots', async () => {
    let session = createSessionContext();
    const snapshots: unknown[] = [];
    const runtime = new PluginRuntime({
      descriptors: createBuiltInPluginDescriptors(),
      getSessionContext: () => session,
      onSnapshot(snapshot) {
        snapshots.push(snapshot);
      },
    });

    await runtime.initialize();

    expect(runtime.getSnapshot()).toEqual([
      expect.objectContaining({
        pluginId: 'session-pack',
        displayName: 'Session Pack',
        lifecycle: 'ready',
        health: 'healthy',
      }),
    ]);
    expect(snapshots.length).toBeGreaterThanOrEqual(3);
  });

  it('isolates bootstrap failures and keeps healthy plugins available', async () => {
    const brokenDescriptor: PluginDescriptor = {
      source: 'built-in',
      manifest: {
        id: 'broken-pack',
        version: '1.0.0',
        displayName: 'Broken Pack',
        description: 'Intentionally fails to bootstrap.',
        capabilities: ['session-read'],
        actions: [],
        surfaces: [],
        async bootstrap() {
          throw new Error('bootstrap exploded');
        },
      },
    };

    const runtime = new PluginRuntime({
      descriptors: [...createBuiltInPluginDescriptors(), brokenDescriptor],
      getSessionContext: () => createSessionContext(),
      onSnapshot() {},
    });

    await runtime.initialize();

    expect(runtime.getSnapshot()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ pluginId: 'session-pack', lifecycle: 'ready', health: 'healthy', lastError: null }),
        expect.objectContaining({
          pluginId: 'broken-pack',
          lifecycle: 'bootstrap-failed',
          health: 'failed',
          lastError: 'bootstrap exploded',
        }),
      ]),
    );
  });

  it('returns an honest unsupported result when the host capability is unavailable', async () => {
    const runtime = new PluginRuntime({
      descriptors: createBuiltInPluginDescriptors(),
      getSessionContext: () =>
        createSessionContext({
          phase: 'active',
          availability: 'available',
          message: 'Session detected.',
          activeSession: { title: 'Living Room PC' },
        }),
      getCapabilityStatus: () => 'unsupported',
      onSnapshot() {},
    });

    await runtime.initialize();

    const result = await runtime.runAction('session-pack', { actionId: 'speedhack.toggle' });

    expect(result).toEqual({
      status: 'unsupported',
      message: 'Speedhack is not supported by this host runtime yet.',
    });
    expect(runtime.getSnapshot()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          pluginId: 'session-pack',
          lastAction: expect.objectContaining({
            actionId: 'speedhack.toggle',
            status: 'unsupported',
          }),
        }),
      ]),
    );
  });

  it('executes speedhack through the host capability adapter and records the result', async () => {
    const executeSpeedhack = vi.fn(async () => ({
      status: 'ok' as const,
      message: 'Speedhack toggled for Living Room PC.',
    }));

    const runtime = new PluginRuntime({
      descriptors: createBuiltInPluginDescriptors(),
      getSessionContext: () =>
        createSessionContext({
          phase: 'active',
          availability: 'available',
          message: 'Session detected.',
          activeSession: { title: 'Living Room PC' },
        }),
      getCapabilityStatus: () => 'ready',
      executeSpeedhack,
      onSnapshot() {},
    });

    await runtime.initialize();

    const result = await runtime.runAction('session-pack', { actionId: 'speedhack.toggle' });

    expect(result).toEqual({
      status: 'ok',
      message: 'Speedhack toggled for Living Room PC.',
    });
    expect(executeSpeedhack).toHaveBeenCalledTimes(1);
    expect(executeSpeedhack).toHaveBeenCalledWith(
      expect.objectContaining({
        session: expect.objectContaining({ title: 'Living Room PC' }),
      }),
    );
    expect(runtime.getSnapshot()).toEqual(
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
  });

  it('captures action exceptions as plugin-scoped failures instead of throwing', async () => {
    const throwingDescriptor: PluginDescriptor = {
      source: 'built-in',
      manifest: {
        id: 'throwing-pack',
        version: '1.0.0',
        displayName: 'Throwing Pack',
        description: 'Throws when actions run.',
        capabilities: ['session-action'],
        actions: [{ id: 'explode', title: 'Explode', description: 'Throws.' }],
        surfaces: [],
        async bootstrap() {
          return {
            async runAction() {
              throw new Error('action exploded');
            },
          };
        },
      },
    };

    const runtime = new PluginRuntime({
      descriptors: [throwingDescriptor],
      getSessionContext: () => createSessionContext(),
      onSnapshot() {},
    });

    await runtime.initialize();
    const result = await runtime.runAction('throwing-pack', { actionId: 'explode' });

    expect(result).toEqual({ status: 'error', message: 'action exploded' });
    expect(runtime.getSnapshot()).toEqual([
      expect.objectContaining({
        pluginId: 'throwing-pack',
        health: 'failed',
        lastError: 'action exploded',
        lastAction: expect.objectContaining({ actionId: 'explode', status: 'error' }),
      }),
    ]);
  });
});
