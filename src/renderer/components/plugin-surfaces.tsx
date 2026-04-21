import React from 'react';

import type { PluginActionResult } from '../../plugins/manifest.js';
import type { RuntimePluginSnapshot, RuntimeSnapshot } from '../../shared/runtime-contract.js';
import type { HandheldLayoutState } from '../layout/handheld-layout.js';

export interface PluginSurfaceDefinition {
  id: string;
  pluginId: string;
  label: string;
  description: string;
  actionHint: string;
}

export interface PluginSurfaceState extends PluginSurfaceDefinition {
  available: boolean;
  badge: string;
  plugin: RuntimePluginSnapshot | null;
}

const pluginSurfaceDefinitions: PluginSurfaceDefinition[] = [
  {
    id: 'quick-actions',
    pluginId: 'session-pack',
    label: 'Quick Actions',
    description: 'Controller-ready plugin actions and next-step guidance from the session pack.',
    actionHint: 'Review plugin action readiness before attempting session-aware commands.',
  },
  {
    id: 'session-status',
    pluginId: 'session-pack',
    label: 'Session Status',
    description: 'Host-published Moonlight session state, availability, and shell visibility rules.',
    actionHint: 'Inspect active, inactive, or unknown session context without hiding the shell.',
  },
  {
    id: 'speedhack',
    pluginId: 'session-pack',
    label: 'Speedhack',
    description: 'First-party speedhack surface that reports a real result or an honest unsupported state.',
    actionHint: 'Check the latest speedhack action result before retrying or debugging host support.',
  },
  {
    id: 'profiles-shortcuts',
    pluginId: 'session-pack',
    label: 'Profiles / Shortcuts',
    description: 'Pinned controller shortcuts and profile guidance exposed through the shared plugin boundary.',
    actionHint: 'Keep common session tasks reachable from a predictable controller surface.',
  },
  {
    id: 'diagnostics-debug',
    pluginId: 'session-pack',
    label: 'Diagnostics / Debug',
    description: 'Per-plugin lifecycle, health, and failure details for localizing renderer/runtime issues.',
    actionHint: 'Inspect plugin health, last error, and last action without leaking host-only internals.',
  },
];

export function getPluginSurfaceDefinitions() {
  return pluginSurfaceDefinitions;
}

export function createPluginSurfaces(snapshot: RuntimeSnapshot): PluginSurfaceState[] {
  return pluginSurfaceDefinitions.map((definition) => {
    const plugin = snapshot.plugins.find((entry) => entry.pluginId === definition.pluginId) ?? null;
    return {
      ...definition,
      plugin,
      available: getPluginSurfaceAvailability(definition.id, snapshot, plugin),
      badge: getPluginSurfaceBadge(definition.id, snapshot, plugin),
    };
  });
}

function getPluginSurfaceAvailability(
  id: PluginSurfaceDefinition['id'],
  snapshot: RuntimeSnapshot,
  plugin: RuntimePluginSnapshot | null,
) {
  if (!plugin) {
    return false;
  }

  if (plugin.lifecycle !== 'ready' || plugin.health === 'failed') {
    return false;
  }

  if (id === 'speedhack') {
    return snapshot.session.phase === 'active';
  }

  return true;
}

function getPluginSurfaceBadge(
  id: PluginSurfaceDefinition['id'],
  snapshot: RuntimeSnapshot,
  plugin: RuntimePluginSnapshot | null,
) {
  if (!plugin) {
    return 'Missing';
  }

  if (id === 'speedhack') {
    if (snapshot.session.phase !== 'active') {
      return 'Unsupported';
    }

    return plugin.lastAction?.status === 'unsupported' ? 'Unsupported' : plugin.health === 'healthy' ? 'Ready' : 'Attention';
  }

  if (id === 'session-status') {
    return snapshot.session.phase;
  }

  if (id === 'diagnostics-debug') {
    return plugin.health === 'failed' ? 'Attention' : plugin.lifecycle;
  }

  return plugin.health === 'healthy' ? 'Ready' : 'Attention';
}

export interface PluginSurfaceContentProps {
  surface: PluginSurfaceState;
  state: RuntimeSnapshot;
  visible: boolean;
  degraded: boolean;
  layout: HandheldLayoutState;
  runPluginAction?: (pluginId: string, actionId: string) => Promise<PluginActionResult>;
}

