export interface HandheldLayoutState {
  mode: 'compact' | 'comfortable';
  shellColumns: 'single' | 'split';
  destinationColumns: 1 | 2 | 4;
  diagnosticsColumns: 1 | 2;
  stackedStatus: boolean;
  panelMinHeight: number;
}

export interface HandheldLayoutInput {
  viewportWidth: number;
}

const COMPACT_BREAKPOINT = 720;
const COMFORTABLE_BREAKPOINT = 1080;

export function resolveHandheldLayout({ viewportWidth }: HandheldLayoutInput): HandheldLayoutState {
  if (viewportWidth < COMPACT_BREAKPOINT) {
    return {
      mode: 'compact',
      shellColumns: 'single',
      destinationColumns: 1,
      diagnosticsColumns: 1,
      stackedStatus: true,
      panelMinHeight: 280,
    };
  }

  if (viewportWidth < COMFORTABLE_BREAKPOINT) {
    return {
      mode: 'comfortable',
      shellColumns: 'split',
      destinationColumns: 2,
      diagnosticsColumns: 2,
      stackedStatus: false,
      panelMinHeight: 300,
    };
  }

  return {
    mode: 'comfortable',
    shellColumns: 'split',
    destinationColumns: 4,
    diagnosticsColumns: 2,
    stackedStatus: false,
    panelMinHeight: 320,
  };
}
