chrome.action.onClicked.addListener((tab) => {
  const url = new URL(tab.url || "about:blank");
  const app = new URL("http://localhost:5000");
  if (url.origin === "https://github.com") {
    const m = url.pathname.match(
      /^\/([\w-]+\/[\w.-]+)(?:\/issues\/(\d+))?\/?$/,
    );
    if (m)
      app.searchParams.set(
        m[2] ? "issue" : "repo",
        m[2] ? url.origin + url.pathname : m[1],
      );
  }
  chrome.tabs.create({ url: app.href });
});
