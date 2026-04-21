import {
  createMainRuntimeEnvironment,
  type MainRuntimeEnvironmentOptions,
} from './host/production-runtime.js';
import type { ResidentRuntime } from './host/runtime.js';
import type { RuntimeStatusApi } from './shared/runtime-contract.js';

export function createMainRuntime(options?: MainRuntimeEnvironmentOptions) {
  return createMainRuntimeEnvironment(options).runtime;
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
