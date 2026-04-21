import { render, screen } from '@testing-library/react';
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
  };
}

describe('OverlayShell', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders an idle parked shell with a focusable dialog root and degraded messaging when not focused', () => {
    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'idle', lastSource: null, error: null },
        overlay: { focused: false },
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('tabindex', '0');
    expect(dialog).toHaveAttribute('data-overlay-visible', 'false');
    expect(dialog).toHaveAttribute('data-overlay-degraded', 'true');
    expect(screen.getByText('Shell parked and waiting')).toBeInTheDocument();
    expect(
      screen.getByText(/overlay shell is rendered, but live windows focus hooks are unavailable/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Awaiting summon chord')).toHaveLength(2);
  });

  it('renders summoned state with live runtime diagnostics and focused shell status', () => {
    const api = new FakeRuntimeStatusApi(
      buildState({
        lifecycle: { phase: 'running', message: 'Resident host running', lastFailure: null },
        summon: { phase: 'summoned', lastSource: 'controller-default-chord', error: null },
        overlay: { focused: true },
      }),
    );

    render(<App runtimeApi={api} />);

    const dialog = screen.getByRole('dialog', { name: /handheld helper overlay shell/i });
    expect(dialog).toHaveAttribute('data-overlay-visible', 'true');
    expect(dialog).toHaveAttribute('data-overlay-degraded', 'false');
    expect(document.activeElement).toBe(dialog);
    expect(screen.getByText('Summoned shell surface mounted')).toBeInTheDocument();
    expect(screen.getAllByText('Overlay live')).toHaveLength(2);
    expect(screen.getAllByText('controller-default-chord')).toHaveLength(2);
    expect(screen.getByText(/live runtime focus is active for this shell/i)).toBeInTheDocument();
  });

  it('shows startup and summon failures with visible diagnostics text', () => {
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
      }),
    );

    render(<App runtimeApi={api} />);

    expect(screen.getByText(/running in degraded host mode because the live windows startup path is unavailable/i)).toBeInTheDocument();
    expect(screen.getAllByText('Summon failed')).toHaveLength(2);
    expect(screen.getByText('controller stack unavailable')).toBeInTheDocument();
    expect(screen.getByText('overlay window missing')).toBeInTheDocument();
  });
});
