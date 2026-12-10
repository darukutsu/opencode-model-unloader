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
export declare function stripJsonc(raw: string): string;
/**
 * Read the providers map from opencode.jsonc.
 * Returns {} on any error (missing file, bad JSON, etc.).
 */
export declare function readProvidersConfig(): ProvidersConfig;
/**
 * Resolve {env:VAR} placeholders in a string using process.env.
 * Leaves other values untouched. Returns undefined if the var is unset.
 */
export declare function resolveEnvPlaceholder(value: string | undefined): string | undefined;
/**
 * Interpolate placeholders in a template string.
 * Supported: {baseURL}, {model}, {apiKey}, {origin}
 */
export declare function interpolate(template: string, vars: {
    baseURL: string;
    origin: string;
    model: string;
    apiKey: string;
}): string;
/**
 * Derive the origin (scheme + host, no path) from a baseURL like
 * "https://host/v1" or "http://host:8080/v1". Returns baseURL if no
 * recognizable path suffix exists.
 */
export declare function originFromBaseURL(baseURL: string): string;
