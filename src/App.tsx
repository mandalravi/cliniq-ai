/**
 * Root Application Shell for ClinIQ AI — Clinical Trial Data Quality & RBAC Governance.
 *
 * Feature Overview:
 * Connects Firebase Authentication (`onAuthStateChanged`), Cloud Firestore real-time
 * RBAC governance (`workspace_users`, `admins`, `access_invites`, `audit_logs`,
 * `run_snapshots`), and the Express + Gemini 4 analysis backend (`/api/*`) into a
 * cohesive, approval-gated clinical workspace:
 *   1. Unauthenticated -> `LoginPage` (Google Sign-In via Firebase Auth).
 *   2. Signed in, `status !== 'approved'` -> `AccessPendingPage` (real-time listener
 *      unlocks automatically when an Admin or Super Admin approves access).
 *   3. Approved (`reviewer` / `admin` / `super_admin`) -> Exchanges verified Firebase ID
 *      token at `POST /api/auth/firebase-session` for an in-memory Express Bearer token
 *      and renders the full ClinIQ AI workspace (`Upload & Ingest`, `Quality Dashboard`,
 *      `Findings Queue`, `Review Report`, `Admin & Approvals`, `Audit & Pull Reports`,
 *      and `BRD / TRD / Manual`).
 *
 * Use Cases:
 * 1. Real-Time Governance & Approval: Super Admins and Admins approve waiting users and
 *    watch audit logs update instantaneously across sessions.
 * 2. End-to-End Clinical QA & Audit Persistence: Persisting completed analysis runs and
 *    finding sign-offs directly into Firestore `run_snapshots` and immutable `audit_logs`.
 */

import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AnalysisRun,
  ClinicalSeverity,
  EnrichedFinding,
  ReviewRecord,
  RunKpis,
} from '../server/types/clinicalTypes';
import { ClinicalSidebar } from './components/ClinicalSidebar';
import { ClinicalTopBar, type WorkspaceView } from './components/ClinicalTopBar';
import { FindingDetailDrawer } from './components/FindingDetailDrawer';
import { APP_CONFIG } from './config/appConfig';
import { AccessPendingPage } from './pages/AccessPendingPage';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { AuditAndReportsPage } from './pages/AuditAndReportsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DemoVideoPage } from './pages/DemoVideoPage';
import { FindingsTablePage } from './pages/FindingsTablePage';
import { GovernanceDocsPage } from './pages/GovernanceDocsPage';
import { LoginPage } from './pages/LoginPage';
import { ReviewReportPage } from './pages/ReviewReportPage';
import { UploadPage } from './pages/UploadPage';
import { WorkbenchPage } from './pages/WorkbenchPage';
import {
  downloadRunReport,
  exchangeFirebaseIdToken,
  signOutReviewer,
} from './services/cliniqApiClient';
import { auth } from './services/firebaseApp';
import {
  ensureWorkspaceUserProfile,
  persistRunSnapshot,
  recordAuditEvent,
  subscribeToAccessInvites,
  subscribeToAuditLogs,
  subscribeToCurrentUserProfile,
  subscribeToRunSnapshots,
  subscribeToWorkspaceUsers,
  syncFindingReviewToFirestore,
} from './services/governanceService';
import {
  type AccessInviteDoc,
  ApprovalStatus,
  type AuditLogDoc,
  type RunSnapshotDoc,
  WorkspaceRole,
  type WorkspaceUserDoc,
} from './types/governanceTypes';
import { logFunctionCall } from './utils/logger';

interface FindingsPresetFilter {
  severity: ClinicalSeverity | 'ALL';
  category: string;
  version: number;
}

/**
 * Root React component orchestrating Firebase RBAC authentication and the ClinIQ AI workspace.
 *
 * @returns Full-viewport authentication gate or clinical governance workspace.
 */
