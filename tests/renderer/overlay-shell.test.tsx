import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RuntimeSnapshot, RuntimeStatusApi } from '../../src/shared/runtime-contract.js';
import { createDefaultRuntimeSnapshot } from '../../src/shared/runtime-contract.js';
import { App } from '../../src/renderer/App.js';

class FakeRuntimeStatusApi implements RuntimeStatusApi {
  private state: RuntimeSnapshot;
  private readonly listeners = new Set<(state: RuntimeSnapshot) => void>();

  constructor(initial: RuntimeSnapshot) {
    this.state = initial;
  }

  getState() {
    return this.state;
  }

  subscribe(listener: (state: RuntimeSnapshot) => void) {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  push(next: RuntimeSnapshot) {
    this.state = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }
}

function buildState(overrides: Partial<RuntimeSnapshot>): RuntimeSnapshot {
  const base = createDefaultRuntimeSnapshot();

  return {
    ...base,
    ...overrides,
    lifecycle: {
      ...base.lifecycle,
      ...overrides.lifecycle,
    },
    summon: {
      ...base.summon,
      ...overrides.summon,
    },
    overlay: {
      ...base.overlay,
      ...overrides.overlay,
    },
    session: {
      ...base.session,
      ...overrides.session,
    },
    plugins: overrides.plugins ?? base.plugins,
  };
}

function createSessionPackSnapshot(overrides: Partial<RuntimeSnapshot['plugins'][number]> = {}): RuntimeSnapshot['plugins'][number] {
  return {
    pluginId: 'session-pack',
    displayName: 'Session Pack',
    version: '1.0.0',
    source: 'built-in',
    capabilities: ['session-read', 'session-action'],
    lifecycle: 'ready',
    health: 'healthy',
    actions: [
      {
        id: 'speedhack.toggle',
        title: 'Speedhack',
        description: 'Attempt to apply a session-aware speedhack action or return an honest unsupported result.',
      },
    ],
    lastError: null,
    lastAction: null,
    ...overrides,
  };
}

describe('OverlayShell', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.innerWidth = 1280;
  });

  it('renders an idle parked shell with plugin banners and unknown-session fallback messaging', () => {
    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'idle', lastSource: null, error: null },
        overlay: { focused: false },
        session: {
          phase: 'unknown',
          availability: 'unavailable',
          source: 'host-session-probe',
          message: 'Moonlight session detection is not available in this environment yet.',
          activeSession: null,
        },
        plugins: [createSessionPackSnapshot()],
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('tabindex', '0');
    expect(dialog).toHaveAttribute('data-overlay-visible', 'false');
    expect(dialog).toHaveAttribute('data-overlay-degraded', 'true');
    expect(dialog).toHaveAttribute('data-controller-selected', 'quick-actions');
    expect(dialog).toHaveAttribute('data-controller-active', 'quick-actions');
    expect(dialog).toHaveAttribute('data-layout-mode', 'comfortable');
    expect(dialog).toHaveAttribute('data-layout-shell-columns', 'split');
    expect(dialog).toHaveAttribute('data-layout-destination-columns', '4');
    expect(screen.getByText(/d-pad left\/right changes selection/i)).toBeInTheDocument();
    expect(screen.getAllByText(/moonlight session detection is not available in this environment yet/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/1 plugin pack loaded\. session pack diagnostics stay visible through shared shell surfaces/i)).toBeInTheDocument();
    expect(screen.getByText('Plugin surface parked and waiting')).toBeInTheDocument();
    expect(
      screen.getByText(/overlay shell is rendered, but live windows focus hooks are unavailable/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/controller-ready plugin actions and next-step guidance from the session pack/i).length).toBeGreaterThan(0);
  });

  it('adapts to narrow handheld widths while keeping plugin diagnostics visible', () => {
    window.innerWidth = 640;

    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'idle', lastSource: null, error: null },
        overlay: { focused: false },
        session: {
          phase: 'inactive',
          availability: 'degraded',
          source: 'host-session-probe',
          message: 'Moonlight session probe succeeded, but no active session is present.',
          activeSession: null,
        },
        plugins: [createSessionPackSnapshot()],
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('data-layout-mode', 'compact');
    expect(dialog).toHaveAttribute('data-layout-shell-columns', 'single');
    expect(dialog).toHaveAttribute('data-layout-destination-columns', '1');
    expect(dialog).toHaveAttribute('data-layout-diagnostics-columns', '1');
    expect(dialog).toHaveAttribute('data-layout-stacked-status', 'true');
    expect(screen.getByText(/moonlight session inactive\. plugin surfaces stay limited/i)).toBeInTheDocument();

    const controllerShell = screen.getByLabelText('controller shell');
    expect(controllerShell).toHaveAttribute('data-layout-mode', 'compact');
    expect(controllerShell).toHaveAttribute('data-layout-destination-columns', '1');

    const diagnosticsSidebar = screen.getByLabelText(/runtime diagnostics sidebar/i);
    expect(diagnosticsSidebar).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /session pack diagnostics/i })).toBeInTheDocument();
  });

  it('renders summoned state with active session context and controller-selectable plugin surfaces', () => {
    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'summoned', lastSource: 'controller-default-chord', error: null },
        overlay: { focused: true },
        session: {
          phase: 'active',
          availability: 'available',
          source: 'host-session-probe',
          message: 'Moonlight session detected.',
          activeSession: {
            title: 'Steam Deck stream',
          },
        },
        plugins: [createSessionPackSnapshot()],
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('data-overlay-visible', 'true');
    expect(dialog).toHaveAttribute('data-overlay-degraded', 'false');
    expect(document.activeElement).toBe(dialog);
    expect(screen.getByText('Summoned plugin surface mounted')).toBeInTheDocument();
    expect(screen.getByText(/moonlight session ready: steam deck stream/i)).toBeInTheDocument();
    expect(screen.getAllByText('active')).not.toHaveLength(0);

    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(dialog).toHaveAttribute('data-controller-selected', 'session-status');
    expect(dialog).toHaveAttribute('data-controller-active', 'quick-actions');

    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(dialog).toHaveAttribute('data-controller-active', 'session-status');
    expect(screen.getByRole('article', { name: /session status panel/i })).toBeInTheDocument();
    expect(screen.getByText('Steam Deck stream')).toBeInTheDocument();
  });

  it('shows startup, summon, and plugin failures while allowing controller navigation back home', () => {
    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: {
          phase: 'startup-failed',
          message: 'Resident host failed to start',
          lastFailure: 'controller stack unavailable',
        },
        summon: {
          phase: 'failed',
          lastSource: 'controller-default-chord',
          error: 'overlay window missing',
        },
        overlay: { focused: false },
        session: {
          phase: 'inactive',
          availability: 'degraded',
          source: 'host-session-probe',
          message: 'Moonlight session probe succeeded, but no active session is present.',
          activeSession: null,
        },
        plugins: [
          createSessionPackSnapshot({
            health: 'failed',
            lastError: 'speedhack bridge unavailable',
            lastAction: {
              actionId: 'speedhack.toggle',
              status: 'unsupported',
              message: 'Speedhack is unavailable because there is no active Moonlight session.',
              timestamp: '2026-04-20T23:00:00.000Z',
            },
          }),
        ],
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'Enter' });

    expect(dialog).toHaveAttribute('data-controller-active', 'diagnostics-debug');
    expect(screen.getByText(/running in degraded host mode because the live windows startup path is unavailable/i)).toBeInTheDocument();
    expect(screen.getByText('overlay window missing')).toBeInTheDocument();
    expect(screen.getAllByText('speedhack bridge unavailable').length).toBeGreaterThan(0);
    expect(screen.getByText(/speedhack is unavailable because there is no active moonlight session/i)).toBeInTheDocument();
    expect(screen.getByText(/startup-failed/i)).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(dialog).toHaveAttribute('data-controller-selected', 'quick-actions');
    expect(dialog).toHaveAttribute('data-controller-active', 'quick-actions');
  });

  it('shows assembled summon and plugin failure state from the shared runtime snapshot while remaining navigable', () => {
    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'summoned', lastSource: 'controller-default-chord', error: null },
        overlay: { focused: true },
        session: {
          phase: 'active',
          availability: 'available',
          source: 'synthetic-fixture',
          message: 'Moonlight session detected.',
          activeSession: {
            title: 'Living Room PC',
          },
        },
        plugins: [createSessionPackSnapshot()],
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('data-overlay-visible', 'true');
    expect(dialog).toHaveAttribute('data-overlay-degraded', 'false');
    expect(screen.getByText(/moonlight session ready: living room pc/i)).toBeInTheDocument();

    api.push(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'summoned', lastSource: 'controller-default-chord', error: null },
        overlay: { focused: true },
        session: {
          phase: 'active',
          availability: 'available',
          source: 'synthetic-fixture',
          message: 'Moonlight session detected.',
          activeSession: {
            title: 'Living Room PC',
          },
        },
        plugins: [
          createSessionPackSnapshot({
            health: 'failed',
            lastError: 'speedhack bridge unavailable',
            lastAction: {
              actionId: 'speedhack.toggle',
              status: 'error',
              message: 'speedhack bridge unavailable',
              timestamp: '2026-04-20T23:10:00.000Z',
            },
          }),
        ],
      }),
    );

    expect(screen.getByText(/1 plugin pack loaded\. session pack diagnostics stay visible through shared shell surfaces/i)).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'Enter' });

    expect(dialog).toHaveAttribute('data-controller-active', 'diagnostics-debug');
    expect(screen.getAllByText('speedhack bridge unavailable').length).toBeGreaterThan(0);
    expect(screen.getByText(/speedhack.toggle → error/i)).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(dialog).toHaveAttribute('data-controller-active', 'quick-actions');
    expect(dialog).toHaveAttribute('data-controller-selected', 'quick-actions');
  });

  it('runs the speedhack surface action and shows an honest unsupported result without crashing the shell', async () => {
    const runPluginAction = vi.fn(async () => ({
      status: 'unsupported' as const,
      message: 'Speedhack is not supported by this host runtime yet.',
    }));

    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'summoned', lastSource: 'controller-default-chord', error: null },
        overlay: { focused: true },
        session: {
          phase: 'active',
          availability: 'available',
          source: 'host-session-probe',
          message: 'Moonlight session detected.',
          activeSession: {
            title: 'Living Room PC',
          },
        },
        plugins: [createSessionPackSnapshot()],
      }),
    );

    render(<App runtimeApi={api} runPluginAction={runPluginAction} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'Enter' });

    const button = screen.getByRole('button', { name: /run speedhack/i });
    fireEvent.click(button);

    expect(await screen.findByText('Speedhack is not supported by this host runtime yet.')).toBeInTheDocument();
    expect(runPluginAction).toHaveBeenCalledWith('session-pack', 'speedhack.toggle');
    expect(screen.getByRole('dialog', { name: /handheld helper overlay shell/i })).toBeInTheDocument();
  });
});
