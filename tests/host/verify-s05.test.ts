// @vitest-environment node

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { canonicalRequirements, verifyS05Baseline } from '../../scripts/verify-s05.mjs';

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

function createFixture(options?: {
  requirementsMarkdown?: string;
  proofExitCode?: number;
}) {
  const root = mkdtempSync(path.join(tmpdir(), 'verify-s05-'));
  createdDirs.push(root);

  const requirementsMarkdown = options?.requirementsMarkdown ?? createRequirementsMarkdown();

  writeFixture(root, '.gsd/DECISIONS.md', '# Decisions\n');
  writeFixture(root, '.gsd/REQUIREMENTS.md', requirementsMarkdown);
  writeFixture(root, '.gsd/milestones/M001/M001-ROADMAP.md', '# Roadmap\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S01/S01-SUMMARY.md', '# S01\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S02/S02-SUMMARY.md', '# S02\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S03/S03-SUMMARY.md', '# S03\n');
  writeFixture(root, '.gsd/milestones/M001/slices/S04/S04-SUMMARY.md', '# S04\n');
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
  it('passes when all canonical requirements have proof-mapped validation text and upstream proof succeeds', () => {
    const fixture = createFixture();

    expect(
      verifyS05Baseline({
        cwd: fixture.root,
        runS04Proof: () => fixture.proofExitCode,
      }),
    ).toMatchObject({
      canonicalRequirementCount: canonicalRequirements.length,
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
