import { ResidentRuntime } from './host/runtime.js';
import type { InputAdapter, SummonPort } from './host/summon-service.js';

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

if (import.meta.url === `file://${process.argv[1]}`) {
  const runtime = createMainRuntime();
  runtime.start().catch((error) => {
    console.error('Failed to start resident runtime', error);
    process.exitCode = 1;
  });
}
