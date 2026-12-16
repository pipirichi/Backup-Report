import type { BackupJobRecords, ReportSummary } from "../types.js";
import { appendBackupJob, extractJobId, parseStatusSummary, parseStatusSummaryRows } from "./backupJobParser.js";
import { normalizeText } from "./textNormalizer.js";

const REQUIRED_JOB_HEADERS = [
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

const REQUIRED_SUMMARY_HEADERS = [
  "job status",
  "total jobs",
  "size of application",
  "protected objects",
  "failed objects",
] as const;

export const isFailedReport = (text: string): boolean =>
  /Generated\s+by\s+schedule\s*:[\s\S]*?Status\s*:\s*Report\s+Failed/i.test(text);

export const hasReportStructure = (text: string): boolean => {
  const normalizedText = normalizeText(text);
  return (
    normalizedText.includes("job id") &&
    normalizedText.includes("server") &&
    normalizedText.includes("job status")
  );
};

const extractCellText = (cell: HTMLTableCellElement): string => {
  if (cell.querySelector("br")) {
    const clone = cell.cloneNode(true) as HTMLTableCellElement;
    for (const br of clone.querySelectorAll("br")) {
      br.replaceWith(" | ");
    }
    return (clone.textContent || "").trim().replace(/\s+/g, " ");
  }

  return (cell.textContent || "").trim().replace(/\s+/g, " ");
};

export const parseCommvaultHtml = (html: string): NonNullable<BackupJobRecords> => {
  const document = new DOMParser().parseFromString(html, "text/html");
  const jobs: NonNullable<BackupJobRecords> = [];
  const seenJobIds = new Set<string>();
  const duplicateJobIds = new Set<string>();
  const extractedStatusCounts: Record<string, number> = {};
  let summary: ReportSummary | undefined;
  let parsedJobsTable = false;

  for (const table of document.querySelectorAll("table")) {
    const rows = Array.from(table.rows);

    if (!summary) {
      let statusIndex = -1;
      let totalJobsIndex = -1;
      const summaryHeaderIndex = rows.findIndex((row) => {
        const headers = Array.from(row.cells).map((cell) => normalizeText(cell.textContent || ""));
        if (!REQUIRED_SUMMARY_HEADERS.every((header) => headers.includes(header))) {
          return false;
        }
        statusIndex = headers.indexOf("job status");
        totalJobsIndex = headers.indexOf("total jobs");
        return statusIndex !== -1 && totalJobsIndex !== -1;
      });

      if (summaryHeaderIndex !== -1) {
        const minCellIndex = Math.max(statusIndex, totalJobsIndex);
        const summaryRows = rows
          .slice(summaryHeaderIndex + 1)
          .map((row) => Array.from(row.cells))
          .filter((cells) => cells.length > minCellIndex)
          .map((cells) => [
            extractCellText(cells[statusIndex]!),
            extractCellText(cells[totalJobsIndex]!),
          ]);

        summary = parseStatusSummaryRows(summaryRows);
      }
    }

    if (!parsedJobsTable) {
      let jobHeaders: string[] = [];
      const jobHeaderIndex = rows.findIndex((row) => {
        const headers = Array.from(row.cells).map((cell) => normalizeText(cell.textContent || ""));
        if (headers.includes("job id") && headers.includes("server") && headers.includes("job status")) {
          jobHeaders = headers;
          return true;
        }
        return false;
      });

      if (jobHeaderIndex !== -1) {
        jobs.reportStructureFound = true;
        const headerIndexes = REQUIRED_JOB_HEADERS.map((header) => jobHeaders.indexOf(header));
        const hasAllHeaders = headerIndexes.every((index) => index !== -1);

        for (const row of rows.slice(jobHeaderIndex + 1)) {
          const values = Array.from(row.cells).map(extractCellText);

          if (hasAllHeaders) {
            const mappedValues = headerIndexes.map((index) => values[index] || "");
            const jobId = extractJobId(mappedValues[0] || "");
            if (!jobId || !mappedValues[1]) continue;
            appendBackupJob(
              jobs,
              seenJobIds,
              [jobId, ...mappedValues.slice(1)],
              duplicateJobIds,
              extractedStatusCounts,
            );
          } else {
            const jobIdIndex = values.findIndex((value) => /^\d{8}$/.test(value));
            if (jobIdIndex === -1) continue;
            const rowValues = Array.from({ length: 11 }, (_, index) => values[jobIdIndex + index] || "");
            if (!rowValues[1]) continue;
            appendBackupJob(jobs, seenJobIds, rowValues, duplicateJobIds, extractedStatusCounts);
          }
        }

        if (jobs.length > 0) {
          parsedJobsTable = true;
        }
      }
    }

    if (summary && parsedJobsTable) break;
  }

  const bodyText = document.body?.textContent || "";
  jobs.summary = summary || parseStatusSummary(bodyText) || parseStatusSummary(html);
  jobs.duplicateJobIds = Array.from(duplicateJobIds);
  jobs.extractedStatusCounts = extractedStatusCounts;

  if (!jobs.reportStructureFound) {
    jobs.reportStructureFound = hasReportStructure(bodyText);
  }

  jobs.reportFailed = isFailedReport(bodyText) || isFailedReport(html);
  return jobs;
};
