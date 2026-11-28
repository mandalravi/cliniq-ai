/**
 * Local Desktop Runnable `.zip` Package Download Card for ClinIQ AI.
 *
 * Feature Overview:
 * Fetches the live package manifest from `GET /api/package/manifest` and enables
 * authenticated users to download the complete, self-contained runnable source archive
 * (`cliniq-ai-desktop-package.zip`) via `GET /api/package/download-zip`. Displays:
 *   - Live file count, uncompressed source size, and Node.js requirement.
 *   - Included directories (`src/`, `server/`, `docs/`, `prompts/`, `public/`) and
 *     automatically excluded secrets (`.env`, `node_modules/`, `dist/`, keys).
 *   - Copyable 4-step terminal commands to extract, configure `.env`, install, and run
 *     ClinIQ AI locally at `http://localhost:3000`.
 *   - Non-blocking Firestore `REPORT_PULLED` audit trail entry upon every `.zip` download.
 *
 * Use Cases:
 * 1. Local Desktop Setup: Packaging the latest React frontend, Express + Gemini 4
 *    backend, Trial Data Workbench, Firebase rules, and stakeholder docs into one `.zip`.
 * 2. Auditable Distribution: Tracking who pulled the runnable application archive.
 */

import { Check, Copy, Download, Package, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  type DesktopPackageManifest,
  downloadDesktopPackageZip,
  fetchDesktopPackageManifest,
} from '../services/cliniqApiClient';
import { recordAuditEvent } from '../services/governanceService';
import type { WorkspaceUserDoc } from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';

interface DesktopPackageCardProps {
  token: string;
  currentUser: WorkspaceUserDoc;
}

const LOCAL_RUN_COMMANDS = `unzip cliniq-ai-desktop-package.zip
cd cliniq-ai-desktop
cp .env.example .env   # Add your GEMINI_API_KEY
npm install
npm run dev            # Opens at http://localhost:3000`;

/**
 * Renders the Local Desktop Package `.zip` download and setup guide card.
 *
 * @param props - Express Bearer token and authenticated user profile.
 * @returns Card section with live manifest, setup commands, and `.zip` download trigger.
 */
