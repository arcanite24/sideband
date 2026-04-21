import { ChordDetector, type InputSnapshot } from './input/chord-detector.js';
import { DiagnosticsStore } from './diagnostics.js';

export interface InputAdapter {
  subscribe(listener: (snapshot: InputSnapshot) => void): () => void;
}

export interface SummonPort {
  openOverlay(): Promise<void>;
  focusOverlay(): Promise<void>;
}

export interface SummonServiceOptions {
  diagnostics: DiagnosticsStore;
  input: InputAdapter;
  port: SummonPort;
  detector?: ChordDetector;
}

export class SummonService {
  private readonly detector: ChordDetector;
  private unsubscribe: (() => void) | null = null;
  private pending = false;

  constructor(private readonly options: SummonServiceOptions) {
    this.detector = options.detector ?? new ChordDetector();
  }

  start() {
    if (this.unsubscribe) {
      return;
    }

    this.unsubscribe = this.options.input.subscribe((snapshot) => {
      const match = this.detector.detect(snapshot);
      if (!match) {
        return;
      }

      void this.trySummon(match.source);
    });
  }

  stop() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  async trySummon(source: string) {
    if (this.pending) {
      this.options.diagnostics.recordSummonAttempt(source, false, 'already-pending');
      return false;
    }

    this.pending = true;
    this.options.diagnostics.recordSummonAttempt(source, true, 'accepted');

    try {
      await this.options.port.openOverlay();
      await this.options.port.focusOverlay();
      this.options.diagnostics.recordSummonResult('summoned', source);
      this.options.diagnostics.recordOverlayFocus(true);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.options.diagnostics.recordSummonResult('failed', source, message);
      this.options.diagnostics.recordOverlayFocus(false);
      return false;
    } finally {
      this.pending = false;
    }
  }
}
