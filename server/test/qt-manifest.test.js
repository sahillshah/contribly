const test = require("node:test");
const assert = require("node:assert/strict");
const { evidenceFor } = require("../services/manifestService");

const detect = (content) =>
  evidenceFor("cpp", "example/editor", async (path) => ({ path, content }));

test("Qt 5 and 6 CMake packages produce a single Qt skill", async () => {
  for (const version of [5, 6]) {
    const result = await detect(
      `find_package(Qt${version} REQUIRED COMPONENTS Widgets)
       target_link_libraries(editor PRIVATE Qt${version}::Widgets)`,
    );
    assert.deepEqual(result.technologies, ["qt"]);
    assert.equal(result.technologyEvidence[0].evidence[0].packageJsonPath, "CMakeLists.txt");
  }
});

test("versioned Qt targets count without matching unrelated names or comments", async () => {
  const result = await detect("target_link_libraries(editor PRIVATE Qt6::Core)");
  assert.deepEqual(result.technologies, ["qt"]);
  const other = await detect("# find_package(Qt5)\nproject(MyQt6Editor)\nfind_package(Boost)");
  assert.deepEqual(other.technologies, ["boost"]);
});