export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUserProfile, setCurrentUserProfile] =
    useState<WorkspaceUserDoc | null>(null);
  const [apiToken, setApiToken] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Governance Firestore real-time streams
  const [workspaceUsers, setWorkspaceUsers] = useState<WorkspaceUserDoc[]>([]);
  const [accessInvites, setAccessInvites] = useState<AccessInviteDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [runSnapshots, setRunSnapshots] = useState<RunSnapshotDoc[]>([]);

  // Workspace view & active clinical run state
  const [activeView, setActiveView] = useState<WorkspaceView>('upload');
  const [activeRun, setActiveRun] = useState<AnalysisRun | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [exportToastError, setExportToastError] = useState<string | null>(null);
  const [findingsPreset, setFindingsPreset] = useState<FindingsPresetFilter>({
    severity: 'ALL',
    category: 'ALL',
    version: 0,
  });

  // 1. Observe Firebase Authentication state and bootstrap/subscribe user profile
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setCurrentUserProfile(null);
        setApiToken(null);
        setWorkspaceUsers([]);
        setAccessInvites([]);
        setAuditLogs([]);
        setRunSnapshots([]);
        setActiveRun(null);
        setSelectedFindingId(null);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      ensureWorkspaceUserProfile(user)
        .then((initialProfile) => {
          setCurrentUserProfile(initialProfile);
          setAuthReady(true);
          unsubProfile = subscribeToCurrentUserProfile(
            user.uid,
            (updated) => {
              if (updated) {
                setCurrentUserProfile(updated);
              }
            },
            (err) => setAuthError(err.message),
          );
        })
        .catch((err: unknown) => {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Unable to initialize your workspace profile.',
          );
          setAuthReady(true);
        });
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const isApproved =
    currentUserProfile?.status === ApprovalStatus.Approved;
  const isElevated =
    currentUserProfile?.role === WorkspaceRole.SuperAdmin ||
    currentUserProfile?.role === WorkspaceRole.Admin;

  // 2. Exchange verified Firebase ID Token for Express Bearer Session once approved
  useEffect(() => {
    if (!firebaseUser || !currentUserProfile || !isApproved) {
      setApiToken(null);
      return;
    }

    let cancelled = false;
    const roleLabel = APP_CONFIG.governance.roleLabels[currentUserProfile.role];
    firebaseUser
      .getIdToken()
      .then((idToken) => exchangeFirebaseIdToken(idToken, roleLabel))
      .then((session) => {
        if (!cancelled) {
          setApiToken(session.token);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'Unable to establish backend clinical analysis session.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, currentUserProfile?.uid, currentUserProfile?.role, isApproved]);

  // 3. Attach Firestore governance listeners ONLY when user is authenticated and approved
  useEffect(() => {
    if (!currentUserProfile || !isApproved) {
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      subscribeToAuditLogs(currentUserProfile, setAuditLogs, (err) =>
        setExportToastError(err.message),
      ),
    );
    unsubs.push(
      subscribeToRunSnapshots(currentUserProfile, setRunSnapshots, (err) =>
        setExportToastError(err.message),
      ),
    );

    if (isElevated) {
      unsubs.push(
        subscribeToWorkspaceUsers(setWorkspaceUsers, (err) =>
          setExportToastError(err.message),
        ),
      );
      unsubs.push(
        subscribeToAccessInvites(setAccessInvites, (err) =>
          setExportToastError(err.message),
        ),
      );
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [currentUserProfile?.uid, currentUserProfile?.role, isApproved, isElevated]);

  /**
   * Signs out from both the Express backend session and Firebase Auth.
   */
  const handleSignOut = useCallback(async () => {
    logFunctionCall('App.handleSignOut', {
      email: currentUserProfile?.email ?? 'unknown',
    });
    if (apiToken) {
      try {
        await signOutReviewer(apiToken);
      } catch {
        // Proceed cleanly even if Express session expired
      }
    }
    await signOut(auth);
    setActiveView('upload');
  }, [apiToken, currentUserProfile?.email]);

  /**
   * Transitions to Quality Dashboard on run completion and persists snapshot to Firestore.
   *
   * @param run - Completed `AnalysisRun` returned by Express backend.
   */
  const handleRunCompleted = useCallback(
    (run: AnalysisRun) => {
      logFunctionCall('App.handleRunCompleted', {
        runId: run.run_id,
        flags: run.kpis.potential_flags,
      });
      setActiveRun(run);
      setSelectedFindingId(null);
      setActiveView('dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (currentUserProfile) {
        void persistRunSnapshot(currentUserProfile, run).catch((err: unknown) => {
          setExportToastError(
            err instanceof Error
              ? err.message
              : 'Run completed, but Firestore snapshot persistence encountered an error.',
          );
        });
      }
    },
    [currentUserProfile],
  );

  /**
   * Switches the active workspace screen.
   *
   * @param view - Target `WorkspaceView`.
   */
  const handleSelectView = useCallback((view: WorkspaceView) => {
    logFunctionCall('App.handleSelectView', { view });
    setExportToastError(null);
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  /**
   * Navigates from Dashboard drill-downs to Findings Queue with preset filters.
   *
   * @param filter - Optional preset severity and/or category filter.
   */
  const handleNavigateFindings = useCallback(
    (filter?: { severity?: ClinicalSeverity; category?: string }) => {
      logFunctionCall('App.handleNavigateFindings', { filter: filter ?? {} });
      setFindingsPreset((prev) => ({
        severity: filter?.severity ?? 'ALL',
        category: filter?.category ?? 'ALL',
        version: prev.version + 1,
      }));
      setActiveView('findings');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  /**
   * Merges a newly saved human finding decision into `activeRun` and syncs tallies +
   * immutable audit trail entry to Firestore.
   *
   * @param updatedFinding - Updated finding record.
   * @param review - Newly created review record.
   * @param kpis - Recalculated run KPI counters.
   */
  const handleReviewSaved = useCallback(
    (updatedFinding: EnrichedFinding, review: ReviewRecord, kpis: RunKpis) => {
      logFunctionCall('App.handleReviewSaved', {
        findingId: updatedFinding.finding_id,
        reviewId: review.review_id,
        reviewedCount: kpis.reviewed_count,
      });
      setActiveRun((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          kpis,
          findings: prev.findings.map((f) =>
            f.finding_id === updatedFinding.finding_id ? updatedFinding : f,
          ),
        };
      });

      if (currentUserProfile && activeRun) {
        void syncFindingReviewToFirestore({
          actor: currentUserProfile,
          runId: activeRun.run_id,
          findingId: updatedFinding.finding_id,
          subjectId: updatedFinding.subject_id,
          decision: review.decision,
          note: review.note,
          kpis,
        }).catch(() => {
          // Non-blocking background sync error handled cleanly
        });
      }
    },
    [currentUserProfile, activeRun],
  );

  /**
   * Exports active run CSV report from top header and logs `REPORT_PULLED` in Firestore.
   */
  const handleTopBarExportCsv = useCallback(async () => {
    if (!apiToken || !activeRun) return;
    logFunctionCall('App.handleTopBarExportCsv', { runId: activeRun.run_id });
    setExportToastError(null);
    try {
      await downloadRunReport(apiToken, activeRun.run_id, 'csv');
      if (currentUserProfile) {
        await recordAuditEvent({
          action: 'REPORT_PULLED',
          actorUid: currentUserProfile.uid,
          actorEmail: currentUserProfile.email,
          actorRole: currentUserProfile.role,
          targetType: 'report',
          targetId: activeRun.run_id,
          targetLabel: `cliniq_review_report_${activeRun.run_id}.csv`,
          summary: `${currentUserProfile.email} exported clinical review CSV for ${activeRun.run_id}.`,
          metadataText: `flags=${activeRun.kpis.potential_flags}; reviewed=${activeRun.kpis.reviewed_count}`,
        });
      }
    } catch (err: unknown) {
      setExportToastError(
        err instanceof Error ? err.message : 'Unable to export CSV report.',
      );
    }
  }, [apiToken, activeRun, currentUserProfile]);

  const selectedFindingIndex = useMemo(() => {
    if (!activeRun || !selectedFindingId) return -1;
    return activeRun.findings.findIndex((f) => f.finding_id === selectedFindingId);
  }, [activeRun, selectedFindingId]);

  const selectedFinding =
    selectedFindingIndex >= 0 && activeRun
      ? activeRun.findings[selectedFindingIndex]
      : null;

  const pendingApprovalCount = useMemo(
    () =>
      workspaceUsers.filter((u) => u.status === ApprovalStatus.Pending).length,
    [workspaceUsers],
  );

  /**
   * Steps forward or backward inside the Finding Detail Drawer.
   *
   * @param direction - `'prev'` or `'next'`.
   */
  const handleStepFinding = useCallback(
    (direction: 'prev' | 'next') => {
      if (!activeRun || selectedFindingIndex < 0) return;
      const nextIndex =
        direction === 'prev' ? selectedFindingIndex - 1 : selectedFindingIndex + 1;
      if (nextIndex >= 0 && nextIndex < activeRun.findings.length) {
        setSelectedFindingId(activeRun.findings[nextIndex].finding_id);
      }
    },
    [activeRun, selectedFindingIndex],
  );

  // Loading state while verifying Firebase Auth & profile
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <div className="bg-[#0F172A] text-slate-200 px-4 py-1.5 text-xs tracking-wide text-center">
          {APP_CONFIG.guardrails.conceptNotice}
        </div>
        <div className="flex-1 flex items-center justify-center text-xs font-mono text-slate-500">
          Verifying workspace identity and approval status...
        </div>
      </div>
    );
  }

  // Gate 1: Unauthenticated -> Google Sign-In
  if (!firebaseUser || !currentUserProfile) {
    return <LoginPage externalError={authError} />;
  }

  // Gate 2: Authenticated but Pending / Rejected / Suspended -> Approval Gate
  if (!isApproved) {
    return (
      <AccessPendingPage
        profile={currentUserProfile}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  // Gate 3: Approved User -> Waiting briefly for Express Bearer token exchange
  if (!apiToken) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <div className="bg-[#0F172A] text-slate-200 px-4 py-1.5 text-xs tracking-wide text-center">
          {APP_CONFIG.guardrails.conceptNotice}
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-4 text-center">
          <div className="text-xs font-mono text-slate-600">
            Establishing verified clinical API session...
          </div>
          {authError && (
            <div className="max-w-md p-3 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626]">
              {authError}
            </div>
          )}
        </div>
      </div>
    );
  }

  const roleLabel = APP_CONFIG.governance.roleLabels[currentUserProfile.role];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      <ClinicalTopBar
        activeView={activeView}
        activeRunId={activeRun?.run_id ?? null}
        roleLabel={roleLabel}
        onExportCsv={() => void handleTopBarExportCsv()}
        onNavigateUpload={() => handleSelectView('upload')}
        onOpenMobileNav={() => setMobileNavOpen(true)}
      />

      <div className="flex flex-1 min-w-0">
        <ClinicalSidebar
          activeView={activeView}
          onSelectView={handleSelectView}
          activeRun={activeRun}
          currentUser={currentUserProfile}
          pendingApprovalCount={pendingApprovalCount}
          auditLogCount={auditLogs.length}
          onSignOut={() => void handleSignOut()}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-8 py-8 max-w-[1280px] mx-auto w-full">
          {exportToastError && (
            <div
              role="alert"
              className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626] print:hidden"
            >
              {exportToastError}
            </div>
          )}

          {activeView === 'upload' && (
            <UploadPage
              token={apiToken}
              activeRun={activeRun}
              onRunCompleted={handleRunCompleted}
              onNavigateDashboard={() => handleSelectView('dashboard')}
            />
          )}

          {activeView === 'workbench' && (
            <WorkbenchPage
              token={apiToken}
              currentUser={currentUserProfile}
              onRunCompleted={handleRunCompleted}
            />
          )}

          {activeView === 'dashboard' && activeRun && (
            <DashboardPage
              run={activeRun}
              onSelectFinding={setSelectedFindingId}
              onNavigateFindings={handleNavigateFindings}
              onNavigateReport={() => handleSelectView('report')}
            />
          )}

          {activeView === 'findings' && activeRun && (
            <FindingsTablePage
              key={findingsPreset.version}
              run={activeRun}
              initialSeverity={findingsPreset.severity}
              initialCategory={findingsPreset.category}
              onSelectFinding={setSelectedFindingId}
            />
          )}

          {activeView === 'report' && activeRun && (
            <ReviewReportPage
              token={apiToken}
              run={activeRun}
              onSelectFinding={setSelectedFindingId}
            />
          )}

          {activeView === 'admin' && isElevated && (
            <AdminConsolePage
              currentUser={currentUserProfile}
              users={workspaceUsers}
              invites={accessInvites}
            />
          )}

          {activeView === 'audit' && (
            <AuditAndReportsPage
              currentUser={currentUserProfile}
              users={workspaceUsers}
              auditLogs={auditLogs}
              runSnapshots={runSnapshots}
            />
          )}

          {activeView === 'video' && (
            <DemoVideoPage
              token={apiToken}
              currentUser={currentUserProfile}
            />
          )}

          {activeView === 'docs' && (
            <GovernanceDocsPage
              token={apiToken}
              currentUser={currentUserProfile}
            />
          )}
        </main>
      </div>

      {activeRun && (
        <FindingDetailDrawer
          token={apiToken}
          runId={activeRun.run_id}
          finding={selectedFinding}
          findingIndex={selectedFindingIndex}
          totalFindings={activeRun.findings.length}
          onClose={() => setSelectedFindingId(null)}
          onStepFinding={handleStepFinding}
          onReviewSaved={handleReviewSaved}
        />
      )}
    </div>
  );
}
