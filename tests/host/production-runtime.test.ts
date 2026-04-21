import { describe, expect, it } from 'vitest';

import { InMemoryRuntimeDiagnosticsPersistence } from '../../src/host/diagnostics.js';
import { createMainRuntimeEnvironment } from '../../src/host/production-runtime.js';

function createTestEnvironment() {
  return createMainRuntimeEnvironment({
    diagnosticsPersistence: new InMemoryRuntimeDiagnosticsPersistence(),
  });
}

async function flushAsyncWork(times = 4) {
  for (let index = 0; index < times; index += 1) {
    await Promise.resolve();
  }
}

describe('production runtime environment', () => {
  it('uses the host session probe context by default instead of the harness fixture context', () => {
    const environment = createTestEnvironment();

    expect(environment.runtime.getState().session).toEqual({
      phase: 'unknown',
      availability: 'unavailable',
      source: 'host-session-probe',
      message: 'Moonlight session detection is not available in this environment yet.',
      activeSession: null,
    });
  });

  it('fails summon honestly when production overlay hooks are still missing', async () => {
    const environment = createTestEnvironment();
    await environment.runtime.start();

    environment.input.publish({ buttons: ['L3', 'R3'] });
    await flushAsyncWork();

    expect(environment.runtime.getState()).toMatchObject({
      summon: {
        phase: 'failed',
        error: 'Production overlay open hook has not been wired yet.',
      },
      overlay: {
        focused: false,
      },
    });
  });

  it('allows future host wiring to attach overlay hooks without using the harness', async () => {
    const opened: string[] = [];
    const environment = createTestEnvironment();
    environment.port.setHooks({
      openOverlay: async () => {
        opened.push('open');
      },
      focusOverlay: async () => {
        opened.push('focus');
      },
    });

    await environment.runtime.start();
    environment.input.publish({ buttons: ['L3', 'R3'] });
    await flushAsyncWork();

    expect(opened).toEqual(['open', 'focus']);
    expect(environment.runtime.getState()).toMatchObject({
      summon: {
        phase: 'summoned',
      },
      overlay: {
        focused: true,
      },
    });
  });
});
