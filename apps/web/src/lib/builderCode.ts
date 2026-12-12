import type { Hex } from "viem";

/**
 * Punnet's Base Builder Code (bc_em8ga368) as an ERC-8021 data suffix. Appended to the calldata of every transaction
 * the app sends, so Base credits the activity to Punnet. Contracts ignore trailing calldata; indexers read it.
 * From dashboard.base.org, Builder Code.
 */
export const DATA_SUFFIX: Hex = "0x62635f656d3867613336380b0080218021802180218021802180218021";
