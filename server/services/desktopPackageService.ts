/**
 * Pure Node.js Local Desktop Runnable `.zip` Package Builder for ClinIQ AI.
 *
 * Feature Overview:
 * Packages the complete, runnable ClinIQ AI source tree (React frontend, Express +
 * Gemini 4 backend, Firebase config & rules, Trial Data Workbench, BRD/TRD/User Manual,
 * and `README.md`) into a standard PKZIP (`Deflate` + CRC-32) archive in memory with
 * zero external npm dependencies and zero shell invocation.
 *
 * Security & Hygiene Controls:
 * - **Strict Allow-List**: Only packages explicitly vetted root configuration/doc files
 *   and project source directories (`src`, `server`, `docs`, `prompts`, `public`).
 * - **Secret Exclusion**: Automatically skips `.env`, `.env.*` (except `.env.example`),
 *   `node_modules`, `dist`, `.git`, `.aistudio`, `*.pem`, `*.key`, and symlinks so local
 *   credentials or build caches can never leak into the downloadable archive.
 * - **Clean Top-Level Folder**: Prefixes all archive paths with `cliniq-ai-desktop/` so
 *   extracting on macOS, Windows, or Linux produces a single tidy folder.
 *
 * Use Cases:
 * 1. Local Desktop Handoff: Downloading a turnkey `.zip` archive directly from the
 *    running ClinIQ AI app to install and run locally via `npm install && npm run dev`.
 * 2. Package Manifest Inspection: Exposing file counts and archive contents metadata
 *    before the user initiates download.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { logServerCall } from '../utils/serverLogger';

const ARCHIVE_ROOT_FOLDER = 'cliniq-ai-desktop';
const ARCHIVE_FILENAME = 'cliniq-ai-desktop-package.zip';

const ALLOWED_ROOT_FILES: string[] = [
  'README.md',
  'LICENSE',
  'Design.md',
  'PROJECT_STRUCTURE.md',
  'security_spec.md',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
  'server.ts',
  'eslint.config.mjs',
  'metadata.json',
  '.env.example',
  '.gitignore',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
  'firestore.rules.test.ts',
  'favicon.ico',
];

const ALLOWED_DIRECTORIES: string[] = [
  'src',
  'server',
  'docs',
  'prompts',
  'public',
  'scripts',
];

const FORBIDDEN_BASENAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.DS_Store',
  'Thumbs.db',
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
]);

const FORBIDDEN_EXT_REGEX = /\.(pem|key|p12|pfx|crt|secret|log|zip)$/i;

export interface PackageEntry {
  archivePath: string;
  absolutePath: string;
  sizeBytes: number;
}

export interface DesktopPackageManifest {
  filename: string;
  rootFolder: string;
  fileCount: number;
  uncompressedBytes: number;
  includedDirectories: string[];
  includedRootFiles: string[];
  excludedPatterns: string[];
  nodeRequirement: string;
}

// Precomputed standard IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

/**
 * Computes an IEEE 802.3 CRC-32 checksum for a binary Buffer.
 *
 * @param buffer - Raw uncompressed file contents.
 * @returns Unsigned 32-bit CRC-32 integer.
 */
function computeCrc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Converts a JavaScript `Date` into MS-DOS time and date 16-bit bitfields for PKZIP headers.
 *
 * @param date - File modification timestamp.
 * @returns `{ dosTime, dosDate }` unsigned 16-bit integers.
 */
