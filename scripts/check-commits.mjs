#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const zeroSha = /^0+$/;
const commitlintBin = resolve(root, "node_modules/.bin/commitlint");
const commitlintConfig = resolve(root, "commitlint.config.mjs");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function runGit(args, { allowFailure = false } = {}) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.error) {
    fail(`Failed to run git: ${result.error.message}`);
  }
  if (result.status !== 0 && !allowFailure) {
    const details = result.stderr.trim() || result.stdout.trim();
    fail(`git ${args.join(" ")} failed${details ? `: ${details}` : ""}`);
  }
  return result;
}

function isShallowRepository() {
  const result = runGit(["rev-parse", "--is-shallow-repository"], {
    allowFailure: true,
  });
  return result.status === 0 && result.stdout.trim() === "true";
}

function shallowHint(ref, context) {
  return [
    `Cannot check commits (${context}): unable to resolve "${ref}".`,
    "The repository is a shallow clone and does not contain the required history.",
    "Fetch the full history first (for example: git fetch --unshallow), or use",
    "actions/checkout with fetch-depth: 0 in CI.",
  ].join("\n");
}

function resolveCommitRef(ref, context) {
  const result = runGit(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], {
    allowFailure: true,
  });
  const sha = result.stdout.trim();
  if (result.status === 0 && sha) {
    return sha;
  }
  if (isShallowRepository()) {
    fail(shallowHint(ref, context));
  }
  fail(`Cannot resolve commit reference "${ref}" (${context}).`);
}

function loadGitHubEvent() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) {
    fail("GITHUB_EVENT_PATH is not set; cannot read the GitHub Actions event payload.");
  }
  if (!existsSync(eventPath)) {
    fail(`GITHUB_EVENT_PATH does not exist: ${eventPath}`);
  }
  try {
    return JSON.parse(readFileSync(eventPath, "utf8"));
  } catch (error) {
    fail(`Failed to parse GitHub event at ${eventPath}: ${error.message}`);
  }
}

function parseCommitLines(output) {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [sha, ...parents] = line.split(/\s+/);
      return { sha, parents };
    });
}

function rangeSelection(baseRef, headRef, context) {
  const base = resolveCommitRef(baseRef, context);
  const head = resolveCommitRef(headRef, context);
  console.log(`Checking commit range ${base}..${head} (${context}, ${baseRef}..${headRef})`);
  const result = runGit(["rev-list", "--reverse", "--parents", `${base}..${head}`], {
    allowFailure: true,
  });
  if (result.status !== 0) {
    if (isShallowRepository()) {
      fail(shallowHint(`${baseRef}..${headRef}`, context));
    }
    const details = result.stderr.trim() || result.stdout.trim();
    fail(
      `Failed to list commits in ${baseRef}..${headRef} (${context})${details ? `: ${details}` : ""}`,
    );
  }
  return parseCommitLines(result.stdout);
}

function singleSelection(ref, context) {
  const sha = resolveCommitRef(ref, context);
  console.log(`Checking commit ${sha} (${context}, ${ref})`);
  const result = runGit(["rev-list", "--parents", "-n", "1", sha], {
    allowFailure: true,
  });
  if (result.status !== 0) {
    if (isShallowRepository()) {
      fail(shallowHint(ref, context));
    }
    const details = result.stderr.trim() || result.stdout.trim();
    fail(`Failed to inspect commit ${ref} (${context})${details ? `: ${details}` : ""}`);
  }
  return parseCommitLines(result.stdout);
}

function commitExists(ref) {
  const result = runGit(["cat-file", "-e", `${ref}^{commit}`], {
    allowFailure: true,
  });
  return result.status === 0;
}

function pushSelection(before, after, context) {
  const usableBefore = before && !zeroSha.test(before) ? before : null;
  const usableAfter = after && !zeroSha.test(after) ? after : null;

  if (!usableBefore || (!isShallowRepository() && !commitExists(usableBefore))) {
    const fallbackRef = usableAfter ?? "HEAD";
    const resolvedFallback = resolveCommitRef(fallbackRef, context);
    console.log(
      usableBefore
        ? `Push previous commit ${usableBefore} is not available in history (force push); checking ${fallbackRef} only (${context}, ${resolvedFallback}).`
        : `Push has no usable before commit; checking ${fallbackRef} only (${context}, ${resolvedFallback}).`,
    );
    return singleSelection(fallbackRef, context);
  }

  return rangeSelection(usableBefore, usableAfter ?? "HEAD", context);
}

