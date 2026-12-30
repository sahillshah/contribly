const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const {prepare} = require("../services/evidence");
const body = {mode:"repository", repository:"Example/Project", title:"Flutter", question:"Where?", context:"issue"};
const hash = "a".repeat(40);

test("Plain prompts and invalid repositories skip GitHub", async t => {
  const get = t.mock.method(axios, "get", async () => ({}));
  assert.equal(await prepare({...body, mode:"match"}), null);
  const fallback = await prepare({...body, repository:"../example?x"});
  assert.deepEqual(fallback.format("[S1]").findings, []);
  assert.equal(get.mock.callCount(), 0);
});

test("Private or inaccessible repositories never supply excerpts", async t => {
  const get = t.mock.method(axios, "get", async () => ({data:{private:true}}));
  assert.deepEqual((await prepare({...body, repository:"a/private"})).format("x").sources, []);
  assert.equal(get.mock.callCount(), 1);
  get.mock.mockImplementation(async () => {throw Error("offline")});
  assert.deepEqual((await prepare({...body, repository:"a/offline"})).format("x").sources, []);
});

test("Public excerpts pin source lines, exclude secrets and mark unknown citations", async t => {
  const file = {mode:"100644", type:"blob", size:90, sha:hash};
  const secret = "b".repeat(40);
  const get = t.mock.method(axios,"get", async url => {
    if (url.endsWith("/project")) return {data:{private:false, visibility:"public",full_name:body.repository}};
    if (url.includes("/commits?")) return {data:[{sha:hash,commit:{tree:{sha:hash}}}]};
    if (url.includes("/trees/")) return {data:{tree:[
      {...file,path:"flutter tools.rs"}, {...file,path:"README.md",sha:secret},
      {...file,path:".env"}, {...file,path:"flutter.rs",mode:"120000"}
    ]}};
    const token = url.endsWith(secret);
    return {data:{encoding:"base64",sha:token ? secret : hash,
      content:Buffer.from(token ? "api_key=example" : "one\nFlutter").toString("base64")}};
  });
  const result = await prepare(body);
  assert.equal(get.mock.callCount(),5);
  assert.ok(!result.prompt.includes("api_key"));
  const {sources,answer} = result.format("[S1] [S4]");
  assert.match(answer,/No matching quote/);
  assert.equal(sources.length,1);
  assert.equal(sources[0].url,"https://github.com/example/project/blob/"+hash+"/flutter%20tools.rs#L1-L2");
  assert.equal(sources[0].excerpt,"one\nFlutter");
});

const {queryFor, rankFiles, formatAnswer} = require("../services/evidence");
test("Household edits use explicit plan, UI code and mjs test instead of retros", () => {
  const query = queryFor({
    title:"Milestone 12 US household editing",
    context:"Pending answer, reload and unfinished groups. See docs/us-ui-plan.md",
    question:"Analyze actual repository files and suggest a testing strategy.",
  });
  const tree = ["docs/retros/milestone-1.md", "docs/retros/milestone-10.md",
    "docs/retros/milestone-11-data.md","docs/us-ui-plan.md","src/us/ui/topics/editor.ts",
    "tests/us/p9b/edit-household.mjs"].map(path => ({
      path, type:"blob", mode:"100644", size:100, sha:hash,
    }));
  assert.deepEqual(rankFiles(tree,query).map(c => c.file.path).sort(),
    ["docs/us-ui-plan.md","src/us/ui/topics/editor.ts","tests/us/p9b/edit-household.mjs"]);
});

test("Only matching quotes survive and speculative filenames are dropped", () => {
  const sources = [{id:"S1", path:"docs/plan.md", excerpt:"Reload restores the unfinished group."}];
  const good = {id:"S1",quote:"Reload restores",claim:"The plan describes reload."};
  const r = formatAnswer(JSON.stringify({
    findings:[good,{...good,id:"S2"},{...good,quote:"Invented quotation"},
      {...good,claim:"Edit GroupEditor.tsx"}],
    steps:["Add a Redux action", "Reproduce with two groups."],tests:[{action:"Check after reload.",id:"S1",quote:"Reload restores"}],
  }),sources);
  assert.deepEqual(r.findings,[good]);
  assert.deepEqual(r.steps,["Reproduce with two groups."]);
  assert.deepEqual(r.tests,["Check after reload."]);
  assert.equal(formatAnswer("arbitrary prose",sources).findings.length,0);
  assert.match(formatAnswer("{",sources,true).answer,/output limit/);
});

test("Test suggestions require original wording and a matching source", () => {
  const quote = "Si todas las fuentes de un indicador fallan";
  const sources = [{id:"S1",path:"README.md",excerpt:quote + ", se conservan los datos anteriores."},
    {id:"S2",path:"pipeline/bcch.ts",excerpt:"export const BCCH_ENDPOINT = url;"}];
  const tests = [
    {action:"Retain previous values if all providers fail.",id:"S1",quote},
    {action:"Open an issue after one failure.",id:"S1",quote:"Si BCCH falla"},
    {action:"Retry automatically.",id:"S2",quote},
    "Expect an alert after one failure.",
  ];
  const out = formatAnswer(JSON.stringify({tests}),sources);
  assert.deepEqual(out.tests,[tests[0].action]);
  assert.deepEqual(out.testEvidence,[{id:"S1",quote}]);
  assert.ok(formatAnswer("{}",sources).testNotice);
});

test("Findings cannot use a filename from a different citation", () => {
  const sources = [{id:"S1",path:"README.md",excerpt:"Keep cached data."},
    {id:"S2",path:"pipeline/bcch.ts",excerpt:"const status = 500;"}];
  const findings = [{id:"S1",quote:"Keep cached data.",claim:"pipeline/bcch.ts keeps cached data."}];
  assert.deepEqual(formatAnswer(JSON.stringify({findings}),sources).findings,[]);
  assert.deepEqual(formatAnswer('{"tests":["Try a reload."]}',[]).tests,["Try a reload."]);
});
