/**
 * Dedicated Product Demo Video Page for ClinIQ AI.
 *
 * Feature Overview:
 * Provides immediate, one-click access from the main left sidebar to preview and
 * download the 1080p ClinIQ AI walkthrough (`cliniq-ai-demo.mp4`), or generate and
 * download a Gemini TTS voice-narrated 1080p MP4 (`cliniq-ai-narrated-demo.mp4`).
 *
 * Use Cases:
 * 1. Direct MP4 Download: Grabbing the ready-to-upload hackathon demo video from a
 *    top-level navigation destination without digging through documentation tabs.
 * 2. Gemini TTS Narration: Synthesizing and previewing synchronized scene voiceovers.
 */

import { DemoVideoStudioCard } from '../components/DemoVideoStudioCard';
import type { WorkspaceUserDoc } from '../types/governanceTypes';

interface DemoVideoPageProps {
  token: string;
  currentUser: WorkspaceUserDoc;
}

/**
 * Renders the dedicated Product Demo Video Studio workspace page.
 *
 * @param props - Express Bearer token and authenticated user profile.
 * @returns Full-width Demo Video page layout.
 */
export function DemoVideoPage({ token, currentUser }: DemoVideoPageProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          Product Demo Video (.mp4)
        </h1>
        <p className="text-xs text-slate-600">
          Preview or download the 1080p MP4 ClinIQ AI walkthrough for Kaggle Writeup,
          YouTube, or Google Vids import.
        </p>
      </div>

      <DemoVideoStudioCard token={token} currentUser={currentUser} />
    </div>
  );
}
