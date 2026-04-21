import React from 'react';

import type { RuntimeSnapshot } from '../../shared/runtime-contract.js';
import type { ControllerNavigationState, NavigationDestinationState } from '../controller-navigation.js';
import type { HandheldLayoutState } from '../layout/handheld-layout.js';

export interface ControllerShellProps {
  state: RuntimeSnapshot;
  visible: boolean;
  degraded: boolean;
  navigation: ControllerNavigationState;
  layout: HandheldLayoutState;
}

const statusToneByPhase = {
  idle: 'standby',
  starting: 'warming',
  running: 'ready',
  'startup-failed': 'blocked',
} as const;

const summonLabelByPhase: Record<RuntimeSnapshot['summon']['phase'], string> = {
  idle: 'Awaiting summon chord',
  pending: 'Summon requested',
  summoned: 'Overlay live',
  failed: 'Summon failed',
};

export function ControllerShell({ state, visible, degraded, navigation, layout }: ControllerShellProps) {
  const activeDestination = navigation.destinations.find((destination) => destination.id === navigation.active) ?? navigation.destinations[0];
  const sessionCopy = getSessionCopy(state);
  const actionHints = getActionHints(state);
  const lastError = state.summon.error ?? state.lifecycle.lastFailure;

  return (
    <section
      aria-label="controller shell"
      data-layout-mode={layout.mode}
      data-layout-shell-columns={layout.shellColumns}
      data-layout-destination-columns={String(layout.destinationColumns)}
      style={{
        width: 'min(100%, 920px)',
        borderRadius: layout.mode === 'compact' ? '26px' : '32px',
        padding: layout.mode === 'compact' ? '14px' : '18px',
        background: 'linear-gradient(180deg, rgba(7, 14, 28, 0.94), rgba(9, 18, 34, 0.88))',
        boxShadow: '0 20px 70px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
      }}
    >
      <div
        style={{
          borderRadius: '22px',
          padding: layout.mode === 'compact' ? '18px' : '24px',
          background: 'linear-gradient(160deg, rgba(11, 24, 44, 0.95), rgba(7, 14, 27, 0.88))',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 8px 24px rgba(4, 9, 19, 0.28)',
        }}
      >
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '16px',
            alignItems: 'flex-start',
            flexDirection: layout.stackedStatus ? 'column' : 'row',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <p
              style={{
                margin: 0,
                textTransform: 'uppercase',
                letterSpacing: '0.18em',
                fontSize: '0.72rem',
                color: '#8ea4c8',
              }}
            >
              Handheld Helper
            </p>
            <h1
              style={{
                margin: '8px 0 0',
                fontSize: layout.mode === 'compact' ? '1.9rem' : 'clamp(1.7rem, 3vw, 2.6rem)',
                lineHeight: 1,
                textWrap: 'balance',
              }}
            >
              Controller-first shell
            </h1>
            <p style={{ margin: '12px 0 0', color: '#cbd9f3', maxWidth: '32rem', lineHeight: 1.5 }}>
              Traverse handheld overlay surfaces without hover-only UI. Selection is explicit, diagnostics stay visible,
              and session state remains honest even when Moonlight context is limited.
            </p>
          </div>

          <div
            aria-label="runtime status chips"
            style={{
              display: 'grid',
              gridTemplateColumns: layout.stackedStatus ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, max-content))',
              justifyContent: layout.stackedStatus ? 'stretch' : 'flex-end',
              gap: '10px',
              width: layout.stackedStatus ? '100%' : 'auto',
            }}
          >
            <StatusChip label="Lifecycle" value={state.lifecycle.phase} tone={statusToneByPhase[state.lifecycle.phase]} />
            <StatusChip label="Summon" value={state.summon.phase} tone={state.summon.phase === 'failed' ? 'blocked' : 'warming'} />
            <StatusChip label="Session" value={state.session.phase} tone={state.session.phase === 'active' ? 'ready' : 'blocked'} />
            <StatusChip label="Focus" value={state.overlay.focused ? 'focused' : 'degraded'} tone={state.overlay.focused ? 'ready' : 'blocked'} />
          </div>
        </header>

        <section
          aria-label="controller navigation destinations"
          style={{
            marginTop: '22px',
            display: 'grid',
            gridTemplateColumns: `repeat(${layout.destinationColumns}, minmax(0, 1fr))`,
            gap: '12px',
          }}
        >
          {navigation.destinations.map((destination) => (
            <DestinationCard
              key={destination.id}
              destination={destination}
              selected={destination.id === navigation.selected}
              active={destination.id === navigation.active}
            />
          ))}
        </section>

        <div
          style={{
            marginTop: '22px',
            display: 'grid',
            gridTemplateColumns: layout.shellColumns === 'single' ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)',
            gap: '16px',
          }}
        >
          <article
            aria-label={`${activeDestination?.label ?? 'Home'} panel`}
            style={{
              minHeight: `${layout.panelMinHeight}px`,
              borderRadius: '18px',
              padding: layout.mode === 'compact' ? '18px' : '22px',
              background: visible
                ? 'linear-gradient(155deg, rgba(67, 102, 214, 0.18), rgba(12, 23, 42, 0.9) 58%)'
                : 'linear-gradient(155deg, rgba(120, 132, 160, 0.08), rgba(12, 23, 42, 0.84) 58%)',
              boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.15)',
              display: 'grid',
              gap: '18px',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: '40px',
                padding: '0 14px',
                borderRadius: '999px',
                background: degraded ? 'rgba(255, 116, 116, 0.16)' : 'rgba(86, 184, 124, 0.14)',
                color: degraded ? '#ffb4b4' : '#bcf0cf',
                fontSize: '0.9rem',
                width: 'fit-content',
              }}
            >
              {visible ? 'Summoned shell surface mounted' : 'Shell parked and waiting'}
            </div>

            <div>
              <p style={{ margin: 0, color: '#8ea4c8', textTransform: 'uppercase', letterSpacing: '0.12em', fontSize: '0.72rem' }}>
                Selected destination
              </p>
              <h2 style={{ margin: '8px 0 0', fontSize: layout.mode === 'compact' ? '1.55rem' : '1.8rem' }}>{activeDestination?.label}</h2>
              <p style={{ margin: '10px 0 0', color: '#dbe5f7', lineHeight: 1.55, maxWidth: '34rem' }}>
                {activeDestination?.description}
              </p>
              <p style={{ margin: '12px 0 0', color: '#9eb1d2', lineHeight: 1.55 }}>
                {activeDestination?.actionHint}
              </p>
            </div>

            {renderActivePanel(activeDestination?.id ?? 'home', state, sessionCopy, actionHints, layout)}
          </article>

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
              <DiagnosticRow label="Current context" value={sessionCopy.context} />
              <DiagnosticRow label="Message" value={state.session.message} tone={state.session.phase === 'active' ? 'ready' : 'warming'} />
            </DiagnosticPanel>

            <DiagnosticPanel title="Runtime diagnostics">
              <DiagnosticRow label="Lifecycle" value={state.lifecycle.phase} tone={statusToneByPhase[state.lifecycle.phase]} />
              <DiagnosticRow label="Lifecycle message" value={state.lifecycle.message} tone={statusToneByPhase[state.lifecycle.phase]} />
              <DiagnosticRow label="Last failure" value={state.lifecycle.lastFailure ?? 'None recorded'} tone={state.lifecycle.lastFailure ? 'blocked' : 'ready'} />
              <DiagnosticRow label="Summon" value={summonLabelByPhase[state.summon.phase]} tone={state.summon.phase === 'failed' ? 'blocked' : 'warming'} />
              <DiagnosticRow label="Last source" value={state.summon.lastSource ?? 'No summon attempts yet'} />
              <DiagnosticRow label="Last error" value={lastError ?? 'No current error'} tone={lastError ? 'blocked' : 'ready'} />
            </DiagnosticPanel>
          </aside>
        </div>
      </div>
    </section>
  );
}

