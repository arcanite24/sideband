export interface InputSnapshot {
  buttons: readonly string[];
}

export interface ChordMatch {
  source: string;
}

export class ChordDetector {
  constructor(
    private readonly requiredButtons: readonly string[] = ['L3', 'R3'],
    private readonly source = 'controller-default-chord',
  ) {}

  detect(snapshot: InputSnapshot): ChordMatch | null {
    const pressed = new Set(snapshot.buttons);

    const matches = this.requiredButtons.every((button) => pressed.has(button));
    if (!matches) {
      return null;
    }

    return {
      source: this.source,
    };
  }
}
