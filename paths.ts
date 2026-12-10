import { join as pathJoin } from "path";

/**
 * Derive paths from the opencode config directory (~/.config/opencode).
 */
export function getConfigDir(): string {
  return pathJoin(process.env.HOME || process.env.USERPROFILE || "/root", ".config", "opencode");
}

// Re-export for convenience
export const join = pathJoin;