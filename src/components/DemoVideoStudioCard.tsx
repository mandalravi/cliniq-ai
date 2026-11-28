/**
 * Product Demo Video Studio Card (`cliniq-ai-demo.mp4` + Gemini TTS Voiceover).
 *
 * Feature Overview:
 * Embeds a playable 16:9 1080p MP4 walkthrough of ClinIQ AI directly inside the
 * Governance Documentation Hub, allowing reviewers and hackathon presenters to:
 *   1. Preview the 6-scene 1080p walkthrough (`public/demo/cliniq-ai-demo.mp4`)
 *      right in the browser.
 *   2. Download the clean base 1080p `.mp4` immediately (`GET /api/package/demo-video`)
 *      for YouTube, Kaggle Writeup submission, or clip import into Google Vids.
 *   3. Synthesize and download a **Gemini TTS narrated 1080p `.mp4`** on demand
 *      (`POST /api/package/generate-narrated-video`) powered by
 *      `gemini-3.8-flash-lite-tts` + `ffmpeg`, automatically switching the player to
 *      the narrated video stream upon completion.
 *   4. Record a non-blocking `REPORT_PULLED` entry in Firestore `/audit_logs`.
 *
 * Use Cases:
 * 1. Hackathon Submission: Immediate 1080p MP4 export for Gemini 4 Sprints judging.
 * 2. Google Vids Assembly: Exporting clean or voice-narrated MP4 clips to drop into
 *    a Google Vids timeline alongside live screen captures.
 */

import { Download, Film, Loader2, Sparkles, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  downloadBaseDemoVideo,
  generateAndFetchNarratedVideo,
} from '../services/cliniqApiClient';
import { recordAuditEvent } from '../services/governanceService';
import type { WorkspaceUserDoc } from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';

interface DemoVideoStudioCardProps {
  token: string;
  currentUser: WorkspaceUserDoc;
}

const SCENE_CHAPTERS = [
  '01 · Overview & Value Proposition',
  '02 · Two-Tier RBAC Approval Gate',
  '03 · 4-Artifact Trial Workbench',
  '04 · HTTP 422 Zero-PII Guardrail',
  '05 · Hybrid Engine + Gemini 4 Review',
  '06 · Audit Trail, Docs & Desktop .zip',
] as const;

/**
 * Renders the ClinIQ AI Product Demo Video player, download actions, and
 * on-demand Gemini TTS narrated MP4 generator.
 *
 * @param props - Express Bearer token and authenticated user profile.
 * @returns Card section with inline HTML5 `<video>` player and MP4 export buttons.
 */
