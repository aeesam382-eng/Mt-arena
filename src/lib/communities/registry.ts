/**
 * Presentation-only community metadata.
 * Names, existence and enabled state must always come from the database.
 */
export const COMMUNITY_ORDER = [
  "pubg-mobile",
  "free-fire",
  "call-of-duty-mobile",
  "fortnite",
  "roblox",
] as const;

export type CommunitySlug = (typeof COMMUNITY_ORDER)[number];

export const COMMUNITY_VISUALS: Record<
  CommunitySlug,
  { mark: string; tone: "gold" | "ember" | "steel" | "violet" | "cyan"; order: number }
> = {
  "pubg-mobile": { mark: "PUBG", tone: "gold", order: 1 },
  "free-fire": { mark: "FF", tone: "ember", order: 2 },
  "call-of-duty-mobile": { mark: "COD", tone: "steel", order: 3 },
  fortnite: { mark: "FN", tone: "violet", order: 4 },
  roblox: { mark: "RBX", tone: "cyan", order: 5 },
};
