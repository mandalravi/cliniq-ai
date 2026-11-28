/**
 * GCP Infrastructure, BigQuery Schema, FastAPI Endpoints & Frontend 6-Screen Reference.
 *
 * Feature Overview:
 * Consolidates all cloud warehouse, HTTP transport, and user interface specifications
 * defined in Sprints 1, 3, and 4 of `IMPLEMENTATION_PLAN_a8cbf8ba.md`. Provides an
 * interactive filter for BigQuery Tables vs. Reporting Views, full FastAPI route
 * contracts, GCP resource parameters, and the 6-screen React frontend catalog.
 *
 * Use Cases:
 * 1. Warehouse Verification: Inspecting all 7 BigQuery tables and 3 analytical views
 *    provisioned by `infra/schema.sql`.
 * 2. API Contract Alignment: Reviewing request/response contracts across all 5 FastAPI
 *    endpoints before integrating frontend screens.
 * 3. UI Scope Tracking: Checking all 6 pages in `frontend/src/pages/` and their required
 *    clinical guardrails.
 */

import { ArrowUpRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import {
  API_ENDPOINTS,
  BIGQUERY_RESOURCES,
  FRONTEND_SCREENS,
} from '../data/architectureData';
import { logFunctionCall } from '../utils/logger';

interface InfraAndApiViewProps {
  onJumpToFile: (path: string) => void;
}

/**
 * Renders the GCP infrastructure, BigQuery DDL inventory, FastAPI contract table, and
 * 6-screen frontend specification.
 *
 * @param props - Callback to navigate directly to an implementing file in the tree explorer.
 * @returns Infrastructure and API reference documentation view.
 */
export function InfraAndApiView({ onJumpToFile }: InfraAndApiViewProps) {
  const [bqFilter, setBqFilter] = useState<'all' | 'Table' | 'View'>('all');

  const filteredBigQuery = useMemo(() => {
    return BIGQUERY_RESOURCES.filter(
      (res) => bqFilter === 'all' || res.kind === bqFilter,
    );
  }, [bqFilter]);

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          GCP Infrastructure, BigQuery Schema & API Reference
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          Complete cloud resource blueprint provisioned by{' '}
          <span className="font-mono text-slate-800">infra/setup.sh</span> and{' '}
          <span className="font-mono text-slate-800">infra/schema.sql</span>, paired with
          FastAPI endpoints and the 6-screen React frontend surface.
        </p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Default Region</div>
          <div className="text-sm font-mono font-semibold text-[#0F172A] mt-1">
            {APP_CONFIG.gcp.defaultRegion}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Cloud Run & Artifact Registry
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Artifact Registry</div>
          <div className="text-sm font-mono font-semibold text-[#0F172A] mt-1">
            {APP_CONFIG.gcp.artifactRegistryRepo}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            FastAPI container repository
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">GCS Staging Bucket</div>
          <div className="text-sm font-mono font-semibold text-[#0F172A] mt-1 break-all">
            {APP_CONFIG.gcp.gcsStagingBucketPattern}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {APP_CONFIG.gcp.gcsLifecycleDays}-day automatic lifecycle
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Enabled GCP APIs</div>
          <div className="text-sm font-mono font-semibold tabular-nums text-[#0F172A] mt-1">
            {APP_CONFIG.gcp.enabledApis.length} Services
          </div>
          <div className="text-xs text-slate-500 mt-1">
            run · bigquery · storage · aiplatform · artifactregistry · firebase · identitytoolkit
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              BigQuery Warehouse (`{APP_CONFIG.gcp.bigQueryDataset}` Dataset)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              7 partitioned/clustered tables and 3 analytical reporting views defined in{' '}
              <button
                type="button"
                onClick={() => {
                  logFunctionCall('InfraAndApiView.jumpSchemaSql', {});
                  onJumpToFile('infra/schema.sql');
                }}
                className="font-mono text-[#0D9488] hover:underline cursor-pointer"
              >
                infra/schema.sql
              </button>
              .
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter BigQuery objects"
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md"
          >
            {(['all', 'Table', 'View'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  logFunctionCall('InfraAndApiView.setBqFilter', { kind });
                  setBqFilter(kind);
                }}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  bqFilter === kind
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {kind === 'all' ? 'All (10)' : kind === 'Table' ? 'Tables (7)' : 'Views (3)'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Resource Name</th>
                <th className="py-2.5 px-4">Type · Sprint</th>
                <th className="py-2.5 px-4">Purpose & Partitioning</th>
                <th className="py-2.5 px-5">Key Columns</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBigQuery.map((res) => (
                <tr key={res.name} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-5 font-mono text-xs font-medium text-[#0F172A] whitespace-nowrap">
                    {res.name}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap font-mono tabular-nums">
                    {res.kind} · S{res.sprint}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 leading-relaxed min-w-[260px]">
                    <div>{res.purpose}</div>
                    <div className="text-slate-400 mt-0.5">{res.partitionCluster}</div>
                  </td>
                  <td className="py-3 px-5 font-mono text-[11px] text-slate-600">
                    {res.keyColumns.join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F172A]">
            FastAPI REST Endpoints (`backend/app/routers/`)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Core HTTP surface connecting the React dashboard to Cloud Run detection, Gemini
            explanations, and human reviews.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Method & Route</th>
                <th className="py-2.5 px-4">Summary</th>
                <th className="py-2.5 px-4">Input / Output</th>
                <th className="py-2.5 px-5">Router File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {API_ENDPOINTS.map((ep) => (
                <tr key={`${ep.method}-${ep.path}`} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-5 font-mono text-xs whitespace-nowrap">
                    <span
                      className={`font-semibold mr-2 ${
                        ep.method === 'POST' ? 'text-[#0D9488]' : 'text-[#2563EB]'
                      }`}
                    >
                      {ep.method}
                    </span>
                    <span className="text-[#0F172A]">{ep.path}</span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 leading-relaxed min-w-[240px]">
                    {ep.summary}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600 space-y-1 min-w-[240px]">
                    <div>In: {ep.requestPayload}</div>
                    <div className="text-slate-500">Out: {ep.responsePayload}</div>
                  </td>
                  <td className="py-3 px-5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        logFunctionCall('InfraAndApiView.jumpRouterFile', {
                          file: ep.routerFile,
                        });
                        onJumpToFile(ep.routerFile);
                      }}
                      className="inline-flex items-center gap-1 font-mono text-xs text-[#0D9488] hover:underline cursor-pointer"
                    >
                      <span>{ep.routerFile.split('/').pop()}</span>
                      <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Frontend 6-Screen Architecture (`frontend/src/pages/`)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Calm clinical palette: Deep Navy (#0F172A), Clinical Teal (#0D9488), White (#FFFFFF),
            High Red (#DC2626), Medium Amber (#D97706), Low Blue (#2563EB).
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {FRONTEND_SCREENS.map((screen) => (
            <div
              key={screen.filePath}
              className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 hover:bg-slate-50/70"
            >
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                  <span className="font-mono tabular-nums text-xs text-slate-400">
                    {String(screen.order).padStart(2, '0')}.
                  </span>
                  <span>{screen.name}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {screen.purpose}
                </p>
                <div className="text-xs text-slate-500">
                  Key elements: {screen.keyElements.join(' · ')}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  logFunctionCall('InfraAndApiView.jumpScreenFile', {
                    file: screen.filePath,
                  });
                  onJumpToFile(screen.filePath);
                }}
                className="inline-flex items-center gap-1 font-mono text-xs text-[#0D9488] hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start"
              >
                <span>{screen.filePath}</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
