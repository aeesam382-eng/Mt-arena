export type MvpPerformanceRecord = {
  userId: string;
  metricKey: string;
  metricValue: number;
  source: "SYSTEM" | "RECORDED_MANUAL";
  recordedByUserId: string | null;
};

export type MvpFormula = { weights: Record<string, number>; version: string };

export function validatePerformanceRecord(record: MvpPerformanceRecord): void {
  if (!record.userId.trim() || !record.metricKey.trim() || !Number.isFinite(record.metricValue) || record.metricValue < 0) {
    throw new Error("INVALID_PERFORMANCE_RECORD");
  }
  if (record.source === "RECORDED_MANUAL" && !record.recordedByUserId?.trim()) {
    throw new Error("MANUAL_PERFORMANCE_REQUIRES_ACTOR");
  }
  if (record.source === "SYSTEM" && record.recordedByUserId !== null) {
    throw new Error("SYSTEM_PERFORMANCE_MUST_NOT_IMPERSONATE_ACTOR");
  }
}

export function calculateMvpScores(records: MvpPerformanceRecord[], formula: MvpFormula): Array<{ userId: string; score: number }> {
  if (!formula.version.trim() || !Object.values(formula.weights).some((weight) => Number.isFinite(weight) && weight > 0)) {
    throw new Error("INVALID_MVP_FORMULA");
  }
  const scores = new Map<string, number>();
  for (const record of records) {
    validatePerformanceRecord(record);
    const weight = formula.weights[record.metricKey];
    if (weight === undefined) continue;
    if (!Number.isFinite(weight) || weight < 0) throw new Error("INVALID_MVP_WEIGHT");
    scores.set(record.userId, (scores.get(record.userId) ?? 0) + record.metricValue * weight);
  }
  return [...scores.entries()]
    .map(([userId, score]) => ({ userId, score }))
    .sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId));
}

export function selectMvp(records: MvpPerformanceRecord[], formula: MvpFormula): { userId: string; score: number } | null {
  return calculateMvpScores(records, formula)[0] ?? null;
}
