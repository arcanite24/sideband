import { describe, expect, it } from 'vitest';

import { resolveHandheldLayout } from '../../src/renderer/layout/handheld-layout.js';

describe('resolveHandheldLayout', () => {
  it('uses a compact single-column layout for narrow handheld widths', () => {
    expect(resolveHandheldLayout({ viewportWidth: 640 })).toEqual({
      mode: 'compact',
      shellColumns: 'single',
      destinationColumns: 1,
      diagnosticsColumns: 1,
      stackedStatus: true,
      panelMinHeight: 280,
    });
  });

  it('uses a two-column handheld layout for medium widths', () => {
    expect(resolveHandheldLayout({ viewportWidth: 900 })).toEqual({
      mode: 'comfortable',
      shellColumns: 'split',
      destinationColumns: 2,
      diagnosticsColumns: 2,
      stackedStatus: false,
      panelMinHeight: 300,
    });
  });

  it('keeps the wide shell presentation available for larger widths', () => {
    expect(resolveHandheldLayout({ viewportWidth: 1280 })).toEqual({
      mode: 'comfortable',
      shellColumns: 'split',
      destinationColumns: 4,
      diagnosticsColumns: 2,
      stackedStatus: false,
      panelMinHeight: 320,
    });
  });
});
