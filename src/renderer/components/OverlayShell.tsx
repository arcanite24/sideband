import React, { useEffect, useMemo, useRef, useState } from 'react';

import type { PluginActionResult } from '../../plugins/manifest.js';
import type { RuntimeSnapshot } from '../../shared/runtime-contract.js';
import {
  createControllerNavigationState,
  reduceControllerNavigation,
  syncControllerNavigationWithSnapshot,
  type ControllerIntent,
} from '../controller-navigation.js';
import { resolveHandheldLayout } from '../layout/handheld-layout.js';
import { ControllerShell } from './ControllerShell.js';

export interface OverlayShellProps {
  state: RuntimeSnapshot;
  visible: boolean;
  fallbackState?: RuntimeSnapshot;
  runPluginAction?: (pluginId: string, actionId: string) => Promise<PluginActionResult>;
}

function getViewportWidth() {
  if (typeof window === 'undefined') {
    return 1280;
  }

  return window.innerWidth;
}

export function OverlayShell({ state, visible, fallbackState, runPluginAction }: OverlayShellProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const snapshot = fallbackState ?? state;
  const [navigation, setNavigation] = useState(() => createControllerNavigationState(state));
  const [viewportWidth, setViewportWidth] = useState(() => getViewportWidth());

  useEffect(() => {
    setNavigation((current) => syncControllerNavigationWithSnapshot(current, state));
  }, [state]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const syncViewport = () => {
      setViewportWidth(window.innerWidth);
    };

    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (visible) {
      rootRef.current?.focus();
    }
  }, [visible, state.overlay.focused]);

  const degraded = useMemo(
    () => state.lifecycle.phase === 'startup-failed' || state.summon.phase === 'failed' || !state.overlay.focused,
    [state.lifecycle.phase, state.overlay.focused, state.summon.phase],
  );

  const layout = useMemo(() => resolveHandheldLayout({ viewportWidth }), [viewportWidth]);

  const supportMessage = state.lifecycle.phase === 'startup-failed'
    ? 'Running in degraded host mode because the live Windows startup path is unavailable.'
    : !state.overlay.focused
      ? 'Overlay shell is rendered, but live Windows focus hooks are unavailable in this environment.'
      : 'Live runtime focus is active for this shell.';

  const sessionBanner = state.session.phase === 'active'
    ? `Moonlight session ready: ${state.session.activeSession?.title ?? 'Active session detected'}`
    : state.session.phase === 'inactive'
      ? 'Moonlight session inactive. Plugin surfaces stay limited, but controller navigation remains available.'
      : snapshot.session.message;

  const pluginBanner = state.plugins.length > 0
    ? `${state.plugins.length} plugin pack loaded. Session pack diagnostics stay visible through shared shell surfaces.`
    : 'No plugin snapshots published yet. Keep diagnostics visible while the host catches up.';

  function handleIntent(intent: ControllerIntent) {
    setNavigation((current) => reduceControllerNavigation(current, intent));
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      handleIntent('previous');
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      handleIntent('next');
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleIntent('activate');
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      handleIntent('back');
      return;
    }

    if (event.key.toLowerCase() === 'h') {
      event.preventDefault();
      handleIntent('home');
    }
  }

  return (
    <main
      ref={rootRef}
      tabIndex={0}
      role="dialog"
      aria-modal="true"
      aria-label="Handheld Helper overlay shell"
      data-overlay-visible={visible ? 'true' : 'false'}
      data-overlay-degraded={degraded ? 'true' : 'false'}
      data-controller-selected={navigation.selected}
      data-controller-active={navigation.active}
      data-layout-mode={layout.mode}
      data-layout-shell-columns={layout.shellColumns}
      data-layout-destination-columns={String(layout.destinationColumns)}
      data-layout-diagnostics-columns={String(layout.diagnosticsColumns)}
      data-layout-stacked-status={layout.stackedStatus ? 'true' : 'false'}
      onKeyDown={handleKeyDown}
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: layout.mode === 'compact' ? '16px' : '24px',
        background: visible
          ? 'radial-gradient(circle at top, rgba(73, 116, 255, 0.18), transparent 42%), #07111f'
          : 'linear-gradient(180deg, #050b14 0%, #08101d 100%)',
        color: '#f6f7fb',
        fontFamily: 'ui-rounded, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        WebkitFontSmoothing: 'antialiased',
        outline: 'none',
      }}
    >
      <div style={{ width: 'min(100%, 920px)', display: 'grid', gap: '14px' }}>
        <div
          aria-label="controller shell status"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
            flexDirection: layout.stackedStatus ? 'column' : 'row',
            alignItems: layout.stackedStatus ? 'flex-start' : 'center',
            padding: '12px 14px',
            borderRadius: '18px',
            background: 'rgba(8, 15, 27, 0.78)',
            boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.12)',
          }}
        >
          <div>
            <strong style={{ display: 'block', fontSize: '0.88rem', letterSpacing: '0.04em' }}>Controller navigation</strong>
            <span style={{ color: '#9eb1d2', lineHeight: 1.5 }}>
              D-pad left/right changes selection. Press Enter or Space to activate. Press Escape or H to return home.
            </span>
          </div>
          <div style={{ color: '#dbe5f7', maxWidth: '26rem', lineHeight: 1.5 }}>{supportMessage}</div>
        </div>

        <div
          aria-label="session fallback banner"
          style={{
            padding: '12px 14px',
            borderRadius: '18px',
            background: state.session.phase === 'active' ? 'rgba(86, 184, 124, 0.15)' : 'rgba(255, 197, 82, 0.14)',
            color: state.session.phase === 'active' ? '#bcf0cf' : '#ffd79b',
            boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.12)',
          }}
        >
          {sessionBanner}
        </div>

        <div
          aria-label="plugin runtime banner"
          style={{
            padding: '12px 14px',
            borderRadius: '18px',
            background: state.plugins.length > 0 ? 'rgba(82, 122, 255, 0.16)' : 'rgba(255, 116, 116, 0.12)',
            color: state.plugins.length > 0 ? '#cddbff' : '#ffb5b5',
            boxShadow: 'inset 0 0 0 1px rgba(146, 167, 216, 0.12)',
          }}
        >
          {pluginBanner}
        </div>

        <ControllerShell
          state={state}
          visible={visible}
          degraded={degraded}
          navigation={navigation}
          layout={layout}
          runPluginAction={runPluginAction}
        />
      </div>
    </main>
  );
}
