import type { RuntimeStatusApi } from './shared/runtime-contract.js';
import { createDefaultRuntimeSnapshot } from './shared/runtime-contract.js';

declare global {
  interface Window {
    __SIDEBAND_RUNTIME__?: RuntimeStatusApi;
    __HANDHELD_HELPER_RUNTIME__?: RuntimeStatusApi;
  }
}

function createFallbackRuntimeApi(): RuntimeStatusApi {
  const snapshot = createDefaultRuntimeSnapshot();

  return {
    getState() {
      return snapshot;
    },
    subscribe() {
      return () => {};
    },
  };
}

export function getRuntimeStatusApi(): RuntimeStatusApi {
  return window.__SIDEBAND_RUNTIME__ ?? window.__HANDHELD_HELPER_RUNTIME__ ?? createFallbackRuntimeApi();
}

export function exposeRuntimeStatusApi(api: RuntimeStatusApi) {
  window.__SIDEBAND_RUNTIME__ = api;
  window.__HANDHELD_HELPER_RUNTIME__ = api;
}
