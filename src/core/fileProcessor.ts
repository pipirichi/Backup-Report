import { extractMsgFile } from "./msgExtractor.ts";
import { extractEmlFile } from "./emlExtractor.ts";
// import { extractPdfFile } from "./pdfExtractor.ts";
import { extractCsvFile } from "./csvExtractor.ts";
import { extractTxtFile } from "./textExtractor.ts";
import { extractDocxFile } from "./docxExtractor.ts";
import type { BackupJobRecords } from "../types.ts";

export const processFile = async (file: File | null): Promise<BackupJobRecords> => {
  if (file === null) {
    return undefined;
  }

  const extension = file.name.split(".").pop()?.toLowerCase();

  if (extension === "msg") {
    return await extractMsgFile(file);
  }
  if (extension === "eml") {
    return await extractEmlFile(file);
  }
  // if (extension === "pdf") {
  //   return await extractPdfFile(file);
  // }
  if (extension === "csv") {
    return await extractCsvFile(file);
  }
  if (extension === "txt") {
    return await extractTxtFile(file);
  }
  if (extension === "docx") {
    return await extractDocxFile(file);
  }
  return undefined;
};
