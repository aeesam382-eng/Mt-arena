export type RewardPolicySnapshot = {
  version: string;
  rewards: Record<string, unknown>;
  mvpFormula: { weights: Record<string, number>; version: string };
  heroRules: Record<string, unknown>;
};

export function assertTournamentPolicyMutable(input: { status: string; startsAt: Date }, now = new Date()): void {
  if (input.status === "IN_PROGRESS" || input.status === "COMPLETED" || input.status === "CANCELLED" || now >= input.startsAt) {
    throw new Error("TOURNAMENT_POLICY_FROZEN");
  }
}

export function createFrozenRewardSnapshot(input: RewardPolicySnapshot): {
  policyVersion: string;
  policySnapshot: Record<string, unknown>;
  mvpFormula: { weights: Record<string, number>; version: string };
  announcedRewards: Record<string, unknown>;
} {
  if (!input.version.trim() || !input.mvpFormula.version.trim()) throw new Error("INVALID_POLICY_VERSION");
  const weights = Object.values(input.mvpFormula.weights);
  if (!weights.length || weights.some((weight) => !Number.isFinite(weight) || weight < 0) || weights.every((weight) => weight === 0)) {
    throw new Error("INVALID_MVP_WEIGHTS");
  }
  const policySnapshot = JSON.parse(JSON.stringify({
    version: input.version,
    rewards: input.rewards,
    heroRules: input.heroRules,
  })) as Record<string, unknown>;
  const mvpFormula = JSON.parse(JSON.stringify(input.mvpFormula)) as RewardPolicySnapshot["mvpFormula"];
  const announcedRewards = JSON.parse(JSON.stringify(input.rewards)) as Record<string, unknown>;
  return { policyVersion: input.version, policySnapshot, mvpFormula, announcedRewards };
}
