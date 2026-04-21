import { DiagnosticsStore } from './diagnostics.js';
import type { InputAdapter, SummonPort } from './summon-service.js';
import { SummonService } from './summon-service.js';
import type { PluginActionResult, PluginCapabilityStatus, PluginSpeedhackRequest } from '../plugins/manifest.js';
import { PluginRuntime } from '../plugins/runtime.js';
import { createBuiltInPluginDescriptors } from '../plugins/session-pack.js';
import type { SessionContext } from './types.js';

export interface ResidentRuntimeDependencies {
  diagnostics?: DiagnosticsStore;
  input: InputAdapter;
  port: SummonPort;
  startup?: () => Promise<void>;
  getCapabilityStatus?: (capability: 'speedhack') => PluginCapabilityStatus;
  executeSpeedhack?: (input: PluginSpeedhackRequest) => Promise<PluginActionResult>;
}

export class ResidentRuntime {
  readonly diagnostics: DiagnosticsStore;
  readonly summonService: SummonService;
  readonly pluginRuntime: PluginRuntime;

  constructor(private readonly dependencies: ResidentRuntimeDependencies) {
    this.diagnostics = dependencies.diagnostics ?? new DiagnosticsStore();
    this.summonService = new SummonService({
      diagnostics: this.diagnostics,
      input: dependencies.input,
      port: dependencies.port,
    });
    this.pluginRuntime = new PluginRuntime({
      descriptors: createBuiltInPluginDescriptors(),
      getSessionContext: () => this.diagnostics.getState().session,
      getCapabilityStatus: (capability) => this.dependencies.getCapabilityStatus?.(capability) ?? 'unsupported',
      executeSpeedhack: (input) => this.dependencies.executeSpeedhack?.(input) ?? Promise.resolve({
        status: 'unsupported',
        message: 'Speedhack is not supported by this host runtime yet.',
      }),
      onSnapshot: (snapshot) => {
        this.diagnostics.recordPluginRuntime(snapshot);
      },
    });
  }

  async start() {
    this.diagnostics.recordLifecycle('starting', 'Resident host starting');

    try {
      await this.dependencies.startup?.();
      await this.pluginRuntime.initialize();
      this.summonService.start();
      this.diagnostics.recordLifecycle('running', 'Resident host running');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.diagnostics.recordStartupFailure('start', message);
      this.diagnostics.recordLifecycle('startup-failed', 'Resident host failed to start', message);
      throw error;
    }
  }

  stop() {
    this.summonService.stop();
    this.diagnostics.recordLifecycle('idle', 'Resident host stopped');
    this.diagnostics.recordOverlayFocus(false);
  }

  publishSessionState(session: SessionContext) {
    this.diagnostics.recordSessionState(session);
  }

  runPluginAction(pluginId: string, actionId: string): Promise<PluginActionResult> {
    return this.pluginRuntime.runAction(pluginId, { actionId });
  }

  getState() {
    return this.diagnostics.getState();
  }
}