export function DesktopPackageCard({
  token,
  currentUser,
}: DesktopPackageCardProps) {
  const [manifest, setManifest] = useState<DesktopPackageManifest | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCmds, setCopiedCmds] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchDesktopPackageManifest(token)
      .then((data) => {
        if (!cancelled) setManifest(data);
      })
      .catch(() => {
        // Non-fatal manifest load failure; download button still works directly
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  /**
   * Downloads the runnable local desktop `.zip` archive and logs `REPORT_PULLED` in Firestore.
   */
  const handleDownloadZip = async () => {
    logFunctionCall('DesktopPackageCard.handleDownloadZip', {
      user: currentUser.email,
    });
    setDownloading(true);
    setErrorMsg(null);
    setDownloadSuccess(null);

    try {
      const result = await downloadDesktopPackageZip(token);
      const kb = (result.bytes / 1024).toFixed(1);
      setDownloadSuccess(`Downloaded ${result.filename} (${kb} KB).`);

      void recordAuditEvent({
        action: 'REPORT_PULLED',
        actorUid: currentUser.uid,
        actorEmail: currentUser.email,
        actorRole: currentUser.role,
        targetType: 'report',
        targetId: 'desktop-package-zip',
        targetLabel: result.filename,
        summary: `${currentUser.email} downloaded complete local desktop runnable package (${result.filename}, ${kb} KB).`,
        metadataText: `files=${manifest?.fileCount ?? 'all'}; bytes=${result.bytes}`,
      }).catch(() => {
        // Non-blocking audit write
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to download local desktop .zip package.',
      );
    } finally {
      setDownloading(false);
    }
  };

  /**
   * Copies the local desktop quick-start terminal commands to the clipboard.
   */
  const handleCopyCommands = async () => {
    logFunctionCall('DesktopPackageCard.handleCopyCommands', {});
    try {
      await navigator.clipboard.writeText(LOCAL_RUN_COMMANDS);
      setCopiedCmds(true);
      window.setTimeout(() => setCopiedCmds(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 print:hidden">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            <h2 className="text-base font-bold tracking-tight text-[#0F172A]">
              Complete Local Desktop Package (.zip)
            </h2>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Download the complete, self-contained ClinIQ AI source archive (React + Tailwind frontend, Express + Gemini 4 backend, Trial Data Workbench, Firebase RBAC config & rules, README, BRD, TRD, and End User Manual) ready to run on macOS, Windows, or Linux.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href="/api/package/github-zip"
            download="cliniq-ai-github-repo.zip"
            onClick={() => {
              logFunctionCall('DesktopPackageCard.downloadGithubZip', {
                user: currentUser.email,
              });
              setDownloadSuccess(
                'Downloading cliniq-ai-github-repo.zip (secret-free GitHub-ready source)...',
              );
              void recordAuditEvent({
                action: 'REPORT_PULLED',
                actorUid: currentUser.uid,
                actorEmail: currentUser.email,
                actorRole: currentUser.role,
                targetType: 'report',
                targetId: 'github-repo-zip',
                targetLabel: 'cliniq-ai-github-repo.zip',
                summary: `${currentUser.email} downloaded GitHub-ready source archive (cliniq-ai-github-repo.zip).`,
                metadataText: `files=${manifest?.fileCount ?? 'all'}`,
              }).catch(() => {
                // Non-blocking audit write
              });
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download GitHub Repo (.zip)</span>
          </a>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>
              {downloading
                ? 'Building .zip Archive...'
                : 'Download Desktop Package (.zip)'}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626]"
        >
          {errorMsg}
        </div>
      )}

      {downloadSuccess && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-md text-xs text-[#0D9488] font-medium">
          {downloadSuccess}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Package Contents Summary */}
        <div className="lg:col-span-6 space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-md">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Archive Files
              </div>
              <div className="font-mono tabular-nums font-bold text-[#0F172A] mt-0.5">
                {manifest ? `${manifest.fileCount} files` : 'Calculating...'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Source Size
              </div>
              <div className="font-mono tabular-nums font-bold text-[#0F172A] mt-0.5">
                {manifest
                  ? `${(manifest.uncompressedBytes / 1024).toFixed(0)} KB`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Runtime
              </div>
              <div className="font-mono font-semibold text-[#0D9488] mt-0.5">
                Node 20+
              </div>
            </div>
          </div>

          <div className="space-y-1.5 text-slate-600">
            <div>
              <span className="font-semibold text-[#0F172A]">Included folders:</span>{' '}
              <span className="font-mono text-[11px] text-[#0D9488]">
                {(manifest?.includedDirectories ?? ['src', 'server', 'docs', 'prompts', 'public']).join('/, ')}/
              </span>{' '}
              plus <span className="font-mono text-[11px]">README.md</span>,{' '}
              <span className="font-mono text-[11px]">Design.md</span>,{' '}
              <span className="font-mono text-[11px]">package.json</span>,{' '}
              <span className="font-mono text-[11px]">server.ts</span>, and Firebase rules/config.
            </div>
            <div>
              <span className="font-semibold text-[#0F172A]">Automatically excluded / scrubbed:</span>{' '}
              <span className="text-slate-500">
                .env secrets, node_modules/, dist/, private keys, and (in the GitHub .zip) Firebase API keys, project/OAuth IDs, and personal emails.
              </span>
            </div>
          </div>
        </div>

        {/* 4-Step Terminal Quick Start */}
        <div className="lg:col-span-6 bg-[#0F172A] rounded-md overflow-hidden border border-slate-800">
          <div className="px-3.5 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Terminal className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
              <span>Local Desktop Quick Start</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopyCommands()}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
            >
              {copiedCmds ? (
                <>
                  <Check className="w-3 h-3 text-teal-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-3.5 text-[11px] font-mono text-slate-100 overflow-x-auto leading-relaxed">
            <code>{LOCAL_RUN_COMMANDS}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
