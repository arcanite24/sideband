import { ResidentRuntime, type ResidentRuntimeDependencies } from './runtime.js';
import type { InputSnapshot } from './input/chord-detector.js';
import type { InputAdapter, SummonPort } from './summon-service.js';
import type { SessionContext } from './types.js';
import type { RuntimeActionApi, RuntimeSnapshot, RuntimeStatusApi } from '../shared/runtime-contract.js';

class HarnessInputAdapter implements InputAdapter {
  private readonly listeners = new Set<(snapshot: InputSnapshot) => void>();

  subscribe(listener: (snapshot: InputSnapshot) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(snapshot: InputSnapshot) {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

class HarnessSummonPort implements SummonPort {
  openCount = 0;
  focusCount = 0;

  constructor(
    private readonly options: {
      openOverlay?: () => Promise<void>;
      focusOverlay?: () => Promise<void>;
    } = {},
  ) {}

  async openOverlay() {
    this.openCount += 1;
    await this.options.openOverlay?.();
  }

  async focusOverlay() {
    this.focusCount += 1;
    await this.options.focusOverlay?.();
  }
}

export interface RuntimeAssemblyHarnessOptions {
  startup?: ResidentRuntimeDependencies['startup'];
  diagnosticsPersistence?: ResidentRuntimeDependencies['diagnosticsPersistence'];
  getCapabilityStatus?: ResidentRuntimeDependencies['getCapabilityStatus'];
  executeSpeedhack?: ResidentRuntimeDependencies['executeSpeedhack'];
  openOverlay?: () => Promise<void>;
  focusOverlay?: () => Promise<void>;
  session?: SessionContext;
}

export interface RuntimeAssemblyHarness extends RuntimeStatusApi, RuntimeActionApi {
  runtime: ResidentRuntime;
  input: HarnessInputAdapter;
  summonPort: HarnessSummonPort;
  start(): Promise<void>;
  stop(): void;
  getSnapshot(): RuntimeSnapshot;
  emitDefaultSummonChord(): void;
  publishSessionState(session: SessionContext): void;
}

export function createInitialSessionContext(): SessionContext {
  return {
    phase: 'unknown',
    availability: 'unavailable',
    source: 'synthetic-fixture',
    message: 'Moonlight session detection has not been wired on this host yet, so shell availability stays independent of session context.',
    activeSession: null,
  };
}

export function createRuntimeAssemblyHarness(options: RuntimeAssemblyHarnessOptions = {}): RuntimeAssemblyHarness {
  const input = new HarnessInputAdapter();
  const summonPort = new HarnessSummonPort({
    openOverlay: options.openOverlay,
    focusOverlay: options.focusOverlay,
  });

  const runtime = new ResidentRuntime({
    diagnosticsPersistence: options.diagnosticsPersistence,
    input,
    port: summonPort,
    startup: options.startup,
    getCapabilityStatus: options.getCapabilityStatus,
    executeSpeedhack: options.executeSpeedhack,
  });

  runtime.publishSessionState(options.session ?? createInitialSessionContext());

  return {
    runtime,
    input,
    summonPort,
    async start() {
      await runtime.start();
    },
    stop() {
      runtime.stop();
    },
    getState() {
      return runtime.getState();
    },
    subscribe(listener) {
      return runtime.diagnostics.subscribe(listener);
    },
    getSnapshot() {
      return runtime.getState();
    },
    async runPluginAction(pluginId, actionId) {
      return runtime.runPluginAction(pluginId, actionId);
    },
    emitDefaultSummonChord() {
      input.emit({ buttons: ['L3', 'R3'] });
    },
    publishSessionState(session) {
      runtime.publishSessionState(session);
    },
  };
}
