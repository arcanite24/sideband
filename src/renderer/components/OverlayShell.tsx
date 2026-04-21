import React, { useEffect, useMemo, useRef } from 'react';

import type { RuntimeSnapshot } from '../../shared/runtime-contract.js';

export interface OverlayShellProps {
  state: RuntimeSnapshot;
  visible: boolean;
  fallbackState?: RuntimeSnapshot;
}

const statusToneByPhase: Record<RuntimeSnapshot['lifecycle']['phase'], StatusTone> = {
  idle: 'standby',
  starting: 'warming',
  running: 'ready',
  'startup-failed': 'blocked',
};

const summonLabelByPhase: Record<RuntimeSnapshot['summon']['phase'], string> = {
  idle: 'Awaiting summon chord',
  pending: 'Summon requested',
  summoned: 'Overlay live',
  failed: 'Summon failed',
};

export function OverlayShell({ state, visible, fallbackState }: OverlayShellProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const snapshot = fallbackState ?? state;

  useEffect(() => {
    if (visible) {
      rootRef.current?.focus();
    }
  }, [visible, state.overlay.focused]);

  const degraded = useMemo(
    () => state.lifecycle.phase === 'startup-failed' || state.summon.phase === 'failed' || !state.overlay.focused,
    [state.lifecycle.phase, state.overlay.focused, state.summon.phase],
  );

  const supportMessage = state.lifecycle.phase === 'startup-failed'
    ? 'Running in degraded host mode because the live Windows startup path is unavailable.'
    : !state.overlay.focused
      ? 'Overlay shell is rendered, but live Windows focus hooks are unavailable in this environment.'
      : 'Live runtime focus is active for this shell.';

  const lastError = state.summon.error ?? state.lifecycle.lastFailure;

  return (
    <main
      ref={rootRef}
      tabIndex={0}
      role="dialog"
      aria-modal="true"
      aria-label="Handheld Helper overlay shell"
      data-overlay-visible={visible ? 'true' : 'false'}
      data-overlay-degraded={degraded ? 'true' : 'false'}
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background: visible
          ? 'radial-gradient(circle at top, rgba(73, 116, 255, 0.18), transparent 42%), #07111f'
          : 'linear-gradient(180deg, #050b14 0%, #08101d 100%)',
        color: '#f6f7fb',
        fontFamily: 'ui-rounded, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        WebkitFontSmoothing: 'antialiased',
        outline: 'none',
      }}
    >
      <section
        style={{
          width: 'min(100%, 840px)',
          borderRadius: '32px',
          padding: '18px',
          background: 'linear-gradient(180deg, rgba(7, 14, 28, 0.94), rgba(9, 18, 34, 0.88))',
          boxShadow: '0 20px 70px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        }}
      >
        <div
          style={{
            borderRadius: '22px',
            padding: '24px',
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
                  fontSize: 'clamp(1.7rem, 3vw, 2.6rem)',
                  lineHeight: 1,
                  textWrap: 'balance',
                }}
              >
                Overlay shell status
              </h1>
            </div>

            <div
              aria-label="runtime status chips"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                gap: '10px',
              }}
            >
              <StatusChip label="Lifecycle" value={state.lifecycle.phase} tone={statusToneByPhase[state.lifecycle.phase]} />
              <StatusChip label="Summon" value={state.summon.phase} tone={state.summon.phase === 'failed' ? 'blocked' : 'warming'} />
              <StatusChip label="Focus" value={state.overlay.focused ? 'focused' : 'degraded'} tone={state.overlay.focused ? 'ready' : 'blocked'} />
            </div>
          </header>

          <div
            style={{
              marginTop: '22px',
              display: 'grid',
              gridTemplateColumns: '1.15fr 0.85fr',
              gap: '16px',
            }}
          >
            <article
              style={{
                minHeight: '280px',
                borderRadius: '18px',
                padding: '22px',
                background: visible
                  ? 'linear-gradient(155deg, rgba(67, 102, 214, 0.18), rgba(12, 23, 42, 0.9) 58%)'
                  : 'linear-gradient(155deg, rgba(120, 132, 160, 0.08), rgba(12, 23, 42, 0.84) 58%)',
                boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.15)',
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
                }}
              >
                {visible ? 'Summoned shell surface mounted' : 'Shell parked and waiting'}
              </div>

              <p
                style={{
                  margin: '20px 0 0',
                  fontSize: '1.15rem',
                  lineHeight: 1.5,
                  maxWidth: '28rem',
                  color: '#dbe5f7',
                  textWrap: 'pretty',
                }}
              >
                {state.lifecycle.message || snapshot.lifecycle.message}
              </p>

              <p
                style={{
                  margin: '16px 0 0',
                  fontSize: '0.98rem',
                  lineHeight: 1.6,
                  color: '#9eb1d2',
                  textWrap: 'pretty',
                }}
              >
                {supportMessage}
              </p>

              <div
                style={{
                  marginTop: '24px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '12px',
                }}
              >
                <MetricCard label="Runtime phase" value={state.lifecycle.phase} />
                <MetricCard label="Last summon result" value={summonLabelByPhase[state.summon.phase]} />
                <MetricCard label="Chord source" value={state.summon.lastSource ?? 'Waiting for L3 + R3'} />
                <MetricCard label="Focus state" value={state.overlay.focused ? 'Focusable and frontmost' : 'Rendered but not focused'} />
              </div>
            </article>

            <aside
              style={{
                display: 'grid',
                gap: '16px',
              }}
            >
              <DiagnosticPanel title="Startup diagnostics">
                <DiagnosticRow label="Phase" value={state.lifecycle.phase} />
                <DiagnosticRow label="Last failure" value={state.lifecycle.lastFailure ?? 'None recorded'} tone={state.lifecycle.lastFailure ? 'blocked' : 'ready'} />
              </DiagnosticPanel>

              <DiagnosticPanel title="Summon diagnostics">
                <DiagnosticRow label="Status" value={summonLabelByPhase[state.summon.phase]} tone={state.summon.phase === 'failed' ? 'blocked' : 'warming'} />
                <DiagnosticRow label="Last source" value={state.summon.lastSource ?? 'No summon attempts yet'} />
                <DiagnosticRow label="Error" value={lastError ?? 'No current error'} tone={lastError ? 'blocked' : 'ready'} />
              </DiagnosticPanel>
            </aside>
          </div>
        </div>
      </section>
    </main>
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
      <div style={{ marginTop: '10px', fontSize: '0.98rem', lineHeight: 1.45, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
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
  tone?: 'warming' | 'ready' | 'blocked';
}

function DiagnosticRow({ label, value, tone = 'warming' }: DiagnosticRowProps) {
  const colors = {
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
value}</div>
    </div>
  );
}
e}</div>
    </div>
  );
}
