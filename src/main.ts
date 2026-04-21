import { ResidentRuntime } from './host/runtime.js';
import type { InputAdapter, SummonPort } from './host/summon-service.js';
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

export function createMainRuntime() {
  return new ResidentRuntime({
    input: new NullInputAdapter(),
    port: new LoggingSummonPort(),
  });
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const runtime = createMainRuntime();
  runtime.start().catch((error) => {
    console.error('Failed to start resident runtime', error);
    process.exitCode = 1;
  });
}