function renderActivePanel(
  destination: ControllerNavigationState['active'],
  state: RuntimeSnapshot,
  sessionCopy: ReturnType<typeof getSessionCopy>,
  actionHints: string[],
  layout: HandheldLayoutState,
) {
  const cardColumns = layout.mode === 'compact' ? 1 : 3;

  switch (destination) {
    case 'session':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          <MetricCard label="Session context" value={sessionCopy.context} />
          <MetricCard label="Visibility rule" value={sessionCopy.visibilityRule} />
          <MetricCard label="Active title" value={state.session.activeSession?.title ?? 'No active session title available'} />
        </div>
      );
    case 'quick-actions':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          {actionHints.map((hint) => (
            <MetricCard key={hint} label="Action hint" value={hint} />
          ))}
        </div>
      );
    case 'diagnostics':
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          <MetricCard label="Runtime phase" value={state.lifecycle.phase} />
          <MetricCard label="Last summon result" value={summonLabelByPhase[state.summon.phase]} />
          <MetricCard label="Chord source" value={state.summon.lastSource ?? 'Waiting for L3 + R3'} />
          <MetricCard label="Focus state" value={state.overlay.focused ? 'Focusable and frontmost' : 'Rendered but not focused'} />
        </div>
      );
    case 'home':
    default:
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cardColumns}, minmax(0, 1fr))`, gap: '12px' }}>
          <MetricCard label="Runtime message" value={state.lifecycle.message} />
          <MetricCard label="Session summary" value={sessionCopy.summary} />
          <MetricCard label="Primary action" value={actionHints[0] ?? 'Keep the shell available and visible.'} />
        </div>
      );
  }
}

function getSessionCopy(state: RuntimeSnapshot) {
  if (state.session.phase === 'active') {
    return {
      context: 'Moonlight session detected',
      summary: state.session.activeSession?.title ?? 'Active session available',
      visibilityRule: 'Show session details in-band while keeping diagnostics visible.',
    };
  }

  if (state.session.phase === 'inactive') {
    return {
      context: 'No active Moonlight session',
      summary: 'Session-specific panels remain limited but the shell stays usable.',
      visibilityRule: 'Preserve shell navigation and present inactive state honestly.',
    };
  }

  return {
    context: 'Moonlight session context unavailable',
    summary: 'Detection support is limited in this environment, but shell navigation remains available.',
    visibilityRule: 'Do not hide the shell when session context is unknown or unavailable.',
  };
}

function getActionHints(state: RuntimeSnapshot) {
  const hints = [
    state.summon.phase === 'summoned' ? 'Press A to stay in the current destination.' : 'Use the summon chord (L3 + R3) to reopen the shell.',
    state.overlay.focused ? 'Use D-pad left/right to move selection between destinations.' : 'Focus hooks are degraded here, so keep diagnostics visible while testing.',
  ];

  if (state.session.phase === 'active') {
    hints.push('Review the active session panel before launching session-aware actions.');
  } else {
    hints.push('Session-aware actions stay limited until Moonlight context is active.');
  }

  return hints;
}

interface DestinationCardProps {
  destination: NavigationDestinationState;
  selected: boolean;
  active: boolean;
}

function DestinationCard({ destination, selected, active }: DestinationCardProps) {
  return (
    <section
      aria-label={destination.label}
      data-destination-id={destination.id}
      data-destination-selected={selected ? 'true' : 'false'}
      data-destination-active={active ? 'true' : 'false'}
      data-destination-available={destination.available ? 'true' : 'false'}
      style={{
        borderRadius: '18px',
        padding: '16px',
        background: active
          ? 'rgba(82, 122, 255, 0.2)'
          : selected
            ? 'rgba(146, 167, 216, 0.18)'
            : 'rgba(8, 15, 27, 0.82)',
        boxShadow: selected
          ? 'inset 0 0 0 2px rgba(154, 185, 255, 0.55)'
          : 'inset 0 0 0 1px rgba(146, 167, 216, 0.12)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem' }}>{destination.label}</h3>
          <p style={{ margin: '8px 0 0', color: '#cbd9f3', lineHeight: 1.45 }}>{destination.description}</p>
        </div>
        <span
          style={{
            borderRadius: '999px',
            padding: '6px 10px',
            background: destination.available ? 'rgba(86, 184, 124, 0.15)' : 'rgba(255, 197, 82, 0.14)',
            color: destination.available ? '#bcf0cf' : '#ffd79b',
            whiteSpace: 'nowrap',
            fontSize: '0.78rem',
          }}
        >
          {destination.badge}
        </span>
      </div>
      <p style={{ margin: '12px 0 0', color: '#8ea4c8', lineHeight: 1.45 }}>{destination.actionHint}</p>
    </section>
  );
}

interface StatusChipProps {
  label: string;
  value: string;
  tone: 'standby' | 'warming' | 'ready' | 'blocked';
}

function StatusChip({ label, value, tone }: StatusChipProps) {
  const palette = {
    standby: { bg: 'rgba(141, 163, 202, 0.12)', fg: '#b7c7e3' },
    warming: { bg: 'rgba(255, 197, 82, 0.14)', fg: '#ffd79b' },
    ready: { bg: 'rgba(86, 184, 124, 0.15)', fg: '#bcf0cf' },
    blocked: { bg: 'rgba(255, 116, 116, 0.15)', fg: '#ffb5b5' },
  }[tone];

  return (
    <div
      style={{
        minHeight: '40px',
        minWidth: '120px',
        padding: '9px 14px',
        borderRadius: '999px',
        background: palette.bg,
        color: palette.fg,
        display: 'grid',
        gap: '2px',
      }}
    >
      <span style={{ fontSize: '0.68rem', letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.8 }}>
        {label}
      </span>
      <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>{value}</span>
    </div>
  );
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
