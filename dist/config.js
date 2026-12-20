import { readFileSync } from "fs";
import { getConfigDir, join } from "./paths.js";
/**
 * Strip JSONC comments (// line comments) while preserving strings.
 * Same approach as skill-downloader's readSkillsFromConfig.
 */
export function stripJsonc(raw) {
    return raw
        .split("\n")
        .map((line) => {
        let inString = false;
        let escape = false;
        let result = "";
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (inString) {
                if (escape) {
                    escape = false;
                }
                else if (ch === "\\") {
                    escape = true;
                }
                else if (ch === '"') {
                    inString = false;
                }
                result += ch;
            }
            else {
                if (ch === '"') {
                    inString = true;
                    result += ch;
                }
                else if (ch === "/" && i + 1 < line.length && line[i + 1] === "/") {
                    break;
                }
                else {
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
export function readProvidersConfig() {
    try {
        const configPath = join(getConfigDir(), "opencode.jsonc");
        const raw = readFileSync(configPath, "utf-8");
        const config = JSON.parse(stripJsonc(raw));
        const providers = config.providers;
        if (providers === null || typeof providers !== "object" || Array.isArray(providers))
            return {};
        return providers;
    }
    catch {
        return {};
    }
}
/**
 * Resolve {env:VAR} placeholders in a string using process.env.
 * Leaves other values untouched. Returns undefined if the var is unset.
 */
export function resolveEnvPlaceholder(value) {
    if (value === undefined)
        return undefined;
    const match = /^\{env:([A-Za-z0-9_]+)\}$/.exec(value);
    if (!match)
        return value;
    return process.env[match[1]];
}
/**
 * Interpolate placeholders in a template string.
 * Supported: {baseURL}, {model}, {apiKey}, {origin}
 */
export function interpolate(template, vars) {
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
export function originFromBaseURL(baseURL) {
    try {
        const url = new URL(baseURL);
        return url.origin;
    }
    catch {
        return baseURL;
    }
}
