import type { AssetConfig } from "@unite/contracts";

/**
 * What an invoice or a proposal is drawn with: fixed releases, so that it looks the same whatever happens to the template
 * later. Without a config, it is what the template starts with.
 */
export interface Look {
  templateRelease: string;
  designRelease: string;
  config: AssetConfig | null;
}
