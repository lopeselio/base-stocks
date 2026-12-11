/**
 * Descriptions for baskets deployed by this project, keyed by address (not symbol: anyone can deploy a basket
 * with any symbol through the factory). Baskets created by others show without a description.
 */
export interface Theme {
  description: string;
  /** Launch date (UTC). Returns over windows longer than the basket's age are back-calculated. */
  launched: string;
}

export const THEMES: Record<string, Theme> = {
  "0xabf06f7e25e1cabdb9d25fb80aacd6d3d25ed0bf": {
    description: "The seven largest US tech companies, an equal number of shares of each.",
    launched: "2026-11-05",
  },
  "0xd33a578dd4b9d406d39dc87a9abb2b568ac553f5": {
    description: "The companies AI runs on: chips, memory and the clouds that rent them out.",
    launched: "2026-12-11",
  },
  "0x50df8465af54b688b4bdd69ee032ff20cfdf3d2f": {
    description: "SpaceX and Anthropic, private until now, alongside Tesla and NVIDIA.",
    launched: "2026-12-11",
  },
  "0x58f05158650b6096e2d03815889801b91559114a": {
    description: "Companies built on crypto: Strategy's bitcoin treasury and Circle, the issuer of USDC.",
    launched: "2026-12-11",
  },
};

export const themeOf = (address: string): Theme | undefined => THEMES[address.toLowerCase()];

/** True when the basket is younger than `days`, so that window's return is back-calculated from its stocks. */
export function isBackfilled(theme: Theme | undefined, days: number, now = Date.now()) {
  if (!theme) return false;
  return now - Date.parse(theme.launched) < days * 86_400_000;
}
