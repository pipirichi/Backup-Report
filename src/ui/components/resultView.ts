import type { BackupJobRecords, GroupedError, ValidationResult } from "../../types.js";
import type { RenderedResultData } from "../types.js";
import { escapeHtml } from "../utils/html.js";

// Рендер HTML + вывод
export const renderValidationResult = (
  result: ValidationResult,
  fileName: string,
  backupJobs: BackupJobRecords,
): RenderedResultData => {
  if (result.key === "errors") {
    const allErrors = [...result.vmErrors, ...result.nfsErrors];
    let html = `<div class="error-report"><div class="file-name"><strong>Файл:</strong> ${escapeHtml(fileName)}</div>`;
    html += `<div class="status-and-copy-row"><div class="status-summary">${renderStatusSummary(result.statusCounts)}</div>`;
    html += `<div class="result-actions"><button class="copy-btn" id="copyErrorsBtn">Копировать</button>`;
    html += `<button class="copy-btn" id="downloadJsonBtn">JSON</button></div></div>`;
    html += renderDuplicateWarning(backupJobs);
    html += `<div class="errors-container">`;

    let copyText = "";
    allErrors.forEach((group, groupIndex) => {
      const groupNumber = groupIndex + 1;
      html += `<div class="error-group"><strong>${groupNumber}. ${escapeHtml(group.name)}:</strong><div class="error-items">`;
      copyText += `${groupNumber}. ${group.name}:\n`;

      for (const item of group.items) {
        const detail = item.detail ? `${item.detail}, ` : "";
        html += `<div class="error-item"><div class="item-header">- ${escapeHtml(item.jobId)}, ${escapeHtml(detail)}${escapeHtml(item.status)}</div>`;
        if (item.reason) html += `<div class="item-reason">${escapeHtml(item.reason)}</div>`;
        html += `</div>`;
        copyText += `- ${item.jobId}, ${detail}${item.status}\n${item.reason ? `${item.reason}\n` : ""}`;
      }

      html += `</div></div>`;
      copyText += "\n";
    });

    return {
      html: `${html}</div></div>`,
      copyText: copyText.trimEnd(),
      jsonText: JSON.stringify(buildErrorReport(result.vmErrors, result.nfsErrors), null, 2),
    };
  }

  if (result.key === "success") {
    return {
      html: `<div class="success-report"><div class="file-name"><strong>Файл:</strong> ${escapeHtml(fileName)}</div>${renderDuplicateWarning(backupJobs)}<div class="success-message"><div>Ошибок не найдено</div><div>${renderStatusSummary(result.statusCounts)}</div></div></div>`,
      copyText: "",
      jsonText: "",
    };
  }

  if (result.key === "empty_report")
    return {
      html: `${renderFileName(fileName)}<div class="success-message">Пустой отчет</div>`,
      copyText: "",
      jsonText: "",
    };
  if (result.key === "failed_report")
    return {
      html: `${renderFileName(fileName)}<div class="success-message">Пустой отчет: Failed Report</div>`,
      copyText: "",
      jsonText: "",
    };
  if (result.key === "unsupported_format")
    return {
      html: `${renderFileName(fileName)}<div class="error">Формат файла не поддерживается</div>`,
      copyText: "",
      jsonText: "",
    };
  if (result.key === "processing_error")
    return {
      html: `${renderFileName(fileName)}<div class="error">Не удалось корректно обработать файл</div>`,
      copyText: "",
      jsonText: "",
    };
  if (result.key === "not_a_report")
    return {
      html: `${renderFileName(fileName)}<div class="error">В файле не найдены данные резервных копий</div>`,
      copyText: "",
      jsonText: "",
    };
  return {
    html: `${renderFileName(fileName)}<div class="error">Неизвестная ошибка валидации</div>`,
    copyText: "",
    jsonText: "",
  };
};

const renderFileName = (fileName: string): string =>
  `<div class="file-name"><strong>Файл:</strong> ${escapeHtml(fileName)}</div>`;

interface DownloadErrorItem {
  type: "vm" | "nfs";
  name: string;
  description: string;
}

const buildErrorReport = (vmErrors: GroupedError[], nfsErrors: GroupedError[]): DownloadErrorItem[] =>
  [
    ...vmErrors.map((group) => ({ type: "vm" as const, group })),
    ...nfsErrors.map((group) => ({ type: "nfs" as const, group })),
  ].map(({ type, group }) => ({
    name: group.name,
    type,
    description: group.items
      .map(
        (item) =>
          `- ${item.jobId}, ${item.detail ? `${item.detail}, ` : ""}${item.status}${item.reason ? `\n${item.reason}` : ""}`,
      )
      .join("\n"),
  }));

const renderDuplicateWarning = (backupJobs: BackupJobRecords): string => {
  const duplicateJobIds = backupJobs?.duplicateJobIds || [];
  if (duplicateJobIds.length === 0) return "";
  const label = duplicateJobIds.length === 1 ? "Обнаружен дубликат Job ID" : "Обнаружены дубликаты Job ID";
  return `<div class="duplicate-warning">${label} ${duplicateJobIds.map(escapeHtml).join(", ")}</div>`;
};

const renderStatusSummary = (statusCounts: Record<string, number>): string =>
  Object.entries(statusCounts)
    .map(([status, count]) => `<span class="status-badge">${escapeHtml(status)}: ${count}</span>`)
    .join(" ");
