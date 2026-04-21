import { describe, expect, it } from 'vitest';

import { ChordDetector } from '../../src/host/input/chord-detector.js';

describe('ChordDetector', () => {
  it('detects the default L3 + R3 chord', () => {
    const detector = new ChordDetector();

    expect(detector.detect({ buttons: ['L3', 'R3'] })).toEqual({
      source: 'controller-default-chord',
    });
  });

  it('ignores partial button presses', () => {
    const detector = new ChordDetector();

    expect(detector.detect({ buttons: ['L3'] })).toBeNull();
    expect(detector.detect({ buttons: ['R3'] })).toBeNull();
  });

  it('supports alternate required button contracts when injected', () => {
    const detector = new ChordDetector(['LB', 'RB'], 'bumper-chord');

    expect(detector.detect({ buttons: ['LB', 'RB', 'A'] })).toEqual({
      source: 'bumper-chord',
    });
  });
});
