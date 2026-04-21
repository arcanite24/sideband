import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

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
  };
}

describe('OverlayShell', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.innerWidth = 1280;
  });

  it('renders an idle parked shell with controller guidance and unknown-session fallback messaging', () => {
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
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('tabindex', '0');
    expect(dialog).toHaveAttribute('data-overlay-visible', 'false');
    expect(dialog).toHaveAttribute('data-overlay-degraded', 'true');
    expect(dialog).toHaveAttribute('data-controller-selected', 'home');
    expect(dialog).toHaveAttribute('data-controller-active', 'home');
    expect(dialog).toHaveAttribute('data-layout-mode', 'comfortable');
    expect(dialog).toHaveAttribute('data-layout-shell-columns', 'split');
    expect(dialog).toHaveAttribute('data-layout-destination-columns', '4');
    expect(screen.getByText(/d-pad left\/right changes selection/i)).toBeInTheDocument();
    expect(screen.getAllByText(/moonlight session detection is not available in this environment yet/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/detection support is limited in this environment, but shell navigation remains available/i)).toBeInTheDocument();
    expect(screen.getByText('Shell parked and waiting')).toBeInTheDocument();
    expect(
      screen.getByText(/overlay shell is rendered, but live windows focus hooks are unavailable/i),
    ).toBeInTheDocument();
  });

  it('adapts to narrow handheld widths while keeping fallback messaging visible', () => {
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
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('data-layout-mode', 'compact');
    expect(dialog).toHaveAttribute('data-layout-shell-columns', 'single');
    expect(dialog).toHaveAttribute('data-layout-destination-columns', '1');
    expect(dialog).toHaveAttribute('data-layout-diagnostics-columns', '1');
    expect(dialog).toHaveAttribute('data-layout-stacked-status', 'true');
    expect(screen.getByText(/moonlight session inactive\. session panels stay limited/i)).toBeInTheDocument();

    const controllerShell = screen.getByLabelText('controller shell');
    expect(controllerShell).toHaveAttribute('data-layout-mode', 'compact');
    expect(controllerShell).toHaveAttribute('data-layout-destination-columns', '1');

    const diagnosticsSidebar = screen.getByLabelText(/runtime diagnostics sidebar/i);
    expect(diagnosticsSidebar).toBeInTheDocument();
  });

  it('renders summoned state with active session context and controller-selectable destinations', () => {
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
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('data-overlay-visible', 'true');
    expect(dialog).toHaveAttribute('data-overlay-degraded', 'false');
    expect(document.activeElement).toBe(dialog);
    expect(screen.getByText('Summoned shell surface mounted')).toBeInTheDocument();
    expect(screen.getByText(/moonlight session ready: steam deck stream/i)).toBeInTheDocument();
    expect(screen.getAllByText('active')).not.toHaveLength(0);

    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(dialog).toHaveAttribute('data-controller-selected', 'session');
    expect(dialog).toHaveAttribute('data-controller-active', 'home');

    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(dialog).toHaveAttribute('data-controller-active', 'session');
    expect(screen.getByRole('article', { name: /session status panel/i })).toBeInTheDocument();
    expect(screen.getByText('Steam Deck stream')).toBeInTheDocument();
  });

  it('shows startup and summon failures while allowing controller navigation back home', () => {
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
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'Enter' });

    expect(dialog).toHaveAttribute('data-controller-active', 'quick-actions');
    expect(screen.getByText(/running in degraded host mode because the live windows startup path is unavailable/i)).toBeInTheDocument();
    expect(screen.getByText('controller stack unavailable')).toBeInTheDocument();
    expect(screen.getByText('overlay window missing')).toBeInTheDocument();
    expect(screen.getByText(/moonlight session inactive/i)).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(dialog).toHaveAttribute('data-controller-selected', 'home');
    expect(dialog).toHaveAttribute('data-controller-active', 'home');
  });
});
