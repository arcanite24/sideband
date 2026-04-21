// @vitest-environment node

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  canonicalRequirements,
  inferExpectedValidationVerdict,
  requiredAssessmentSections,
  requiredEvidenceSections,
  requiredValidationSections,
  validateM001Validation,
  validateS05Assessment,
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

function createAssessmentMarkdown(transform?: (markdown: string) => string) {
  const base = `# S05 Assessment

**Reader:** fixture validator.
**Post-read action:** determine closure state.
**Verdict:** remediation closed for documentation/traceability, but live Windows-host/package proof is still incomplete.

## What Changed Since S04

S05 now records canonical requirements, S05-EVIDENCE.md, and milestone validation inputs.

## Requirement Coverage State

R001 remains conservative and R011 preserves the residual-gap rule.

## Evidence State

S05-EVIDENCE.md records blocked live checks and automated proof.

## Closure Statement

S05 closes the milestone honestly in terms of canonical bookkeeping and must stay at \`needs-attention\` while live checks are blocked.

## How To Re-run Closure

Run node scripts/verify-s05.mjs after updating the evidence state.
`;

  return transform ? transform(base) : base;
}

function createValidationMarkdown(
  options?: {
    verdict?: string;
    includeResidualGapText?: boolean;
    fullProofChecked?: boolean;
  },
) {
  const verdict = options?.verdict ?? 'needs-attention';
  const includeResidualGapText = options?.includeResidualGapText ?? true;
  const fullProofChecked = options?.fullProofChecked ?? false;

  return `---
verdict: ${verdict}
remediation_round: 1
---

# Milestone Validation: M001

## Success Criteria Checklist
- [x] **Real Windows host resident summon path is represented honestly.** R001 remains mapped to tracked proof.
- [x] **Controller-first adaptive shell behavior is covered and bounded.** R002, R006, and R007 remain mapped to tracked proof.
- [x] **Real plugin/runtime boundary and first-party session pack are proven in tracked artifacts.** R003, R004, R005, and R010 remain mapped to tracked proof.
- [x] **Failure handling remains observable and isolated.** R008 and R009 remain mapped to tracked proof.
- [x] **Milestone closure is now honest and rerunnable.** R011 plus S05 artifacts keep the residual gap readable.
- [${fullProofChecked ? 'x' : ' '}] **Full real Windows-host/package proof has been observed.** Four live checks in S05-EVIDENCE.md remain not-run-blocked, so this criterion is not yet satisfied and prevents a pass verdict.

## Slice Delivery Audit
| Slice | Planned output | Delivered evidence | Status |
|---|---|---|---|
| S01 | Resident runtime | S01-SUMMARY.md | Delivered |
| S02 | Controller-first shell | S02-SUMMARY.md | Delivered |
| S03 | Plugin runtime | S03-SUMMARY.md | Delivered |
| S04 | Recovery proof | S04-SUMMARY.md | Delivered |
| S05 | Honest closure artifacts | S05-ASSESSMENT.md and M001-VALIDATION.md | Delivered with residual live-host/package gap still open |

## Cross-Slice Integration
S01-S04 remain consistent with S05 closure artifacts.
${includeResidualGapText ? 'The residual gap remains visible while live checks stay not-run-blocked.\n' : ''}

## Requirement Coverage
- R001 — partially covered.
- R002 — partially covered.
- R003 — covered.
- R004 — covered.
- R005 — conservatively covered.
- R006 — covered.
- R007 — partially covered.
- R008 — partially covered.
- R009 — partially covered.
- R010 — covered.
- R011 — conservative validation rule preserved.

## Verification Class Compliance
- tracked automated proof
- artifact validation
- missing live proof class

## Verdict Rationale
The verdict stays conservative until the live Windows/package checks are rerun.
`;
}

