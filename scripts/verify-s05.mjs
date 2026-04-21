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
  'scripts/verify-s04.mjs',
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

  const proofExitCode = runS04Proof(cwd);
  if (proofExitCode !== 0) {
    throw new Error(`S05 verification failed because scripts/verify-s04.mjs exited with code ${proofExitCode}.`);
  }

  return {
    canonicalRequirementCount: canonicalRequirements.length,
    checkedArtifacts: requiredArtifacts.length,
  };
}

function main() {
  const result = verifyS05Baseline();
  console.log(
    `S05 verification baseline passed: ${result.canonicalRequirementCount} canonical M001 requirements are mapped to proof sources and the S04 proof command still passes.`,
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
