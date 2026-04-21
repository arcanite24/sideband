import { exec, spawn } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';
import { promisify } from 'node:util';

import { createDefaultRuntimeDiagnosticsPersistence } from './file-diagnostics-persistence.js';
import type { InputSnapshot } from './input/chord-detector.js';
import { ResidentRuntime, type ResidentRuntimeDependencies } from './runtime.js';
import {
  createDefaultSessionContext,
  createProductionSessionProbe,
  PollingSessionMonitor,
  type HostRuntimeService,
  type SessionProbe,
} from './session-probe.js';
import type { InputAdapter, SummonPort } from './summon-service.js';
import type { RuntimeDiagnosticsPersistence, SessionContext } from './types.js';

const execAsync = promisify(exec);

export interface ProductionOverlayHooks {
  openOverlay?: () => Promise<void>;
  focusOverlay?: () => Promise<void>;
}

export interface ProductionSummonPortOptions {
  hooks?: ProductionOverlayHooks;
  openCommand?: string;
  focusCommand?: string;
}

export class ProductionInputAdapter implements InputAdapter {
  private readonly listeners = new Set<(snapshot: InputSnapshot) => void>();

  subscribe(listener: (snapshot: InputSnapshot) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  publish(snapshot: InputSnapshot) {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export class ProductionSummonPort implements SummonPort {
  private hooks: ProductionOverlayHooks;
  private openCommand?: string;
  private focusCommand?: string;

  constructor(options: ProductionSummonPortOptions = {}) {
    this.hooks = options.hooks ?? {};
    this.openCommand = options.openCommand;
    this.focusCommand = options.focusCommand;
  }

  setHooks(hooks: ProductionOverlayHooks) {
    this.hooks = hooks;
  }

  setCommands(commands: Pick<ProductionSummonPortOptions, 'openCommand' | 'focusCommand'>) {
    this.openCommand = commands.openCommand;
    this.focusCommand = commands.focusCommand;
  }

  async openOverlay() {
    if (this.hooks.openOverlay) {
      await this.hooks.openOverlay();
      return;
    }

    if (this.openCommand) {
      await runShellCommand(this.openCommand);
      return;
    }

    throw new Error('Production overlay open hook has not been wired yet.');
  }

  async focusOverlay() {
    if (this.hooks.focusOverlay) {
      await this.hooks.focusOverlay();
      return;
    }

    if (this.focusCommand) {
      await runShellCommand(this.focusCommand);
      return;
    }

    throw new Error('Production overlay focus hook has not been wired yet.');
  }
}

export interface ControllerBridgeServiceOptions {
  adapter: ProductionInputAdapter;
  command?: string;
}

export class ControllerBridgeService implements HostRuntimeService {
  private process: ReturnType<typeof spawn> | null = null;
  private reader: Interface | null = null;

  constructor(private readonly options: ControllerBridgeServiceOptions) {}

  async start() {
    if (!this.options.command || this.process) {
      return;
    }

    const child = spawn(this.options.command, {
      env: process.env,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.process = child;
    this.reader = createInterface({
      input: child.stdout!,
    });
    this.reader.on('line', (line) => {
      if (!line.trim()) {
        return;
      }

      this.options.adapter.publish(parseInputSnapshotLine(line));
    });
  }

  async stop() {
    this.reader?.close();
    this.reader = null;

    if (!this.process) {
      return;
    }

    this.process.kill();
    this.process = null;
  }
}

class CompositeRuntimeService implements HostRuntimeService {
  constructor(private readonly services: readonly HostRuntimeService[]) {}

  async start() {
    for (const service of this.services) {
      await service.start();
    }
  }

  async stop() {
    for (const service of [...this.services].reverse()) {
      await service.stop();
    }
  }
}

export interface MainRuntimeEnvironmentOptions {
  diagnosticsPersistence?: RuntimeDiagnosticsPersistence;
  input?: ProductionInputAdapter;
  port?: ProductionSummonPort;
  sessionProbe?: SessionProbe;
  sessionPollMs?: number;
  controllerBridgeCommand?: string;
  openOverlayCommand?: string;
  focusOverlayCommand?: string;
  services?: HostRuntimeService[];
  startup?: ResidentRuntimeDependencies['startup'];
  shutdown?: ResidentRuntimeDependencies['shutdown'];
  getCapabilityStatus?: ResidentRuntimeDependencies['getCapabilityStatus'];
  executeSpeedhack?: ResidentRuntimeDependencies['executeSpeedhack'];
  initialSession?: SessionContext;
}

export interface MainRuntimeEnvironment {
  runtime: ResidentRuntime;
  input: ProductionInputAdapter;
  port: ProductionSummonPort;
  services: readonly HostRuntimeService[];
  publishSessionState(session: SessionContext): void;
}

export function createMainRuntimeEnvironment(options: MainRuntimeEnvironmentOptions = {}): MainRuntimeEnvironment {
  const input = options.input ?? new ProductionInputAdapter();
  const port = options.port ?? new ProductionSummonPort({
    openCommand:
      options.openOverlayCommand
      ?? process.env.SIDEBAND_OPEN_OVERLAY_COMMAND
      ?? process.env.HANDHELD_HELPER_OPEN_OVERLAY_COMMAND,
    focusCommand:
      options.focusOverlayCommand
      ?? process.env.SIDEBAND_FOCUS_OVERLAY_COMMAND
      ?? process.env.HANDHELD_HELPER_FOCUS_OVERLAY_COMMAND,
  });

  let runtime!: ResidentRuntime;
  const services = options.services ?? [
    new ControllerBridgeService({
      adapter: input,
      command:
        options.controllerBridgeCommand
        ?? process.env.SIDEBAND_CONTROLLER_BRIDGE_COMMAND
        ?? process.env.HANDHELD_HELPER_CONTROLLER_BRIDGE_COMMAND,
    }),
    new PollingSessionMonitor({
      probe: options.sessionProbe ?? createProductionSessionProbe(),
      publish(session) {
        runtime.publishSessionState(session);
      },
      intervalMs: options.sessionPollMs ?? readSessionPollMs(),
    }),
  ];
  const lifecycleService = new CompositeRuntimeService(services);

  runtime = new ResidentRuntime({
    diagnosticsPersistence: options.diagnosticsPersistence ?? createDefaultRuntimeDiagnosticsPersistence(),
    input,
    port,
    startup: async () => {
      await options.startup?.();
      await lifecycleService.start();
    },
    shutdown: async () => {
      await lifecycleService.stop();
      await options.shutdown?.();
    },
    getCapabilityStatus: options.getCapabilityStatus,
    executeSpeedhack: options.executeSpeedhack,
  });

  runtime.publishSessionState(options.initialSession ?? createDefaultSessionContext());

  return {
    runtime,
    input,
    port,
    services,
    publishSessionState(session) {
      runtime.publishSessionState(session);
    },
  };
}

function parseInputSnapshotLine(line: string): InputSnapshot {
  const payload = JSON.parse(line) as Partial<InputSnapshot>;

  return {
    buttons: Array.isArray(payload.buttons) ? payload.buttons.filter((button): button is string => typeof button === 'string') : [],
  };
}

async function runShellCommand(command: string) {
  await execAsync(command, {
    env: process.env,
    shell: resolveShellPath(),
  });
}

function readSessionPollMs() {
  const value = Number(
    process.env.SIDEBAND_SESSION_POLL_MS ?? process.env.HANDHELD_HELPER_SESSION_POLL_MS,
  );
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function resolveShellPath() {
  return process.platform === 'win32' ? process.env.ComSpec ?? 'cmd.exe' : '/bin/sh';
}
