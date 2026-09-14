import mammoth from "mammoth";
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

export const extractDocxFile = async (file: File): Promise<BackupJobRecords> => {
  const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  return parseDocxTables(result.value);
};

const parseDocxTables = (html: string): NonNullable<BackupJobRecords> => {
  const document = new DOMParser().parseFromString(html, "text/html");
  const jobs: NonNullable<BackupJobRecords> = [];
  const seenJobIds = new Set<string>();
  const duplicateJobIds = new Set<string>();
  const extractedStatusCounts: Record<string, number> = {};
  const summaryRows: string[][] = [];

  for (const table of document.querySelectorAll("table")) {
    const rows = Array.from(table.querySelectorAll("tr"));
    const headerRowIndex = rows.findIndex((row) => {
      const headers = Array.from(row.querySelectorAll("th, td")).map((cell) => normalizeText(cell.textContent || ""));
      return REQUIRED_HEADERS.every((header) => headers.includes(header));
    });

    if (headerRowIndex === -1) {
      summaryRows.push(
        ...rows.map((row) => Array.from(row.querySelectorAll("th, td")).map((cell) => cell.textContent?.trim() || "")),
      );
      continue;
    }

    jobs.reportStructureFound = true;

    const headerCells = Array.from(rows[headerRowIndex]!.querySelectorAll("th, td"));
    const headers = headerCells.map((cell) => normalizeText(cell.textContent || ""));
    const indexes = REQUIRED_HEADERS.map((header) => headers.indexOf(header));

    for (const row of rows.slice(headerRowIndex + 1)) {
      const cells = Array.from(row.querySelectorAll("th, td"));
      if (cells.length === 0) continue;

      const values = indexes.map((index) => (index >= 0 ? cells[index]?.textContent?.trim() || "" : ""));
      const jobId = extractJobId(values[0] || "");
      if (!jobId) continue;

      appendBackupJob(jobs, seenJobIds, [jobId, ...values.slice(1)], duplicateJobIds, extractedStatusCounts);
    }

    if (jobs.length > 0) {
      summaryRows.push(
        ...rows
          .slice(0, headerRowIndex)
          .map((row) => Array.from(row.querySelectorAll("th, td")).map((cell) => cell.textContent?.trim() || "")),
      );
      jobs.summary = parseStatusSummaryRows(findSummaryRows(summaryRows));
      break;
    }
  }

  jobs.duplicateJobIds = Array.from(duplicateJobIds);
  jobs.extractedStatusCounts = extractedStatusCounts;
  jobs.reportFailed = /Generated\s+by\s+schedule\s*:[\s\S]*?Status\s*:\s*Report\s+Failed/i.test(html);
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

  return summaryHeaderIndex === -1 ? [] : rows.slice(summaryHeaderIndex + 1).filter((row) => row.length >= 5);
};