export function DemoVideoStudioCard({
  token,
  currentUser,
}: DemoVideoStudioCardProps) {
  const [videoSrc, setVideoSrc] = useState<string>('/demo/cliniq-ai-demo.mp4?v=voiceover');
  const [isNarratedActive, setIsNarratedActive] = useState(true);
  const [downloadingBase, setDownloadingBase] = useState(false);
  const [generatingNarrated, setGeneratingNarrated] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  /**
   * Downloads the pre-rendered 1080p silent storyboard MP4 and logs `REPORT_PULLED`.
   */
  const handleDownloadBase = async () => {
    logFunctionCall('DemoVideoStudioCard.handleDownloadBase', {
      user: currentUser.email,
    });
    setDownloadingBase(true);
    setErrorMsg(null);
    setStatusMessage(null);

    try {
      const result = await downloadBaseDemoVideo(token);
      const mb = (result.bytes / (1024 * 1024)).toFixed(2);
      setStatusMessage(
        `Downloaded ${result.filename} (${mb} MB, 1080p MP4).`,
      );

      void recordAuditEvent({
        action: 'REPORT_PULLED',
        actorUid: currentUser.uid,
        actorEmail: currentUser.email,
        actorRole: currentUser.role,
        targetType: 'report',
        targetId: 'demo-video-base-mp4',
        targetLabel: result.filename,
        summary: `${currentUser.email} downloaded ClinIQ AI 1080p base demo video (${result.filename}, ${mb} MB).`,
        metadataText: `bytes=${result.bytes}`,
      }).catch(() => {
        // Non-blocking audit write
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to download product demo video.',
      );
    } finally {
      setDownloadingBase(false);
    }
  };

  /**
   * Generates and downloads a Gemini TTS voice-narrated 1080p MP4 via the Express backend.
   */
  const handleGenerateNarrated = async () => {
    logFunctionCall('DemoVideoStudioCard.handleGenerateNarrated', {
      user: currentUser.email,
    });
    setGeneratingNarrated(true);
    setErrorMsg(null);
    setStatusMessage(null);

    try {
      const result = await generateAndFetchNarratedVideo(token);
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
      activeBlobUrlRef.current = result.blobUrl;
      setVideoSrc(result.blobUrl);
      setIsNarratedActive(true);

      const mb = (result.bytes / (1024 * 1024)).toFixed(2);
      const durLabel = result.durationSec ? `, ${result.durationSec}s` : '';
      setStatusMessage(
        `Generated and downloaded ${result.filename} (${mb} MB${durLabel}) with Gemini TTS voiceover. Player updated to narrated stream.`,
      );

      void recordAuditEvent({
        action: 'REPORT_PULLED',
        actorUid: currentUser.uid,
        actorEmail: currentUser.email,
        actorRole: currentUser.role,
        targetType: 'report',
        targetId: 'demo-video-narrated-mp4',
        targetLabel: result.filename,
        summary: `${currentUser.email} generated & downloaded Gemini TTS narrated demo video (${result.filename}, ${mb} MB).`,
        metadataText: `bytes=${result.bytes}; durationSec=${result.durationSec ?? 'unknown'}`,
      }).catch(() => {
        // Non-blocking audit write
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to generate Gemini TTS narrated video.',
      );
    } finally {
      setGeneratingNarrated(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 print:hidden">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            <h2 className="text-base font-bold tracking-tight text-[#0F172A]">
              Product Demo Video Studio (1080p MP4)
            </h2>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Preview and download a ready-to-upload 6-scene 1080p walkthrough of ClinIQ AI for Kaggle, YouTube, or Google Vids import—or synthesize synchronized voiceover narration on demand with Gemini TTS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href="/demo/cliniq-ai-demo.mp4?v=voiceover"
            download="cliniq-ai-demo.mp4"
            onClick={() => {
              logFunctionCall('DemoVideoStudioCard.directDownloadBase', {
                user: currentUser.email,
              });
              setErrorMsg(null);
              setStatusMessage(
                'Downloading cliniq-ai-demo.mp4 (1080p MP4)...',
              );
              void recordAuditEvent({
                action: 'REPORT_PULLED',
                actorUid: currentUser.uid,
                actorEmail: currentUser.email,
                actorRole: currentUser.role,
                targetType: 'report',
                targetId: 'demo-video-base-mp4',
                targetLabel: 'cliniq-ai-demo.mp4',
                summary: `${currentUser.email} downloaded ClinIQ AI 1080p base demo video (cliniq-ai-demo.mp4).`,
                metadataText: 'source=/demo/cliniq-ai-demo.mp4',
              }).catch(() => {
                // Non-blocking audit write
              });
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-teal-700 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download Video with Voiceover (.mp4)</span>
          </a>

          <button
            type="button"
            disabled={downloadingBase}
            onClick={() => void handleDownloadBase()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <span>{downloadingBase ? 'Fetching...' : 'API Download'}</span>
          </button>

          <button
            type="button"
            disabled={generatingNarrated || downloadingBase}
            onClick={() => void handleGenerateNarrated()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            {generatingNarrated ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0D9488]" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
            )}
            <span>
              {generatingNarrated
                ? 'Re-Synthesizing Voiceover...'
                : 'Re-Synthesize Voiceover (.mp4)'}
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

      {statusMessage && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-md text-xs text-[#0D9488] font-medium">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 16:9 HTML5 MP4 Player */}
        <div className="lg:col-span-8 bg-[#0F172A] rounded-md overflow-hidden border border-slate-800">
          <div className="aspect-video w-full bg-[#0F172A]">
            <video
              key={videoSrc}
              controls
              preload="metadata"
              poster="/demo/slides/slide-1.png"
              src={videoSrc}
              className="w-full h-full object-contain"
            >
              Your browser does not support embedded MP4 playback. Use the download buttons above to save the video.
            </video>
          </div>
          <div className="px-4 py-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <span className="font-mono">
              1920x1080 · H.264 MP4 ·{' '}
              {isNarratedActive
                ? 'Gemini TTS Voiceover Track (AAC · 1m 57s)'
                : 'Visual Storyboard Track'}
            </span>
            {isNarratedActive && (
              <span className="inline-flex items-center gap-1 text-teal-400 font-medium">
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Voiceover Active</span>
              </span>
            )}
          </div>
        </div>

        {/* 6-Scene Chapter Breakdown */}
        <div className="lg:col-span-4 space-y-3">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Included Storyboard Chapters
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700">
              {SCENE_CHAPTERS.map((chapter) => (
                <li
                  key={chapter}
                  className="font-mono text-[11px] leading-relaxed border-b border-slate-200/70 last:border-b-0 pb-1 last:pb-0"
                >
                  {chapter}
                </li>
              ))}
            </ul>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600 leading-relaxed">
            <span className="font-semibold text-[#0F172A]">Google Vids Tip:</span>{' '}
            Download the `.mp4` and drop it directly into Google Vids via{' '}
            <span className="font-mono text-[11px]">Insert -&gt; Upload</span> to mix with live screen captures or team title cards.
          </div>
        </div>
      </div>
    </section>
  );
}
