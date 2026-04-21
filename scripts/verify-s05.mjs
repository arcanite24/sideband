import { readFileSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

export const canonicalRequirements = [
  'R001',
  'R002',
  'R003',
  'R004',
  'R005',
  'R006',
  'R007',
  'R008',
  'R009',
  'R010',
  'R011',
];

export const requiredArtifacts = [
  '.gsd/DECISIONS.md',
  '.gsd/REQUIREMENTS.md',
  '.gsd/milestones/M001/M001-ROADMAP.md',
  '.gsd/milestones/M001/slices/S01/S01-SUMMARY.md',
  '.gsd/milestones/M001/slices/S02/S02-SUMMARY.md',
  '.gsd/milestones/M001/slices/S03/S03-SUMMARY.md',
  '.gsd/milestones/M001/slices/S04/S04-SUMMARY.md',
  '.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md',
  '.gsd/milestones/M001/slices/S05/S05-ASSESSMENT.md',
  '.gsd/milestones/M001/M001-VALIDATION.md',
  'scripts/verify-s04.mjs',
];

export const requiredEvidenceSections = [
  '## Automated Proof Baseline',
  '## Windows-host Summon and Navigation Observations',
  '## Packaged Restart and Persistence Observations',
  '## Residual Gaps',
];

export const requiredAssessmentSections = [
  '## What Changed Since S04',
  '## Requirement Coverage State',
  '## Evidence State',
  '## Closure Statement',
  '## How To Re-run Closure',
];

export const requiredValidationSections = [
  '## Success Criteria Checklist',
  '## Slice Delivery Audit',
  '## Cross-Slice Integration',
  '## Requirement Coverage',
  '## Verification Class Compliance',
  '## Verdict Rationale',
];

export const requiredEvidenceChecks = [
  {
    heading: '### Automated assembled-runtime and recovery baseline',
    allowedStates: ['observed-pass'],
    requirementIds: ['R003', 'R004', 'R005', 'R006', 'R008', 'R009', 'R010', 'R011'],
    requiredFields: ['Command', 'Observation', 'Limits'],
  },
  {
    heading: '### Check 1 — Resident summon from default controller chord',
    allowedStates: ['observed-pass', 'observed-fail', 'not-run-blocked'],
    requirementIds: ['R001', 'R008', 'R011'],
    requiredFields: [],
  },
  {
    heading: '### Check 2 — Controller-only overlay navigation on live Windows host',
    allowedStates: ['observed-pass', 'observed-fail', 'not-run-blocked'],
    requirementIds: ['R002', 'R006', 'R007', 'R011'],
    requiredFields: [],
  },
  {
    heading: '### Check 3 — Packaged plugin action behavior on live host',
    allowedStates: ['observed-pass', 'observed-fail', 'not-run-blocked'],
    requirementIds: ['R003', 'R004', 'R005', 'R011'],
    requiredFields: [],
  },
  {
    heading: '### Check 4 — Packaged restart and persisted diagnostics visibility',
    allowedStates: ['observed-pass', 'observed-fail', 'not-run-blocked'],
    requirementIds: ['R008', 'R009', 'R011'],
    requiredFields: [],
  },
];

function ensureFile(root, relativePath) {
  const absolutePath = path.join(root, relativePath);
  if (!existsSync(absolutePath)) {
    throw new Error(`Required artifact is missing: ${relativePath}`);
  }

  const stats = statSync(absolutePath);
  if (!stats.isFile() || stats.size === 0) {
    throw new Error(`Required artifact is empty or unreadable: ${relativePath}`);
  }

  return absolutePath;
}

function readRequiredFile(root, relativePath) {
  const absolutePath = ensureFile(root, relativePath);
  return readFileSync(absolutePath, 'utf8');
}

function extractRequirementBlocks(requirementsMarkdown) {
  const headingMatches = [...requirementsMarkdown.matchAll(/^### (R\d{3}) —/gm)];
  const blocks = new Map();

  for (let index = 0; index < headingMatches.length; index += 1) {
    const current = headingMatches[index];
    const start = current.index ?? 0;
    const nextHeading = headingMatches[index + 1];
    const traceabilityIndex = requirementsMarkdown.indexOf('\n## Traceability', start);
    const nextStart = nextHeading?.index ?? requirementsMarkdown.length;
    const end = traceabilityIndex >= 0 ? Math.min(nextStart, traceabilityIndex) : nextStart;

    blocks.set(current[1], requirementsMarkdown.slice(start, end).trim());
  }

  return blocks;
}

function validateRequirementBlock(requirementId, block) {
  if (!block) {
    throw new Error(`Canonical requirement ${requirementId} is missing from .gsd/REQUIREMENTS.md.`);
  }

  const validationMatch = block.match(/^- Validation: ([\s\S]*?)(?=\n- [A-Z]|\n\n|$)/m);
  const validationText = validationMatch?.[1]?.trim();

  if (!validationText) {
    throw new Error(`Canonical requirement ${requirementId} is missing validation text.`);
  }

  const proofSignals = ['tests/', 'scripts/verify-', 'summary', 'S01', 'S02', 'S03', 'S04', 'D005'];
  const hasProofSignal = proofSignals.some((signal) => validationText.includes(signal));

  if (!hasProofSignal) {
    throw new Error(
      `Canonical requirement ${requirementId} does not map to a proof source. Validation text must reference tests, verifier scripts, summaries, or the D005 residual-gap decision.`,
    );
  }
}

function getMarkdownSection(markdown, heading) {
  const start = markdown.indexOf(heading);
  if (start < 0) {
    return null;
  }

  const afterHeading = markdown.slice(start + heading.length);
  const nextHeadingMatch = afterHeading.match(/^## |^### /m);
  const end = nextHeadingMatch?.index != null ? start + heading.length + nextHeadingMatch.index : markdown.length;

  return markdown.slice(start, end).trim();
}

function assertField(section, fieldName) {
  const fieldPrefix = `- ${fieldName}:`;
  const start = section.indexOf(fieldPrefix);
  if (start < 0) {
    throw new Error(`Evidence section is missing required field "${fieldName}".`);
  }

  const afterField = section.slice(start + fieldPrefix.length);
  const nextFieldMatch = afterField.match(/^-[ ]+[A-Z][^:\n]*:|^### |^## /m);
  const end = nextFieldMatch?.index != null ? start + fieldPrefix.length + nextFieldMatch.index : section.length;
  const value = section.slice(start + fieldPrefix.length, end).trim();

  if (!value) {
    throw new Error(`Evidence section is missing required field "${fieldName}".`);
  }

  return value;
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\n([\s\S]*?)\n---/);
  if (!match) {
    return new Map();
  }

  return new Map(
    match[1]
      .split('\n')
      .map((line) => line.match(/^([A-Za-z0-9_-]+):\s*(.+)$/))
      .filter(Boolean)
      .map(([, key, value]) => [key, value.trim()]),
  );
}

function requireSections(markdown, sections, artifactName) {
  for (const sectionHeading of sections) {
    if (!markdown.includes(sectionHeading)) {
      throw new Error(`${artifactName} is missing required section: ${sectionHeading}`);
    }
  }
}

function parseChecklistStates(markdown) {
  return [...markdown.matchAll(/^- \[(x| )\] \*\*(.*?)\*\*/gm)].map(([, state, label]) => ({
    checked: state === 'x',
    label,
  }));
}

export function validateS05Evidence(evidenceMarkdown) {
  if (/\b(?:TBD|TODO)\b/i.test(evidenceMarkdown)) {
    throw new Error('S05 evidence contains placeholder text (TBD/TODO).');
  }

  for (const sectionHeading of requiredEvidenceSections) {
    if (!evidenceMarkdown.includes(sectionHeading)) {
      throw new Error(`S05 evidence is missing required section: ${sectionHeading}`);
    }
  }

  const checkStates = [];

  for (const check of requiredEvidenceChecks) {
    const section = getMarkdownSection(evidenceMarkdown, check.heading);
    if (!section) {
      throw new Error(`S05 evidence is missing required check block: ${check.heading}`);
    }

    const state = assertField(section, 'State');
    if (!check.allowedStates.includes(state)) {
      throw new Error(
        `${check.heading} must use one of ${check.allowedStates.join(', ')}; received ${state}.`,
      );
    }

    const requirementsLine = assertField(section, 'Requirements');
    for (const requirementId of check.requirementIds) {
      if (!requirementsLine.includes(requirementId)) {
        throw new Error(`${check.heading} must reference requirement ${requirementId}.`);
      }
    }

    for (const fieldName of check.requiredFields) {
      assertField(section, fieldName);
    }

    if (state.startsWith('observed-')) {
      const observation = assertField(section, 'Observation');
      if (/\bnot run\b/i.test(observation)) {
        throw new Error(`${check.heading} cannot claim ${state} while describing the check as not run.`);
      }
    }

    if (state === 'not-run-blocked') {
      const blocker = assertField(section, 'Blocker');
      assertField(section, 'Rerun Command');
      assertField(section, 'Rerun Steps');
      assertField(section, 'Expected Evidence Shape');
      if (/\b(?:none|n\/a)\b/i.test(blocker)) {
        throw new Error(`${check.heading} uses not-run-blocked but does not explain the blocker.`);
      }
    }

    checkStates.push({ heading: check.heading, state });
  }

  const residualSection = getMarkdownSection(evidenceMarkdown, '## Residual Gaps');
  if (!residualSection || !/Residual Gap \d+/i.test(residualSection)) {
    throw new Error('S05 evidence must enumerate at least one named residual gap.');
  }

  const liveCheckStates = checkStates.filter(({ heading }) => heading.startsWith('### Check '));
  if (liveCheckStates.some(({ state }) => !['observed-pass', 'observed-fail', 'not-run-blocked'].includes(state))) {
    throw new Error('Each live Windows/package check must end in observed-pass, observed-fail, or not-run-blocked.');
  }

  return {
    liveCheckCount: liveCheckStates.length,
    blockedCheckCount: liveCheckStates.filter(({ state }) => state === 'not-run-blocked').length,
    failedCheckCount: liveCheckStates.filter(({ state }) => state === 'observed-fail').length,
    passedCheckCount: liveCheckStates.filter(({ state }) => state === 'observed-pass').length,
  };
}

export function validateS05Assessment(assessmentMarkdown, evidenceResult) {
  if (/\b(?:TBD|TODO)\b/i.test(assessmentMarkdown)) {
    throw new Error('S05 assessment contains placeholder text (TBD/TODO).');
  }

  requireSections(assessmentMarkdown, requiredAssessmentSections, 'S05 assessment');

  const requiredPhrases = [
    'R001',
    'R011',
    'S05-EVIDENCE.md',
    'S05 closes the milestone honestly in terms of canonical bookkeeping',
  ];

  for (const phrase of requiredPhrases) {
    if (!assessmentMarkdown.includes(phrase)) {
      throw new Error(`S05 assessment is missing required reference: ${phrase}`);
    }
  }

  if (evidenceResult.blockedCheckCount > 0 && !assessmentMarkdown.includes('must stay at `needs-attention`')) {
    throw new Error('S05 assessment must state that validation remains needs-attention while live checks are blocked.');
  }
}

export function inferExpectedValidationVerdict(evidenceResult) {
  if (evidenceResult.blockedCheckCount > 0) {
    return 'needs-attention';
  }

  if (evidenceResult.failedCheckCount > 0) {
    return 'needs-attention';
  }

  return 'pass';
}

export function validateM001Validation(validationMarkdown, evidenceResult) {
  if (/\b(?:TBD|TODO)\b/i.test(validationMarkdown)) {
    throw new Error('M001 validation contains placeholder text (TBD/TODO).');
  }

  requireSections(validationMarkdown, requiredValidationSections, 'M001 validation');

  const frontmatter = parseFrontmatter(validationMarkdown);
  const verdict = frontmatter.get('verdict');

  if (!verdict) {
    throw new Error('M001 validation is missing a frontmatter verdict.');
  }

  const expectedVerdict = inferExpectedValidationVerdict(evidenceResult);
  if (verdict !== expectedVerdict) {
    throw new Error(
      `M001 validation verdict/evidence mismatch: expected ${expectedVerdict} from live-check state, received ${verdict}.`,
    );
  }

  const requirementCoverageSection = getMarkdownSection(validationMarkdown, '## Requirement Coverage');
  if (!requirementCoverageSection) {
    throw new Error('M001 validation is missing the requirement coverage section.');
  }

  for (const requirementId of canonicalRequirements) {
    if (!requirementCoverageSection.includes(requirementId)) {
      throw new Error(`M001 validation must reference ${requirementId} in requirement coverage.`);
    }
  }

  const crossSliceIntegrationSection = getMarkdownSection(validationMarkdown, '## Cross-Slice Integration') ?? '';
  const verdictRationaleSection = getMarkdownSection(validationMarkdown, '## Verdict Rationale') ?? '';
  const checklistStates = parseChecklistStates(validationMarkdown);
  const fullLiveProofCriterion = checklistStates.find(({ label }) => /Full real Windows-host\/package proof has been observed\./.test(label));

  if (!fullLiveProofCriterion) {
    throw new Error('M001 validation is missing the explicit full live-host/package proof checklist item.');
  }

  if (evidenceResult.blockedCheckCount > 0) {
    if (fullLiveProofCriterion.checked) {
      throw new Error('M001 validation cannot check off full live-host/package proof while checks remain blocked.');
    }

    if (!/residual gap/i.test(validationMarkdown) || !/not-run-blocked/.test(crossSliceIntegrationSection + verdictRationaleSection)) {
      throw new Error('M001 validation must name the residual gap and blocked state when live proof is unavailable.');
    }
  }

  if (evidenceResult.blockedCheckCount === 0 && !fullLiveProofCriterion.checked) {
    throw new Error('M001 validation must check off full live-host/package proof when no live checks remain blocked.');
  }

  if (evidenceResult.failedCheckCount > 0 && verdict === 'pass') {
    throw new Error('M001 validation cannot use pass when any live Windows/package check observed a failure.');
  }
}

export function defaultRunS04Proof(root) {
  return spawnSync('node', ['scripts/verify-s04.mjs'], {
    cwd: root,
    stdio: 'inherit',
  }).status ?? 1;
}

export function verifyS05Baseline({
  cwd = process.cwd(),
  runS04Proof = defaultRunS04Proof,
} = {}) {
  for (const artifact of requiredArtifacts) {
    ensureFile(cwd, artifact);
  }

  const requirementsMarkdown = readRequiredFile(cwd, '.gsd/REQUIREMENTS.md');
  const blocks = extractRequirementBlocks(requirementsMarkdown);

  for (const requirementId of canonicalRequirements) {
    validateRequirementBlock(requirementId, blocks.get(requirementId));
  }

  const evidenceMarkdown = readRequiredFile(cwd, '.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md');
  const evidenceResult = validateS05Evidence(evidenceMarkdown);

  const assessmentMarkdown = readRequiredFile(cwd, '.gsd/milestones/M001/slices/S05/S05-ASSESSMENT.md');
  validateS05Assessment(assessmentMarkdown, evidenceResult);

  const validationMarkdown = readRequiredFile(cwd, '.gsd/milestones/M001/M001-VALIDATION.md');
  validateM001Validation(validationMarkdown, evidenceResult);

  const proofExitCode = runS04Proof(cwd);
  if (proofExitCode !== 0) {
    throw new Error(`S05 verification failed because scripts/verify-s04.mjs exited with code ${proofExitCode}.`);
  }

  return {
    canonicalRequirementCount: canonicalRequirements.length,
    checkedArtifacts: requiredArtifacts.length,
    liveCheckCount: evidenceResult.liveCheckCount,
    blockedCheckCount: evidenceResult.blockedCheckCount,
    failedCheckCount: evidenceResult.failedCheckCount,
    expectedVerdict: inferExpectedValidationVerdict(evidenceResult),
  };
}

function main() {
  const result = verifyS05Baseline();
  console.log(
    `S05 verification baseline passed: ${result.canonicalRequirementCount} canonical M001 requirements are mapped to proof sources, ${result.liveCheckCount} live Windows/package checks are structurally recorded (${result.blockedCheckCount} blocked, ${result.failedCheckCount} observed-fail), the assessment/validation artifacts align on an honest ${result.expectedVerdict} verdict, and the S04 proof command still passes.`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
