/**
 * Product Demo Video & Gemini TTS Voiceover Synthesis Service for ClinIQ AI.
 *
 * Feature Overview:
 * Serves the pre-rendered 1080p MP4 product walkthrough (`public/demo/cliniq-ai-demo.mp4`)
 * and synthesizes an on-demand **Gemini TTS narrated 1080p MP4** using:
 *   1. `gemini-3.8-flash-lite-tts` (`getGeminiClient()` with `'User-Agent': 'aistudio-build'`)
 *      for crisp 24 kHz mono WAV narration across all 6 product scenes.
 *   2. Native `ffmpeg` (`execFile` with explicit argument arrays — zero shell invocation)
 *      to synchronize the 6 rendered UI storyboard slides (`public/demo/slides/slide-*.png`)
 *      with each scene's exact WAV duration and smooth crossfade transitions.
 *
 * Security & Reliability Controls:
 * - Never swallows or mocks missing `GEMINI_API_KEY` or upstream Gemini API errors.
 * - Uses isolated temporary directories under `os.tmpdir()` cleaned up in `finally`.
 * - Resolves slide and video paths strictly from `process.cwd()` without user-controlled paths.
 *
 * Use Cases:
 * 1. Instant Download & Preview: Streaming the base 1080p MP4 (`GET /api/package/demo-video`).
 * 2. Narrated Hackathon Export: Synthesizing a complete voiceover MP4 ready for YouTube,
 *    Kaggle submission, or direct clip import into Google Vids (`POST /api/package/generate-narrated-video`).
 */

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { SERVER_CONFIG } from '../config/serverConfig';
import { logServerCall } from '../utils/serverLogger';
import { getV1BetaClient } from './geminiClient';

const execFileAsync = promisify(execFile);

export interface DemoSceneScript {
  sceneNumber: number;
  title: string;
  slideFilename: string;
  narration: string;
  voiceStyle: string;
}

/**
 * Six-scene ClinIQ AI product walkthrough narration script synced 1-to-1 with `public/demo/slides/`.
 */
export const DEMO_VIDEO_SCENES: readonly DemoSceneScript[] = [
  {
    sceneNumber: 1,
    title: 'ClinIQ AI Overview',
    slideFilename: 'slide-1.png',
    voiceStyle: 'Clear, authoritative health-tech product narrator',
    narration:
      'Welcome to ClinIQ AI, an explainable clinical trial data quality and governance platform built with Gemini 4 and Firebase. Before database lock, ClinIQ AI turns raw EDC and central lab exports into audit-ready reviewer sign-offs with zero PII leakage.',
  },
  {
    sceneNumber: 2,
    title: 'Two-Tier RBAC Approval Gate',
    slideFilename: 'slide-2.png',
    voiceStyle: 'Clear, authoritative health-tech product narrator',
    narration:
      'Every session starts behind a verified two-tier RBAC approval gate. A Super Admin controls admin grants, Admins approve clinical reviewers and send pre-approved invites, and unapproved users wait safely in real time until access is granted.',
  },
  {
    sceneNumber: 3,
    title: '4-Artifact Trial Data Workbench',
    slideFilename: 'slide-3.png',
    voiceStyle: 'Clear, authoritative health-tech product narrator',
    narration:
      'Inside the Trial Data Workbench, teams switch between Hepatology, Oncology, and Cardiology templates to generate a complete clinical trial protocol, test CDASH eCRF edit checks live, inspect subject casebooks, and reconcile central lab vendor transfers.',
  },
  {
    sceneNumber: 4,
    title: 'HTTP 422 Zero-PII Guardrail',
    slideFilename: 'slide-4.png',
    voiceStyle: 'Clear, authoritative health-tech product narrator',
    narration:
      'Before any CSV enters analysis, ClinIQ AI enforces a strict HTTP 422 zero-PII guardrail. Direct personal identifiers such as name or date of birth are rejected immediately, while legitimate clinical columns like test_name pass through cleanly.',
  },
  {
    sceneNumber: 5,
    title: 'Hybrid Detection & Gemini 4 Review',
    slideFilename: 'slide-5.png',
    voiceStyle: 'Clear, authoritative health-tech product narrator',
    narration:
      'Our hybrid engine runs eight deterministic protocol rules and three longitudinal anomaly detectors, then uses gemini-decision-1 for triage and gemini-4-hydrogen for citation-verified explanations paired with interactive subject lab charts.',
  },
  {
    sceneNumber: 6,
    title: 'Audit Trail, Docs & Local Desktop Package',
    slideFilename: 'slide-6.png',
    voiceStyle: 'Clear, authoritative health-tech product narrator',
    narration:
      'Every approval, analysis run, and export writes to an append-only Firestore audit trail. Stakeholders can pull governance reports, read the BRD, TRD, and User Manual, or download the complete desktop zip package to run ClinIQ AI locally.',
  },
];