export function PluginSurfaceContent({ surface, state, visible, degraded, layout, runPluginAction }: PluginSurfaceContentProps) {
  const cardColumns = layout.mode === 'compact' ? 1 : 3;
  const plugin = surface.plugin;
  const lastActionMessage = plugin?.lastAction?.message ?? 'No plugin actions have been run yet.';
  const lastError = plugin?.lastError ?? 'None recorded';

  switch (surface.id) {
    case 'session-status':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          <MetricCard label="Session context" value={getSessionContextLabel(state)} />
          <MetricCard label="Availability" value={state.session.availability} />
          <MetricCard label="Visibility rule" value={getVisibilityRule(state)} />
          <MetricCard label="Current title" value={state.session.activeSession?.title ?? 'No active session title available'} />
          <MetricCard label="Plugin health" value={plugin?.health ?? 'missing'} />
          <MetricCard label="Host message" value={state.session.message} />
        </div>
      );
    case 'speedhack':
      return (
        <div style={{ display: 'grid', gap: '16px' }}>
          <PluginSurfaceQuickActions surface={surface} runPluginAction={runPluginAction} />
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
            <MetricCard label="Action" value={plugin?.actions.find((action) => action.id === 'speedhack.toggle')?.title ?? 'Speedhack'} />
            <MetricCard label="Result" value={plugin?.lastAction?.status ?? (state.session.phase === 'active' ? 'ready to evaluate' : 'unsupported')} />
            <MetricCard label="Last action message" value={lastActionMessage} />
            <MetricCard label="Session gate" value={state.session.phase === 'active' ? 'Active session present' : 'No active session available'} />
            <MetricCard label="Shell posture" value={visible ? 'Surface mounted inside live shell' : 'Surface remains inspectable while shell is parked'} />
            <MetricCard label="Failure posture" value={degraded ? 'Keep unsupported/error state visible for debugging.' : 'Show honest result without crashing the host.'} />
          </div>
        </div>
      );
    case 'profiles-shortcuts':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          {getProfilesShortcutCards(state).map((card) => (
            <MetricCard key={card.label} label={card.label} value={card.value} />
          ))}
        </div>
      );
    case 'diagnostics-debug':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          <MetricCard label="Plugin id" value={plugin?.pluginId ?? surface.pluginId} />
          <MetricCard label="Lifecycle" value={plugin?.lifecycle ?? 'missing'} />
          <MetricCard label="Health" value={plugin?.health ?? 'missing'} />
          <MetricCard label="Last error" value={lastError} />
          <MetricCard label="Last action" value={plugin?.lastAction?.actionId ?? 'No action recorded'} />
          <MetricCard label="Last action result" value={lastActionMessage} />
        </div>
      );
    case 'quick-actions':
    default:
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          {getQuickActionCards(state, plugin, visible, degraded).map((card) => (
            <MetricCard key={card.label} label={card.label} value={card.value} />
          ))}
        </div>
      );
  }
}

export interface PluginSurfaceQuickActionsProps {
  surface: PluginSurfaceState;
  runPluginAction?: (pluginId: string, actionId: string) => Promise<PluginActionResult>;
}

