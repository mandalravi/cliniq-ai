/**
 * RFC-4180 CSV Parser & Formula-Safe CSV Serializer.
 *
 * Feature Overview:
 * Parses raw CSV text into normalized headers and 1-indexed `source_row` record maps
 * without external parser dependencies, supporting quoted strings, escaped double quotes,
 * and CRLF/LF line endings. Also serializes structured rows to downloadable CSV while
 * neutralizing spreadsheet formula injection (`=`, `+`, `-`, `@`).
 *
 * Use Cases:
 * 1. Clinical CSV Ingestion: Parsing uploaded `subjects.csv`, `labs.csv`, and
 *    `adverse_events.csv` while preserving exact source row numbers for evidence citations.
 * 2. Sample CSV Generation: Exporting deterministic synthetic tables for drag-and-drop
 *    testing.
 * 3. Audit Report Export: Generating Excel/Sheets-safe CSV review reports.
 */

import { logServerCall } from '../utils/serverLogger';

export interface ParsedCsvResult {
  headers: string[];
  rows: Array<{ source_row: number; values: Record<string, string> }>;
}

/**
 * Splits a single CSV text block into logical rows and cell strings obeying RFC-4180 quoting.
 *
 * @param csvText - Raw UTF-8 CSV content.
 * @returns Array of rows where each row is an array of unescaped string fields.
 */
function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.length > 0));
}

/**
 * Parses CSV content into lowercase-trimmed headers and 1-indexed source rows (header = row 1,
 * first data row = row 2).
 *
 * @param csvText - Raw CSV file string.
 * @param tableName - Logical table label for INFO logging.
 * @returns Normalized headers and keyed row objects with `source_row`.
 */
export function parseCsvText(csvText: string, tableName: string): ParsedCsvResult {
  logServerCall('csvParser.parseCsvText', {
    tableName,
    byteLength: csvText.length,
  });

  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const rows: Array<{ source_row: number; values: Record<string, string> }> = [];

  for (let r = 1; r < matrix.length; r += 1) {
    const rawRow = matrix[r];
    const values: Record<string, string> = {};
    headers.forEach((header, idx) => {
      values[header] = rawRow[idx] ?? '';
    });
    rows.push({
      source_row: r + 1,
      values,
    });
  }

  return { headers, rows };
}

/**
 * Escapes a single CSV cell value and neutralizes spreadsheet formula prefixes when requested.
 *
 * @param rawValue - Cell value to serialize.
 * @param neutralizeFormulas - If true, prefixes dangerous leading characters with a single quote.
 * @returns RFC-4180 safe CSV cell string.
 */
export function escapeCsvCell(
  rawValue: string | number | null | undefined,
  neutralizeFormulas = true,
): string {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }
  let str = String(rawValue);
  if (
    neutralizeFormulas &&
    /^[=+\-@\t\r]/.test(str) &&
    !/^-?\d+(\.\d+)?$/.test(str)
  ) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes headers and record arrays into a complete CSV string.
 *
 * @param headers - Ordered column names.
 * @param records - Array of cell value arrays matching `headers`.
 * @param neutralizeFormulas - Whether to guard against CSV formula injection.
 * @returns UTF-8 CSV file content.
 */
export function serializeCsv(
  headers: string[],
  records: Array<Array<string | number | null | undefined>>,
  neutralizeFormulas = true,
): string {
  logServerCall('csvParser.serializeCsv', {
    columnCount: headers.length,
    rowCount: records.length,
  });
  const lines = [
    headers.map((h) => escapeCsvCell(h, false)).join(','),
    ...records.map((row) =>
      row.map((cell) => escapeCsvCell(cell, neutralizeFormulas)).join(','),
    ),
  ];
  return lines.join('\n');
}
