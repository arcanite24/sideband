import { exec } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

import type { SessionAvailability, SessionContext } from './types.js';

const execAsync = promisify(exec);
const defaultProbeIntervalMs = 5000;

interface SessionProbePayload {
  phase?: SessionContext['phase'];
  availability?: SessionAvailability;
  message?: string;
  title?: string | null;
  activeSession?: {
    title?: string | null;
  } | null;
}

export interface SessionProbe {
  probe(): Promise<SessionContext>;
}

export interface HostRuntimeService {
  start(): Promise<void>;
  stop(): Promise<void>;
}

export class StaticSessionProbe implements SessionProbe {
  constructor(private readonly session: SessionContext) {}

  async probe() {
    return structuredClone(this.session);
  }
}

export class FileSessionProbe implements SessionProbe {
  constructor(private readonly filePath: string) {}

  async probe() {
    const payload = JSON.parse(await readFile(this.filePath, 'utf8')) as SessionProbePayload;
    return normalizeSessionContextPayload(payload, `Session context loaded from ${this.filePath}.`);
  }
}

export class CommandSessionProbe implements SessionProbe {
  constructor(private readonly command: string) {}

  async probe() {
    const { stdout } = await execAsync(this.command, {
      env: process.env,
      shell: resolveShellPath(),
    });

    const payload = JSON.parse(stdout.trim()) as SessionProbePayload;
    return normalizeSessionContextPayload(payload, 'Session context loaded from the configured host probe command.');
  }
}

export interface PollingSessionMonitorOptions {
  probe: SessionProbe;
  publish(session: SessionContext): void;
  intervalMs?: number;
}

export class PollingSessionMonitor implements HostRuntimeService {
  private interval: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly options: PollingSessionMonitorOptions) {}

  async start() {
    if (this.interval) {
      return;
    }

    await this.refresh();
    this.interval = setInterval(() => {
      void this.refresh();
    }, this.options.intervalMs ?? defaultProbeIntervalMs);
  }

  async stop() {
    if (!this.interval) {
      return;
    }

    clearInterval(this.interval);
    this.interval = null;
  }

  private async refresh() {
    try {
      this.options.publish(await this.options.probe.probe());
    } catch (error) {
      this.options.publish(
        createProbeFailureSessionContext(error instanceof Error ? error.message : String(error)),
      );
    }
  }
}

export function createProductionSessionProbe() {
  const sessionContextPath =
    process.env.SIDEBAND_SESSION_CONTEXT_PATH ?? process.env.HANDHELD_HELPER_SESSION_CONTEXT_PATH;
  if (sessionContextPath) {
    return new FileSessionProbe(sessionContextPath);
  }

  const sessionProbeCommand =
    process.env.SIDEBAND_SESSION_PROBE_COMMAND ?? process.env.HANDHELD_HELPER_SESSION_PROBE_COMMAND;
  if (sessionProbeCommand) {
    return new CommandSessionProbe(sessionProbeCommand);
  }

  return new StaticSessionProbe({
    phase: 'unknown',
    availability: 'unavailable',
    source: 'host-session-probe',
    message:
      process.platform === 'win32'
        ? 'Moonlight session probe is available in production, but no probe command or context file is configured yet.'
        : 'Moonlight session detection is not available in this environment yet.',
    activeSession: null,
  });
}

export function createDefaultSessionContext(): SessionContext {
  return {
    phase: 'unknown',
    availability: 'unavailable',
    source: 'host-session-probe',
    message: 'Moonlight session detection is not available in this environment yet.',
    activeSession: null,
  };
}

export function createProbeFailureSessionContext(error: string): SessionContext {
  return {
    phase: 'unknown',
    availability: 'degraded',
    source: 'host-session-probe',
    message: `Moonlight session probe failed: ${error}`,
    activeSession: null,
  };
}

export function normalizeSessionContextPayload(
  payload: SessionProbePayload,
  defaultMessage: string,
): SessionContext {
  const phase = payload.phase ?? 'unknown';
  const activeTitle = payload.activeSession?.title ?? payload.title ?? null;

  return {
    phase,
    availability: payload.availability ?? inferAvailabilityFromPhase(phase),
    source: 'host-session-probe',
    message: payload.message ?? defaultMessage,
    activeSession:
      phase === 'active'
        ? {
            title: activeTitle ?? 'Active session detected',
          }
        : null,
  };
}

function inferAvailabilityFromPhase(phase: SessionContext['phase']): SessionAvailability {
  if (phase === 'active') {
    return 'available';
  }

  if (phase === 'inactive') {
    return 'degraded';
  }

  return 'unavailable';
}

function resolveShellPath() {
  return process.platform === 'win32' ? process.env.ComSpec ?? 'cmd.exe' : '/bin/sh';
}
