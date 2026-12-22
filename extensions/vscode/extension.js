const vscode = require("vscode");
exports.activate = (context) =>
  context.subscriptions.push(
    vscode.commands.registerCommand("contribly.open", async () => {
      const text = await vscode.window.showInputBox({
        prompt: "Public GitHub issue URL or owner/repo",
      });
      if (!text) return;
      const m = text
        .trim()
        .match(
          /^(?:https:\/\/github\.com\/)?([\w-]+\/[\w.-]+)(?:\/issues\/(\d+))?\/?$/,
        );
      if (!m)
        return vscode.window.showErrorMessage(
          "Use a GitHub issue URL or owner/repository.",
        );
      const app = new URL("http://localhost:5000");
      app.searchParams.set(
        m[2] ? "issue" : "repo",
        m[2] ? "https://github.com/" + m[1] + "/issues/" + m[2] : m[1],
      );
      await vscode.env.openExternal(vscode.Uri.parse(app.href));
    }),
  );
