const getConfidenceLevel = (
  confidence
) => {
  if (confidence >= 80) {
    return "high";
  }

  if (confidence >= 60) {
    return "medium";
  }

  return "low";
};

const getEvidenceLabel = (
  item
) => {
  if (!item) {
    return "Unknown evidence";
  }

  if (item.source === "dependency") {
    return `Found ${item.package} in ${item.packageJsonPath}`;
  }

  if (
    item.source ===
    "devDependency"
  ) {
    return `Found ${item.package} as a development dependency in ${item.packageJsonPath}`;
  }

  if (item.source === "language") {
    return (
      item.details ||
      "Detected as repository language"
    );
  }

  if (item.source === "topic") {
    return (
      item.details ||
      "Detected from repository topic"
    );
  }

  if (
    item.source ===
    "contribution"
  ) {
    return (
      item.details ||
      "Detected from contribution activity"
    );
  }

  return (
    item.details ||
    "Detected from repository evidence"
  );
};

const calculateSkillConfidence = ({
  skill,
  evidence = [],
}) => {
  if (!skill) {
    return {
      skill: null,
      confidence: 0,
      level: "low",
      repositoryCount: 0,
      evidence: [],
      evidenceDetails: [],
    };
  }

  /*
   * Only count valid repository references.
   */
  const uniqueRepositories =
    new Set(
      evidence
        .map(
          (item) =>
            item?.repository
        )
        .filter(Boolean)
    );

  const repositoryCount =
    uniqueRepositories.size;

  /*
   * Different evidence types.
   */
  const dependencyEvidence =
    evidence.filter(
      (item) =>
        item?.source ===
        "dependency"
    );

  const devDependencyEvidence =
    evidence.filter(
      (item) =>
        item?.source ===
        "devDependency"
    );

  const languageEvidence =
    evidence.filter(
      (item) =>
        item?.source ===
        "language"
    );

  const topicEvidence =
    evidence.filter(
      (item) =>
        item?.source ===
        "topic"
    );

  const contributionEvidence =
    evidence.filter(
      (item) =>
        item?.source ===
        "contribution"
    );

  let confidence = 0;

  /*
   * -----------------------------------------
   * Dependency evidence
   * -----------------------------------------
   */

  if (
    dependencyEvidence.length >= 3
  ) {
    confidence += 55;
  } else if (
    dependencyEvidence.length === 2
  ) {
    confidence += 50;
  } else if (
    dependencyEvidence.length === 1
  ) {
    confidence += 45;
  }

  /*
   * -----------------------------------------
   * Dev dependency evidence
   * -----------------------------------------
   */

  if (
    devDependencyEvidence.length >=
    3
  ) {
    confidence += 35;
  } else if (
    devDependencyEvidence.length ===
    2
  ) {
    confidence += 30;
  } else if (
    devDependencyEvidence.length ===
    1
  ) {
    confidence += 25;
  }

  /*
   * -----------------------------------------
   * Language evidence
   * -----------------------------------------
   */

  if (
    languageEvidence.length >= 3
  ) {
    confidence += 45;
  } else if (
    languageEvidence.length === 2
  ) {
    confidence += 40;
  } else if (
    languageEvidence.length === 1
  ) {
    confidence += 35;
  }

  /*
   * -----------------------------------------
   * Topic evidence
   * -----------------------------------------
   */

  if (
    topicEvidence.length >= 2
  ) {
    confidence += 20;
  } else if (
    topicEvidence.length === 1
  ) {
    confidence += 15;
  }

  /*
   * -----------------------------------------
   * Repository breadth
   * -----------------------------------------
   */

  if (repositoryCount >= 4) {
    confidence += 20;
  } else if (repositoryCount === 3) {
    confidence += 15;
  } else if (repositoryCount === 2) {
    confidence += 10;
  }

  /*
   * -----------------------------------------
   * Contribution evidence
   * -----------------------------------------
   *
   * Contribution does NOT dominate confidence.
   * It acts as supporting evidence.
   */

  if (
    contributionEvidence.length >=
    10
  ) {
    confidence += 20;
  } else if (
    contributionEvidence.length >=
    5
  ) {
    confidence += 15;
  } else if (
    contributionEvidence.length >=
    2
  ) {
    confidence += 10;
  } else if (
    contributionEvidence.length === 1
  ) {
    confidence += 5;
  }

  confidence = Math.min(
    confidence,
    100
  );

  /*
   * -----------------------------------------
   * Human-readable evidence
   * -----------------------------------------
   */

  const readableEvidence =
    evidence.map(
      getEvidenceLabel
    );

  const uniqueReadableEvidence =
    Array.from(
      new Set(
        readableEvidence
      )
    );

  /*
   * IMPORTANT:
   *
   * `evidence` keeps the original
   * structured objects.
   *
   * `evidenceDetails` is the
   * human-readable version.
   */

  return {
    skill,

    confidence,

    level:
      getConfidenceLevel(
        confidence
      ),

    repositoryCount,

    evidence:
      evidence,

    evidenceDetails:
      uniqueReadableEvidence,
  };
};

const buildSkillConfidence = (
  evidenceMap
) => {
  const results = [];

  for (const [
    skill,
    evidence,
  ] of evidenceMap.entries()) {
    results.push(
      calculateSkillConfidence({
        skill,
        evidence,
      })
    );
  }

  return results.sort(
    (a, b) =>
      b.confidence -
      a.confidence
  );
};

module.exports = {
  getConfidenceLevel,
  getEvidenceLabel,
  calculateSkillConfidence,
  buildSkillConfidence,
};