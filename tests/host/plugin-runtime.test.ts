import { describe, expect, it } from 'vitest';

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

  it('returns an honest unsupported result for speedhack actions without crashing the host runtime', async () => {
    let session = createSessionContext({
      phase: 'active',
      availability: 'available',
      message: 'Session detected.',
      activeSession: { title: 'Living Room PC' },
    });

    const runtime = new PluginRuntime({
      descriptors: createBuiltInPluginDescriptors(),
      getSessionContext: () => session,
      onSnapshot() {},
    });

    await runtime.initialize();

    const result = await runtime.runAction('session-pack', { actionId: 'speedhack.toggle' });

    expect(result).toEqual({
      status: 'unsupported',
      message: 'Speedhack is not yet supported for Living Room PC on this host.',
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
