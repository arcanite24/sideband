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
  it('starts on home with home selected and activated', () => {
    const navigation = createControllerNavigationState(buildSnapshot());

    expect(navigation.selected).toBe('home');
    expect(navigation.active).toBe('home');
    expect(navigation.destinations.map((destination) => destination.id)).toEqual([
      'home',
      'session',
      'quick-actions',
      'diagnostics',
    ]);
  });

  it('cycles selected destination with previous and next intents', () => {
    const initial = createControllerNavigationState(buildSnapshot());
    const movedNext = reduceControllerNavigation(initial, 'next');
    const movedPrevious = reduceControllerNavigation(initial, 'previous');

    expect(movedNext.selected).toBe('session');
    expect(movedPrevious.selected).toBe('diagnostics');
  });

  it('activates the selected destination and returns home on back/home', () => {
    const initial = createControllerNavigationState(buildSnapshot());
    const selected = reduceControllerNavigation(initial, 'next');
    const activated = reduceControllerNavigation(selected, 'activate');
    const backedOut = reduceControllerNavigation(activated, 'back');
    const homeReset = reduceControllerNavigation(activated, 'home');

    expect(activated.active).toBe('session');
    expect(backedOut.selected).toBe('home');
    expect(backedOut.active).toBe('home');
    expect(homeReset.selected).toBe('home');
    expect(homeReset.active).toBe('home');
  });

  it('marks session destination unavailable until the snapshot reports an active session', () => {
    const initial = createControllerNavigationState(buildSnapshot());
    const inactiveSession = initial.destinations.find((destination) => destination.id === 'session');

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
    };

    const synced = syncControllerNavigationWithSnapshot(initial, activeSnapshot);
    const activeSession = synced.destinations.find((destination) => destination.id === 'session');

    expect(inactiveSession?.available).toBe(false);
    expect(inactiveSession?.badge).toBe('unknown');
    expect(activeSession?.available).toBe(true);
    expect(activeSession?.badge).toBe('active');
  });
});
