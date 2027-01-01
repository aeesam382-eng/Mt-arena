export type ChampionRewardAssetType = "POINTS" | "CASH" | "GAME_CURRENCY";

export type ChampionReward = {
  assetType: ChampionRewardAssetType;
  amount: string;
  currencyCode: string | null;
  gameCurrencyName: string | null;
};

export const CHAMPION_REWARD_POLICY_INVALID =
  "CHAMPION_REWARD_POLICY_INVALID" as const;

export type ChampionRewardPolicyResult =
  | ChampionReward
  | typeof CHAMPION_REWARD_POLICY_INVALID;

const CHAMPION_FIELDS = new Set([
  "asset",
  "amount",
  "currencyCode",
  "gameCurrencyName",
]);

function expandFiniteNumber(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null;

  const source = String(value);
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(source);
  if (!match) return null;

  const integer = match[1];
  const fraction = match[2] ?? "";
  const exponent = Number(match[3] ?? "0");
  if (!Number.isSafeInteger(exponent)) return null;

  const digits = integer + fraction;
  const decimalPosition = integer.length + exponent;

  if (decimalPosition <= 0) {
    return `0.${"0".repeat(-decimalPosition)}${digits}`;
  }
  if (decimalPosition >= digits.length) {
    return digits + "0".repeat(decimalPosition - digits.length);
  }
  return `${digits.slice(0, decimalPosition)}.${digits.slice(decimalPosition)}`;
}

function normalizeAmount(value: unknown): string | null {
  let decimal: string | null = null;

  if (typeof value === "number") {
    decimal = expandFiniteNumber(value);
  } else if (typeof value === "string") {
    decimal = value;
  }

  if (decimal === null || !/^\d+(?:\.\d{1,4})?$/.test(decimal)) {
    return null;
  }

  const [whole, fraction] = decimal.split(".");
  const normalizedWhole = whole.replace(/^0+(?=\d)/, "");
  const normalizedFraction = fraction?.replace(/0+$/, "");
  const normalized = normalizedFraction
    ? `${normalizedWhole}.${normalizedFraction}`
    : normalizedWhole;

  return /^0(?:\.0*)?$/.test(normalized) ? null : normalized;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Parses the champion reward announcement without performing persistence or payout work.
 * Invalid input always returns the same error value and never escapes an exception.
 */
export function parseChampionReward(
  announcedRewards: unknown,
): ChampionRewardPolicyResult {
  try {
    if (
      announcedRewards === null ||
      typeof announcedRewards !== "object" ||
      Array.isArray(announcedRewards)
    ) {
      return CHAMPION_REWARD_POLICY_INVALID;
    }

    const champion = (announcedRewards as Record<string, unknown>).champion;
    if (
      champion === null ||
      typeof champion !== "object" ||
      Array.isArray(champion)
    ) {
      return CHAMPION_REWARD_POLICY_INVALID;
    }

    const fields = Object.keys(champion);
    if (
      fields.some((field) => !CHAMPION_FIELDS.has(field)) ||
      !fields.includes("asset") ||
      !fields.includes("amount")
    ) {
      return CHAMPION_REWARD_POLICY_INVALID;
    }

    const reward = champion as Record<string, unknown>;
    const asset = reward.asset;
    if (
      asset !== "POINTS" &&
      asset !== "CASH" &&
      asset !== "GAME_CURRENCY"
    ) {
      return CHAMPION_REWARD_POLICY_INVALID;
    }

    const amount = normalizeAmount(reward.amount);
    if (!amount) return CHAMPION_REWARD_POLICY_INVALID;

    const hasCurrencyCode = Object.prototype.hasOwnProperty.call(
      reward,
      "currencyCode",
    );
    const hasGameCurrencyName = Object.prototype.hasOwnProperty.call(
      reward,
      "gameCurrencyName",
    );

    if (asset === "CASH") {
      if (!hasCurrencyCode || !isNonEmptyString(reward.currencyCode) || hasGameCurrencyName) {
        return CHAMPION_REWARD_POLICY_INVALID;
      }
    } else if (hasCurrencyCode) {
      return CHAMPION_REWARD_POLICY_INVALID;
    }

    if (asset === "GAME_CURRENCY") {
      if (
        !hasGameCurrencyName ||
        !isNonEmptyString(reward.gameCurrencyName) ||
        hasCurrencyCode
      ) {
        return CHAMPION_REWARD_POLICY_INVALID;
      }
    } else if (hasGameCurrencyName) {
      return CHAMPION_REWARD_POLICY_INVALID;
    }

    return {
      assetType: asset,
      amount,
      currencyCode: asset === "CASH" ? (reward.currencyCode as string).trim() : null,
      gameCurrencyName:
        asset === "GAME_CURRENCY"
          ? (reward.gameCurrencyName as string).trim()
          : null,
    };
  } catch {
    return CHAMPION_REWARD_POLICY_INVALID;
  }
}