/**
 * Resolves and verifies the pre-rendered base 1080p MP4 path under `public/demo/`.
 *
 * @returns Absolute path to `public/demo/cliniq-ai-demo.mp4`.
 */
export function getBaseDemoVideoPath(): string {
  logServerCall('demoVideoService.getBaseDemoVideoPath', {});
  const videoPath = path.resolve(
    process.cwd(),
    'public',
    'demo',
    'cliniq-ai-demo.mp4',
  );
  if (!fs.existsSync(videoPath)) {
    throw new Error(
      'Base demo video asset (public/demo/cliniq-ai-demo.mp4) was not found on disk.',
    );
  }
  return videoPath;
}

/**
 * Parses the exact playback duration (in seconds) of a Gemini TTS RIFF/WAV buffer.
 *
 * @param wavBuffer - Complete WAV buffer returned by unary `generateContent`.
 * @returns Duration in seconds (clamped to >= 2.0s).
 */
function parseWavDurationSeconds(wavBuffer: Buffer): number {
  if (
    wavBuffer.length < 44 ||
    wavBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    wavBuffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    throw new Error(
      'Gemini TTS returned an unexpected non-WAV audio payload.',
    );
  }
  const byteRate = wavBuffer.readUInt32LE(28);
  if (!Number.isFinite(byteRate) || byteRate <= 0) {
    // Default Gemini 3.8 TTS format: 24 kHz * 1 channel * 16-bit (2 bytes) = 48,000 B/s
    return Math.max(2.0, (wavBuffer.length - 44) / 48000);
  }
  return Math.max(2.0, (wavBuffer.length - 44) / byteRate);
}

/**
 * Synthesizes a single scene WAV narration buffer via `gemini-3.8-flash-lite-tts`.
 *
 * @param scene - Scene script and voice direction metadata.
 * @returns Complete RIFF WAV `Buffer` and calculated duration in seconds.
 */
