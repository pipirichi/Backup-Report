import { appendBackupJob, extractJobId, parseStatusSummaryRows } from "../utils/backupJobParser.js";
import { normalizeText } from "../utils/textNormalizer.js";
import type { BackupJobRecords } from "../types.js";

const REQUIRED_HEADERS = [
  "job id",
  "server",
  "agent",
  "subclient",
  "backup type",
  "start time",
  "end time",
  "duration(mins)",
  "application size",
  "job status",
  "failure reason",
] as const;

export const extractCsvFile = async (file: File): Promise<BackupJobRecords> => {
  const text = await file.text();
  return parseCsvReport(text);
};

const parseCsvReport = (text: string): NonNullable<BackupJobRecords> => {
  let rows = parseCsv(text, detectDelimiter(text));
  let headerIndex = rows.findIndex((row) => {
    const headers = row.map(normalizeText);
    return REQUIRED_HEADERS.every((header) => headers.includes(header));
  });

  if (headerIndex === -1) {
    rows = parseCsv(unwrapCommvaultRows(text), ",");
    headerIndex = rows.findIndex((row) => {
      const headers = row.map(normalizeText);
      return REQUIRED_HEADERS.every((header) => headers.includes(header));
    });
  }

  if (headerIndex === -1) {
    return [];
  }

  const headers = rows[headerIndex]!.map(normalizeText);
  const indexes = REQUIRED_HEADERS.map((header) => headers.indexOf(header));
  const jobs: NonNullable<BackupJobRecords> = [];
  const seenJobIds = new Set<string>();
  const duplicateJobIds = new Set<string>();
  const extractedStatusCounts: Record<string, number> = {};

  for (const row of rows.slice(headerIndex + 1)) {
    if (row.length === 0 || row.every((cell) => !cell.trim())) continue;

    const values = indexes.map((index) => String(row[index] || "").trim());
    const jobId = extractJobId(values[0] || "");

    if (!jobId) continue;
    appendBackupJob(jobs, seenJobIds, [jobId, ...values.slice(1)], duplicateJobIds, extractedStatusCounts);
  }

  jobs.summary = parseStatusSummaryRows(findSummaryRows(rows.slice(0, headerIndex)));
  jobs.duplicateJobIds = Array.from(duplicateJobIds);
  jobs.extractedStatusCounts = extractedStatusCounts;
  jobs.reportStructureFound = true;
  jobs.reportFailed = /Generated\s+by\s+schedule\s*:[\s\S]*?Status\s*:\s*Report\s+Failed/i.test(text);
  return jobs;
};

const findSummaryRows = (rows: string[][]): string[][] => {
  const summaryHeaderIndex = rows.findIndex((row) => {
    const headers = row.map(normalizeText);
    return (
      headers[0] === "job status" &&
      headers[1] === "total jobs" &&
      headers[2] === "size of application" &&
      headers[3] === "protected objects" &&
      headers[4] === "failed objects"
    );
  });

  if (summaryHeaderIndex === -1) return [];
  return rows.slice(summaryHeaderIndex + 1).filter((row) => row.length >= 5);
};

const unwrapCommvaultRows = (text: string): string => {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const trimmedLine = line.trim();
      if (!trimmedLine.startsWith('"') || !trimmedLine.endsWith('"') || !trimmedLine.includes(',""')) {
        return line;
      }

      return trimmedLine.slice(1, -1).replace(/""/g, '"');
    })
    .join("\n");
};

const detectDelimiter = (text: string): "," | ";" | "\t" => {
  const firstDataLine = text.split(/\r?\n/).find((line) => line.trim()) || "";
  const candidates = [",", ";", "\t"] as const;
  return candidates.reduce(
    (best, candidate) =>
      countDelimiter(firstDataLine, candidate) > countDelimiter(firstDataLine, best) ? candidate : best,
    ",",
  );
};

const countDelimiter = (line: string, delimiter: string): number => {
  let count = 0;
  let inQuotes = false;

  for (const character of line) {
    if (character === '"') inQuotes = !inQuotes;
    else if (character === delimiter && !inQuotes) count++;
  }

  return count;
};

const parseCsv = (text: string, delimiter: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index++) {
    const character = text[index];

    if (character === '"') {
      if (inQuotes && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (character === delimiter && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !inQuotes) {
      if (character === "\r" && text[index + 1] === "\n") index++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (cell || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
};
