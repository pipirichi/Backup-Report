import type { ValidationResult, GroupedError, GroupedErrorItem, BackupJobRecords } from "../types.js";

const BAD_STATUSES = ["failed", "killed", "completed with errors", "running", "delayed", "committed"];

// Добавление ошибки в существующую группу или создание новой группы
const addGroupedError = (map: Map<string, GroupedErrorItem[]>, groupName: string, item: GroupedErrorItem): void => {
  const items = map.get(groupName);
  if (items) {
    items.push(item);
  } else {
    map.set(groupName, [item]);
  }
};

// Проверка записи и разделение ошибок на вм и шары
export const validateReport = (backupJobs: BackupJobRecords): ValidationResult => {
  if (!backupJobs) {
    logParseDiagnostics(backupJobs);
    return { key: "not_a_report" };
  }

  const actualStatusCounts = backupJobs.extractedStatusCounts || countJobStatuses(backupJobs);

  if (backupJobs.summary && !hasMatchingSummary(backupJobs.summary.statusCounts, actualStatusCounts)) {
    logParseDiagnostics(backupJobs);
    return { key: "processing_error" };
  }

  if (backupJobs.reportFailed) {
    logParseDiagnostics(backupJobs);
    return { key: "failed_report" };
  }

  if (!backupJobs.reportStructureFound && backupJobs.length === 0) {
    logParseDiagnostics(backupJobs);
    return { key: "not_a_report" };
  }

  if (backupJobs.length === 0) {
    logParseDiagnostics(backupJobs);
    return { key: "empty_report" };
  }

  const statusCounts = { ...(backupJobs.summary?.statusCounts || actualStatusCounts) };
  const vmErrorsMap = new Map<string, GroupedErrorItem[]>();
  const nfsErrorsMap = new Map<string, GroupedErrorItem[]>();

  for (const job of backupJobs) {
    const status = String(job.jobStatus || "Unknown");
    const server = String(job.server || "Unknown Server");
    const agent = String(job.agent || "");
    const subclient = String(job.subclient || "");
    const failureReason = String(job.failureReason || "");

    const statusLower = status.toLowerCase();
    const isBadStatus = BAD_STATUSES.some((bad) => statusLower.includes(bad));

    if (isBadStatus) {
      const isNfs = subclient.toLowerCase().startsWith("dc") || subclient.toLowerCase().startsWith("/dc");
      // Проверка имени шары
      const hasSeparator = subclient.includes("/") || subclient.includes(":");

      if (isNfs) {
        // Поиск имени шары для поля в итсм
        const normalizedSubclient = subclient.replace(/^\/+/, "");
        const parts = normalizedSubclient.split(/[\/:]/);
        const firstPart = parts[0] !== undefined ? parts[0] : "";
        const groupName = hasSeparator ? firstPart.trim() : normalizedSubclient.trim();

        addGroupedError(nfsErrorsMap, groupName, {
          jobId: job.jobId,
          // Полное имя шары в деталях
          detail: hasSeparator ? subclient : "",
          status: status,
          reason: failureReason || undefined,
        });
      } else {
        // Выделение имени вм для поля в итсм
        const hasUnderscore = server.includes("_");

        let groupName = server.trim();
        let detail = agent;

        // Полное имя вм в деталях
        if (hasUnderscore) {
          const parts = server.split("_");
          const firstPart = parts[0] !== undefined ? parts[0] : "";
          groupName = firstPart.trim();
          detail = server;
        }

        addGroupedError(vmErrorsMap, groupName, {
          jobId: job.jobId,
          detail: detail,
          status: status,
          reason: failureReason || undefined,
        });
      }
    }
  }

  // Нет ошибок
  if (vmErrorsMap.size === 0 && nfsErrorsMap.size === 0) {
    return { key: "success", statusCounts };
  }

  // Преобразование мапа ошибок в массивы
  const vmErrors: GroupedError[] = Array.from(vmErrorsMap.entries())
    .map(([name, items]) => ({ name, items }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const nfsErrors: GroupedError[] = Array.from(nfsErrorsMap.entries())
    .map(([name, items]) => ({ name, items }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const result = { key: "errors" as const, vmErrors, nfsErrors, statusCounts };
  logParseDiagnostics(backupJobs);
  return result;
};

const logParseDiagnostics = (backupJobs: BackupJobRecords): void => {
  console.table(backupJobs || []);
  const statusCounts = backupJobs?.extractedStatusCounts || {};
  console.log("Количество найденных статусов:", Object.keys(statusCounts).length > 0 ? statusCounts : "не найдено");
};

const countJobStatuses = (backupJobs: NonNullable<BackupJobRecords>): Record<string, number> => {
  const statusCounts: Record<string, number> = {};
  for (const job of backupJobs) {
    const status = String(job.jobStatus || "Unknown");
    statusCounts[status] = (statusCounts[status] || 0) + 1;
  }
  return statusCounts;
};

const normalizeStatus = (status: string): string => status.trim().replace(/\s+/g, " ").toLowerCase();

const hasMatchingSummary = (expected: Record<string, number>, actual: Record<string, number>): boolean => {
  const expectedNormalized = Object.fromEntries(
    Object.entries(expected).map(([status, count]) => [normalizeStatus(status), count]),
  );
  const actualNormalized = Object.fromEntries(
    Object.entries(actual).map(([status, count]) => [normalizeStatus(status), count]),
  );
  const statuses = new Set([...Object.keys(expectedNormalized), ...Object.keys(actualNormalized)]);
  return Array.from(statuses).every((status) => expectedNormalized[status] === actualNormalized[status]);
};
