import { Plugin } from "@opencode/plugin";
import { readProvidersConfig, resolveEnvPlaceholder, originFromBaseURL, } from "./config.js";
import { buildUnloadRequest, sendUnloadRequest } from "./unload.js";
const TIMEOUT_MS = 5000;
/**
 * Pick a fallback strategy for providers not present in the config's
 * providers map. Only guesses when the baseURL looks like a local server.
 */
function inferStrategy(baseURL) {
    try {
        const url = new URL(baseURL);
        const host = url.hostname;
        const isLocal = host === "localhost" || host === "127.0.0.1" || host.endsWith(".lan") || host.endsWith(".local");
        if (!isLocal)
            return undefined;
        return { strategy: "ollama" };
    }
    catch {
        return undefined;
    }
}
export default Plugin.define({
    id: "model-unloader",
    async setup(ctx) {
        // Register /unload command
        await ctx.command.transform((editor) => {
            editor.add({
                name: "unload",
                description: "Unload the current session's model from its provider endpoint",
                execute: async ({ sessionID, delivery }) => {
                    // Resolve current session's model
                    const session = await ctx.session.get({ sessionID });
                    const model = session.model;
                    if (!model) {
                        await ctx.session.synthetic({
                            sessionID,
                            text: "No model is selected for this session. Pick a model first, then run /unload.",
                            delivery,
                            resume: false,
                        });
                        return;
                    }
                    const { providerID, id: modelID } = model;
                    const providers = readProvidersConfig();
                    const entry = providers[providerID];
                    let baseURL = entry?.settings?.baseURL;
                    let unload = entry?.settings?.unload;
                    const apiKey = resolveEnvPlaceholder(entry?.settings?.apiKey);
                    // Provider not in config: try a harmless inferred attempt.
                    if (!entry) {
                        const inferred = baseURL ? inferStrategy(baseURL) : undefined;
                        if (!inferred) {
                            await ctx.session.synthetic({
                                sessionID,
                                text: `Provider "${providerID}" is not in your opencode.jsonc providers map and ` +
                                    `no baseURL is known, so I can't unload ${modelID}. ` +
                                    `Add a settings.unload block for it (strategy: ollama | localai | lmstudio | strata | custom).`,
                                delivery,
                                resume: false,
                            });
                            return;
                        }
                        unload = inferred;
                        console.log(`[model-unloader] provider "${providerID}" not in config; inferring ollama strategy for ${baseURL}`);
                    }
                    if (!unload) {
                        await ctx.session.synthetic({
                            sessionID,
                            text: `Provider "${providerID}" has no unload strategy configured. ` +
                                `Add "unload": { "strategy": "ollama" | "localai" | "lmstudio" | "strata" | "custom" } to its settings in opencode.jsonc.`,
                            delivery,
                            resume: false,
                        });
                        return;
                    }
                    // Resolve baseURL — for inferred case we have none; skip.
                    if (!baseURL) {
                        await ctx.session.synthetic({
                            sessionID,
                            text: `Provider "${providerID}" has no baseURL; can't build an unload request.`,
                            delivery,
                            resume: false,
                        });
                        return;
                    }
                    try {
                        const req = buildUnloadRequest(unload, {
                            baseURL,
                            origin: originFromBaseURL(baseURL),
                            model: modelID,
                            apiKey: apiKey ?? "",
                        });
                        const result = await sendUnloadRequest(req, TIMEOUT_MS);
                        const label = `${modelID} (${providerID})`;
                        if (result.ok) {
                            await ctx.session.synthetic({
                                sessionID,
                                text: `Unloaded ${label} via ${unload.strategy} strategy.`,
                                delivery,
                                resume: false,
                            });
                        }
                        else {
                            await ctx.session.synthetic({
                                sessionID,
                                text: `Unload of ${label} failed: HTTP ${result.status ?? "?"} ` +
                                    `${result.detail ?? ""}`.trim(),
                                delivery,
                                resume: false,
                            });
                        }
                    }
                    catch (err) {
                        await ctx.session.synthetic({
                            sessionID,
                            text: `Unload config error: ${err instanceof Error ? err.message : String(err)}`,
                            delivery,
                            resume: false,
                        });
                    }
                },
            });
        });
        console.log("[model-unloader] /unload command registered.");
        return;
    },
});