async function synthesizeSceneNarrationWav(
  scene: DemoSceneScript,
): Promise<{ wavBuffer: Buffer; durationSec: number }> {
  logServerCall('demoVideoService.synthesizeSceneNarrationWav', {
    sceneNumber: scene.sceneNumber,
    model: SERVER_CONFIG.gemini.ttsModelId,
    voiceName: SERVER_CONFIG.gemini.ttsVoiceName,
    textLength: scene.narration.length,
  });

  const ai = getV1BetaClient();
  const response = await ai.models.generateContent({
    model: SERVER_CONFIG.gemini.ttsModelId,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: scene.narration,
            speechMetadata: {
              style: scene.voiceStyle,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: SERVER_CONFIG.gemini.ttsVoiceName,
          },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error(
      `Gemini TTS returned empty audio for scene ${scene.sceneNumber} (${scene.title}).`,
    );
  }

  const wavBuffer = Buffer.from(base64Audio, 'base64');
  const durationSec = parseWavDurationSeconds(wavBuffer);
  return { wavBuffer, durationSec };
}

/**
 * Generates a full 1080p MP4 demo video combining all 6 rendered UI slides with
 * synchronized `gemini-3.8-flash-lite-tts` voiceover narration via `ffmpeg`.
 *
 * @returns `{ filename, buffer, totalDurationSec, sceneCount }` ready for HTTP download.
 */
export async function generateNarratedDemoVideoMp4(): Promise<{
  filename: string;
  buffer: Buffer;
  totalDurationSec: number;
  sceneCount: number;
}> {
  logServerCall('demoVideoService.generateNarratedDemoVideoMp4', {
    sceneCount: DEMO_VIDEO_SCENES.length,
    model: SERVER_CONFIG.gemini.ttsModelId,
  });

  const slidesDir = path.resolve(process.cwd(), 'public', 'demo', 'slides');
  for (const scene of DEMO_VIDEO_SCENES) {
    const slidePath = path.join(slidesDir, scene.slideFilename);
    if (!fs.existsSync(slidePath)) {
      throw new Error(
        `Missing slide image ${scene.slideFilename} in public/demo/slides/.`,
      );
    }
  }

  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), `cliniq-video-${crypto.randomBytes(4).toString('hex')}-`),
  );

  try {
    // Synthesize all 6 scene voiceovers sequentially to respect rate limits cleanly
    const sceneAssets: Array<{
      scene: DemoSceneScript;
      slidePath: string;
      wavPath: string;
      audioDurationSec: number;
      slideDurationSec: number;
    }> = [];

    const fadeSec = 0.4;

    for (let idx = 0; idx < DEMO_VIDEO_SCENES.length; idx += 1) {
      const scene = DEMO_VIDEO_SCENES[idx];
      const { wavBuffer, durationSec } =
        await synthesizeSceneNarrationWav(scene);
      const wavPath = path.join(tempDir, `scene-${scene.sceneNumber}.wav`);
      fs.writeFileSync(wavPath, wavBuffer);

      const isLast = idx === DEMO_VIDEO_SCENES.length - 1;
      // Add subtle pause after each scene; non-final scenes include fade overlap
      const slideDurationSec = durationSec + (isLast ? 0.6 : 0.4 + fadeSec);

      sceneAssets.push({
        scene,
        slidePath: path.join(slidesDir, scene.slideFilename),
        wavPath,
        audioDurationSec: durationSec,
        slideDurationSec,
      });
    }

    // Build FFmpeg input arguments: first N slide loops, then N WAV narration inputs
    const ffmpegArgs: string[] = ['-y'];
    for (const item of sceneAssets) {
      ffmpegArgs.push(
        '-loop',
        '1',
        '-t',
        item.slideDurationSec.toFixed(3),
        '-i',
        item.slidePath,
      );
    }
    for (const item of sceneAssets) {
      ffmpegArgs.push('-i', item.wavPath);
    }

    // Video xfade filter chain across the 6 slides
    const filterParts: string[] = [];
    let currentVideoLabel = '[0:v]';
    let offset = sceneAssets[0].slideDurationSec - fadeSec;

    for (let i = 1; i < sceneAssets.length; i += 1) {
      const nextLabel = `[${i}:v]`;
      const outLabel = i < sceneAssets.length - 1 ? `[v${i}]` : '[vxfade]';
      filterParts.push(
        `${currentVideoLabel}${nextLabel}xfade=transition=fade:duration=${fadeSec.toFixed(2)}:offset=${offset.toFixed(3)}${outLabel}`,
      );
      currentVideoLabel = outLabel;
      if (i < sceneAssets.length - 1) {
        offset += sceneAssets[i].slideDurationSec - fadeSec;
      }
    }
    filterParts.push('[vxfade]format=yuv420p[vout]');

    // Audio pad & concat filter chain matching exact xfade timeline
    const audioConcatInputs: string[] = [];
    let totalDurationSec = 0;
    for (let i = 0; i < sceneAssets.length; i += 1) {
      const audioInputIdx = sceneAssets.length + i;
      const isLast = i === sceneAssets.length - 1;
      const targetAudioDur = isLast
        ? sceneAssets[i].slideDurationSec
        : sceneAssets[i].slideDurationSec - fadeSec;
      totalDurationSec += targetAudioDur;
      filterParts.push(
        `[${audioInputIdx}:a]apad=whole_dur=${targetAudioDur.toFixed(3)}[a${i}]`,
      );
      audioConcatInputs.push(`[a${i}]`);
    }
    filterParts.push(
      `${audioConcatInputs.join('')}concat=n=${sceneAssets.length}:v=0:a=1[aout]`,
    );

    const outputPath = path.join(tempDir, 'cliniq-ai-narrated-demo.mp4');
    ffmpegArgs.push(
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-r',
      '30',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-movflags',
      '+faststart',
      '-shortest',
      outputPath,
    );

    await execFileAsync('ffmpeg', ffmpegArgs, { maxBuffer: 10 * 1024 * 1024 });
    const buffer = fs.readFileSync(outputPath);

    return {
      filename: 'cliniq-ai-narrated-demo.mp4',
      buffer,
      totalDurationSec: Number(totalDurationSec.toFixed(1)),
      sceneCount: sceneAssets.length,
    };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
