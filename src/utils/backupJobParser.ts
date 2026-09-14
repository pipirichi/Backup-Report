import type { BackupJobItem, BackupJobRecords, ReportSummary } from "../types.js";

const VALID_STATUSES = new Set([
  "failed",
  "killed",
  "completed with errors",
  "running",
  "delayed",
  "committed",
  "completed",
]);

// Выделение job id
export const extractJobId = (value: string): string | undefined => {
  const matches = value.match(/\d{8}/g);
  return matches?.at(-1);
};

export const splitTabRow = (line: string): string[] => line.split("\t").map((part) => part.trim());

export const appendBackupJob = (
  jobs: BackupJobItem[],
  seenJobIds: Set<string>,
  values: string[],
  duplicateJobIds?: Set<string>,
  extractedStatusCounts?: Record<string, number>,
): boolean => {
  const [
    jobId,
    server,
    agent,
    subclient,
    backupType,
    startTime,
    endTime,
    durationMins,
    applicationSize,
    jobStatus,
    failureReason,
  ] = values;

  const normalizedStatus = (jobStatus || "").trim().replace(/\s+/g, " ");
  if (!VALID_STATUSES.has(normalizedStatus.toLowerCase())) return false;
  if (extractedStatusCounts) {
    extractedStatusCounts[normalizedStatus] = (extractedStatusCounts[normalizedStatus] || 0) + 1;
  }
  if (!jobId || !server) return false;
  if (seenJobIds.has(jobId)) {
    duplicateJobIds?.add(jobId);
    return false;
  }

  seenJobIds.add(jobId);
  jobs.push({
    jobId,
    server,
    agent: agent || "",
    subclient: subclient || "",
    backupType: backupType || "",
    startTime: startTime || "",
    endTime: endTime || "",
    durationMins: durationMins || "",
    applicationSize: applicationSize || "",
    jobStatus: jobStatus || "",
    failureReason: failureReason || "",
  });
  return true;
};

export const parseCommvaultPlainText = (text: string): BackupJobRecords => {
  const jobs: NonNullable<BackupJobRecords> = [];
  const seenJobIds = new Set<string>();
  const duplicateJobIds = new Set<string>();
  const extractedStatusCounts: Record<string, number> = {};
  let currentJob: string[] | undefined;
  let parsingTable = false;

  const saveCurrentJob = (): void => {
    if (currentJob) appendBackupJob(jobs, seenJobIds, currentJob, duplicateJobIds, extractedStatusCounts);
  };

  for (const rawLine of text.split(/\r\n|\n|\r/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const jobId = /^\S+$/.test(line) ? extractJobId(line) : undefined;
    if (jobId) {
      saveCurrentJob();
      currentJob = [jobId, "", "", "", "", "", "", "", "", "", ""];
      parsingTable = true;
      continue;
    }

    if (!parsingTable || !currentJob) continue;

    if (/^\d+\s+to\s+\d+\s+of\s+\d+\s+entries\.?$/i.test(line)) {
      parsingTable = false;
      continue;
    }

    if (rawLine.includes("\t")) {
      const values = splitTabRow(rawLine);
      if (values.length >= 9 && values[0] && !/^\d+$/.test(values[0])) {
        appendBackupJob(
          jobs,
          seenJobIds,
          [currentJob[0] || "", ...values.slice(0, 10)],
          duplicateJobIds,
          extractedStatusCounts,
        );
        currentJob = undefined;
      }
      continue;
    }

    const reason = line.replace(/<br\s*\/?>(?:\s*)/gi, " | ");
    currentJob[10] = currentJob[10] ? `${currentJob[10]} | ${reason}` : reason;
  }

  saveCurrentJob();
  jobs.duplicateJobIds = Array.from(duplicateJobIds);
  jobs.extractedStatusCounts = extractedStatusCounts;
  return jobs;
};

const normalizeSummaryStatus = (status: string): string => status.trim().replace(/\s+/g, " ");

export const parseStatusSummary = (text: string): ReportSummary | undefined => {
  const lines = text.split(/\r\n|\n|\r/);
  const summaryHeaderIndex = lines.findIndex((line) => {
    const normalized = line.toLowerCase().replace(/\s+/g, " ");
    return (
      normalized.includes("job status") &&
      normalized.includes("total jobs") &&
      normalized.includes("size of application") &&
      normalized.includes("protected objects") &&
      normalized.includes("failed objects")
    );
  });

  if (summaryHeaderIndex === -1) return undefined;

  return parseStatusSummaryRows(
    lines
      .slice(summaryHeaderIndex + 1)
      .map((line) => (line.includes("\t") ? splitTabRow(line) : line.split(/\s{2,}/).map((part) => part.trim()))),
  );
};

export const parseStatusSummaryRows = (rows: string[][]): ReportSummary | undefined => {
  const statusCounts: Record<string, number> = {};
  for (const values of rows) {
    if (values.some((value) => value.toLowerCase().includes("job id"))) break;
    const count = Number(values[1]);
    if (values[0] && Number.isInteger(count) && count >= 0) {
      statusCounts[normalizeSummaryStatus(values[0])] = count;
    }
  }

  return Object.keys(statusCounts).length > 0 ? { statusCounts } : undefined;
};
