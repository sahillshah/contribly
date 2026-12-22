const app = require("./server/server");
const { execFile } = require("node:child_process");
async function run() {
  if (process.env.MONGODB_URI || process.env.MONGO_URI)
    await require("./server/config/db")();
  const port = Number(process.env.PORT || 5000);
  const server = app.listen(port, "127.0.0.1", () => {
    const url = "http://localhost:" + server.address().port;
    console.log("Contribly is running at " + url);
    if (process.platform === "win32") execFile("explorer.exe", [url], () => {});
  });
}
run();
