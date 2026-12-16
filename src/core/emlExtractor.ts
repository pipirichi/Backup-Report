import { parseCommvaultPlainText, parseStatusSummary } from "../utils/backupJobParser.js";
import { hasReportStructure, isFailedReport, parseCommvaultHtml } from "../utils/htmlReportParser.js";
import type { BackupJobRecords } from "../types.js";

export const extractEmlFile = async (file: File): Promise<BackupJobRecords> => {
  const rawText = await file.text();
  const decodedText = decodeEmlContent(rawText);
  const jobs = parseCommvaultHtml(decodedText);
  const reportFailed = isFailedReport(decodedText);
  if (jobs.reportStructureFound || jobs.length > 0) {
    jobs.summary = jobs.summary || parseStatusSummary(decodedText);
    jobs.reportFailed = jobs.reportFailed || reportFailed;
    return jobs;
  }
  const plainTextJobs = parseCommvaultPlainText(decodedText);
  if (plainTextJobs) {
    plainTextJobs.summary = parseStatusSummary(decodedText);
    plainTextJobs.reportStructureFound =
      jobs.reportStructureFound || plainTextJobs.reportStructureFound || hasReportStructure(decodedText);
    plainTextJobs.reportFailed = jobs.reportFailed || reportFailed;
  }
  return plainTextJobs;
};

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
