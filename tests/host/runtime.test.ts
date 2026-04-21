import { describe, expect, it } from 'vitest';

import { ResidentRuntime } from '../../src/host/runtime.js';
import type { InputSnapshot } from '../../src/host/input/chord-detector.js';
import type { InputAdapter, SummonPort } from '../../src/host/summon-service.js';

class FakeInputAdapter implements InputAdapter {
  private listener: ((snapshot: InputSnapshot) => void) | null = null;

  subscribe(listener: (snapshot: InputSnapshot) => void) {
    this.listener = listener;
    return () => {
      this.listener = null;
    };
  }

  emit(snapshot: InputSnapshot) {
    this.listener?.(snapshot);
  }
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe('ResidentRuntime', () => {
  it('records startup lifecycle transitions and enters running state', async () => {
    const input = new FakeInputAdapter();
    const port: SummonPort = {
      openOverlay: async () => {},
      focusOverlay: async () => {},
    };

    const runtime = new ResidentRuntime({ input, port });

    await runtime.start();

    expect(runtime.getState()).toMatchObject({
      lifecycle: {
        phase: 'running',
        message: 'Resident host running',
        lastFailure: null,
      },
      session: {
        phase: 'unknown',
        availability: 'unavailable',
      },
    });

    const eventTypes = runtime.diagnostics.getEvents().map((event) => event.type);

    expect(eventTypes).toEqual(
      expect.arrayContaining(['plugin-runtime', 'resident-lifecycle', 'resident-lifecycle']),
    );
    expect(eventTypes.filter((type) => type === 'resident-lifecycle')).toHaveLength(2);
  });

  it('records startup failure metadata for later inspection', async () => {
    const input = new FakeInputAdapter();
    const port: SummonPort = {
      openOverlay: async () => {},
      focusOverlay: async () => {},
    };

    const runtime = new ResidentRuntime({
      input,
      port,
      startup: async () => {
        throw new Error('controller stack unavailable');
      },
    });

    await expect(runtime.start()).rejects.toThrow('controller stack unavailable');
    expect(runtime.getState()).toMatchObject({
      lifecycle: {
        phase: 'startup-failed',
        lastFailure: 'controller stack unavailable',
      },
    });

    expect(runtime.diagnostics.getEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'startup-failure',
          stage: 'start',
          error: 'controller stack unavailable',
        }),
      ]),
    );
  });

  it('recognizes the default chord and records summon plus overlay focus state', async () => {
    const input = new FakeInputAdapter();
    const port: SummonPort = {
      openOverlay: async () => {},
      focusOverlay: async () => {},
    };

    const runtime = new ResidentRuntime({ input, port });
    await runtime.start();

    input.emit({ buttons: ['L3', 'R3'] });
    await Promise.resolve();
    await Promise.resolve();

    expect(runtime.getState()).toMatchObject({
      summon: {
        phase: 'summoned',
        lastSource: 'controller-default-chord',
        error: null,
      },
      overlay: {
        focused: true,
      },
    });

    expect(runtime.diagnostics.getEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'summon-attempt',
          source: 'controller-default-chord',
          allowed: true,
          reason: 'accepted',
        }),
        expect.objectContaining({
          type: 'overlay-focus',
          focused: true,
        }),
      ]),
    );
  });

  it('suppresses duplicate summon attempts while one is already pending', async () => {
    const input = new FakeInputAdapter();
    const gate = deferred<void>();
    let openCalls = 0;

    const port: SummonPort = {
      openOverlay: async () => {
        openCalls += 1;
        await gate.promise;
      },
      focusOverlay: async () => {},
    };

    const runtime = new ResidentRuntime({ input, port });
    await runtime.start();

    input.emit({ buttons: ['L3', 'R3'] });
    input.emit({ buttons: ['L3', 'R3'] });
    await Promise.resolve();

    expect(openCalls).toBe(1);
    expect(runtime.diagnostics.getEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'summon-attempt',
          allowed: false,
          reason: 'already-pending',
        }),
      ]),
    );

    gate.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

  it('records summon failure state when overlay open fails', async () => {
    const input = new FakeInputAdapter();
    const port: SummonPort = {
      openOverlay: async () => {
        throw new Error('overlay window missing');
      },
      focusOverlay: async () => {},
    };

    const runtime = new ResidentRuntime({ input, port });
    await runtime.start();

    input.emit({ buttons: ['L3', 'R3'] });
    await Promise.resolve();
    await Promise.resolve();

    expect(runtime.getState()).toMatchObject({
      summon: {
        phase: 'failed',
        error: 'overlay window missing',
      },
      overlay: {
        focused: false,
      },
    });
  });
});
