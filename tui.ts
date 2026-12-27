import { Plugin } from "@opencode/plugin/tui";
import { unloadModel } from "./unload-model.js";

/**
 * TUI entry for /unload — registered as a keymap slash command, like the
 * built-in /connect and /mcp, instead of a server plugin command.
 *
 * A server `command.transform` + `session.synthetic` goes through the
 * session inbox: it needs a sessionID and posts a synthetic message into
 * a session (creating/starting one when there is none). This command
 * only reads the prompt's selected model and reports via toast, so it
 * works from the home screen and in a session alike, without touching
 * any session.
 */
export default Plugin.define({
  id: "model-unloader:tui",
  async setup(ctx) {
    ctx.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: "model-unloader.unload",
          title: "Unload current model",
          description: "Unload the selected model from its provider endpoint",
          bind: false,
          palette: true,
          slash: { name: "unload" },
          run: async () => {
            // In a session, the session's own model is authoritative;
            // on the home screen there is no session, so use the
            // prompt's selected model. Neither path creates a session.
            let model: { providerID: string; id: string } | undefined;
            const route = ctx.ui.router.current();
            if (route.type === "session") {
              await ctx.data.session.sync(route.sessionID);
              const session = ctx.data.session.get(route.sessionID);
              if (session?.model) model = session.model;
            }
            if (!model) {
              const current = ctx.ui.model.current();
              if (current) model = { providerID: current.providerID, id: current.modelID };
            }
            if (!model) {
              ctx.ui.toast.show({
                message: "No model is selected. Pick a model first, then run /unload.",
                variant: "warning",
              });
              return;
            }

            const result = await unloadModel(model.providerID, model.id);
            ctx.ui.toast.show({
              message: result.text,
              variant: result.ok ? "success" : "error",
            });
          },
        },
      ],
    }));

    console.log("[model-unloader:tui] /unload command registered.");
  },
});
