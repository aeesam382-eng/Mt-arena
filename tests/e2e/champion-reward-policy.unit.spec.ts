import { expect, test } from "@playwright/test";
import {
  CHAMPION_REWARD_POLICY_INVALID,
  parseChampionReward,
} from "../../src/lib/tournaments/champion-reward-policy";

test.describe("champion reward policy contract", () => {
  test("accepts POINTS and normalizes a decimal string without losing value", () => {
    expect(
      parseChampionReward({
        champion: { asset: "POINTS", amount: "00012.3400" },
      }),
    ).toEqual({
      assetType: "POINTS",
      amount: "12.34",
      currencyCode: null,
      gameCurrencyName: null,
    });
  });

  test("accepts CASH with a non-empty currencyCode", () => {
    expect(
      parseChampionReward({
        champion: { asset: "CASH", amount: "25.5000", currencyCode: " EUR " },
      }),
    ).toEqual({
      assetType: "CASH",
      amount: "25.5",
      currencyCode: "EUR",
      gameCurrencyName: null,
    });
  });

  test("accepts GAME_CURRENCY with a non-empty gameCurrencyName", () => {
    expect(
      parseChampionReward({
        champion: {
          asset: "GAME_CURRENCY",
          amount: "150",
          gameCurrencyName: "  UC  ",
        },
      }),
    ).toEqual({
      assetType: "GAME_CURRENCY",
      amount: "150",
      currencyCode: null,
      gameCurrencyName: "UC",
    });
  });

  test("accepts numeric amounts and expands a numeric exponent before validation", () => {
    expect(
      parseChampionReward({
        champion: { asset: "POINTS", amount: 1250 },
      }),
    ).toEqual({
      assetType: "POINTS",
      amount: "1250",
      currencyCode: null,
      gameCurrencyName: null,
    });
  });

  test("accepts numeric decimal amounts and preserves their decimal value", () => {
    expect(
      parseChampionReward({
        champion: { asset: "POINTS", amount: 12.34 },
      }),
    ).toEqual({
      assetType: "POINTS",
      amount: "12.34",
      currencyCode: null,
      gameCurrencyName: null,
    });
  });

  const invalidInputs: Array<{ name: string; value: unknown }> = [
    { name: "missing champion", value: {} },
    { name: "champion is an array", value: { champion: [] } },
    { name: "champion is null", value: { champion: null } },
    { name: "unknown asset", value: { champion: { asset: "TOKEN", amount: "1" } } },
    { name: "zero amount", value: { champion: { asset: "POINTS", amount: "0" } } },
    { name: "negative amount", value: { champion: { asset: "POINTS", amount: "-1" } } },
    { name: "more than four decimal places", value: { champion: { asset: "POINTS", amount: "1.12345" } } },
    { name: "string exponent notation", value: { champion: { asset: "POINTS", amount: "1e3" } } },
    { name: "missing amount", value: { champion: { asset: "POINTS" } } },
    { name: "extra champion field", value: { champion: { asset: "POINTS", amount: "1", note: "extra" } } },
    { name: "missing CASH currencyCode", value: { champion: { asset: "CASH", amount: "1" } } },
    { name: "empty CASH currencyCode", value: { champion: { asset: "CASH", amount: "1", currencyCode: "  " } } },
    { name: "currencyCode on POINTS", value: { champion: { asset: "POINTS", amount: "1", currencyCode: "EUR" } } },
    { name: "currencyCode on GAME_CURRENCY", value: { champion: { asset: "GAME_CURRENCY", amount: "1", gameCurrencyName: "UC", currencyCode: "EUR" } } },
    { name: "missing GAME_CURRENCY gameCurrencyName", value: { champion: { asset: "GAME_CURRENCY", amount: "1" } } },
    { name: "empty GAME_CURRENCY gameCurrencyName", value: { champion: { asset: "GAME_CURRENCY", amount: "1", gameCurrencyName: "  " } } },
    { name: "gameCurrencyName on POINTS", value: { champion: { asset: "POINTS", amount: "1", gameCurrencyName: "UC" } } },
    { name: "gameCurrencyName on CASH", value: { champion: { asset: "CASH", amount: "1", currencyCode: "EUR", gameCurrencyName: "UC" } } },
  ];

  for (const invalid of invalidInputs) {
    test(`returns the stable invalid error for ${invalid.name}`, () => {
      expect(() => parseChampionReward(invalid.value)).not.toThrow();
      expect(parseChampionReward(invalid.value)).toBe(CHAMPION_REWARD_POLICY_INVALID);
    });
  }

  test("returns the stable invalid error when input inspection throws", () => {
    const hostileChampion = new Proxy({}, {
      ownKeys() {
        throw new Error("inspection failed");
      },
    });

    expect(() =>
      parseChampionReward({ champion: hostileChampion }),
    ).not.toThrow();
    expect(
      parseChampionReward({ champion: hostileChampion }),
    ).toBe(CHAMPION_REWARD_POLICY_INVALID);
  });
});
