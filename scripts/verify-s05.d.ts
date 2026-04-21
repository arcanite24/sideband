export const canonicalRequirements: string[];
export const requiredArtifacts: string[];
export const requiredEvidenceSections: string[];
export const requiredAssessmentSections: string[];
export const requiredValidationSections: string[];

export interface EvidenceResult {
  liveCheckCount: number;
  blockedCheckCount: number;
  failedCheckCount: number;
  passedCheckCount: number;
}

export interface VerifyS05BaselineOptions {
  cwd?: string;
  runS04Proof?: (root: string) => number;
}

export interface VerifyS05BaselineResult {
  canonicalRequirementCount: number;
  checkedArtifacts: number;
  liveCheckCount: number;
  blockedCheckCount: number;
  failedCheckCount: number;
  expectedVerdict: string;
}

export function validateS05Evidence(evidenceMarkdown: string): EvidenceResult;
export function validateS05Assessment(assessmentMarkdown: string, evidenceResult: EvidenceResult): void;
export function validateM001Validation(validationMarkdown: string, evidenceResult: EvidenceResult): void;
export function inferExpectedValidationVerdict(evidenceResult: EvidenceResult): string;
export function defaultRunS04Proof(root: string): number;
export function verifyS05Baseline(options?: VerifyS05BaselineOptions): VerifyS05BaselineResult;
