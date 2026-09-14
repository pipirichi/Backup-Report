import { appendBackupJob, parseCommvaultPlainText, parseStatusSummary } from "../utils/backupJobParser.js";
import type { BackupJobRecords } from "../types.js";

export const extractEmlFile = async (file: File): Promise<BackupJobRecords> => {
  const rawText = await file.text();
  const decodedText = decodeEmlContent(rawText);
  const jobs = parseHtmlTable(decodedText);
  const reportFailed = isFailedReport(decodedText);
  if (jobs.reportStructureFound) {
    jobs.summary = parseStatusSummary(decodedText);
    jobs.reportFailed = reportFailed;
    return jobs;
  }
  const plainTextJobs = parseCommvaultPlainText(decodedText);
  if (plainTextJobs) {
    plainTextJobs.reportStructureFound = jobs.reportStructureFound || plainTextJobs.reportStructureFound;
    plainTextJobs.reportFailed = reportFailed;
  }
  return plainTextJobs;
};

const parseHtmlTable = (text: string): NonNullable<BackupJobRecords> => {
  const document = new DOMParser().parseFromString(text, "text/html");
  const jobs: NonNullable<BackupJobRecords> = [];
  const seenJobIds = new Set<string>();
  const duplicateJobIds = new Set<string>();
  const extractedStatusCounts: Record<string, number> = {};

  for (const table of document.querySelectorAll("table")) {
    const rows = Array.from(table.rows);
    const hasJobTableHeader = rows.some((row) => {
      const headers = Array.from(row.cells).map((cell) => cell.textContent?.trim().replace(/\s+/g, " ").toLowerCase());
      return headers.includes("job id") && headers.includes("server") && headers.includes("job status");
    });
    if (!hasJobTableHeader) continue;
    jobs.reportStructureFound = true;

    for (const row of rows) {
      const values = Array.from(row.cells).map((cell) => {
        const textContent = cell.textContent?.trim().replace(/\s+/g, " ") || "";
        return cell.innerHTML.toLowerCase().includes("<br") ? textContent.replace(/\s+/g, " | ") : textContent;
      });
      const jobIdIndex = values.findIndex((value) => /^\d{8}$/.test(value));
      if (jobIdIndex === -1) continue;

      const jobId = values[jobIdIndex] || "";
      const rowValues = Array.from({ length: 11 }, (_, index) => values[jobIdIndex + index] || "");
      if (!rowValues[1]) continue;
      appendBackupJob(jobs, seenJobIds, rowValues, duplicateJobIds, extractedStatusCounts);
    }

    if (jobs.length > 0) break;
  }

  jobs.duplicateJobIds = Array.from(duplicateJobIds);
  jobs.extractedStatusCounts = extractedStatusCounts;
  if (!jobs.reportStructureFound) {
    const normalizedText = document.body?.textContent?.toLowerCase().replace(/\s+/g, " ") || "";
    jobs.reportStructureFound =
      normalizedText.includes("job id") && normalizedText.includes("server") && normalizedText.includes("job status");
  }
  return jobs;
};

const isFailedReport = (text: string): boolean =>
  /Generated\s+by\s+schedule\s*:[\s\S]*?Status\s*:\s*Report\s+Failed/i.test(text);

const decodeEmlContent = (rawText: string): string => {
  const cleaned = rawText.replace(/=\r?\n/g, "");
  const bytes: number[] = [];

  for (let index = 0; index < cleaned.length; index++) {
    if (cleaned[index] === "=" && /^[0-9A-F]{2}$/i.test(cleaned.slice(index + 1, index + 3))) {
      bytes.push(parseInt(cleaned.slice(index + 1, index + 3), 16));
      index += 2;
    } else {
      bytes.push(cleaned.charCodeAt(index));
    }
  }

  try {
    return new TextDecoder("windows-1251").decode(new Uint8Array(bytes));
  } catch {
    return cleaned.replace(/=3D/gi, "=");
  }
};
