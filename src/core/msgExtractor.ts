import MsgReader from "../utils/msgreader.js";
import { parseCommvaultPlainText, parseStatusSummary } from "../utils/backupJobParser.js";
import type { BackupJobRecords } from "../types.js";

export const extractMsgFile = async (file: File): Promise<BackupJobRecords> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const reader = new MsgReader(arrayBuffer);
    const msgData = reader.getFileData();

    const textContent = String(msgData.body || "");

    const jobs = textContent ? parseCommvaultPlainText(textContent) : [];
    if (jobs) {
      jobs.summary = parseStatusSummary(textContent);
      jobs.reportFailed = /Generated\s+by\s+schedule\s*:[\s\S]*?Status\s*:\s*Report\s+Failed/i.test(textContent);
    }
    return jobs;
  } catch (error) {
    console.error("❌ Ошибка при парсинге MSG файла:", error);
    throw error;
  }
};
