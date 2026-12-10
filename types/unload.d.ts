import type { UnloadConfig } from "./config.js";
export interface UnloadRequest {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string;
}
/**
 * Build the unload request for a provider strategy.
 * Throws when the strategy needs config the user didn't provide.
 */
export declare function buildUnloadRequest(strategy: UnloadConfig, vars: {
    baseURL: string;
    origin: string;
    model: string;
    apiKey: string;
}): UnloadRequest;
/**
 * Send the unload request. 5s timeout. Never throws; returns result summary.
 */
export declare function sendUnloadRequest(req: UnloadRequest, timeoutMs?: number): Promise<{
    ok: boolean;
    status?: number;
    detail?: string;
}>;
