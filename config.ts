import { readFileSync } from "fs";
import { getConfigDir, join } from "./paths.js";

/**
 * Unload strategy selection.
 *
 * - "ollama":    POST {origin}/api/chat with keep_alive:0 (real Ollama)
 * - "localai":   POST {baseURL}/backend/shutdown {"model":...} (LocalAI v5)
 * - "lmstudio":  POST {origin}/api/v1/models/unload
 * - "strata":    POST {baseURL}/v1/unload (Strata engine, Bearer auth)
 * - "custom":    user-supplied curl string or request JSON template
 */
export type UnloadStrategy = "ollama" | "localai" | "lmstudio" | "strata" | "custom";

export interface UnloadConfig {
  strategy: UnloadStrategy;
  /** For "custom": curl command string with {baseURL}, {model}, {apiKey} placeholders. */
  curl?: string;
  /** For "custom": JSON request template, e.g. {"method":"POST","path":"/v1/engines/{model}/stop"}. */
  request?: string;
}

/** Per-provider settings parsed from opencode.jsonc. */
export interface ProviderSettings {
  baseURL?: string;
  apiKey?: string;
  unload?: UnloadConfig;
}

export interface ProviderEntry {
  settings?: ProviderSettings;
}

/** Full parsed view of the providers map. */
export type ProvidersConfig = Record<string, ProviderEntry>;

/**
 * Strip JSONC comments (// line comments) while preserving strings.
 * Same approach as skill-downloader's readSkillsFromConfig.
 */
export function stripJsonc(raw: string): string {
  return raw
    .split("\n")
    .map((line: string) => {
      let inString = false;
      let escape = false;
      let result = "";
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inString) {
          if (escape) {
            escape = false;
          } else if (ch === "\\") {
            escape = true;
          } else if (ch === '"') {
            inString = false;
          }
          result += ch;
        } else {
          if (ch === '"') {
            inString = true;
            result += ch;
          } else if (ch === "/" && i + 1 < line.length && line[i + 1] === "/") {
            break;
          } else {
            result += ch;
          }
        }
      }
      return result;
    })
    .join("\n");
}

/**
 * Read the providers map from opencode.jsonc.
 * Returns {} on any error (missing file, bad JSON, etc.).
 */
export function readProvidersConfig(): ProvidersConfig {
  try {
    const configPath = join(getConfigDir(), "opencode.jsonc");
    const raw = readFileSync(configPath, "utf-8");
    const config = JSON.parse(stripJsonc(raw)) as Record<string, unknown>;
    const providers = config.providers;
    if (providers === null || typeof providers !== "object" || Array.isArray(providers)) return {};
    return providers as ProvidersConfig;
  } catch {
    return {};
  }
}

/**
 * Resolve {env:VAR} placeholders in a string using process.env.
 * Leaves other values untouched. Returns undefined if the var is unset.
 */
export function resolveEnvPlaceholder(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const match = /^\{env:([A-Za-z0-9_]+)\}$/.exec(value);
  if (!match) return value;
  return process.env[match[1]];
}

/**
 * Interpolate placeholders in a template string.
 * Supported: {baseURL}, {model}, {apiKey}, {origin}
 */
export function interpolate(
  template: string,
  vars: { baseURL: string; origin: string; model: string; apiKey: string },
): string {
  return template
    .replaceAll("{baseURL}", vars.baseURL)
    .replaceAll("{origin}", vars.origin)
    .replaceAll("{model}", vars.model)
    .replaceAll("{apiKey}", vars.apiKey);
}

/**
 * Derive the origin (scheme + host, no path) from a baseURL like
 * "https://host/v1" or "http://host:8080/v1". Returns baseURL if no
 * recognizable path suffix exists.
 */
export function originFromBaseURL(baseURL: string): string {
  try {
    const url = new URL(baseURL);
    return url.origin;
  } catch {
    return baseURL;
  }
}