function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getUTCFullYear());
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = Math.floor(date.getUTCSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Determines whether a directory or file entry is safe to include in the export package.
 *
 * @param name - Base filename or directory name.
 * @returns `true` if safe to include, `false` if excluded.
 */
function isSafeEntryName(name: string): boolean {
  if (!name || FORBIDDEN_BASENAMES.has(name)) {
    return false;
  }
  if (name.startsWith('.env') && name !== '.env.example') {
    return false;
  }
  if (FORBIDDEN_EXT_REGEX.test(name)) {
    return false;
  }
  if (/service[-_]?account.*\.json$/i.test(name)) {
    return false;
  }
  return true;
}

/**
 * Recursively collects safe regular files inside an allow-listed directory.
 *
 * @param projectRoot - Resolved absolute project root path.
 * @param relativeDir - Relative directory path inside the project root.
 * @param entries - Accumulator array of `PackageEntry` records.
 */
function collectDirectoryEntries(
  projectRoot: string,
  relativeDir: string,
  rootFolder: string,
  entries: PackageEntry[],
): void {
  const absDir = path.resolve(projectRoot, relativeDir);
  if (!absDir.startsWith(projectRoot + path.sep) || !fs.existsSync(absDir)) {
    return;
  }

  const dirItems = fs.readdirSync(absDir).sort();
  for (const name of dirItems) {
    if (!isSafeEntryName(name)) {
      continue;
    }
    const childAbs = path.join(absDir, name);
    const stat = fs.lstatSync(childAbs);
    if (stat.isSymbolicLink()) {
      continue;
    }
    const childRelPosix = `${relativeDir}/${name}`;
    if (stat.isDirectory()) {
      collectDirectoryEntries(projectRoot, childRelPosix, rootFolder, entries);
    } else if (stat.isFile()) {
      entries.push({
        archivePath: `${rootFolder}/${childRelPosix}`,
        absolutePath: childAbs,
        sizeBytes: stat.size,
      });
    }
  }
}

/**
 * Enumerates all allow-listed source, config, and documentation files for the package.
 *
 * @param rootFolder - Top-level folder prefix inside the ZIP archive.
 * @returns Sorted list of `PackageEntry` objects.
 */
function collectDesktopPackageEntries(
  rootFolder: string = ARCHIVE_ROOT_FOLDER,
): PackageEntry[] {
  const projectRoot = path.resolve(process.cwd());
  const entries: PackageEntry[] = [];

  for (const rootFile of ALLOWED_ROOT_FILES) {
    if (!isSafeEntryName(rootFile)) continue;
    const absFile = path.resolve(projectRoot, rootFile);
    if (
      absFile.startsWith(projectRoot + path.sep) &&
      fs.existsSync(absFile)
    ) {
      const stat = fs.lstatSync(absFile);
      if (stat.isFile() && !stat.isSymbolicLink()) {
        entries.push({
          archivePath: `${rootFolder}/${rootFile}`,
          absolutePath: absFile,
          sizeBytes: stat.size,
        });
      }
    }
  }

  for (const dir of ALLOWED_DIRECTORIES) {
    collectDirectoryEntries(projectRoot, dir, rootFolder, entries);
  }

  return entries;
}

/**
 * Returns metadata describing the contents of the downloadable local desktop `.zip` package.
 *
 * @returns `DesktopPackageManifest` with file count, size, and inclusion/exclusion lists.
 */
export function getDesktopPackageManifest(): DesktopPackageManifest {
  logServerCall('desktopPackageService.getDesktopPackageManifest', {});
  const entries = collectDesktopPackageEntries();
  const uncompressedBytes = entries.reduce((sum, e) => sum + e.sizeBytes, 0);
  const includedRootFiles = entries
    .map((e) => e.archivePath.slice(ARCHIVE_ROOT_FOLDER.length + 1))
    .filter((p) => !p.includes('/'));

  return {
    filename: ARCHIVE_FILENAME,
    rootFolder: ARCHIVE_ROOT_FOLDER,
    fileCount: entries.length,
    uncompressedBytes,
    includedDirectories: [...ALLOWED_DIRECTORIES],
    includedRootFiles,
    excludedPatterns: [
      '.env / .env.local (secrets never packaged)',
      'node_modules/ (installed locally via npm install)',
      'dist/ (built locally via npm run build)',
      '.git/ & private keys (*.pem, *.key)',
    ],
    nodeRequirement: 'Node.js >= 20.0.0 & npm >= 10',
  };
}

const TEXT_FILE_EXT_REGEX =
  /\.(ts|tsx|js|mjs|cjs|json|md|rules|py|html|css|txt|example|gitignore)$/i;

/**
 * Dynamically reads project identifiers from `firebase-applet-config.json` and the
 * bootstrap email from `src/config/appConfig.ts`, then scrubs all Firebase keys,
 * project/database IDs, OAuth client IDs, and personal email addresses from text files
 * packaged for public GitHub distribution.
 *
 * @param projectRoot - Absolute project root path.
 * @returns Function transforming `(archivePath, rawBuffer)` into a sanitized `Buffer`.
 */
function createCredentialSanitizer(
  projectRoot: string,
): (archivePath: string, rawData: Buffer) => Buffer {
  const replacements: Array<[string, string]> = [];
  const firebaseConfigPath = path.join(projectRoot, 'firebase-applet-config.json');

  if (fs.existsSync(firebaseConfigPath)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(firebaseConfigPath, 'utf8'),
      ) as Record<string, unknown>;
      const mappings: Array<[string, string]> = [
        ['apiKey', 'YOUR_FIREBASE_WEB_API_KEY'],
        ['oAuthClientId', 'YOUR_GOOGLE_OAUTH_CLIENT_ID'],
        ['appId', 'YOUR_FIREBASE_APP_ID'],
        ['firestoreDatabaseId', 'YOUR_FIRESTORE_DATABASE_ID'],
        ['projectId', 'your-firebase-project-id'],
        ['messagingSenderId', '000000000000'],
      ];
      for (const [field, placeholder] of mappings) {
        const val = parsed[field];
        if (typeof val === 'string' && val.trim().length > 3) {
          replacements.push([val.trim(), placeholder]);
        }
      }
    } catch {
      // Proceed with regex-based scrubbing if JSON unreadable
    }
  }

  const appConfigPath = path.join(projectRoot, 'src', 'config', 'appConfig.ts');
  if (fs.existsSync(appConfigPath)) {
    try {
      const appCfgText = fs.readFileSync(appConfigPath, 'utf8');
      const emailMatch = appCfgText.match(
        /bootstrapSuperAdminEmail:\s*['"]([^'"]+)['"]/,
      );
      if (emailMatch?.[1]) {
        replacements.push([emailMatch[1], 'super.admin@cliniq.trial']);
      }
    } catch {
      // Non-fatal read error
    }
  }

  return (archivePath: string, rawData: Buffer): Buffer => {
    const base = path.posix.basename(archivePath);

    if (base === 'firebase-applet-config.json') {
      const template = {
        projectId: 'your-firebase-project-id',
        appId: 'YOUR_FIREBASE_APP_ID',
        apiKey: 'YOUR_FIREBASE_WEB_API_KEY',
        authDomain: 'your-firebase-project-id.firebaseapp.com',
        firestoreDatabaseId: 'YOUR_FIRESTORE_DATABASE_ID',
        storageBucket: 'your-firebase-project-id.firebasestorage.app',
        messagingSenderId: '000000000000',
        measurementId: '',
        oAuthClientId: 'YOUR_GOOGLE_OAUTH_CLIENT_ID',
        recaptchaSiteKey: '',
      };
      return Buffer.from(`${JSON.stringify(template, null, 2)}\n`, 'utf8');
    }

    if (!TEXT_FILE_EXT_REGEX.test(base) && !base.startsWith('.')) {
      return rawData;
    }

    let text = rawData.toString('utf8');
    for (const [secretVal, placeholder] of replacements) {
      if (text.includes(secretVal)) {
        text = text.split(secretVal).join(placeholder);
      }
    }

    // Catch any Google API key pattern (AIza...)
    text = text.replace(/AIza[0-9A-Za-z_-]{30,}/g, 'YOUR_FIREBASE_WEB_API_KEY');

    return Buffer.from(text, 'utf8');
  };
}

