import { Plugin } from "@opencode/plugin";

/**
 * Server entry — intentionally registers nothing.
 *
 * /unload lives in the TUI entry (`./tui`), registered as a keymap slash
 * command like /connect and /mcp. A server `command.transform` +
 * `session.synthetic` would route through the session inbox and create /
 * start a session just to report the result, so the server side has no
 * command to register. The host still loads this entry, so keep the
 * export; it is a deliberate no-op.
 */
export default Plugin.define({
  id: "model-unloader",
  async setup() {
    console.log("[model-unloader] server entry loaded; /unload is a TUI-only command (see ./tui).");
    return;
  },
});
