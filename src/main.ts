import type { RuntimeStatusApi } from './shared/runtime-contract.js';
import { createRuntimeAssemblyHarness } from './host/assembly-harness.js';

export function createMainRuntime() {
  return createRuntimeAssemblyHarness().runtime;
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
