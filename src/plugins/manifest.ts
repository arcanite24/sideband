export type PluginCapability = 'session-read' | 'session-action';
export type PluginHealth = 'healthy' | 'degraded' | 'failed';
export type PluginLifecyclePhase = 'registered' | 'bootstrapping' | 'ready' | 'bootstrap-failed';
export type PluginActionStatus = 'ok' | 'unsupported' | 'error';
export type PluginSurfaceId =
  | 'quick-actions'
  | 'session-status'
  | 'speedhack'
  | 'profiles-shortcuts'
  | 'diagnostics-debug';

export interface PluginManifestActionDefinition {
  id: string;
  title: string;
  description: string;
}

export interface PluginManifestSurfaceDefinition {
  id: PluginSurfaceId;
  label: string;
  description: string;
  actionHint: string;
  primaryActionId?: string | null;
}

export interface PluginManifest {
  id: string;
  version: string;
  displayName: string;
  description: string;
  capabilities: readonly PluginCapability[];
  actions: readonly PluginManifestActionDefinition[];
  surfaces: readonly PluginManifestSurfaceDefinition[];
  bootstrap(context: PluginBootstrapContext): Promise<PluginInstance>;
}

export interface PluginActionRequest {
  actionId: string;
}

export interface PluginActionResult {
  status: PluginActionStatus;
  message: string;
}

export interface PluginActionContext {
  getSessionContext(): PluginSessionContext;
  getCapabilityStatus(capability: 'speedhack'): PluginCapabilityStatus;
  executeSpeedhack(input: PluginSpeedhackRequest): Promise<PluginActionResult>;
}

export interface PluginSessionContext {
  phase: 'unknown' | 'inactive' | 'active';
  availability: 'unavailable' | 'degraded' | 'available';
  title: string | null;
}

export type PluginCapabilityStatus = 'ready' | 'unsupported';

export interface PluginSpeedhackRequest {
  session: {
    title: string | null;
  };
}

export interface PluginBootstrapContext {
  getSessionContext(): PluginSessionContext;
}

export interface PluginInstance {
  runAction(request: PluginActionRequest, context: PluginActionContext): Promise<PluginActionResult>;
}

export interface PluginDescriptor {
  manifest: PluginManifest;
  source: 'built-in';
}

export interface PluginActionSnapshot {
  actionId: string;
  status: PluginActionStatus;
  message: string;
  timestamp: string;
}

export interface PluginRuntimeSnapshotEntry {
  pluginId: string;
  displayName: string;
  version: string;
  source: 'built-in';
  capabilities: readonly PluginCapability[];
  lifecycle: PluginLifecyclePhase;
  health: PluginHealth;
  actions: readonly PluginManifestActionDefinition[];
  surfaces: readonly PluginManifestSurfaceDefinition[];
  lastError: string | null;
  lastAction: PluginActionSnapshot | null;
}