function selectCommits() {
  const explicitRange = process.env.COMMIT_RANGE?.trim();
  if (explicitRange) {
    const parts = explicitRange.split("..");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      fail(`COMMIT_RANGE must use the form base..head; received "${explicitRange}".`);
    }
    return rangeSelection(parts[0], parts[1], "COMMIT_RANGE");
  }

  const hasExplicitCommitEnv = ["COMMIT_BASE", "COMMIT_BEFORE", "COMMIT_HEAD", "COMMIT_AFTER"].some(
    (name) => name in process.env,
  );

  if (hasExplicitCommitEnv) {
    const explicitBase = (process.env.COMMIT_BASE ?? process.env.COMMIT_BEFORE)?.trim();
    const explicitHead = (process.env.COMMIT_HEAD ?? process.env.COMMIT_AFTER ?? "HEAD")?.trim();

    return pushSelection(
      explicitBase || null,
      explicitHead || "HEAD",
      "explicit commit environment",
    );
  }

  const eventName = process.env.GITHUB_EVENT_NAME;
  if (eventName === "pull_request" || eventName === "pull_request_target") {
    const event = loadGitHubEvent();
    const base = event?.pull_request?.base?.sha;
    const head = event?.pull_request?.head?.sha;
    if (!base || !head) {
      fail(
        `GitHub ${eventName} event does not contain pull_request.base.sha and pull_request.head.sha.`,
      );
    }
    return rangeSelection(base, head, `${eventName} event`);
  }

  if (eventName === "push") {
    const event = loadGitHubEvent();
    const before = event?.before;
    const after = event?.after ?? process.env.GITHUB_SHA;
    return pushSelection(before, after, "push event");
  }

  return singleSelection("HEAD", "local HEAD");
}

function firstLine(message) {
  return message.trim().split(/\r?\n/, 1)[0];
}

function isReleasePleaseCommit(subject) {
  return /^chore\(main\): release(?:-please)?\b/.test(subject);
}

function hasRefsLine(message) {
  const [, ...bodyLines] = message.split(/\r?\n/);
  return bodyLines.some((line) => /^Refs #\d+$/.test(line.trim()));
}

const commits = selectCommits();
const mergeCommits = commits.filter((commit) => commit.parents.length > 1);
const checkableCommits = commits.filter((commit) => commit.parents.length <= 1);

for (const commit of mergeCommits) {
  console.log(`Skipping merge commit ${commit.sha.slice(0, 7)} (${commit.parents.length} parents)`);
}

if (checkableCommits.length === 0) {
  console.log("No non-merge commits to check.");
  process.exit(0);
}

let failures = 0;
let checkedCount = 0;

for (const commit of checkableCommits) {
  const messageResult = runGit(["show", "-s", "--format=%B", commit.sha]);
  const message = messageResult.stdout;
  const subject = firstLine(message);
  const shortSha = commit.sha.slice(0, 7);

  if (isReleasePleaseCommit(subject)) {
    console.log(`Skipping release-please commit ${shortSha}: ${subject}`);
    continue;
  }

  checkedCount += 1;
  let commitFailed = false;
  const result = spawnSync(commitlintBin, ["--config", commitlintConfig], {
    cwd: root,
    input: message,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });

  if (result.error) {
    fail(`Failed to run commitlint: ${result.error.message}`);
  }

  if (result.status !== 0) {
    commitFailed = true;
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
    console.error(`Commit ${shortSha} failed commitlint: ${subject}`);
    if (output) {
      console.error(output);
    }
  }

  if (!hasRefsLine(message)) {
    commitFailed = true;
    console.error(`Commit ${shortSha} is missing a "Refs #N" line in the message body: ${subject}`);
  }

  if (commitFailed) {
    failures += 1;
  } else {
    console.log(`Commit ${shortSha} passed commitlint and Refs check: ${subject}`);
  }
}

if (failures > 0) {
  fail(`Commit checks failed for ${failures} commit(s).`);
}

console.log(`Commit checks passed for ${checkedCount} commit(s).`);
