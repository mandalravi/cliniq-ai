/**
 * Automated Project Structure Markdown Compiler & Export Utilities.
 *
 * Feature Overview:
 * Synthesizes all structured ClinIQ AI project metadata—directory tree, module
 * responsibilities, architecture pipeline, BigQuery tables/views, FastAPI endpoints,
 * deterministic/statistical detection rules, 12 planted ground-truth flags, Gemini 4
 * API governance rules, frontend screens, and 4-sprint verification steps—into a single
 * portable `PROJECT_STRUCTURE.md` document. Also provides browser download and clipboard
 * copy utilities with structured INFO logging.
 *
 * Use Cases:
 * 1. Live Documentation Export: Lets developers download an up-to-date `PROJECT_STRUCTURE.md`
 *    directly from the web portal header or Markdown Export screen.
 * 2. Clipboard Sharing: Copies full Markdown or individual CLI commands for immediate
 *    pasting into GitHub repositories, PRs, or wikis.
 */

import { APP_CONFIG } from '../config/appConfig';
import {
  API_ENDPOINTS,
  ARCHITECTURE_STAGES,
  BIGQUERY_RESOURCES,
  FRONTEND_SCREENS,
} from '../data/architectureData';
import {
  DETECTION_RULES,
  FINDING_RECORD_SCHEMA,
  GEMINI_EXPLANATION_SCHEMA,
  GROUND_TRUTH_FLAGS,
} from '../data/detectionRulesData';
import { PROJECT_TREE_DATA } from '../data/projectTreeData';
import { SPRINT_PLANS } from '../data/sprintRoadmapData';
import { logFunctionCall } from './logger';
import { countTreeNodes, flattenProjectTree, renderAsciiTree } from './treeHelpers';

/**
 * Generates the complete, publication-ready `PROJECT_STRUCTURE.md` documentation string
 * directly from the structured ClinIQ AI plan metadata.
 *
 * @returns Full Markdown document text documenting the ClinIQ AI project structure.
 */
