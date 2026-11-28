/**
 * Workspace Access Approval Gate Screen (Pending / Rejected / Suspended).
 *
 * Feature Overview:
 * Shown to authenticated Google users whose Firestore `/workspace_users/{uid}` profile
 * is not yet `approved`. Displays real-time approval status (automatically unlocking the
 * full ClinIQ AI workspace the instant an Admin or Super Admin approves the account),
 * lets pending or rejected users submit their clinical department and access justification,
 * and shows any Admin governance decision note clearly.
 *
 * Use Cases:
 * 1. Pending Reviewer Onboarding: Submitting department and study justification while
 *    waiting for an Admin or Super Admin to approve access.
 * 2. Rejected / Suspended Clarity: Showing the exact reviewer note and allowing
 *    resubmission if rejected (or sign-out if suspended).
 */

import { CheckCircle2, Clock, LogOut, Send, ShieldAlert } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { submitAccessRequestDetails } from '../services/governanceService';
import { ApprovalStatus, type WorkspaceUserDoc } from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';

interface AccessPendingPageProps {
  profile: WorkspaceUserDoc;
  onSignOut: () => void;
}

/**
 * Renders the approval-gate waiting and access-request screen.
 *
 * @param props - Current unapproved `WorkspaceUserDoc` and sign-out callback.
 * @returns Full-viewport access request & status view.
 */
export function AccessPendingPage({
  profile,
  onSignOut,
}: AccessPendingPageProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [department, setDepartment] = useState(profile.department);
  const [requestReason, setRequestReason] = useState(profile.requestReason);
  const [submitting, setSubmitting] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSuspended = profile.status === ApprovalStatus.Suspended;
  const isRejected = profile.status === ApprovalStatus.Rejected;

  /**
   * Saves updated department and justification details to Firestore and appends an
   * `ACCESS_REQUESTED` immutable audit event.
   *
   * @param event - Form submission event.
   */
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    logFunctionCall('AccessPendingPage.handleSubmit', {
      uid: profile.uid,
      department,
    });
    setSubmitting(true);
    setSavedNotice(null);
    setErrorMessage(null);
    try {
      await submitAccessRequestDetails(profile, {
        displayName,
        department,
        requestReason,
      });
      setSavedNotice(
        'Access request submitted. This page will unlock automatically once an Admin or Super Admin approves your account.',
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to submit access request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div className="bg-[#0F172A] text-slate-200 px-4 py-1.5 text-xs tracking-wide text-center">
        {APP_CONFIG.guardrails.conceptNotice}
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl p-7 sm:p-8 space-y-6">
          {/* Status Header */}
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
            <div className="flex items-start gap-3">
              {isSuspended || isRejected ? (
                <ShieldAlert
                  className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <Clock
                  className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-1">
                <div className="text-xs font-mono text-slate-500">
                  ClinIQ AI Workspace Access Gate
                </div>
                <h1 className="text-lg font-bold text-[#0F172A]">
                  {isSuspended
                    ? 'Workspace Access Suspended'
                    : isRejected
                      ? 'Access Request Declined'
                      : 'Pending Admin / Super Admin Approval'}
                </h1>
                <div className="text-xs text-slate-600 font-mono">
                  {profile.email}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                logFunctionCall('AccessPendingPage.onSignOut', {
                  email: profile.email,
                });
                onSignOut();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-[#0F172A] border border-slate-300 rounded-md cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>

          {/* Decision Note from Admin / Super Admin if present */}
          {profile.decisionNote && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1">
              <div className="font-semibold text-[#0F172A]">
                Governance note from {profile.approvedByEmail || 'Administrator'}
              </div>
              <p className="text-slate-700 leading-relaxed">
                {profile.decisionNote}
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626]"
            >
              {errorMessage}
            </div>
          )}

          {savedNotice && (
            <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-[#0D9488] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed">{savedNotice}</span>
            </div>
          )}

          {isSuspended ? (
            <div className="text-xs text-slate-600 leading-relaxed space-y-2">
              <p>
                Your workspace account is currently suspended. Contact your ClinIQ AI
                Super Admin or Clinical QA Lead to review and reactivate access.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Provide your clinical role details below so an Admin or Super Admin can
                verify your trial delegation and approve workspace entry. This screen
                listens for approval in real time.
              </p>

              <div className="space-y-1.5">
                <label
                  htmlFor="req-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="req-name"
                  type="text"
                  required
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="req-dept"
                  className="block text-xs font-medium text-slate-700"
                >
                  Clinical Department / Trial Site
                </label>
                <input
                  id="req-dept"
                  type="text"
                  required
                  maxLength={120}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Phase III Hepatology Data Management · SITE-02"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="req-reason"
                  className="block text-xs font-medium text-slate-700"
                >
                  Access Justification
                </label>
                <textarea
                  id="req-reason"
                  rows={3}
                  required
                  maxLength={500}
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="Describe which clinical trial study or QA review responsibilities require access..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] font-mono text-slate-400">
                  Real-time approval listener active
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Submitting...'
                      : isRejected
                        ? 'Resubmit Access Request'
                        : 'Submit Access Request'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
