export interface BackupJobItem {
  jobId: string;
  server: string;
  agent: string;
  subclient: string;
  backupType: string;
  startTime: string;
  endTime: string;
  durationMins: string;
  applicationSize: string;
  jobStatus: string;
  failureReason: string;
}

export interface ReportSummary {
  statusCounts: Record<string, number>;
}

export type BackupJobRecords =
  | (BackupJobItem[] & {
      summary?: ReportSummary;
      duplicateJobIds?: string[];
      extractedStatusCounts?: Record<string, number>;
      reportStructureFound?: boolean;
      reportFailed?: boolean;
    })
  | undefined;

export interface GroupedErrorItem {
  jobId: string;
  detail: string;
  status: string;
  reason?: string;
}

export interface GroupedError {
  name: string;
  items: GroupedErrorItem[];
}

export type ValidationResult =
  | { key: "unsupported_format" }
  | { key: "not_a_report" }
  | { key: "empty_report" }
  | { key: "failed_report" }
  | { key: "processing_error" }
  | { key: "success"; statusCounts: Record<string, number> }
  | {
      key: "errors";
      vmErrors: GroupedError[];
      nfsErrors: GroupedError[];
      statusCounts: Record<string, number>;
    };
