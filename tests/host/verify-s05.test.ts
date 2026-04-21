// @vitest-environment node

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  canonicalRequirements,
  requiredEvidenceSections,
  validateS05Evidence,
  verifyS05Baseline,
} from '../../scripts/verify-s05.mjs';

const createdDirs: string[] = [];

function writeFixture(root: string, relativePath: string, content: string) {
  const absolutePath = path.join(root, relativePath);
  mkdirSync(path.dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content, 'utf8');
}

function createRequirementsMarkdown(transform?: (markdown: string) => string) {
  const base = canonicalRequirements
    .map(
      (requirementId) => `### ${requirementId} — Requirement ${requirementId}\n- Validation: Proof source from tests/${requirementId.toLowerCase()}.test.ts and S04 summary.\n- Notes: fixture\n`,
    )
    .join('\n');

  return transform ? transform(base) : base;
}

function createEvidenceMarkdown(transform?: (markdown: string) => string) {
  const base = `# S05 Evidence — Windows-host and Packaged Runtime

## Automated Proof Baseline

### Automated assembled-runtime and recovery baseline
- State: observed-pass
- Requirements: R003, R004, R005, R006, R008, R009, R010, R011
- Command: \`npm test -- --run tests/host/end-to-end-runtime.test.ts tests/host/recovery-diagnostics.test.ts tests/renderer/overlay-shell.test.tsx && node scripts/verify-s04.mjs\`
- Observation: Fixture baseline observed pass.
- Limits: Live packaged Windows proof still requires host execution.

## Windows-host Summon and Navigation Observations

### Check 1 — Resident summon from default controller chord
- State: not-run-blocked
- Requirements: R001, R008, R011
- Blocker: Windows host unavailable in fixture.
- Rerun Command: run check 1
- Rerun Steps:
  1. Launch host.
  2. Trigger summon chord.
- Expected Evidence Shape: timestamp and result.

### Check 2 — Controller-only overlay navigation on live Windows host
- State: not-run-blocked
- Requirements: R002, R006, R007, R011
- Blocker: Controller-host session unavailable in fixture.
- Rerun Command: run check 2
- Rerun Steps:
  1. Summon overlay.
  2. Navigate with controller only.
- Expected Evidence Shape: timestamp and result.

## Packaged Restart and Persistence Observations

### Check 3 — Packaged plugin action behavior on live host
- State: not-run-blocked
- Requirements: R003, R004, R005, R011
- Blocker: Packaged runtime unavailable in fixture.
- Rerun Command: run check 3
- Rerun Steps:
  1. Launch packaged host.
  2. Trigger plugin action.
- Expected Evidence Shape: timestamp and result.

### Check 4 — Packaged restart and persisted diagnostics visibility
- State: not-run-blocked
- Requirements: R008, R009, R011
- Blocker: Packaged restart unavailable in fixture.
- Rerun Command: run check 4
- Rerun Steps:
  1. Inject failure.
  2. Restart host.
- Expected Evidence Shape: timestamp and result.

## Residual Gaps

- Residual Gap 1 — Live Windows/package proof remains outstanding.
`;

  return transform ? transform(base) : base;
}

function createFixture(options?: {
  requirementsMarkdown?: string;
  evidenceMarkdown?: string;
  proofExitCode?: number;
}) {
  const root = mkdtempSync(path.join(tmpdir(), 'verify-s05-'));
  createdDirs.push(root);

  const requirementsMarkdown = options?.requirementsMarkdown ?? createRequirementsMarkdown();
  const evidenceMarkdown = options?.evidenceMarkdown ?? createEvidenceMarkdown();

  writeFixture(root, '.gsd/DECISIONS.md', '# Decisions\n');
  writeFixture(root, '.gsd/REQUIREMENTS.md', requirementsMarkdown);
  writeFixture(root, '.gsd/milestones/M001/M001-ROADMAP.md', '# Roadmap\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S01/S01-SUMMARY.md', '# S01\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S02/S02-SUMMARY.md', '# S02\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S03/S03-SUMMARY.md', '# S03\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S04/S04-SUMMARY.md', '# S04\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md', evidenceMarkdown);
  writeFixture(root, 'scripts/verify-s04.mjs', 'console.log("fixture verify-s04");\n');

  return {
    root,
    proofExitCode: options?.proofExitCode ?? 0,
  };
}

