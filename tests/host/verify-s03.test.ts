import { describe, expect, it } from 'vitest';

import { InMemoryRuntimeDiagnosticsPersistence } from '../../src/host/diagnostics.js';
import { createMainRuntime } from '../../src/main.js';

describe('S03 verification', () => {
  it('publishes built-in plugin diagnostics in the host runtime snapshot', async () => {
    const runtime = createMainRuntime({
      diagnosticsPersistence: new InMemoryRuntimeDiagnosticsPersistence(),
    });
    await runtime.start();

    const snapshot = runtime.getState();
    const sessionPack = snapshot.plugins.find((plugin) => plugin.pluginId === 'session-pack');

    expect(sessionPack).toBeDefined();
    expect(sessionPack).toMatchObject({
      lifecycle: 'ready',
      health: 'healthy',
    });
    expect(Array.isArray(snapshot.plugins)).toBe(true);
    expect(snapshot.plugins.length).toBeGreaterThan(0);
    expect(snapshot.plugins.every((plugin) => typeof plugin.pluginId === 'string' && typeof plugin.health === 'string')).toBe(true);

    runtime.stop();
  });
});
