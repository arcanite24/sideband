import type { RuntimeSnapshot } from '../shared/runtime-contract.js';
import { createPluginSurfaces } from './components/plugin-surfaces.js';

export const controllerDestinations = [
  'quick-actions',
  'session-status',
  'speedhack',
  'profiles-shortcuts',
  'diagnostics-debug',
] as const;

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

export function createControllerNavigationState(snapshot: RuntimeSnapshot): ControllerNavigationState {
  const destinations = createPluginSurfaces(snapshot).map(toNavigationDestinationState);

  return {
    selected: controllerDestinations[0],
    active: controllerDestinations[0],
    destinations,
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
        selected: controllerDestinations[0],
        active: controllerDestinations[0],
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
    destinations: createPluginSurfaces(snapshot).map(toNavigationDestinationState),
  };
}

function toNavigationDestinationState(destination: ReturnType<typeof createPluginSurfaces>[number]): NavigationDestinationState {
  return {
    id: destination.id as ControllerDestination,
    label: destination.label,
    description: destination.description,
    actionHint: destination.actionHint,
    available: destination.available,
    badge: destination.badge,
  };
}

function getWrappedDestination(current: ControllerDestination, delta: number): ControllerDestination {
  const currentIndex = controllerDestinations.indexOf(current);
  const nextIndex = (currentIndex + delta + controllerDestinations.length) % controllerDestinations.length;
  return controllerDestinations[nextIndex] ?? controllerDestinations[0];
}
