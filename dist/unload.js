import { interpolate } from "./config.js";
/**
 * Build the unload request for a provider strategy.
 * Throws when the strategy needs config the user didn't provide.
 */
export function buildUnloadRequest(strategy, vars) {
    const { baseURL, origin, model, apiKey } = vars;
    switch (strategy.strategy) {
        case "ollama":
            // Real Ollama: chat with keep_alive:0 unloads the model.
            // NOTE: LocalAI's ollama-compat endpoint ignores keep_alive and runs
            // full inference — use the "localai" strategy there.
            return {
                method: "POST",
                url: `${origin}/api/chat`,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ model, keep_alive: 0 }),
            };
        case "localai":
            // LocalAI (verified v5.2.0 source): POST /backend/shutdown {"model":id}.
            // Admin key required. 404 when model not loaded anywhere.
            return {
                method: "POST",
                url: `${baseURL.replace(/\/$/, "")}/backend/shutdown`,
                headers: {
                    "Content-Type": "application/json",
                    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
                },
                body: JSON.stringify({ model }),
            };
        case "lmstudio":
            return {
                method: "POST",
                url: `${origin}/api/v1/models/unload`,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type: "model", identifier: model }),
            };
        case "strata":
            // Strata engine (verified v0.1.77 source): POST /v1/unload with Bearer
            // auth + JSON content-type. Body {} — the engine unloads its loaded model.
            // 409 when busy, 401 on missing/wrong key.
            // Strip a trailing /v1 from baseURL since the path already carries /v1.
            const strataBase = baseURL.replace(/\/$/, "").replace(/\/v1$/, "");
            return {
                method: "POST",
                url: `${strataBase}/v1/unload`,
                headers: {
                    "Content-Type": "application/json",
                    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
                },
                body: "{}",
            };
        case "custom":
            return buildCustomRequest(strategy, vars);
        default:
            throw new Error(`Unknown unload strategy: ${String(strategy.strategy)}`);
    }
}
function buildCustomRequest(strategy, vars) {
    if (strategy.curl) {
        return curlToRequest(strategy.curl, vars);
    }
    if (strategy.request) {
        return requestJsonToRequest(strategy.request, vars);
    }
    throw new Error('custom strategy requires either "curl" or "request" in the provider unload config');
}
/**
 * Parse a curl string into a request. Supports:
 *   curl -X METHOD 'URL' -H 'K: V' [-d 'body']
 * Only the basics; anything fancier → user should use "request".
 */
function curlToRequest(curl, vars) {
    const text = interpolate(curl, vars);
    const tokens = tokenizeShell(text);
    if (tokens.length === 0 || tokens[0] !== "curl") {
        throw new Error(`unload.curl must start with "curl": ${curl}`);
    }
    let method = "POST";
    let url;
    const headers = {};
    let body;
    for (let i = 1; i < tokens.length; i++) {
        const tok = tokens[i];
        if (tok === "-X" || tok === "--request") {
            method = tokens[++i] ?? method;
        }
        else if (tok === "-H" || tok === "--header") {
            const h = tokens[++i];
            if (!h)
                throw new Error("unload.curl: missing value for -H");
            const idx = h.indexOf(":");
            if (idx === -1)
                throw new Error(`unload.curl: invalid header "${h}"`);
            headers[h.slice(0, idx).trim()] = h.slice(idx + 1).trim();
        }
        else if (tok === "-d" || tok === "--data" || tok === "--data-raw" || tok === "--data-binary") {
            body = tokens[++i];
        }
        else if (tok.startsWith("-")) {
            // ignore unknown flags (e.g. --silent, --max-time 5)
        }
        else if (!url) {
            url = tok;
        }
        else {
            throw new Error(`unload.curl: unexpected argument "${tok}"`);
        }
    }
    if (!url)
        throw new Error("unload.curl: no URL found");
    return { method, url, headers, body };
}
/** Minimal shell-like tokenizer: quotes, backslash escapes, whitespace split. */
function tokenizeShell(input) {
    const tokens = [];
    let current = "";
    let hasToken = false;
    let inSingle = false;
    let inDouble = false;
    let escaped = false;
    for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        if (escaped) {
            current += ch;
            hasToken = true;
            escaped = false;
        }
        else if (ch === "\\" && !inSingle) {
            escaped = true;
        }
        else if (ch === "'" && !inDouble) {
            inSingle = !inSingle;
            hasToken = true;
        }
        else if (ch === '"' && !inSingle) {
            inDouble = !inDouble;
            hasToken = true;
        }
        else if (/\s/.test(ch) && !inSingle && !inDouble) {
            if (hasToken) {
                tokens.push(current);
                current = "";
                hasToken = false;
            }
        }
        else {
            current += ch;
            hasToken = true;
        }
    }
    if (escaped)
        current += "\\";
    if (hasToken)
        tokens.push(current);
    return tokens;
}
/**
 * Parse a JSON request template: {"method":"POST","path":"/v1/engines/{model}/stop","headers":{...},"body":{...}}
 * {model}/{baseURL}/{origin}/{apiKey} interpolated in path, headers, and body.
 * Body object is JSON-encoded after interpolation (if it contains placeholders,
 * it's treated as a raw string template instead).
 */
function requestJsonToRequest(request, vars) {
    let parsed;
    try {
        parsed = JSON.parse(request);
    }
    catch {
        throw new Error("unload.request must be valid JSON");
    }
    const method = typeof parsed.method === "string" ? parsed.method : "POST";
    const path = typeof parsed.path === "string" ? parsed.path : undefined;
    if (!path)
        throw new Error("unload.request requires a \"path\"");
    const headers = {};
    if (parsed.headers && typeof parsed.headers === "object") {
        for (const [k, v] of Object.entries(parsed.headers)) {
            headers[k] = typeof v === "string" ? interpolate(v, vars) : String(v);
        }
    }
    // Body: object → JSON-encode; string → interpolate as raw text
    let body;
    if (parsed.body !== undefined) {
        if (typeof parsed.body === "string") {
            body = interpolate(parsed.body, vars);
        }
        else {
            body = interpolate(JSON.stringify(parsed.body), vars);
        }
    }
    // Path may start with "/" (appended to baseURL) or be absolute.
    const url = interpolate(path, vars).startsWith("http")
        ? interpolate(path, vars)
        : `${vars.baseURL.replace(/\/$/, "")}${interpolate(path, vars)}`;
    return { method, url, headers, body };
}
/**
 * Send the unload request. 5s timeout. Never throws; returns result summary.
 */
export async function sendUnloadRequest(req, timeoutMs = 5000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(req.url, {
            method: req.method,
            headers: req.headers,
            body: req.body,
            signal: controller.signal,
        });
        const text = await res.text().catch(() => "");
        return {
            ok: res.ok,
            status: res.status,
            detail: text.slice(0, 500) || undefined,
        };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, detail: message };
    }
    finally {
        clearTimeout(timer);
    }
}
