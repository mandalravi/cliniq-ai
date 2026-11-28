/**
 * Persistent Sprint Verification Checklist Hook.
 *
 * Feature Overview:
 * Manages completion status for every verification milestone across Sprints 1–4 of the
 * ClinIQ AI build plan. Persists checked item IDs to `localStorage` under the centralized
 * key defined in `APP_CONFIG.app.checklistStorageKey` so engineers can track build
 * progress across browser sessions without losing state.
 *
 * Use Cases:
 * 1. Sprint Verification Tracking: Toggling individual verification milestones (e.g.,
 *    HTTP 422 PII rejection test, 12-flag ground truth recall test, BigQuery cache test).
 * 2. Progress Reporting: Calculating overall completion ratio across all 4 sprints.
 * 3. Resetting Progress: Allowing engineers to clear all checkboxes before a new sprint run.
 */

import { useCallback, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { logFunctionCall } from '../utils/logger';

/**
 * Loads the persisted map of completed checklist item IDs from `localStorage`.
 *
 * @returns Record mapping checklist item ID to boolean completion status.
 */
function readPersistedChecklist(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(APP_CONFIG.app.checklistStorageKey);
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, boolean>;
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * React hook providing persistent sprint checklist state, toggle handler, and reset handler.
 *
 * @returns Object containing `checkedMap`, `toggleItem`, and `resetChecklist`.
 */
export function useChecklistProgress() {
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() =>
    readPersistedChecklist(),
  );

  /**
   * Toggles a single verification item and persists the updated state to `localStorage`.
   *
   * @param itemId - Unique verification checklist item identifier.
   */
  const toggleItem = useCallback((itemId: string) => {
    logFunctionCall('useChecklistProgress.toggleItem', { itemId });
    setCheckedMap((prev) => {
      const next = { ...prev, [itemId]: !prev[itemId] };
      try {
        localStorage.setItem(APP_CONFIG.app.checklistStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota or sandbox restrictions gracefully.
      }
      return next;
    });
  }, []);

  /**
   * Clears all checked verification milestones and removes persisted storage state.
   */
  const resetChecklist = useCallback(() => {
    logFunctionCall('useChecklistProgress.resetChecklist', {});
    setCheckedMap({});
    try {
      localStorage.removeItem(APP_CONFIG.app.checklistStorageKey);
    } catch {
      // Ignore storage restrictions gracefully.
    }
  }, []);

  return { checkedMap, toggleItem, resetChecklist };
}
