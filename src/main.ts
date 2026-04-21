import { ResidentRuntime } from './host/runtime.js';
import type { InputAdapter, SummonPort } from './host/summon-service.js';
import type { SessionContext } from './host/types.js';
import type { RuntimeStatusApi } from './shared/runtime-contract.js';

class NullInputAdapter implements InputAdapter {
  subscribe() {
    return () => {};
  }
}

class LoggingSummonPort implements SummonPort {
  async openOverlay() {
    return;
  }

  async focusOverlay() {
    return;
  }
}

function createInitialSessionContext(): SessionContext {
  return {
    phase: 'unknown',
    availability: 'unavailable',
    source: 'synthetic-fixture',
    message: 'Moonlight session detection has not been wired on this host yet, so shell availability stays independent of session context.',
    activeSession: null,
  };
}

export function createMainRuntime() {
  const runtime = new ResidentRuntime({
    input: new NullInputAdapter(),
    port: new LoggingSummonPort(),
  });

  runtime.publishSessionState(createInitialSessionContext());

  return runtime;
}

export function createRuntimeStatusApi(runtime: ResidentRuntime): RuntimeStatusApi {
  return {
    getState() {
      return runtime.getState();
    },
    subscribe(listener) {
      return runtime.diagnostics.subscribe(listener);
    },
  };
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const runtime = createMainRuntime();
  runtime.start().catch((error) => {
    console.error('Failed to start resident runtime', error);
    process.exitCode = 1;
  });
}
