import type {
  PluginActionContext,
  PluginActionRequest,
  PluginActionResult,
  PluginBootstrapContext,
  PluginDescriptor,
  PluginManifest,
  PluginManifestSurfaceDefinition,
  PluginRuntimeSnapshotEntry,
} from './manifest.js';

const sessionPackSurfaces: readonly PluginManifestSurfaceDefinition[] = [
  {
    id: 'quick-actions',
    label: 'Quick Actions',
    description: 'Controller-ready plugin actions and next-step guidance from the session pack.',
    actionHint: 'Review plugin action readiness before attempting session-aware commands.',
    primaryActionId: null,
  },
  {
    id: 'session-status',
    label: 'Session Status',
    description: 'Host-published Moonlight session state, availability, and shell visibility rules.',
    actionHint: 'Inspect active, inactive, or unknown session context without hiding the shell.',
    primaryActionId: null,
  },
  {
    id: 'speedhack',
    label: 'Speedhack',
    description: 'First-party speedhack surface that reports a real result or an honest unsupported state.',
    actionHint: 'Check the latest speedhack action result before retrying or debugging host support.',
    primaryActionId: 'speedhack.toggle',
  },
  {
    id: 'profiles-shortcuts',
    label: 'Profiles / Shortcuts',
    description: 'Pinned controller shortcuts and profile guidance exposed through the shared plugin boundary.',
    actionHint: 'Keep common session tasks reachable from a predictable controller surface.',
    primaryActionId: null,
  },
  {
    id: 'diagnostics-debug',
    label: 'Diagnostics / Debug',
    description: 'Per-plugin lifecycle, health, and failure details for localizing renderer/runtime issues.',
    actionHint: 'Inspect plugin health, last error, and last action without leaking host-only internals.',
    primaryActionId: null,
  },
];

class SessionPluginInstance {
  constructor(private readonly bootstrapContext: PluginBootstrapContext) {}

  async runAction(request: PluginActionRequest, context: PluginActionContext): Promise<PluginActionResult> {
    if (request.actionId !== 'speedhack.toggle') {
      return {
        status: 'error',
        message: `Unknown action: ${request.actionId}`,
      };
    }

    const session = context.getSessionContext();
    const bootSession = this.bootstrapContext.getSessionContext();
    const effectiveTitle = session.title ?? bootSession.title;

    if (session.phase !== 'active') {
      return {
        status: 'unsupported',
        message: 'Speedhack is unavailable because there is no active Moonlight session.',
      };
    }

    if (context.getCapabilityStatus('speedhack') !== 'ready') {
      return {
        status: 'unsupported',
        message: 'Speedhack is not supported by this host runtime yet.',
      };
    }

    return context.executeSpeedhack({
      session: {
        title: effectiveTitle,
      },
    });
  }
}

const sessionPluginManifest: PluginManifest = {
  id: 'session-pack',
  version: '1.0.0',
  displayName: 'Session Pack',
  description: 'First-party session-aware plugin surfaces for Moonlight status and speedhack entry points.',
  capabilities: ['session-read', 'session-action'],
  surfaces: sessionPackSurfaces,
  actions: [
    {
      id: 'speedhack.toggle',
      title: 'Speedhack',
      description: 'Attempt to apply a session-aware speedhack action or return an honest unsupported result.',
    },
  ],
  async bootstrap(context: PluginBootstrapContext) {
    return new SessionPluginInstance(context);
  },
};

export function createBuiltInPluginDescriptors(): PluginDescriptor[] {
  return [
    {
      manifest: sessionPluginManifest,
      source: 'built-in',
    },
  ];
}

export function createBuiltInFallbackPluginSnapshots(): PluginRuntimeSnapshotEntry[] {
  return createBuiltInPluginDescriptors().map((descriptor) => ({
    pluginId: descriptor.manifest.id,
    displayName: descriptor.manifest.displayName,
    version: descriptor.manifest.version,
    source: descriptor.source,
    capabilities: [...descriptor.manifest.capabilities],
    lifecycle: 'registered',
    health: 'degraded',
    actions: descriptor.manifest.actions.map((action) => ({ ...action })),
    surfaces: descriptor.manifest.surfaces.map((surface) => ({ ...surface })),
    lastError: null,
    lastAction: null,
  }));
}