function createFixture(options?: {
  requirementsMarkdown?: string;
  evidenceMarkdown?: string;
  assessmentMarkdown?: string;
  validationMarkdown?: string;
  proofExitCode?: number;
}) {
  const root = mkdtempSync(path.join(tmpdir(), 'verify-s05-'));
  createdDirs.push(root);

  const requirementsMarkdown = options?.requirementsMarkdown ?? createRequirementsMarkdown();
  const evidenceMarkdown = options?.evidenceMarkdown ?? createEvidenceMarkdown();
  const assessmentMarkdown = options?.assessmentMarkdown ?? createAssessmentMarkdown();
  const validationMarkdown = options?.validationMarkdown ?? createValidationMarkdown();

  writeFixture(root, '.gsd/DECISIONS.md', '# Decisions\n');
  writeFixture(root, '.gsd/REQUIREMENTS.md', requirementsMarkdown);
  writeFixture(root, '.gsd/milestones/M001/M001-ROADMAP.md', '# Roadmap\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S01/S01-SUMMARY.md', '# S01\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S02/S02-SUMMARY.md', '# S02\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S03/S03-SUMMARY.md', '# S03\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S04/S04-SUMMARY.md', '# S04\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md', evidenceMarkdown);
  writeFixture(root, '.gsd/milestones/M001/slices/S05/S05-ASSESSMENT.md', assessmentMarkdown);
  writeFixture(root, '.gsd/milestones/M001/M001-VALIDATION.md', validationMarkdown);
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
  it('passes when all canonical requirements, evidence sections, assessment, validation, and upstream proof exist', () => {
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
      expectedVerdict: 'needs-attention',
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

  it('fails when the assessment artifact is missing', () => {
    const fixture = createFixture();
    rmSync(path.join(fixture.root, '.gsd/milestones/M001/slices/S05/S05-ASSESSMENT.md'));

    expect(() =>
      verifyS05Baseline({
        cwd: fixture.root,
        runS04Proof: () => fixture.proofExitCode,
      }),
    ).toThrow(/S05-ASSESSMENT\.md/);
  });

  it('fails when the validation artifact is missing', () => {
    const fixture = createFixture();
    rmSync(path.join(fixture.root, '.gsd/milestones/M001/M001-VALIDATION.md'));

    expect(() =>
      verifyS05Baseline({
        cwd: fixture.root,
        runS04Proof: () => fixture.proofExitCode,
      }),
    ).toThrow(/M001-VALIDATION\.md/);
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
});

describe('validateS05Assessment', () => {
  it('fails when a required section is missing', () => {
    const brokenAssessment = createAssessmentMarkdown((markdown) => markdown.replace(`${requiredAssessmentSections[2]}\n\nS05-EVIDENCE.md records blocked live checks and automated proof.\n\n`, ''));
    const evidenceResult = validateS05Evidence(createEvidenceMarkdown());

    expect(() => validateS05Assessment(brokenAssessment, evidenceResult)).toThrow(/missing required section/);
  });

  it('fails when blocked checks are present but the needs-attention rule is omitted', () => {
    const weakAssessment = createAssessmentMarkdown((markdown) => markdown.replace('must stay at `needs-attention` while live checks are blocked.', 'documents closure.'));
    const evidenceResult = validateS05Evidence(createEvidenceMarkdown());

    expect(() => validateS05Assessment(weakAssessment, evidenceResult)).toThrow(/needs-attention/);
  });
});

describe('validateM001Validation', () => {
  it('infers needs-attention when live checks remain blocked', () => {
    const evidenceResult = validateS05Evidence(createEvidenceMarkdown());
    expect(inferExpectedValidationVerdict(evidenceResult)).toBe('needs-attention');
  });

  it('fails when the validation verdict overclaims beyond the blocked evidence state', () => {
    const evidenceResult = validateS05Evidence(createEvidenceMarkdown());
    const optimisticValidation = createValidationMarkdown({ verdict: 'pass', fullProofChecked: true });

    expect(() => validateM001Validation(optimisticValidation, evidenceResult)).toThrow(/verdict\/evidence mismatch/);
  });

  it('fails when residual-gap text is missing while checks remain blocked', () => {
    const evidenceResult = validateS05Evidence(createEvidenceMarkdown());
    const weakValidation = createValidationMarkdown({ includeResidualGapText: false })
      .replace(/residual gap/gi, 'gap')
      .replace('R011 plus S05 artifacts keep the gap readable.', 'R011 plus S05 artifacts keep the gap readable.');

    expect(() => validateM001Validation(weakValidation, evidenceResult)).toThrow(/residual gap/);
  });

  it('fails when a requirement is omitted from requirement coverage', () => {
    const evidenceResult = validateS05Evidence(createEvidenceMarkdown());
    const incompleteValidation = createValidationMarkdown().replace('- R011 — conservative validation rule preserved.\n', '');

    expect(() => validateM001Validation(incompleteValidation, evidenceResult)).toThrow(/R011/);
  });

  it('accepts pass only when live checks are fully observed', () => {
    const fullyObservedEvidence = createEvidenceMarkdown((markdown) =>
      markdown
        .replace(/- State: not-run-blocked/g, '- State: observed-pass')
        .replace(/- Blocker: .*\n/g, '')
        .replace(/- Rerun Command: .*\n/g, '')
        .replace(/- Rerun Steps:\n(?:  .+\n)+/g, '')
        .replace(/- Expected Evidence Shape: .*\n/g, '')
        .replace('## Residual Gaps\n\n- Residual Gap 1 — Live Windows/package proof remains outstanding.\n', '## Residual Gaps\n\n- Residual Gap 1 — No remaining residual gaps after live proof rerun.\n')
        .replace('### Check 1 — Resident summon from default controller chord\n- State: observed-pass\n- Requirements: R001, R008, R011\n', '### Check 1 — Resident summon from default controller chord\n- State: observed-pass\n- Requirements: R001, R008, R011\n- Observation: Live summon passed.\n')
        .replace('### Check 2 — Controller-only overlay navigation on live Windows host\n- State: observed-pass\n- Requirements: R002, R006, R007, R011\n', '### Check 2 — Controller-only overlay navigation on live Windows host\n- State: observed-pass\n- Requirements: R002, R006, R007, R011\n- Observation: Live controller navigation passed.\n')
        .replace('### Check 3 — Packaged plugin action behavior on live host\n- State: observed-pass\n- Requirements: R003, R004, R005, R011\n', '### Check 3 — Packaged plugin action behavior on live host\n- State: observed-pass\n- Requirements: R003, R004, R005, R011\n- Observation: Live plugin action passed.\n')
        .replace('### Check 4 — Packaged restart and persisted diagnostics visibility\n- State: observed-pass\n- Requirements: R008, R009, R011\n', '### Check 4 — Packaged restart and persisted diagnostics visibility\n- State: observed-pass\n- Requirements: R008, R009, R011\n- Observation: Live restart diagnostics passed.\n'),
    );

    const evidenceResult = validateS05Evidence(fullyObservedEvidence);
    const passValidation = createValidationMarkdown({ verdict: 'pass', fullProofChecked: true });

    expect(() => validateM001Validation(passValidation, evidenceResult)).not.toThrow();
  });
});

describe('fixture helpers include required sections', () => {
  it('assessment fixture includes every required assessment section', () => {
    const assessment = createAssessmentMarkdown();
    for (const section of requiredAssessmentSections) {
      expect(assessment).toContain(section);
    }
  });

  it('validation fixture includes every required validation section', () => {
    const validation = createValidationMarkdown();
    for (const section of requiredValidationSections) {
      expect(validation).toContain(section);
    }
  });
});
