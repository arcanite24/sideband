import type {
  PluginActionContext,
  PluginActionRequest,
  PluginActionResult,
  PluginBootstrapContext,
  PluginDescriptor,
  PluginManifest,
} from './manifest.js';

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