export function PluginSurfaceQuickActions({ surface, runPluginAction }: PluginSurfaceQuickActionsProps) {
  const [pending, setPending] = React.useState(false);
  const [localResult, setLocalResult] = React.useState<PluginActionResult | null>(null);
  const action = surface.plugin?.actions.find((entry) => entry.id === 'speedhack.toggle') ?? null;
  const actionState = localResult ?? surface.plugin?.lastAction ?? null;
  const disabled = !surface.available || !action || !runPluginAction || pending;

  async function handleRun() {
    if (!action || !runPluginAction || pending) {
      return;
    }

    setPending(true);
    try {
      const result = await runPluginAction(surface.pluginId, action.id);
      setLocalResult(result);
    } catch (error) {
      setLocalResult({
        status: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-label={`${surface.label} actions`}
      style={{
        borderRadius: '16px',
        padding: '16px',
        background: 'rgba(8, 15, 27, 0.82)',
        boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.12)',
        display: 'grid',
        gap: '12px',
      }}
    >
      <div>
        <div style={{ color: '#8ea4c8', fontSize: '0.76rem', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Action control</div>
        <div style={{ marginTop: '8px', lineHeight: 1.5, color: '#d8e2f4' }}>
          {action?.description ?? 'No executable speedhack action is registered for this plugin.'}
        </div>
      </div>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => {
            void handleRun();
          }}
          disabled={disabled}
          aria-label="Run speedhack"
          style={{
            borderRadius: '999px',
            border: 'none',
            padding: '10px 16px',
            background: disabled ? 'rgba(146, 167, 216, 0.18)' : 'rgba(82, 122, 255, 0.88)',
            color: disabled ? '#8ea4c8' : '#f6f7fb',
            cursor: disabled ? 'not-allowed' : 'pointer',
            fontWeight: 600,
          }}
        >
          {pending ? 'Running…' : 'Run Speedhack'}
        </button>
        <span style={{ color: surface.available ? '#bcf0cf' : '#ffd79b', lineHeight: 1.5 }}>
          {surface.available ? 'Action path ready to evaluate.' : 'Action is gated until the host publishes an active session.'}
        </span>
      </div>
      <div style={{ color: actionState?.status === 'error' ? '#ffb5b5' : actionState?.status === 'unsupported' ? '#ffd79b' : '#bcf0cf', lineHeight: 1.5 }}>
        {actionState?.message ?? 'No action result recorded yet.'}
      </div>
    </section>
  );
}

export interface PluginDiagnosticsSidebarProps {
  state: RuntimeSnapshot;
  layout: HandheldLayoutState;
}

export function PluginDiagnosticsSidebar({ state, layout }: PluginDiagnosticsSidebarProps) {
  const plugins = state.plugins.length > 0 ? state.plugins : [null];

  return (
    <aside
      aria-label="runtime diagnostics sidebar"
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${layout.diagnosticsColumns}, minmax(0, 1fr))`,
        gap: '16px',
      }}
    >
      <DiagnosticPanel title="Session status">
        <DiagnosticRow label="Phase" value={state.session.phase} tone={state.session.phase === 'active' ? 'ready' : 'blocked'} />
        <DiagnosticRow label="Availability" value={state.session.availability} tone={state.session.availability === 'available' ? 'ready' : 'warming'} />
        <DiagnosticRow label="Current context" value={getSessionContextLabel(state)} />
        <DiagnosticRow label="Message" value={state.session.message} tone={state.session.phase === 'active' ? 'ready' : 'warming'} />
      </DiagnosticPanel>

      {plugins.map((plugin, index) => (
        <DiagnosticPanel key={plugin?.pluginId ?? `plugin-missing-${index}`} title={plugin ? `${plugin.displayName} diagnostics` : 'Plugin diagnostics'}>
          <DiagnosticRow label="Plugin id" value={plugin?.pluginId ?? 'No plugin snapshots published'} tone={plugin ? 'ready' : 'blocked'} />
          <DiagnosticRow label="Lifecycle" value={plugin?.lifecycle ?? 'missing'} tone={plugin?.lifecycle === 'ready' ? 'ready' : plugin ? 'warming' : 'blocked'} />
          <DiagnosticRow label="Health" value={plugin?.health ?? 'missing'} tone={plugin?.health === 'healthy' ? 'ready' : plugin ? 'blocked' : 'blocked'} />
          <DiagnosticRow label="Last error" value={plugin?.lastError ?? 'No current error'} tone={plugin?.lastError ? 'blocked' : 'ready'} />
          <DiagnosticRow
            label="Last action"
            value={plugin?.lastAction ? `${plugin.lastAction.actionId} → ${plugin.lastAction.status}` : 'No action recorded'}
            tone={plugin?.lastAction?.status === 'error' ? 'blocked' : plugin?.lastAction?.status === 'unsupported' ? 'warming' : 'ready'}
          />
        </DiagnosticPanel>
      ))}
    </aside>
  );
}

function getSessionContextLabel(state: RuntimeSnapshot) {
  if (state.session.phase === 'active') {
    return 'Moonlight session detected';
  }

  if (state.session.phase === 'inactive') {
    return 'No active Moonlight session';
  }

  return 'Moonlight session context unavailable';
}

function getVisibilityRule(state: RuntimeSnapshot) {
  if (state.session.phase === 'active') {
    return 'Show session details in-band while keeping diagnostics visible.';
  }

  if (state.session.phase === 'inactive') {
    return 'Preserve shell navigation and present inactive state honestly.';
  }

  return 'Do not hide the shell when session context is unknown or unavailable.';
}

function getQuickActionCards(
  state: RuntimeSnapshot,
  plugin: RuntimePluginSnapshot | null,
  visible: boolean,
  degraded: boolean,
) {
  const speedhackAction = plugin?.actions.find((action) => action.id === 'speedhack.toggle');

  return [
    {
      label: 'Primary action',
      value: visible ? 'Press A to stay in the current plugin surface.' : 'Use the summon chord (L3 + R3) to reopen the shell.',
    },
    {
      label: 'Navigation',
      value: state.overlay.focused
        ? 'Use D-pad left/right to move between plugin surfaces.'
        : 'Focus hooks are degraded, so keep plugin diagnostics visible while testing.',
    },
    {
      label: 'Session gate',
      value: state.session.phase === 'active'
        ? 'Session-aware actions can inspect the current Moonlight context.'
        : 'Session-aware actions stay limited until Moonlight context is active.',
    },
    {
      label: 'Pinned action',
      value: speedhackAction?.description ?? 'No controller actions are published yet.',
    },
    {
      label: 'Plugin status',
      value: plugin ? `${plugin.displayName} is ${plugin.lifecycle} / ${plugin.health}.` : 'Session pack is missing from the runtime snapshot.',
    },
    {
      label: 'Degraded mode',
      value: degraded
        ? 'Keep retry-aware diagnostics visible instead of hiding the shell.'
        : 'Host and plugin surfaces are healthy enough for inspection.',
    },
  ];
}

function getProfilesShortcutCards(state: RuntimeSnapshot) {
  return [
    {
      label: 'Summon shortcut',
      value: 'L3 + R3 opens the handheld helper shell.',
    },
    {
      label: 'Home shortcut',
      value: 'Press H to jump back to the first plugin surface.',
    },
    {
      label: 'Back shortcut',
      value: 'Press Escape to leave the current plugin surface and return home.',
    },
    {
      label: 'Selection profile',
      value: state.overlay.focused ? 'Focused shell profile active.' : 'Fallback profile active while focus hooks are degraded.',
    },
    {
      label: 'Session profile',
      value: state.session.phase === 'active' ? 'Session-aware profile available.' : 'General shell profile remains visible without session context.',
    },
    {
      label: 'Diagnostics route',
      value: 'Use Diagnostics / Debug to inspect plugin lifecycle and last action state.',
    },
  ];
}

interface MetricCardProps {
  label: string;
  value: string;
}

function MetricCard({ label, value }: MetricCardProps) {
  return (
    <div
      style={{
        borderRadius: '16px',
        padding: '14px 16px',
        background: 'rgba(10, 18, 31, 0.72)',
        boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.14)',
      }}
    >
      <div style={{ color: '#8ea4c8', fontSize: '0.76rem', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ marginTop: '10px', fontSize: '0.98rem', lineHeight: 1.45, fontVariantNumeric: 'tabular-nums', textWrap: 'pretty' }}>{value}</div>
    </div>
  );
}

interface DiagnosticPanelProps {
  title: string;
  children: React.ReactNode;
}

function DiagnosticPanel({ title, children }: DiagnosticPanelProps) {
  return (
    <section
      aria-label={title}
      style={{
        borderRadius: '18px',
        padding: '18px',
        background: 'rgba(8, 15, 27, 0.82)',
        boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.12)',
      }}
    >
      <h2 style={{ margin: 0, fontSize: '1rem' }}>{title}</h2>
      <div style={{ display: 'grid', gap: '12px', marginTop: '14px' }}>{children}</div>
    </section>
  );
}

interface DiagnosticRowProps {
  label: string;
  value: string;
  tone?: 'warming' | 'ready' | 'blocked' | 'standby';
}

function DiagnosticRow({ label, value, tone = 'warming' }: DiagnosticRowProps) {
  const colors = {
    standby: '#b7c7e3',
    warming: '#d8e2f4',
    ready: '#bcf0cf',
    blocked: '#ffb5b5',
  }[tone];

  return (
    <div>
      <div style={{ color: '#8ea4c8', fontSize: '0.76rem', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ marginTop: '6px', color: colors, lineHeight: 1.5, textWrap: 'pretty' }}>{value}</div>
    </div>
  );
}
