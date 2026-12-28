export type TaskRewardPolicy = {
  points: number;
  maxCompletionsPerDay: number;
  repeatDecayFactor: number;
  dailyPointsCap: number;
};

export function calculateTaskPoints(input: TaskRewardPolicy & { completionNumberToday: number; pointsAlreadyAwardedToday: number }): number {
  const { points, maxCompletionsPerDay, repeatDecayFactor, dailyPointsCap, completionNumberToday, pointsAlreadyAwardedToday } = input;
  if (![points, maxCompletionsPerDay, repeatDecayFactor, dailyPointsCap, completionNumberToday, pointsAlreadyAwardedToday].every(Number.isFinite)) {
    throw new Error("INVALID_TASK_REWARD_POLICY");
  }
  if (points < 0 || maxCompletionsPerDay < 1 || repeatDecayFactor <= 0 || repeatDecayFactor > 1 || dailyPointsCap < 0 || completionNumberToday < 1 || pointsAlreadyAwardedToday < 0) {
    throw new Error("INVALID_TASK_REWARD_POLICY");
  }
  if (completionNumberToday > maxCompletionsPerDay || pointsAlreadyAwardedToday >= dailyPointsCap) return 0;
  const decayed = Math.floor(points * Math.pow(repeatDecayFactor, completionNumberToday - 1));
  return Math.max(0, Math.min(decayed, dailyPointsCap - pointsAlreadyAwardedToday));
}
