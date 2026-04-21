import React, { useEffect, useMemo, useState } from 'react';

import { getRuntimeStatusApi } from '../preload.js';
import type { RuntimeSnapshot, RuntimeStatusApi } from '../shared/runtime-contract.js';
import { createDefaultRuntimeSnapshot } from '../shared/runtime-contract.js';
import { OverlayShell } from './components/OverlayShell.js';

export interface AppProps {
  runtimeApi?: RuntimeStatusApi;
}

export function App({ runtimeApi = getRuntimeStatusApi() }: AppProps) {
  const [state, setState] = useState<RuntimeSnapshot>(() => runtimeApi.getState());

  useEffect(() => runtimeApi.subscribe(setState), [runtimeApi]);

  const overlayVisible = useMemo(
    () => state.summon.phase === 'summoned' || state.summon.phase === 'failed' || state.lifecycle.phase === 'startup-failed',
    [state.lifecycle.phase, state.summon.phase],
  );

  return (
    <OverlayShell
      state={state}
      visible={overlayVisible}
      fallbackState={createDefaultRuntimeSnapshot()}
    />
  );
}

export default App;
