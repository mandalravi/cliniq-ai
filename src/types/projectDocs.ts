/**
 * TypeScript Domain Models and Enums for ClinIQ AI Project Structure Documentation.
 *
 * Feature Overview:
 * Defines the strict data contracts used across the file explorer, architecture flow
 * diagram, detection rule catalog, BigQuery/API reference tables, sprint roadmap, and
 * Markdown generator. Keeping all domain types centralized ensures compile-time safety
 * and exact parity between the UI views and the exported `PROJECT_STRUCTURE.md`.
 *
 * Use Cases:
 * 1. Repository Modeling: Representing hierarchical folders and files with sprint tags,
 *    architectural layers, responsibilities, contracts, and test verification commands.
 * 2. Clinical Rule Indexing: Modeling deterministic rules, statistical anomalies, and
 *    the 12 planted synthetic ground-truth anomalies.
 * 3. Navigation State: Strictly typing active documentation views and filter criteria.
 */

/**
 * Primary navigation sections available in the documentation portal.
 */
export enum DocSection {
  Structure = 'structure',
  Architecture = 'architecture',
  Detection = 'detection',
  InfraApi = 'infra-api',
  Sprints = 'sprints',
  Markdown = 'markdown',
}

/**
 * Architectural layer classification for each repository file or directory.
 */
export enum ProjectLayer {
  Backend = 'Backend',
  Frontend = 'Frontend',
  Data = 'Data',
  Infra = 'Infra',
  Prompts = 'Prompts',
  Tests = 'Tests',
  Root = 'Root',
}

/**
 * Clinical data quality severity levels used in the ClinIQ AI specification.
 */
export enum SeverityLevel {
  High = 'High',
  Medium = 'Medium',
  Low = 'Low',
}

/**
 * Sprint identifier across the 4-sprint build and deployment guide.
 */
export type SprintNumber = 1 | 2 | 3 | 4;

/**
 * Represents a directory or file node in the ClinIQ AI project structure tree.
 */
export interface ProjectFileNode {
  id: string;
  name: string;
  path: string;
  type: 'directory' | 'file';
  layer: ProjectLayer;
  sprint: SprintNumber;
  summary: string;
  responsibilities: string[];
  inputs?: string[];
  outputs?: string[];
  dependencies?: string[];
  verificationCommand?: string;
  contractSnippet?: string;
  children?: ProjectFileNode[];
}

/**
 * Represents a stage in the end-to-end ClinIQ AI data and reasoning architecture.
 */
export interface ArchitectureStage {
  id: string;
  stepNumber: string;
  title: string;
  component: string;
  runtime: string;
  description: string;
  guardrails: string[];
  relatedPaths: string[];
}

/**
 * Represents a deterministic rule or statistical anomaly detector.
 */
export interface DetectionRuleSpec {
  ruleId: string;
  method: 'Deterministic Rule' | 'Statistical / Cross-Signal';
  sourceFile: string;
  category: string;
  severity: SeverityLevel;
  logic: string;
  plantedExamples: string[];
}

/**
 * Represents one of the 12 planted ground-truth flags in `data/sample/ground_truth.csv`.
 */
export interface GroundTruthFlag {
  flagNumber: number;
  subjectId: string;
  ruleId: string;
  severity: SeverityLevel;
  category: string;
  evidenceSummary: string;
  detectorFile: string;
}

/**
 * Represents a BigQuery table or reporting view in the `cliniq` dataset.
 */
export interface BigQueryResource {
  name: string;
  kind: 'Table' | 'View';
  sprint: SprintNumber;
  partitionCluster: string;
  purpose: string;
  keyColumns: string[];
}

/**
 * Represents a FastAPI HTTP endpoint in `backend/app/routers/`.
 */
export interface ApiEndpointSpec {
  method: 'GET' | 'POST';
  path: string;
  routerFile: string;
  summary: string;
  requestPayload: string;
  responsePayload: string;
}

/**
 * Represents one of the six frontend screens in `frontend/src/pages/`.
 */
export interface FrontendScreenSpec {
  order: number;
  name: string;
  filePath: string;
  purpose: string;
  keyElements: string[];
}

/**
 * Represents a single verification checklist item within a sprint.
 */
export interface SprintChecklistItem {
  id: string;
  label: string;
  verificationHint: string;
}

/**
 * Represents a complete sprint definition in the 4-sprint roadmap.
 */
export interface SprintPlan {
  sprint: SprintNumber;
  title: string;
  goal: string;
  keyFiles: string[];
  steps: {
    stepCode: string;
    title: string;
    details: string;
    command?: string;
  }[];
  checklist: SprintChecklistItem[];
}
