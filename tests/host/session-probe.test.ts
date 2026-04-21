import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  FileSessionProbe,
  PollingSessionMonitor,
  StaticSessionProbe,
  createProbeFailureSessionContext,
  normalizeSessionContextPayload,
} from '../../src/host/session-probe.js';

const createdDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    createdDirs.splice(0).map(async (directory) => {
      const { rm } = await import('node:fs/promises');
      await rm(directory, { recursive: true, force: true });
    }),
  );
});

describe('session probe integration', () => {
  it('normalizes active payloads into host session context', () => {
    expect(
      normalizeSessionContextPayload(
        {
          phase: 'active',
          title: 'Living Room PC',
        },
        'fallback message',
      ),
    ).toEqual({
      phase: 'active',
      availability: 'available',
      source: 'host-session-probe',
      message: 'fallback message',
      activeSession: {
        title: 'Living Room PC',
      },
    });
  });

  it('loads session probe payloads from disk', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'sideband-session-probe-'));
    createdDirs.push(root);

    const filePath = path.join(root, 'session.json');
    await writeFile(
      filePath,
      JSON.stringify({
        phase: 'inactive',
        availability: 'degraded',
        message: 'Moonlight host is reachable, but no active stream is running.',
      }),
      'utf8',
    );

    const probe = new FileSessionProbe(filePath);

    await expect(probe.probe()).resolves.toEqual({
      phase: 'inactive',
      availability: 'degraded',
      source: 'host-session-probe',
      message: 'Moonlight host is reachable, but no active stream is running.',
      activeSession: null,
    });
  });

  it('publishes probe results on start and degrades honestly on probe failures', async () => {
    const publish = vi.fn();
    const probe = new StaticSessionProbe({
      phase: 'active',
      availability: 'available',
      source: 'host-session-probe',
      message: 'Moonlight session detected.',
      activeSession: {
        title: 'Steam Deck stream',
      },
    });

    const monitor = new PollingSessionMonitor({
      probe,
      publish,
      intervalMs: 50,
    });

    await monitor.start();
    await monitor.stop();

    expect(publish).toHaveBeenCalledWith({
      phase: 'active',
      availability: 'available',
      source: 'host-session-probe',
      message: 'Moonlight session detected.',
      activeSession: {
        title: 'Steam Deck stream',
      },
    });

    const failurePublish = vi.fn();
    const failingMonitor = new PollingSessionMonitor({
      probe: {
        async probe() {
          throw new Error('command exited with code 1');
        },
      },
      publish: failurePublish,
      intervalMs: 50,
    });

    await failingMonitor.start();
    await failingMonitor.stop();

    expect(failurePublish).toHaveBeenCalledWith(
      createProbeFailureSessionContext('command exited with code 1'),
    );
  });
});
