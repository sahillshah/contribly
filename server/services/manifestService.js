// Bounded evidence from common root manifests. Do not execute any project code.
const sources = {
  python: [
    ["requirements.txt", "pyproject.toml"],
    [
      "django",
      "flask",
      "fastapi",
      "pytest",
      "pandas",
      "numpy",
      "torch",
      "sqlalchemy",
    ],
  ],
  java: [
    ["pom.xml", "build.gradle"],
    ["spring-boot", "junit", "hibernate", "kotlin"],
  ],
  kotlin: [
    ["build.gradle.kts", "app/build.gradle.kts"],
    ["android", "compose", "kotlin", "room", "retrofit"],
  ],
  rust: [["Cargo.toml"], ["serde", "tokio", "axum", "clap", "actix-web"]],
  go: [["go.mod"], ["gin-gonic", "grpc", "cobra", "gorm"]],
  dart: [["pubspec.yaml"], ["flutter", "provider", "riverpod"]],
  cpp: [["CMakeLists.txt"], ["boost", "qt", "opencv", "gtest"]],
  php: [["composer.json"], ["laravel", "symfony", "phpunit"]],
};
async function evidenceFor(language, repository, load) {
  const [paths, names] = sources[language] || [[], []];
  const manifests = await Promise.all(paths.map(load)),
    technologyEvidence = [];
  for (const name of names) {
    const pattern = name === "qt" ? "qt[56]?" : name;
    const dependency = new RegExp(
      "(?:^|[^a-z0-9])" + pattern + "(?:[^a-z0-9]|$)",
      "i",
    );
    const evidence = manifests
      .filter(
        (file) =>
          file &&
          dependency.test(
            file.content.replace(/^\s*#.*$/gm, ""),
          ),
      )
      .map((file) => ({
        source: "dependency",
        repository,
        package: name,
        packageJsonPath: file.path,
      }));
    if (evidence.length)
      technologyEvidence.push({ technology: name, evidence });
  }
  return {
    technologies: technologyEvidence.map((t) => t.technology),
    technologyEvidence,
  };
}
module.exports = { evidenceFor };
