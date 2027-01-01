export interface AuditAction {
  type: string;
  collection: string;
  id: string;
  patch: Record<string, unknown>;
}
export interface AuditReport {
  generatedAt: number;
  findings: Record<string, Record<string, unknown>[]>;
  safeActions: AuditAction[];
}
export function auditData(
  collections: Record<string, { id: string; data: Record<string, unknown> }[]>,
  now?: number,
): AuditReport;
export function auditSummary(report: AuditReport): Record<string, number>;
