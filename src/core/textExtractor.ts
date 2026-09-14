import type { BackupJobItem, BackupJobRecords } from "../types.js";
import { normalizeText } from "../utils/textNormalizer.js";
import { appendBackupJob, extractJobId, parseStatusSummary, splitTabRow } from "../utils/backupJobParser.js";

const HEADER =
  "Job ID\tServer\tAgent\tSubclient\tBackup type\tStart time\tEnd time\tDuration(mins)\tApplication size\tJob status\tFailure reason";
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
];

export const extractTxtFile = async (file: File): Promise<BackupJobRecords> => {
  const text = await decodeTextFile(file);
  return parseTxtReport(text);
};

const decodeTextFile = async (file: File): Promise<string> => {
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }

  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }

  return new TextDecoder("utf-8").decode(bytes);
};

const parseTxtReport = (text: string): NonNullable<BackupJobRecords> => {
  const lines = text.split(/\r\n|\n|\r/).map((line) => line.trimEnd());
  const headerIndex = lines.findIndex((line) => {
    const normalizedLine = normalizeText(line);
    return (
      normalizeText(HEADER) === normalizedLine || REQUIRED_HEADERS.every((header) => normalizedLine.includes(header))
    );
  });

  if (headerIndex === -1) return [];

  const jobs: NonNullable<BackupJobRecords> = [];
  const seenJobIds = new Set<string>();
  const duplicateJobIds = new Set<string>();
  const extractedStatusCounts: Record<string, number> = {};
  let pendingJobId = "";

  for (const line of lines.slice(headerIndex + 1)) {
    const trimmedLine = line.trim();
    if (!trimmedLine || /^\d+\s+to\s+\d+\s+of\s+\d+\s+entries\.?$/i.test(trimmedLine)) continue;

    const tabParts = line.includes("\t") ? splitTabRow(line) : undefined;
    const jobId = extractJobId(tabParts?.[0] || line);

    if (jobId && tabParts && tabParts.length >= 10) {
      appendBackupJob(jobs, seenJobIds, [jobId, ...tabParts.slice(1, 11)], duplicateJobIds, extractedStatusCounts);
      pendingJobId = "";
      continue;
    }

    if (jobId && (!tabParts || tabParts.length === 1)) {
      pendingJobId = jobId;
      continue;
    }

    const parts = tabParts || splitTxtColumns(line);
    if (!parts) continue;

    if (pendingJobId && parts.length >= 9) {
      appendBackupJob(jobs, seenJobIds, [pendingJobId, ...parts.slice(0, 10)], duplicateJobIds, extractedStatusCounts);
      pendingJobId = "";
    }
  }

  jobs.summary = parseStatusSummary(text);
  jobs.duplicateJobIds = Array.from(duplicateJobIds);
  jobs.extractedStatusCounts = extractedStatusCounts;
  jobs.reportStructureFound = true;
  jobs.reportFailed = /Generated\s+by\s+schedule\s*:[\s\S]*?Status\s*:\s*Report\s+Failed/i.test(text);
  return jobs;
};

const splitTxtColumns = (line: string): string[] | undefined => {
  const columns = line
    .trim()
    .split(/\s{2,}/)
    .map((column) => column.trim())
    .filter(Boolean);

  return columns.length >= 10 ? columns : undefined;
};
