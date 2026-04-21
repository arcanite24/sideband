import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  PluginDiagnosticsSidebar,
  PluginSurfaceContent,
  PluginSurfaceQuickActions,
  createPluginSurfaces,
} from '../../src/renderer/components/plugin-surfaces.js';
import { resolveHandheldLayout } from '../../src/renderer/layout/handheld-layout.js';
import { createDefaultRuntimeSnapshot } from '../../src/shared/runtime-contract.js';

function createSessionPackSnapshot(overrides: Partial<ReturnType<typeof createDefaultRuntimeSnapshot>['plugins'][number]> = {}) {
  return {
    pluginId: 'session-pack',
    displayName: 'Session Pack',
    version: '1.0.0',
    source: 'built-in' as const,
    capabilities: ['session-read', 'session-action'] as const,
    lifecycle: 'ready' as const,
    health: 'healthy' as const,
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

describe('plugin surfaces', () => {
  it('maps the session pack into the shared shell surfaces with honest availability badges', () => {
    const unknownSnapshot = {
      ...createDefaultRuntimeSnapshot(),
      plugins: [createSessionPackSnapshot()],
    };

    const unknownSurfaces = createPluginSurfaces(unknownSnapshot);
    expect(unknownSurfaces.map((surface) => surface.id)).toEqual([
      'quick-actions',
      'session-status',
      'speedhack',
      'profiles-shortcuts',
      'diagnostics-debug',
    ]);
    expect(unknownSurfaces.find((surface) => surface.id === 'quick-actions')).toMatchObject({ available: true, badge: 'Ready' });
    expect(unknownSurfaces.find((surface) => surface.id === 'speedhack')).toMatchObject({ available: false, badge: 'Unsupported' });

    const activeSnapshot = {
      ...unknownSnapshot,
      session: {
        phase: 'active' as const,
        availability: 'available' as const,
        source: 'host-session-probe' as const,
        message: 'Moonlight session detected.',
        activeSession: { title: 'Steam Deck stream' },
      },
    };

    const activeSurfaces = createPluginSurfaces(activeSnapshot);
    expect(activeSurfaces.find((surface) => surface.id === 'session-status')).toMatchObject({ available: true, badge: 'active' });
    expect(activeSurfaces.find((surface) => surface.id === 'speedhack')).toMatchObject({ available: true, badge: 'Ready' });
  });

  it('renders shared plugin content for speedhack and diagnostics surfaces', () => {
    const snapshot = {
      ...createDefaultRuntimeSnapshot(),
      session: {
        phase: 'active' as const,
        availability: 'available' as const,
        source: 'host-session-probe' as const,
        message: 'Moonlight session detected.',
        activeSession: { title: 'Living Room PC' },
      },
      plugins: [
        createSessionPackSnapshot({
          lastAction: {
            actionId: 'speedhack.toggle',
            status: 'unsupported',
            message: 'Speedhack is not supported by this host runtime yet.',
            timestamp: '2026-04-20T23:00:00.000Z',
          },
        }),
      ],
    };

    const layout = resolveHandheldLayout({ viewportWidth: 1280 });
    const surfaces = createPluginSurfaces(snapshot);
    const speedhackSurface = surfaces.find((surface) => surface.id === 'speedhack');
    const diagnosticsSurface = surfaces.find((surface) => surface.id === 'diagnostics-debug');

    expect(speedhackSurface).toBeDefined();
    expect(diagnosticsSurface).toBeDefined();

    render(
      <div>
        {speedhackSurface ? (
          <PluginSurfaceContent surface={speedhackSurface} state={snapshot} visible degraded={false} layout={layout} />
        ) : null}
        <PluginDiagnosticsSidebar state={snapshot} layout={layout} />
      </div>,
    );

    expect(screen.getAllByText('Speedhack is not supported by this host runtime yet.').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('session-pack')).toBeInTheDocument();
    expect(screen.getByText('speedhack.toggle → unsupported')).toBeInTheDocument();
    expect(screen.getAllByText(/speedhack is not supported by this host runtime yet\./i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders a callable speedhack action surface and reports action outcomes', async () => {
    cleanup();
    const runAction = vi.fn(async () => ({
      status: 'ok' as const,
      message: 'Speedhack toggled for Living Room PC.',
    }));

    const snapshot = {
      ...createDefaultRuntimeSnapshot(),
      session: {
        phase: 'active' as const,
        availability: 'available' as const,
        source: 'host-session-probe' as const,
        message: 'Moonlight session detected.',
        activeSession: { title: 'Living Room PC' },
      },
      plugins: [createSessionPackSnapshot()],
    };

    const layout = resolveHandheldLayout({ viewportWidth: 1280 });
    const surface = createPluginSurfaces(snapshot).find((entry) => entry.id === 'speedhack');

    expect(surface).toBeDefined();

    render(surface ? <PluginSurfaceQuickActions surface={surface} runPluginAction={runAction} /> : null);

    const button = screen.getByRole('button', { name: /run speedhack/i });
    expect(button).toBeEnabled();
    button.click();

    expect(await screen.findByText('Speedhack toggled for Living Room PC.')).toBeInTheDocument();
    expect(runAction).toHaveBeenCalledWith('session-pack', 'speedhack.toggle');
  });

  it('keeps diagnostics inspectable when plugin snapshots are missing', () => {
    const snapshot = createDefaultRuntimeSnapshot();
    const layout = resolveHandheldLayout({ viewportWidth: 640 });

    render(<PluginDiagnosticsSidebar state={snapshot} layout={layout} />);

    expect(screen.getByText('No plugin snapshots published')).toBeInTheDocument();
    expect(screen.getAllByText('missing').length).toBeGreaterThanOrEqual(2);
  });
});
