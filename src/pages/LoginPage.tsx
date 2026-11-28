/**
 * Screen 1 — Firebase Google Sign-In & Two-Tier RBAC Governance Landing Page.
 *
 * Feature Overview:
 * Authenticates clinical users via Firebase Google Sign-In (`signInWithPopup`) with
 * mandatory verified email enforcement. Explains the ClinIQ AI approval gate clearly:
 * the designated Super Admin (`super.admin@cliniq.trial`) is automatically bootstrapped
 * on sign-in, while all other users submit an Access Request approved by an Admin or
 * Super Admin in Firestore before entering the clinical workspace.
 *
 * Use Cases:
 * 1. Super Admin Login: Signing in with Google to enter the workspace and govern
 *    incoming user access requests, Admin role promotions, and audit reports.
 * 2. New Reviewer Onboarding: Signing in with Google to request workspace access and
 *    unlock automatically once approved by an Admin or Super Admin.
 */

import { ArrowRight, CheckCircle2, Download, Film, Lock, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { APP_CONFIG } from '../config/appConfig';
import { auth, googleProvider } from '../services/firebaseApp';
import { logFunctionCall } from '../utils/logger';

interface LoginPageProps {
  externalError?: string | null;
}

/**
 * Renders the ClinIQ AI Google Sign-In landing screen (Screen 1).
 *
 * @param props - Optional external authentication error message.
 * @returns Full-viewport clinical sign-in layout.
 */
export function LoginPage({ externalError }: LoginPageProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showVideoPreview, setShowVideoPreview] = useState(false);

  /**
   * Launches the Firebase Google Sign-In popup (`signInWithPopup`).
   */
  const handleGoogleSignIn = async () => {
    logFunctionCall('LoginPage.handleGoogleSignIn', {});
    setErrorMessage(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Google sign-in could not be completed. Please allow popups and try again.';
      setErrorMessage(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in window was closed before completing authentication.'
          : msg,
      );
    } finally {
      setSigningIn(false);
    }
  };

  const displayError = errorMessage || externalError;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div className="bg-[#0F172A] text-slate-200 px-4 py-1.5 text-xs tracking-wide text-center">
        {APP_CONFIG.guardrails.conceptNotice}
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          {/* Left Narrative & Clinical Architecture Panel */}
          <section className="lg:col-span-6 p-8 sm:p-10 bg-[#0F172A] text-white flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <div className="text-xs font-mono text-teal-300 tracking-wide">
                ClinIQ AI · Governed Clinical Trial Data Quality
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
                Approval-gated clinical QA with explainable Gemini 4 review
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Protect trial tables behind Super Admin and Admin access approvals, enforce
                HTTP 422 PII header blocking, detect protocol and cross-signal anomalies, and
                export immutable audit trails and review dossiers.
              </p>
            </div>

            <div className="space-y-3 pt-6 border-t border-slate-800 text-xs text-slate-300">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-medium text-white">Two-Tier RBAC Approval Gate</div>
                  <div className="text-slate-400 mt-0.5">
                    Super Admins appoint Admins; both approve or revoke Reviewer access in real time.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-medium text-white">Immutable Governance Audit Trail</div>
                  <div className="text-slate-400 mt-0.5">
                    Every login, approval, role change, analysis run, review, and report pull is logged permanently.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-medium text-white">Grounded Gemini 4 Pipeline</div>
                  <div className="text-slate-400 mt-0.5">
                    gemini-decision-1 urgency gating + gemini-4-hydrogen verified explanations.
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Right Google Sign-In & Onboarding Flow */}
          <section className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-[#0F172A]">
                Workspace Sign-In
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Authenticate with your verified Google account. Approved members enter
                immediately; new users submit an access request for Admin or Super Admin review.
              </p>
            </div>

            {displayError && (
              <div
                role="alert"
                className="p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5 text-xs text-[#DC2626]"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed">{displayError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <span>
                {signingIn ? 'Verifying Google account...' : 'Sign in with Google'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="pt-5 border-t border-slate-200 space-y-3 text-xs">
              <div className="font-semibold text-[#0F172A]">
                How workspace access approval works
              </div>
              <ol className="space-y-2 text-slate-600 leading-relaxed">
                <li className="flex gap-2">
                  <span className="font-mono text-[#0D9488] font-semibold">01.</span>
                  <span>
                    <strong className="text-[#0F172A]">Super Admin Bootstrap:</strong>{' '}
                    <span className="font-mono text-slate-800">
                      {APP_CONFIG.governance.bootstrapSuperAdminEmail}
                    </span>{' '}
                    is provisioned automatically as Super Admin with full governance control.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="font-mono text-[#0D9488] font-semibold">02.</span>
                  <span>
                    <strong className="text-[#0F172A]">New User Request:</strong> Any other
                    verified Google account enters a pending queue and submits their clinical
                    department and justification.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="font-mono text-[#0D9488] font-semibold">03.</span>
                  <span>
                    <strong className="text-[#0F172A]">Instant Approval Unlock:</strong> Once
                    an Admin or Super Admin approves the request, the workspace unlocks
                    automatically with full audit logging.
                  </span>
                </li>
              </ol>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 border border-slate-200 rounded-md">
                <div className="flex items-center gap-2 text-xs">
                  <Film className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      Product Demo Video (1080p MP4 + Voiceover)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      1m 57s narrated walkthrough ready for Kaggle &amp; Google Vids
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowVideoPreview((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>{showVideoPreview ? 'Hide Preview' : 'Preview'}</span>
                  </button>
                  <a
                    href="/demo/cliniq-ai-demo.mp4?v=voiceover"
                    download="cliniq-ai-demo.mp4"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Download .mp4</span>
                  </a>
                </div>
              </div>

              {showVideoPreview && (
                <div className="aspect-video w-full bg-[#0F172A] rounded-md overflow-hidden border border-slate-200">
                  <video
                    controls
                    preload="metadata"
                    poster="/demo/slides/slide-1.png"
                    src="/demo/cliniq-ai-demo.mp4?v=voiceover"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
