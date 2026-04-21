import type { RuntimeSnapshot } from '../shared/runtime-contract.js';

export const controllerDestinations = ['home', 'session', 'quick-actions', 'diagnostics'] as const;

export type ControllerDestination = (typeof controllerDestinations)[number];

export type ControllerIntent = 'previous' | 'next' | 'activate' | 'back' | 'home';

export interface NavigationDestinationDefinition {
  id: ControllerDestination;
  label: string;
  description: string;
  actionHint: string;
}

export interface NavigationDestinationState extends NavigationDestinationDefinition {
  available: boolean;
  badge: string;
}

export interface ControllerNavigationState {
  selected: ControllerDestination;
  active: ControllerDestination;
  destinations: NavigationDestinationState[];
}

const destinationDefinitions: NavigationDestinationDefinition[] = [
  {
    id: 'home',
    label: 'Home',
    description: 'Top-level handheld shell overview and status.',
    actionHint: 'Review shell readiness and current focus availability.',
  },
  {
    id: 'session',
    label: 'Session Status',
    description: 'Moonlight session context and honest availability messaging.',
    actionHint: 'Inspect active, inactive, or unknown session context.',
  },
  {
    id: 'quick-actions',
    label: 'Quick Actions',
    description: 'Controller-facing next steps and summon guidance.',
    actionHint: 'Use the summon chord or review degraded runtime hints.',
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    description: 'Startup and summon inspection surfaces for the live boundary.',
    actionHint: 'Audit lifecycle, summon, and host degradation signals.',
  },
];

export function createControllerNavigationState(snapshot: RuntimeSnapshot): ControllerNavigationState {
  return {
    selected: 'home',
    active: 'home',
    destinations: destinationDefinitions.map((definition) => ({
      ...definition,
      available: isDestinationAvailable(definition.id, snapshot),
      badge: getDestinationBadge(definition.id, snapshot),
    })),
  };
}

export function reduceControllerNavigation(
  state: ControllerNavigationState,
  intent: ControllerIntent,
): ControllerNavigationState {
  switch (intent) {
    case 'previous':
      return {
        ...state,
        selected: getWrappedDestination(state.selected, -1),
      };
    case 'next':
      return {
        ...state,
        selected: getWrappedDestination(state.selected, 1),
      };
    case 'activate':
      return {
        ...state,
        active: state.selected,
      };
    case 'back':
    case 'home':
      return {
        ...state,
        selected: 'home',
        active: 'home',
      };
    default:
      return state;
  }
}

export function syncControllerNavigationWithSnapshot(
  state: ControllerNavigationState,
  snapshot: RuntimeSnapshot,
): ControllerNavigationState {
  return {
    ...state,
    destinations: destinationDefinitions.map((definition) => ({
      ...definition,
      available: isDestinationAvailable(definition.id, snapshot),
      badge: getDestinationBadge(definition.id, snapshot),
    })),
  };
}

function getWrappedDestination(current: ControllerDestination, delta: number): ControllerDestination {
  const currentIndex = controllerDestinations.indexOf(current);
  const nextIndex = (currentIndex + delta + controllerDestinations.length) % controllerDestinations.length;
  return controllerDestinations[nextIndex] ?? 'home';
}

function isDestinationAvailable(destination: ControllerDestination, snapshot: RuntimeSnapshot) {
  if (destination !== 'session') {
    return true;
  }

  return snapshot.session.phase === 'active';
}

function getDestinationBadge(destination: ControllerDestination, snapshot: RuntimeSnapshot) {
  switch (destination) {
    case 'home':
      return snapshot.overlay.focused ? 'Focused' : 'Degraded';
    case 'session':
      return snapshot.session.phase;
    case 'quick-actions':
      return snapshot.summon.phase === 'failed' ? 'Retry aware' : 'Ready';
    case 'diagnostics':
      return snapshot.lifecycle.phase === 'startup-failed' ? 'Attention' : 'Visible';
    default:
      return 'Visible';
  }
}