export function generateProjectStructureMarkdown(): string {
  logFunctionCall('generateProjectStructureMarkdown', {
    sourcePlan: APP_CONFIG.app.sourcePlanFilename,
  });

  const counts = countTreeNodes(PROJECT_TREE_DATA);
  const asciiTree = renderAsciiTree(PROJECT_TREE_DATA);
  const flatFiles = flattenProjectTree(PROJECT_TREE_DATA).filter(
    (node) => node.type === 'file',
  );

  const fileRows = flatFiles
    .map(
      (f) =>
        `| \`${f.path}\` | ${f.layer} | Sprint ${f.sprint} | ${f.summary.replace(/\|/g, '\\|')} |`,
    )
    .join('\n');

  const stageSections = ARCHITECTURE_STAGES.map(
    (s) =>
      `### ${s.stepNumber}. ${s.title}\n- **Component:** ${s.component}\n- **Runtime:** ${s.runtime}\n- **Description:** ${s.description}\n- **Guardrails:** ${s.guardrails.join('; ')}\n- **Files:** ${s.relatedPaths.map((p) => `\`${p}\``).join(', ')}`,
  ).join('\n\n');

  const bqRows = BIGQUERY_RESOURCES.map(
    (r) =>
      `| \`${r.name}\` | ${r.kind} | Sprint ${r.sprint} | ${r.purpose} |`,
  ).join('\n');

  const apiRows = API_ENDPOINTS.map(
    (e) =>
      `| \`${e.method}\` | \`${e.path}\` | \`${e.routerFile}\` | ${e.summary} |`,
  ).join('\n');

  const ruleRows = DETECTION_RULES.map(
    (r) =>
      `| \`${r.ruleId}\` | ${r.method} | ${r.severity} | \`${r.sourceFile}\` | ${r.logic} |`,
  ).join('\n');

  const gtRows = GROUND_TRUTH_FLAGS.map(
    (g) =>
      `| ${g.flagNumber} | \`${g.subjectId}\` | \`${g.ruleId}\` | ${g.severity} | ${g.evidenceSummary} |`,
  ).join('\n');

  const screenRows = FRONTEND_SCREENS.map(
    (s) =>
      `| ${s.order} | ${s.name} | \`${s.filePath}\` | ${s.purpose} |`,
  ).join('\n');

  const sprintBlocks = SPRINT_PLANS.map((sp) => {
    const files = sp.keyFiles.map((f) => `\`${f}\``).join(', ');
    const cmds = sp.steps
      .filter((st) => st.command)
      .map((st) => `  - **Step ${st.stepCode} (${st.title}):** \`${st.command}\``)
      .join('\n');
    return `### Sprint ${sp.sprint} — ${sp.title}\n- **Goal:** ${sp.goal}\n- **Key Deliverables:** ${files}\n${cmds ? `- **Verification & CLI Commands:**\n${cmds}` : ''}`;
  }).join('\n\n');

  return `# ClinIQ AI — Project Structure Documentation

> **Concept Prototype Notice:** *${APP_CONFIG.guardrails.conceptNotice}*
>
> Generated from \`${APP_CONFIG.app.sourcePlanFilename}\`. Inventory covers **${counts.directories} directories** and **${counts.files} documented files** across Backend, Data, Infrastructure, Prompts, Frontend, and Tests.

---

## 1. Repository Directory Tree

\`\`\`text
${asciiTree}
\`\`\`

---

## 2. File-by-File Module Reference

| Path | Layer | Sprint | Responsibility |
| :--- | :--- | :--- | :--- |
${fileRows}

---

## 3. End-to-End System Architecture

${stageSections}

---

## 4. Gemini 4 API Rules & Guardrails

- **Centralized Model Config:** \`backend/app/config.py\`
  - \`${APP_CONFIG.geminiModels.triageGating.modelId}\` (\`${APP_CONFIG.geminiModels.triageGating.apiVersion}\`) — ${APP_CONFIG.geminiModels.triageGating.role} (${APP_CONFIG.geminiModels.triageGating.latencyTargetMs})
  - \`${APP_CONFIG.geminiModels.primaryExplanation.modelId}\` (\`${APP_CONFIG.geminiModels.primaryExplanation.apiVersion}\`) — ${APP_CONFIG.geminiModels.primaryExplanation.role}
  - \`${APP_CONFIG.geminiModels.secondaryExplanation.modelId}\` (\`${APP_CONFIG.geminiModels.secondaryExplanation.apiVersion}\`) — ${APP_CONFIG.geminiModels.secondaryExplanation.role}
  - \`${APP_CONFIG.geminiModels.auxiliaryModel.modelId}\` (\`${APP_CONFIG.geminiModels.auxiliaryModel.apiVersion}\`) — ${APP_CONFIG.geminiModels.auxiliaryModel.role}
- **Disallowed Parameters:** ${APP_CONFIG.geminiModels.disallowedParameters.join('; ')}.
- **PII Guardrail:** Reject CSV uploads containing \`${APP_CONFIG.guardrails.forbiddenPiiColumns.join('`, `')}\` with HTTP \`${APP_CONFIG.guardrails.piiRejectionStatusCode}\`.
- **Citation Grounding Fallback:** \`"${APP_CONFIG.guardrails.fallbackExplanationMessage}"\`
- **UI Transparency Label:** \`"${APP_CONFIG.guardrails.aiTransparencyLabel}"\`

---

## 5. Detection Engine & 12 Ground-Truth Signals

### Detection Rules & Anomaly Detectors

| Rule ID | Method | Severity | File | Logic |
| :--- | :--- | :--- | :--- | :--- |
${ruleRows}

### Planted Ground-Truth Manifest (\`data/sample/ground_truth.csv\`)

Dataset size: **${APP_CONFIG.syntheticDataset.subjectCount} subjects** (${APP_CONFIG.syntheticDataset.subjectIdRange}), **${APP_CONFIG.syntheticDataset.labRecordCount} lab records** (Weeks ${APP_CONFIG.syntheticDataset.scheduledWeeks.join(', ')}), **${APP_CONFIG.syntheticDataset.adverseEventCount} adverse events**, **${APP_CONFIG.syntheticDataset.totalGroundTruthFlags} flags** (${APP_CONFIG.syntheticDataset.severityBreakdown.high} High, ${APP_CONFIG.syntheticDataset.severityBreakdown.medium} Medium, ${APP_CONFIG.syntheticDataset.severityBreakdown.low} Low).

| # | Subject ID | Rule ID | Severity | Planted Evidence |
| :--- | :--- | :--- | :--- | :--- |
${gtRows}

### Structured Contracts

#### FindingRecord Output Schema
\`\`\`json
${FINDING_RECORD_SCHEMA}
\`\`\`

#### Gemini 4 Explanation \`response_schema\`
\`\`\`json
${GEMINI_EXPLANATION_SCHEMA}
\`\`\`

---

## 6. GCP Infrastructure, BigQuery Schema & FastAPI Endpoints

- **Region:** \`${APP_CONFIG.gcp.defaultRegion}\`
- **Artifact Registry:** \`${APP_CONFIG.gcp.artifactRegistryRepo}\`
- **GCS Staging Bucket:** \`${APP_CONFIG.gcp.gcsStagingBucketPattern}\` (${APP_CONFIG.gcp.gcsLifecycleDays}-day lifecycle)
- **BigQuery Dataset:** \`${APP_CONFIG.gcp.bigQueryDataset}\`
- **Enabled GCP APIs:** ${APP_CONFIG.gcp.enabledApis.map((api) => `\`${api}\``).join(', ')}

### BigQuery Tables & Reporting Views (\`infra/schema.sql\`)

| Resource | Kind | Sprint | Purpose |
| :--- | :--- | :--- | :--- |
${bqRows}

### FastAPI REST API Endpoints (\`backend/app/routers/\`)

| Method | Path | Router File | Summary |
| :--- | :--- | :--- | :--- |
${apiRows}

---

## 7. Frontend Screens (\`frontend/src/pages/\`)

| # | Screen | File Path | Purpose |
| :--- | :--- | :--- | :--- |
${screenRows}

---

## 8. 4-Sprint Build & Deployment Mapping

${sprintBlocks}
`;
}

/**
 * Triggers a client-side file download for any Markdown string.
 *
 * @param content - Markdown text to save.
 * @param filename - Target filename (defaults to `APP_CONFIG.app.exportFilename`).
 * @returns void
 */
export function downloadMarkdownFile(
  content: string,
  filename: string = APP_CONFIG.app.exportFilename,
): void {
  logFunctionCall('downloadMarkdownFile', {
    filename,
    contentLength: content.length,
  });
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Copies text to the system clipboard using the modern Clipboard API with a safe fallback.
 *
 * @param text - Text content to copy.
 * @param label - Human-readable label recorded in INFO logs.
 * @returns Promise resolving to `true` on success or `false` if blocked.
 */
export async function copyTextToClipboard(
  text: string,
  label: string,
): Promise<boolean> {
  logFunctionCall('copyTextToClipboard', { label, length: text.length });
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
