#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const proofDir = path.join(root, 'proof');
const docsDir = path.join(root, 'docs');
const outPath = path.join(proofDir, 'listing-requirements-check.latest.json');

function readJsonIfPresent(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function fileExists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

function successfulAceServiceProofs() {
  if (!fs.existsSync(proofDir)) return [];

  return fs.readdirSync(proofDir)
    .filter((name) => /^ace-service-proof\.[^.]+\.\d{8}T\d{9}Z\.json$/.test(name))
    .map((name) => ({ file: `proof/${name}`, proof: readJsonIfPresent(path.join(proofDir, name)) }))
    .filter((item) => item.proof?.ok === true)
    .map((item) => ({
      file: item.file,
      serviceId: item.proof.serviceId,
      httpStatus: item.proof.httpStatus,
      generatedAt: item.proof.generatedAt,
    }));
}

function status(value, evidence, nextAction, required = true) {
  return { status: value, required, evidence, nextAction };
}

const listing = readJsonIfPresent(path.join(docsDir, 'superteam-listing.json'));
const completionGap = readJsonIfPresent(path.join(proofDir, 'completion-gap.latest.json'));
const releaseCheck = readJsonIfPresent(path.join(proofDir, 'public-release-check.latest.json'));
const settlementBundle = readJsonIfPresent(path.join(proofDir, 'settlement-evidence-bundle.latest.json'));
const sapGate = readJsonIfPresent(path.join(proofDir, 'sap-live-gate.latest.json'));
const sapReadiness = readJsonIfPresent(path.join(proofDir, 'sap-mainnet-registration-readiness.latest.json'));
const e2eRunPlan = readJsonIfPresent(path.join(proofDir, 'end-to-end-run-plan.latest.json'));
const aceProofs = successfulAceServiceProofs();
const distinctAceServices = [...new Set(aceProofs.map((proof) => proof.serviceId).filter(Boolean))].sort();
const aceThreeServicesSatisfied = distinctAceServices.length >= 3;
const acePaymentBundled = settlementBundle?.status === 'partial-live-ace-x402-evidence-bundled';
const publicExportRedFlagFree = releaseCheck?.redFlagCount === 0;
const publicRepoStaged = fileExists('.public-export/pablito-settlement-sentinel/PUBLIC_EXPORT_SUMMARY.json');
const categoryDecisionExists = fileExists('proof/category-route-decision.md');

const commonRequirements = {
  listingOpen: status(
    listing?.status === 'OPEN' ? 'satisfied-captured' : 'needs-refresh',
    listing ? `Captured listing status: ${listing.status}; deadline: ${listing.deadline || 'unknown'}. Live page should be checked again before final submit.` : 'No local listing snapshot.',
    'Refresh listing page immediately before final public submission.',
  ),
  publicGithubRepository: status(
    publicExportRedFlagFree && publicRepoStaged ? 'staged-not-published' : 'not-ready',
    publicExportRedFlagFree
      ? `Public export is staged with ${releaseCheck.redFlagCount} red flags and ${releaseCheck.placeholderFileCount} placeholder file(s).`
      : 'Public export/release check is missing or not clean.',
    'Publish the scoped export only after explicit approval; then fill final repo URL and commit hash.',
  ),
  xSubmissionPost: status(
    'missing-public-post',
    fileExists('proof/x-walkthrough-draft.md') ? 'X walkthrough draft exists, but no public post has been made.' : 'No X walkthrough draft found.',
    'After public repo exists, approve and post walkthrough tagging @OOBEonSol and @AceDataCloud.',
  ),
  demoWalkthrough: status(
    'draft-ready-needs-public-link',
    fileExists('public/oobe-ace-proof.html') ? 'HTML proof page and X walkthrough draft exist in staged export.' : 'No staged demo/walkthrough artifact found.',
    'Publish repo and use the X thread/video/walkthrough to show discovery, service use, execution, payment, and autonomy.',
  ),
  categoryDeclared: status(
    categoryDecisionExists ? 'recommended-not-final' : 'missing',
    categoryDecisionExists ? 'Recommendation exists: Ace Data Cloud category primary.' : 'No category decision file found.',
    'State Ace Data Cloud category in the final X post and Superteam submission unless sponsor says to use another route.',
  ),
};

const aceCategory = {
  sapMainnetRegistration: status(
    'missing-live-proof',
    sapReadiness
      ? `Readiness packet exists for program ${sapGate?.sdk?.programAddress || 'unknown'} and wallet ${sapGate?.candidateWallet || 'unknown'}; no provider connection or transaction evidence yet.`
      : sapGate
        ? `No-sign plan exists for program ${sapGate.sdk?.programAddress || 'unknown'} and wallet ${sapGate.candidateWallet || 'unknown'}.`
        : 'No SAP live gate plan found.',
    sapReadiness
      ? 'Use proof/sap-mainnet-registration-approval.draft.md for the next controlled no-send provider-preview gate.'
      : 'Run a controlled SAP mainnet registration preview, then execute only after exact approval for wallet/sign/fee/send.',
  ),
  completeAutomatedWorkflow: status(
    'partial-live-proof-needs-single-run',
    e2eRunPlan
      ? 'Dry-run proves the shape; separate Ace service/x402 proofs exist; the atomic run plan now specifies the one request-id-scoped proof still needed.'
      : 'Dry-run proves the shape; live Ace service proofs and x402 artifact exist separately. The exact listing asks for trigger -> execution -> payment without manual input.',
    e2eRunPlan
      ? 'Use proof/end-to-end-run-approval.draft.md after SAP preview/registration approval to capture one clean live/autonomous run.'
      : 'Capture one clean live/autonomous run log tying trigger, tool/SAP selection, Ace service execution, and payment artifact together.',
  ),
  aceAccount: status(
    aceThreeServicesSatisfied ? 'functionally-satisfied-private-account-not-published' : 'needs-proof',
    aceThreeServicesSatisfied ? 'Successful Ace API service proofs imply an Ace account/API credential was used; account details are intentionally private.' : 'Ace account/service usage proof incomplete.',
    'Do not publish account details; cite service proof summaries only.',
  ),
  x402AceFacilitatorWithSynapseRpc: status(
    acePaymentBundled ? 'partial-live-proof' : 'missing-live-proof',
    acePaymentBundled
      ? 'Ace x402 payment artifact exists with Base transaction and order state; Synapse RPC linkage still needs clearer evidence for the exact wording.'
      : 'No bundled Ace x402 artifact found.',
    'Produce a final end-to-end evidence file that explains where Synapse/SAP/RPC participated, or get sponsor confirmation that Ace facilitator proof is sufficient.',
  ),
  threeDistinctAceServices: status(
    aceThreeServicesSatisfied ? 'satisfied' : 'missing',
    aceThreeServicesSatisfied ? `Captured distinct services: ${distinctAceServices.join(', ')}.` : `Captured only ${distinctAceServices.length} distinct service(s).`,
    aceThreeServicesSatisfied ? 'No more Ace services needed unless sponsor asks for paid-order evidence per service.' : 'Capture additional distinct Ace service proofs.',
  ),
};

const generalCategory = {
  sapMainnetRegistration: status(
    'missing-live-proof',
    sapGate ? 'No-sign SAP registration plan exists; no mainnet registration proof yet.' : 'No SAP live gate plan found.',
    'Same SAP registration requirement as Ace category.',
  ),
  completeAutomatedWorkflow: status(
    'partial-live-proof-needs-single-run',
    'Dry-run exists; live end-to-end run remains missing.',
    'Capture one clean trigger -> execution -> payment workflow.',
  ),
  escrowWithSynapseRpc: status(
    'missing-live-proof',
    'Current live payment artifact is Ace x402 facilitator/Base USDC, not SAP on-chain escrow volume.',
    'Only pursue if sponsor says this is necessary or if a cheap, legitimate escrow path is confirmed.',
  ),
  aiCapability: status(
    'satisfied-for-ace-partial-for-general',
    'Ace OpenAI/Gemini/SERP proof shows AI/data capability; general route still needs SAP/Sentinel context.',
    'For general route, tie AI capability to SAP/Sentinel workflow evidence.',
  ),
  synapseSentinel: status(
    'missing-live-proof',
    'Synapse Sentinel route notes exist, but no legitimate Sentinel service call has been captured.',
    'Capture one Sentinel usage proof only if quick/cheap/officially identifiable.',
  ),
};

const submissionPackage = {
  xPostMustIncludeShortDemo: commonRequirements.demoWalkthrough,
  xPostMustTagOobeAndAce: status(
    'draft-ready-not-posted',
    'X walkthrough draft includes the needed structure; final post still needs real public links.',
    'Approve exact X text after public repo exists.',
  ),
  xPostMustExplainAgentProblem: status(
    'draft-ready-not-posted',
    'Draft explains Pablito Settlement Sentinel and the workflow leak/problem.',
    'Review final text before posting.',
  ),
  xPostMustStateCategory: commonRequirements.categoryDeclared,
  xPostMustShareGithubRepo: commonRequirements.publicGithubRepository,
};

const maxPayoutStrategy = {
  recommendation: 'Optimize for first place in Ace Data Cloud category; add Sentinel/SAP bonus proof only if it is fast and does not delay the Ace submission.',
  rationale: [
    'Both listed categories have the same prize shape: 1st 700 USDC, 2nd 500 USDC.',
    'The listing says a participant can win in only one category, so doing both does not double the payout.',
    'Ace category is strongest because three Ace services and one Ace x402 payment artifact are already captured.',
    'General category still needs escrow volume and Sentinel proof, which are heavier and less complete.',
  ],
};

const summary = {
  generatedAt: new Date().toISOString(),
  listing: listing
    ? {
      id: listing.id,
      title: listing.title,
      status: listing.status,
      deadline: listing.deadline,
      rewardAmount: listing.rewardAmount,
      token: listing.token,
      submissionsSeenOnLocalSnapshot: listing._count?.Comments ?? null,
    }
    : null,
  overallVerdict: 'not-yet-submission-complete',
  highestExpectedValuePath: 'Ace Data Cloud category primary; optional Sentinel bonus only if cheap and quick.',
  maxPayoutStrategy,
  commonRequirements,
  aceCategory,
  generalCategory,
  submissionPackage,
  minimalRemainingForStrongAceSubmission: [
    'SAP mainnet registration proof.',
    'One clean end-to-end autonomous run tying trigger, SAP/tool selection, Ace service execution, and x402 payment evidence.',
    'Clear Synapse/SAP/RPC linkage explanation for the Ace facilitator path, or sponsor confirmation that current Ace facilitator evidence is sufficient.',
    'Public GitHub repo from the red-flag-free export.',
    'Approved X walkthrough post with required tags/category/repo/demo.',
    'Final Superteam submission through the approved public route.',
  ],
};

fs.mkdirSync(proofDir, { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
console.log(`Wrote listing requirements check: ${outPath}`);
