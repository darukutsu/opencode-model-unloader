import {
  readProvidersConfig,
  resolveEnvPlaceholder,
  originFromBaseURL,
} from "./config.js";
import { buildUnloadRequest, sendUnloadRequest } from "./unload.js";

const TIMEOUT_MS = 5000;

/**
 * Unload one model from its provider endpoint.
 *
 * Returns a human-readable result instead of touching any UI/session API,
 * so callers decide how to report it (TUI toast, log, …). Never throws:
 * config and transport failures come back as `{ ok: false }`.
 */
export async function unloadModel(
  providerID: string,
  modelID: string,
): Promise<{ ok: boolean; text: string }> {
  const label = `${modelID} (${providerID})`;
  const entry = readProvidersConfig()[providerID];
  const baseURL = entry?.settings?.baseURL;
  const unload = entry?.settings?.unload;
  const apiKey = resolveEnvPlaceholder(entry?.settings?.apiKey);

  if (!entry) {
    return {
      ok: false,
      text:
        `Provider "${providerID}" is not in your opencode.jsonc providers map, ` +
        `so I can't unload ${modelID}. ` +
        `Add a settings.unload block for it (strategy: ollama | localai | lmstudio | strata | custom).`,
    };
  }
  if (!unload) {
    return {
      ok: false,
      text:
        `Provider "${providerID}" has no unload strategy configured. ` +
        `Add "unload": { "strategy": "ollama" | "localai" | "lmstudio" | "strata" | "custom" } to its settings in opencode.jsonc.`,
    };
  }
  if (!baseURL) {
    return {
      ok: false,
      text: `Provider "${providerID}" has no baseURL; can't build an unload request.`,
    };
  }

  try {
    const req = buildUnloadRequest(unload, {
      baseURL,
      origin: originFromBaseURL(baseURL),
      model: modelID,
      apiKey: apiKey ?? "",
    });
    const result = await sendUnloadRequest(req, TIMEOUT_MS);
    if (result.ok) {
      return { ok: true, text: `Unloaded ${label} via ${unload.strategy} strategy.` };
    }
    return {
      ok: false,
      text:
        `Unload of ${label} failed: HTTP ${result.status ?? "?"} ` +
        `${result.detail ?? ""}`.trim(),
    };
  } catch (err) {
    return {
      ok: false,
      text: `Unload config error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
