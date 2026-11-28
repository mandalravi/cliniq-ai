/**
 * Cryptographic Firebase ID Token Verifier for the Express API Server.
 *
 * Feature Overview:
 * Verifies real Firebase Authentication ID tokens (RS256 JWTs) issued by Google
 * Identity Toolkit without requiring Firebase Admin SDK service account IAM
 * permissions. Downloads and caches Google's official public X.509 signing
 * certificates from `securetoken@system.gserviceaccount.com`, validates the RSA-SHA256
 * signature via Node's native `crypto` module, and enforces strict `aud`, `iss`, `exp`,
 * `iat`, `sub`, and `email_verified === true` claims against `firebase-applet-config.json`.
 *
 * Use Cases:
 * 1. Zero-Trust Backend Bridge: Exchanging a verified Firebase Google Sign-In ID token
 *    at `POST /api/auth/firebase-session` for a server-managed Express Bearer session
 *    used on `/api/ingest/*`, `/api/runs/*`, and `/api/findings/*`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { logServerCall } from '../utils/serverLogger';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

let certCache: CertCache | null = null;

/**
 * Reads the provisioned Firebase `projectId` from `firebase-applet-config.json`.
 *
 * @returns Provisioned Firebase project ID string.
 */
function getProvisionedProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('Firebase configuration file (firebase-applet-config.json) not found.');
  }
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
    projectId?: string;
  };
  if (!raw.projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json.');
  }
  return raw.projectId;
}

/**
 * Fetches and caches Google's official X.509 public signing certificates for Firebase Auth.
 *
 * @returns Map of `kid` key identifiers to PEM X.509 certificate strings.
 */
async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (HTTP ${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  certCache = {
    certs,
    expiresAt: Date.now() + Math.max(60, ttlSeconds - 60) * 1000,
  };
  return certs;
}

/**
 * Decodes a Base64URL-encoded JWT segment into a parsed JSON object.
 *
 * @param segment - Base64URL string segment.
 * @returns Parsed JSON record.
 */
function decodeJwtSegment(segment: string): Record<string, unknown> {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf-8');
  return JSON.parse(json) as Record<string, unknown>;
}

/**
 * Cryptographically verifies a Firebase Auth ID token against Google's X.509 certs.
 *
 * @param idToken - Raw JWT string from `user.getIdToken()`.
 * @returns Verified user identity claims (`uid`, `email`, `name`, `emailVerified`).
 */
export async function verifyFirebaseIdToken(
  idToken: string,
): Promise<VerifiedFirebaseToken> {
  logServerCall('firebaseTokenVerifier.verifyFirebaseIdToken', {
    tokenLength: idToken.length,
  });

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJwtSegment(headerB64);
  const payload = decodeJwtSegment(payloadB64);

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new Error('Unsupported Firebase ID token signature algorithm.');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Signing certificate not found for Firebase ID token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = Buffer.from(
    sigB64.replace(/-/g, '+').replace(/_/g, '/'),
    'base64',
  );
  const signatureValid = verifier.verify(certPem, signature);
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token cryptographic signature.');
  }

  const projectId = getProvisionedProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  const name =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : email.split('@')[0] || 'Clinical Reviewer';

  if (aud !== projectId) {
    throw new Error('Firebase ID token audience does not match this project.');
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (exp <= nowSec) {
    throw new Error('Firebase ID token has expired. Please sign in again.');
  }
  if (iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at timestamp is invalid.');
  }
  if (!sub || !email) {
    throw new Error('Firebase ID token missing required subject or email claims.');
  }
  if (!emailVerified) {
    throw new Error('Verified Google email address is required to access ClinIQ AI.');
  }

  return {
    uid: sub,
    email,
    name,
    emailVerified,
  };
}
