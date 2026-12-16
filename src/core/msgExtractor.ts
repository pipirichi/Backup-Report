import MsgReader from "../utils/msgreader.js";
import { parseCommvaultPlainText, parseStatusSummary } from "../utils/backupJobParser.js";
import { hasReportStructure, isFailedReport, parseCommvaultHtml } from "../utils/htmlReportParser.js";
import type { BackupJobRecords } from "../types.js";

type MsgFileData = ReturnType<InstanceType<typeof MsgReader>["getFileData"]>;

const CODEPAGE_ENCODINGS: Record<number, string> = {
  65001: "utf-8",
  1200: "utf-16le",
  1201: "utf-16be",
  1250: "windows-1250",
  1251: "windows-1251",
  1252: "windows-1252",
  20866: "koi8-r",
  21866: "koi8-u",
  28591: "iso-8859-1",
  28595: "iso-8859-5",
  866: "ibm866",
};

const detectBomEncoding = (bytes: Uint8Array): string | undefined => {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  return undefined;
};

const decodeHtmlBytes = (bytes: Uint8Array, internetCodepage?: number, messageCodepage?: number): string => {
  const bomEncoding = detectBomEncoding(bytes);
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const metaCharset = head.match(/<meta[^>]+charset\s*=\s*["']?([a-zA-Z0-9_-]+)/i)?.[1];

  const candidates = [
    bomEncoding,
    metaCharset,
    internetCodepage ? CODEPAGE_ENCODINGS[internetCodepage] : undefined,
    messageCodepage ? CODEPAGE_ENCODINGS[messageCodepage] : undefined,
    "utf-8",
  ];

  for (const encoding of candidates) {
    if (!encoding) continue;
    try {
      return new TextDecoder(encoding).decode(bytes);
    } catch {
      // Try next supported encoding
    }
  }

  return new TextDecoder("utf-8").decode(bytes);
};

const extractHtmlContent = (msgData: MsgFileData): string => {
  if (typeof msgData.bodyHtml === "string" && msgData.bodyHtml.trim()) {
    return msgData.bodyHtml;
  }

  if (msgData.html instanceof Uint8Array && msgData.html.length > 0) {
    return decodeHtmlBytes(msgData.html, msgData.internetCodepage, msgData.messageCodepage);
  }

  return "";
};

export const extractMsgFile = async (file: File): Promise<BackupJobRecords> => {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const reader = new MsgReader(arrayBuffer);
    const msgData = reader.getFileData();

    const htmlContent = extractHtmlContent(msgData);
    const textContent = String(msgData.body || "");

    if (htmlContent) {
      const htmlJobs = parseCommvaultHtml(htmlContent);
      if (htmlJobs.reportStructureFound || htmlJobs.length > 0 || htmlJobs.reportFailed) {
        if (!htmlJobs.summary && textContent) {
          htmlJobs.summary = parseStatusSummary(textContent);
        }
        return htmlJobs;
      }
    }

    const jobs: NonNullable<BackupJobRecords> =
      (textContent ? parseCommvaultPlainText(textContent) : undefined) ?? [];
    jobs.summary = parseStatusSummary(textContent);
    jobs.reportStructureFound = jobs.reportStructureFound || hasReportStructure(textContent);
    jobs.reportFailed = isFailedReport(textContent);
    return jobs;
  } catch (error) {
    console.error("Ошибка при парсинге MSG файла:", error);
    throw error;
  }
};