afterEach(() => {
  while (createdDirs.length > 0) {
    const directory = createdDirs.pop();
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  }
});

describe('verify-s05 baseline verifier', () => {
  it('passes when all canonical requirements, evidence sections, and upstream proof exist', () => {
    const fixture = createFixture();

    expect(
      verifyS05Baseline({
        cwd: fixture.root,
        runS04Proof: () => fixture.proofExitCode,
      }),
    ).toMatchObject({
      canonicalRequirementCount: canonicalRequirements.length,
      liveCheckCount: 4,
      blockedCheckCount: 4,
    });
  });

  it('fails when a canonical requirement is missing from the requirements register', () => {
    const fixture = createFixture({
      requirementsMarkdown: createRequirementsMarkdown((markdown) => markdown.replace(/^### R011[\s\S]*$/m, '').trim()),
    });

    expect(() =>
      verifyS05Baseline({
        cwd: fixture.root,
        runS04Proof: () => fixture.proofExitCode,
      }),
    ).toThrow(/R011/);
  });

  it('fails when a canonical requirement lacks validation text', () => {
    const fixture = createFixture({
      requirementsMarkdown: createRequirementsMarkdown((markdown) =>
        markdown.replace('- Validation: Proof source from tests/r005.test.ts and S04 summary.\n', ''),
      ),
    });

    expect(() =>
      verifyS05Baseline({
        cwd: fixture.root,
        runS04Proof: () => fixture.proofExitCode,
      }),
    ).toThrow(/R005 is missing validation text/);
  });

  it('fails when the upstream S04 proof command fails', () => {
    const fixture = createFixture({ proofExitCode: 1 });

    expect(() =>
      verifyS05Baseline({
        cwd: fixture.root,
        runS04Proof: () => fixture.proofExitCode,
      }),
    ).toThrow(/verify-s04\.mjs exited with code 1/);
  });
});

describe('validateS05Evidence', () => {
  it('fails when a required section is missing', () => {
    const missingSectionMarkdown = createEvidenceMarkdown((markdown) =>
      markdown.replace(`${requiredEvidenceSections[2]}\n\n### Check 3 — Packaged plugin action behavior on live host\n- State: not-run-blocked\n- Requirements: R003, R004, R005, R011\n- Blocker: Packaged runtime unavailable in fixture.\n- Rerun Command: run check 3\n- Rerun Steps:\n  1. Launch packaged host.\n  2. Trigger plugin action.\n- Expected Evidence Shape: timestamp and result.\n\n### Check 4 — Packaged restart and persisted diagnostics visibility\n- State: not-run-blocked\n- Requirements: R008, R009, R011\n- Blocker: Packaged restart unavailable in fixture.\n- Rerun Command: run check 4\n- Rerun Steps:\n  1. Inject failure.\n  2. Restart host.\n- Expected Evidence Shape: timestamp and result.\n\n`, ''),
    );

    expect(() => validateS05Evidence(missingSectionMarkdown)).toThrow(/missing required section/);
  });

  it('fails when placeholder text is present', () => {
    const placeholderMarkdown = createEvidenceMarkdown((markdown) => markdown.replace('Fixture baseline observed pass.', 'TODO'));

    expect(() => validateS05Evidence(placeholderMarkdown)).toThrow(/placeholder text/);
  });

  it('fails when a live check claims observed-pass without an observation field', () => {
    const ambiguousMarkdown = createEvidenceMarkdown((markdown) =>
      markdown
        .replace('- State: not-run-blocked', '- State: observed-pass')
        .replace('- Blocker: Windows host unavailable in fixture.\n', '')
        .replace('- Rerun Command: run check 1\n', '')
        .replace('- Rerun Steps:\n  1. Launch host.\n  2. Trigger summon chord.\n', '')
        .replace('- Expected Evidence Shape: timestamp and result.\n', ''),
    );

    expect(() => validateS05Evidence(ambiguousMarkdown)).toThrow(/Observation/);
  });

  it('fails when a live check uses an ambiguous state', () => {
    const ambiguousStateMarkdown = createEvidenceMarkdown((markdown) => markdown.replace('- State: not-run-blocked', '- State: pending'));

    expect(() => validateS05Evidence(ambiguousStateMarkdown)).toThrow(/must use one of observed-pass, observed-fail, not-run-blocked/);
  });
});
