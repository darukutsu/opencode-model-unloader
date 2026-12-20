# model-unloader

OpenCode v2 plugin that adds a `/unload` command to unload the current session's model from its provider endpoint. Frees GPU memory on local inference servers (Ollama, LocalAI, LM Studio, Strata) without restarting the server.

## Why

Local model servers keep models loaded in VRAM after use. `/unload` sends the provider-specific unload request so the model is evicted immediately, freeing memory for the next model. The command result is reported as a synthetic system message — it never triggers a model response.

## Requirements

- OpenCode v2 (`opencode serve` or the TUI)
- `@opencode/plugin >= 2.0.0` (peer dependency, provided by OpenCode)
- Node.js + TypeScript to build (only if you modify the source; `dist/` is committed)

## Installation

Install it as a package plugin:

```sh
opencode plugin add @darukutsu/model-unloader@latest
```

Or declare it in `opencode.jsonc`:

```jsonc
  "plugins": [
    {
      "package": "@darukutsu/model-unloader"
    }
  ],
```

Pin a version/range (e.g. `"@darukutsu/model-unloader@^1.0.0"`) if you want updates limited to a range.
Use `opencode plugin update` to update it later.

npm page: https://www.npmjs.com/package/@darukutsu%2Fmodel-unloader · Source: https://github.com/darukutsu/opencode-model-unloader

## Configuration

Add an `unload` block inside each provider's `settings` in `opencode.jsonc`:

```jsonc
"providers": {
  "ollama": {
    "settings": {
      "baseURL": "http://localhost:11434/v1",
      "unload": { "strategy": "ollama" }
    }
  },
  "localai": {
    "settings": {
      "baseURL": "http://localhost:8080/v1",
      "apiKey": "{env:LOCALAI_API_KEY}",
      "unload": { "strategy": "localai" }
    }
  },
  "strata": {
    "settings": {
      "baseURL": "http://localhost:8686/v1",
      "apiKey": "{env:STRATA_API_KEY}",
      "unload": { "strategy": "strata" }
    }
  }
}
```

## Usage

In any session with a model selected:

```text
/unload
```

The plugin:

1. Resolves the session's model → `providerID` + `modelID`
2. Reads the provider's `settings.unload` from `opencode.jsonc`
3. Builds the unload request for the configured strategy
4. Sends it (5s timeout)
5. Reports success/failure as a synthetic system message (no model inference)

## Strategies

| Strategy | Endpoint | Request | Notes |
|----------|----------|---------|-------|
| `ollama` | `POST {origin}/api/chat` | `{"model":"...","keep_alive":0}` | Real Ollama. LocalAI's ollama-compat ignores `keep_alive` — use `localai` there. |
| `localai` | `POST {baseURL}/backend/shutdown` | `{"model":"..."}` | LocalAI v5. Admin API key required. 404 if model not loaded. Only unloads **local** models; remote/proxy models are stub-deleted locally (HTTP 200) but the upstream engine is not told. |
| `lmstudio` | `POST {origin}/api/v1/models/unload` | `{"type":"model","identifier":"..."}` | LM Studio. |
| `strata` | `POST {base}/v1/unload` | `{}` | Strata engine (v0.1.77). Bearer auth + JSON content-type required. 409 if busy, 401 on bad key. Trailing `/v1` stripped from baseURL. |
| `custom` | user-defined | user-defined | See below. |

### Custom strategy

For providers without a built-in strategy, use `custom` with either a `curl` string or a `request` JSON template.

**curl string** — placeholders `{baseURL}`, `{origin}`, `{model}`, `{apiKey}` are interpolated:

```jsonc
"unload": {
  "strategy": "custom",
  "curl": "curl -X POST {baseURL}/models/{model}/stop -H 'Authorization: Bearer {apiKey}'"
}
```

**request JSON template** — `method`, `path`, optional `headers` and `body`:

```jsonc
"unload": {
  "strategy": "custom",
  "request": "{\"method\":\"POST\",\"path\":\"/v1/engines/{model}/stop\",\"headers\":{\"Authorization\":\"Bearer {apiKey}\"}}"
}
```

## Config reference

```jsonc
"settings": {
  "baseURL": "https://api.example.com/v1",   // required for all strategies
  "apiKey": "{env:MY_API_KEY}",              // optional; resolved from env
  "unload": {
    "strategy": "ollama" | "localai" | "lmstudio" | "strata" | "custom",
    "curl": "...",      // custom only
    "request": "..."    // custom only
  }
}
```

- **baseURL**: provider endpoint. For `ollama`/`lmstudio` the origin (scheme+host) is derived; for `localai`/`strata` the full baseURL is used (trailing `/v1` stripped for strata).
- **apiKey**: `{env:VAR}` placeholder resolved from environment. Sent as `Authorization: Bearer`.
- **unload**: omit to disable `/unload` for that provider.

## Providers not in config

If the session's provider isn't in the `providers` map, the plugin tries to infer a strategy from the baseURL (local hosts like `*.lan`, `localhost` → `ollama`). Otherwise it reports that the provider needs config.

## Edge cases

- No model selected → message: "Pick a model first"
- No `unload` config → message with strategy options
- No `baseURL` → message
- HTTP error / timeout (5s) → reports failure with status + response body
- Config error (bad curl/request) → reports error message

## License

GPLv3

## Disclaimer

fully ai generated by qwen4-35b-a3b-ud-iq4_xs
