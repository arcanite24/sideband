import { DiagnosticsStore } from './diagnostics.js';
import type { InputAdapter, SummonPort } from './summon-service.js';
import { SummonService } from './summon-service.js';
import type { PluginActionResult, PluginCapabilityStatus, PluginSpeedhackRequest } from '../plugins/manifest.js';
import { PluginRuntime } from '../plugins/runtime.js';
import { createBuiltInPluginDescriptors } from '../plugins/session-pack.js';
import type { RuntimeDiagnosticsPersistence, SessionContext } from './types.js';

function isoNow() {
  return new Date().toISOString();
}

export interface ResidentRuntimeDependencies {
  diagnostics?: DiagnosticsStore;
  diagnosticsPersistence?: RuntimeDiagnosticsPersistence;
  input: InputAdapter;
  port: SummonPort;
  startup?: () => Promise<void>;
  shutdown?: () => Promise<void>;
  getCapabilityStatus?: (capability: 'speedhack') => PluginCapabilityStatus;
  executeSpeedhack?: (input: PluginSpeedhackRequest) => Promise<PluginActionResult>;
}

export class ResidentRuntime {
  readonly diagnostics: DiagnosticsStore;
  readonly summonService: SummonService;
  readonly pluginRuntime: PluginRuntime;

  constructor(private readonly dependencies: ResidentRuntimeDependencies) {
    this.diagnostics =
      dependencies.diagnostics ?? new DiagnosticsStore(dependencies.diagnosticsPersistence);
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
    const recovered = await this.diagnostics.hydrateFromPersistence();
    this.diagnostics.recordRestartMetadata({
      recordedAt: isoNow(),
      restartCount: recovered?.restartCount ?? this.diagnostics.getState().recovery.restartCount,
      hydratedFromPersistence: Boolean(recovered),
      recoveredAt: recovered?.lastRecoveredAt ?? null,
      recoveredFailure: recovered?.lastRecoveredFailure ?? null,
    });
    this.diagnostics.recordLifecycle('starting', 'Resident host starting');

    try {
      await this.dependencies.startup?.();
      await this.pluginRuntime.initialize();
      this.summonService.start();
      this.diagnostics.recordLifecycle('running', 'Resident host running');
      if (this.diagnostics.getState().recovery.lastRecoveredFailure) {
        this.diagnostics.recordRecoverySuccess();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.dependencies.shutdown?.();
      this.diagnostics.recordStartupFailure('start', message);
      this.diagnostics.recordLifecycle('startup-failed', 'Resident host failed to start', message);
      await this.diagnostics.flushPersistence();
      throw error;
    }
  }

  async stop() {
    this.summonService.stop();
    await this.dependencies.shutdown?.();
    this.diagnostics.recordLifecycle('idle', 'Resident host stopped');
    this.diagnostics.recordOverlayFocus(false);
    this.diagnostics.recordShutdown();
    await this.diagnostics.flushPersistence();
  }

  publishSessionState(session: SessionContext) {
    this.diagnostics.recordSessionState(session);
  }

  async runPluginAction(pluginId: string, actionId: string): Promise<PluginActionResult> {
    const result = await this.pluginRuntime.runAction(pluginId, { actionId });
    await this.diagnostics.flushPersistence();
    return result;
  }

  getState() {
    return this.diagnostics.getState();
  }
}
