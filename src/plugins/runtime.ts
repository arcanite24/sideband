import type { SessionContext } from '../host/types.js';
import type {
  PluginActionContext,
  PluginActionRequest,
  PluginActionResult,
  PluginCapabilityStatus,
  PluginDescriptor,
  PluginRuntimeSnapshotEntry,
  PluginSpeedhackRequest,
} from './manifest.js';

function isoNow() {
  return new Date().toISOString();
}

export interface PluginRuntimeOptions {
  descriptors: PluginDescriptor[];
  getSessionContext(): SessionContext;
  getCapabilityStatus?(capability: 'speedhack'): PluginCapabilityStatus;
  executeSpeedhack?(input: PluginSpeedhackRequest): Promise<PluginActionResult>;
  onSnapshot(snapshot: PluginRuntimeSnapshotEntry[]): void;
}

interface LoadedPlugin {
  descriptor: PluginDescriptor;
  instance: Awaited<ReturnType<PluginDescriptor['manifest']['bootstrap']>> | null;
  snapshot: PluginRuntimeSnapshotEntry;
}

export class PluginRuntime {
  private readonly plugins = new Map<string, LoadedPlugin>();

  constructor(private readonly options: PluginRuntimeOptions) {
    for (const descriptor of options.descriptors) {
      this.plugins.set(descriptor.manifest.id, {
        descriptor,
        instance: null,
        snapshot: {
          pluginId: descriptor.manifest.id,
          displayName: descriptor.manifest.displayName,
          version: descriptor.manifest.version,
          source: descriptor.source,
          capabilities: [...descriptor.manifest.capabilities],
          lifecycle: 'registered',
          health: 'degraded',
          actions: descriptor.manifest.actions.map((action) => ({ ...action })),
          surfaces: descriptor.manifest.surfaces.map((surface) => ({ ...surface })),
          lastError: null,
          lastAction: null,
        },
      });
    }

    this.publish();
  }

  async initialize() {
    for (const plugin of this.plugins.values()) {
      plugin.snapshot = {
        ...plugin.snapshot,
        lifecycle: 'bootstrapping',
        health: 'degraded',
        lastError: null,
      };
      this.publish();

      try {
        plugin.instance = await plugin.descriptor.manifest.bootstrap({
          getSessionContext: () => this.toPluginSessionContext(this.options.getSessionContext()),
        });
        plugin.snapshot = {
          ...plugin.snapshot,
          lifecycle: 'ready',
          health: 'healthy',
          lastError: null,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        plugin.instance = null;
        plugin.snapshot = {
          ...plugin.snapshot,
          lifecycle: 'bootstrap-failed',
          health: 'failed',
          lastError: message,
        };
      }

      this.publish();
    }
  }

  getSnapshot() {
    return this.snapshot();
  }

  async runAction(pluginId: string, request: PluginActionRequest): Promise<PluginActionResult> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Unknown plugin: ${pluginId}`);
    }

    if (!plugin.instance) {
      const result: PluginActionResult = {
        status: 'error',
        message: plugin.snapshot.lastError
          ? `Plugin ${pluginId} is unavailable: ${plugin.snapshot.lastError}`
          : `Plugin ${pluginId} is unavailable because bootstrap did not complete.`,
      };
      plugin.snapshot = {
        ...plugin.snapshot,
        health: 'failed',
        lastAction: {
          actionId: request.actionId,
          status: result.status,
          message: result.message,
          timestamp: isoNow(),
        },
      };
      this.publish();
      return result;
    }

    let result: PluginActionResult;

    try {
      result = await plugin.instance.runAction(request, this.createActionContext());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      plugin.snapshot = {
        ...plugin.snapshot,
        health: 'failed',
        lastError: message,
        lastAction: {
          actionId: request.actionId,
          status: 'error',
          message,
          timestamp: isoNow(),
        },
      };
      this.publish();
      return {
        status: 'error',
        message,
      };
    }

    plugin.snapshot = {
      ...plugin.snapshot,
      health: result.status === 'error' ? 'failed' : 'healthy',
      lastError: result.status === 'error' ? result.message : plugin.snapshot.lastError,
      lastAction: {
        actionId: request.actionId,
        status: result.status,
        message: result.message,
        timestamp: isoNow(),
      },
    };
    this.publish();

    return result;
  }

  private createActionContext(): PluginActionContext {
    return {
      getSessionContext: () => this.toPluginSessionContext(this.options.getSessionContext()),
      getCapabilityStatus: (capability) => this.options.getCapabilityStatus?.(capability) ?? 'unsupported',
      executeSpeedhack: async (input) => {
        if (!this.options.executeSpeedhack) {
          return {
            status: 'unsupported',
            message: 'Speedhack is not supported by this host runtime yet.',
          };
        }

        return this.options.executeSpeedhack(input);
      },
    };
  }

  private toPluginSessionContext(session: SessionContext) {
    return {
      phase: session.phase,
      availability: session.availability,
      title: session.activeSession?.title ?? null,
    };
  }

  private publish() {
    this.options.onSnapshot(this.snapshot());
  }

  private snapshot() {
    return Array.from(this.plugins.values(), (plugin) => structuredClone(plugin.snapshot));
  }
}
