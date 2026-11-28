/**
 * Source Implementation Plan Markdown Loader Hook.
 *
 * Feature Overview:
 * Asynchronously fetches the attached source implementation plan file
 * (`/assets/aistudio/IMPLEMENTATION_PLAN_a8cbf8ba.md`) from the application's public
 * asset path so users can inspect the exact original Markdown side-by-side with the
 * generated `PROJECT_STRUCTURE.md` documentation. Handles loading, error, and populated
 * states cleanly.
 *
 * Use Cases:
 * 1. Source Verification: Letting engineers audit the generated project structure
 *    documentation directly against the original 4-Sprint Implementation Plan.
 * 2. Resilient State Rendering: Providing explicit loading and error recovery paths
 *    inside `MarkdownExportView.tsx`.
 */

import { useEffect, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { logFunctionCall } from '../utils/logger';

interface SourceMarkdownState {
  content: string;
  isLoading: boolean;
  error: string | null;
}

/**
 * React hook that loads the attached source Markdown plan from `APP_CONFIG.app.sourcePlanPath`.
 *
 * @returns Object containing raw markdown `content`, `isLoading`, and `error`.
 */
export function useSourceMarkdown(): SourceMarkdownState {
  const [state, setState] = useState<SourceMarkdownState>({
    content: '',
    isLoading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;
    const url = APP_CONFIG.app.sourcePlanPath;
    logFunctionCall('useSourceMarkdown.fetch', { url });

    fetch(url)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} loading source plan`);
        }
        return res.text();
      })
      .then((text) => {
        if (active) {
          setState({ content: text, isLoading: false, error: null });
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const message =
            err instanceof Error ? err.message : 'Unable to load source markdown file.';
          setState({ content: '', isLoading: false, error: message });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return state;
}
