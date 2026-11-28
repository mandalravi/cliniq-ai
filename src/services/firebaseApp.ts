/**
 * Firebase SDK Initialization, Boot Connection Probe & Structured Firestore Error Handler.
 *
 * Feature Overview:
 * Initializes the Firebase client SDK from `firebase-applet-config.json`, binds the
 * provisioned named Firestore database (`firebaseConfig.firestoreDatabaseId`), configures
 * Google Sign-In (`GoogleAuthProvider`), performs the mandatory startup `getDocFromServer`
 * connectivity validation, and exposes `handleFirestoreError()` returning structured
 * `FirestoreErrorInfo` JSON payloads on every permission or database failure.
 *
 * Use Cases:
 * 1. Persistent Auth & Database Access: Providing singleton `auth`, `db`, and
 *    `googleProvider` instances across the ClinIQ AI React workspace.
 * 2. Diagnostics & Rule Verification: Emitting structured `FirestoreErrorInfo` records
 *    for ErrorBoundary surfacing and security-rule troubleshooting.
 */

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { logFunctionCall } from '../utils/logger';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Validates initial Firestore server reachability on app boot so misconfigured or
 * offline database setups are surfaced immediately.
 */
async function testConnection(): Promise<void> {
  logFunctionCall('firebaseApp.testConnection', {
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId,
  });
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

/**
 * Converts a Firestore exception into a structured JSON `FirestoreErrorInfo` error
 * containing operation metadata and current Firebase Auth claims, then rethrows.
 *
 * @param error - Unknown caught Firestore error.
 * @param operationType - Firestore operation category (`create`, `update`, `get`, `list`, etc.).
 * @param path - Collection or document path where the operation failed.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
