import { describe, expect, it } from 'vitest';

import { createDefaultRuntimeSnapshot } from '../../src/shared/runtime-contract.js';
import {
  createControllerNavigationState,
  reduceControllerNavigation,
  syncControllerNavigationWithSnapshot,
} from '../../src/renderer/controller-navigation.js';

function buildSnapshot() {
  return createDefaultRuntimeSnapshot();
}

describe('controller navigation', () => {
  it('starts on quick actions with plugin surfaces selected and activated', () => {
    const navigation = createControllerNavigationState(buildSnapshot());

    expect(navigation.selected).toBe('quick-actions');
    expect(navigation.active).toBe('quick-actions');
    expect(navigation.destinations.map((destination) => destination.id)).toEqual([
      'quick-actions',
      'session-status',
      'speedhack',
      'profiles-shortcuts',
      'diagnostics-debug',
    ]);
  });

  it('cycles selected destination with previous and next intents', () => {
    const initial = createControllerNavigationState(buildSnapshot());
    const movedNext = reduceControllerNavigation(initial, 'next');
    const movedPrevious = reduceControllerNavigation(initial, 'previous');

    expect(movedNext.selected).toBe('session-status');
    expect(movedPrevious.selected).toBe('diagnostics-debug');
  });

  it('activates the selected destination and returns to quick actions on back/home', () => {
    const initial = createControllerNavigationState(buildSnapshot());
    const selected = reduceControllerNavigation(reduceControllerNavigation(initial, 'next'), 'next');
    const activated = reduceControllerNavigation(selected, 'activate');
    const backedOut = reduceControllerNavigation(activated, 'back');
    const homeReset = reduceControllerNavigation(activated, 'home');

    expect(activated.active).toBe('speedhack');
    expect(backedOut.selected).toBe('quick-actions');
    expect(backedOut.active).toBe('quick-actions');
    expect(homeReset.selected).toBe('quick-actions');
    expect(homeReset.active).toBe('quick-actions');
  });

  it('keeps shell surfaces visible for unknown sessions while exposing speedhack as unsupported until active', () => {
    const initial = createControllerNavigationState(buildSnapshot());
    const unknownSession = initial.destinations.find((destination) => destination.id === 'speedhack');
    const sessionStatus = initial.destinations.find((destination) => destination.id === 'session-status');

    const activeSnapshot = {
      ...buildSnapshot(),
      session: {
        phase: 'active' as const,
        availability: 'available' as const,
        source: 'host-session-probe' as const,
        message: 'Moonlight session detected.',
        activeSession: {
          title: 'Cloud session',
        },
      },
      plugins: [
        {
          pluginId: 'session-pack',
          displayName: 'Session Pack',
          version: '1.0.0',
          source: 'built-in' as const,
          capabilities: ['session-read', 'session-action'] as const,
          lifecycle: 'ready' as const,
          health: 'healthy' as const,
          actions: [{ id: 'speedhack.toggle', title: 'Speedhack', description: 'Toggle speedhack.' }],
          lastError: null,
          lastAction: null,
        },
      ],
    };

    const synced = syncControllerNavigationWithSnapshot(initial, activeSnapshot);
    const activeSpeedhack = synced.destinations.find((destination) => destination.id === 'speedhack');
    const activeSession = synced.destinations.find((destination) => destination.id === 'session-status');

    expect(sessionStatus?.available).toBe(false);
    expect(sessionStatus?.badge).toBe('Missing');
    expect(unknownSession?.available).toBe(false);
    expect(unknownSession?.badge).toBe('Missing');
    expect(activeSession?.available).toBe(true);
    expect(activeSession?.badge).toBe('active');
    expect(activeSpeedhack?.available).toBe(true);
    expect(activeSpeedhack?.badge).toBe('Ready');
  });
});
