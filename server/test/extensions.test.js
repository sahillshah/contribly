const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const read = (file) =>
  require("node:fs").readFileSync(
    require("node:path").resolve(__dirname, "../../extensions", file),
    "utf8",
  );
test("Chrome action opens a local link and discards URL parameters", () => {
  let handler, result;
  vm.runInNewContext(read("chrome/open.js"), {
    URL,
    chrome: {
      action: { onClicked: { addListener: (fn) => (handler = fn) } },
      tabs: { create: ({ url }) => (result = new URL(url)) },
    },
  });
  handler({ url: "https://github.com/vitejs/vite/issues/10?private=example" });
  assert.equal(
    result.searchParams.get("issue"),
    "https://github.com/vitejs/vite/issues/10",
  );
  handler({ url: "https://other.example/hello/world" });
  assert.equal(result.href, "http://localhost:5000/");
});
test("VS Code command routes a repository name to the local application", async () => {
  let fn, result;
  const stub = {
    commands: { registerCommand: (_, f) => (fn = f) },
    window: { showInputBox: async () => "vitejs/vite" },
    env: { openExternal: (u) => (result = new URL(u)) },
    Uri: { parse: (u) => u },
  };
  const extension = {};
  vm.runInNewContext(read("vscode/extension.js"), {
    URL,
    require: () => stub,
    exports: extension,
  });
  extension.activate({ subscriptions: [] });
  await fn();
  assert.equal(result.searchParams.get("repo"), "vitejs/vite");
});