/**
 * Builds a standards-compliant PKZIP (Deflate, CRC-32, UTF-8 filenames) Buffer containing
 * the entire runnable ClinIQ AI source package.
 *
 * @param options - Optional archive folder prefix, filename, and public GitHub credential scrubbing flag.
 * @returns `{ filename, buffer, fileCount }` ready for HTTP streaming.
 */
export function buildDesktopPackageZip(options?: {
  rootFolder?: string;
  filename?: string;
  sanitizeCredentials?: boolean;
}): {
  filename: string;
  buffer: Buffer;
  fileCount: number;
} {
  const rootFolder = options?.rootFolder ?? ARCHIVE_ROOT_FOLDER;
  const filename = options?.filename ?? ARCHIVE_FILENAME;
  const sanitizeCredentials = options?.sanitizeCredentials ?? false;
  logServerCall('desktopPackageService.buildDesktopPackageZip', {
    rootFolder,
    filename,
    sanitizeCredentials,
  });
  const entries = collectDesktopPackageEntries(rootFolder);
  const sanitizer = sanitizeCredentials
    ? createCredentialSanitizer(path.resolve(process.cwd()))
    : null;

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const fileBytes = fs.readFileSync(entry.absolutePath);
    const rawData = sanitizer
      ? sanitizer(entry.archivePath, fileBytes)
      : fileBytes;
    const stat = fs.statSync(entry.absolutePath);
    const { dosTime, dosDate } = toDosDateTime(stat.mtime);
    const crc32 = computeCrc32(rawData);
    const compressed = zlib.deflateRawSync(rawData, { level: 6 });

    // Use Deflate (method 8) when smaller, otherwise Store (method 0)
    const useDeflate = compressed.length < rawData.length;
    const payload = useDeflate ? compressed : rawData;
    const compressionMethod = useDeflate ? 8 : 0;

    const nameBuf = Buffer.from(entry.archivePath, 'utf8');
    // UTF-8 filename flag (bit 11 = 0x0800)
    const gpFlag = 0x0800;

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    localHeader.writeUInt16LE(gpFlag, 6); // General purpose bit flag
    localHeader.writeUInt16LE(compressionMethod, 8); // Compression method
    localHeader.writeUInt16LE(dosTime, 10); // Last mod file time
    localHeader.writeUInt16LE(dosDate, 12); // Last mod file date
    localHeader.writeUInt32LE(crc32, 14); // CRC-32
    localHeader.writeUInt32LE(payload.length, 18); // Compressed size
    localHeader.writeUInt32LE(rawData.length, 22); // Uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26); // File name length
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBuf, payload);

    // Central Directory File Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed to extract
    centralHeader.writeUInt16LE(gpFlag, 8); // General purpose bit flag
    centralHeader.writeUInt16LE(compressionMethod, 10); // Compression method
    centralHeader.writeUInt16LE(dosTime, 12); // Last mod file time
    centralHeader.writeUInt16LE(dosDate, 14); // Last mod file date
    centralHeader.writeUInt32LE(crc32, 16); // CRC-32
    centralHeader.writeUInt32LE(payload.length, 20); // Compressed size
    centralHeader.writeUInt32LE(rawData.length, 24); // Uncompressed size
    centralHeader.writeUInt16LE(nameBuf.length, 28); // File name length
    centralHeader.writeUInt16LE(0, 30); // Extra field length
    centralHeader.writeUInt16LE(0, 32); // File comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number start
    centralHeader.writeUInt16LE(0, 36); // Internal file attributes
    centralHeader.writeUInt32LE(0, 38); // External file attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header

    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuffer = Buffer.concat(centralParts);
  const centralDirSize = centralDirBuffer.length;
  const centralDirOffset = offset;

  // End of Central Directory Record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central dir signature
  eocd.writeUInt16LE(0, 4); // Number of this disk
  eocd.writeUInt16LE(0, 6); // Disk where central directory starts
  eocd.writeUInt16LE(entries.length, 8); // Entries on this disk
  eocd.writeUInt16LE(entries.length, 10); // Total entries
  eocd.writeUInt32LE(centralDirSize, 12); // Size of central directory
  eocd.writeUInt32LE(centralDirOffset, 16); // Offset of start of central directory
  eocd.writeUInt16LE(0, 20); // ZIP file comment length

  const buffer = Buffer.concat([...localParts, centralDirBuffer, eocd]);

  return {
    filename,
    buffer,
    fileCount: entries.length,
  };
}
