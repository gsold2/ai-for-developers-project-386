#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const generatedTargets = ["packages/contract/openapi.yaml", "packages/sdk/src"];

function listFiles(path) {
  if (!existsSync(path)) {
    return [];
  }

  const stats = statSync(path);
  if (stats.isFile()) {
    return [path];
  }
  if (!stats.isDirectory()) {
    return [];
  }

  const files = [];
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(child));
    } else if (entry.isFile()) {
      files.push(child);
    }
  }
  return files;
}

function createSnapshot() {
  const snapshot = new Map();
  for (const target of generatedTargets) {
    for (const file of listFiles(resolve(root, target))) {
      const key = relative(root, file).split(sep).join("/");
      const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
      snapshot.set(key, hash);
    }
  }
  return snapshot;
}

function describeChanges(before, after) {
  const changes = [];
  const files = new Set([...before.keys(), ...after.keys()]);

  for (const file of [...files].sort((a, b) => a.localeCompare(b))) {
    if (!before.has(file)) {
      changes.push(`+ ${file}`);
    } else if (!after.has(file)) {
      changes.push(`- ${file}`);
    } else if (before.get(file) !== after.get(file)) {
      changes.push(`~ ${file}`);
    }
  }

  return changes;
}

function findUntrackedGeneratedPaths() {
  const result = spawnSync(
    "git",
    ["ls-files", "--others", "--exclude-standard", "--", "packages/contract", "packages/sdk"],
    { cwd: root, encoding: "utf8" },
  );

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || "git ls-files failed");
  }

  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

const before = createSnapshot();
const mise = process.env.MISE_BIN ?? "mise";
const generation = spawnSync(mise, ["run", "generate"], {
  cwd: root,
  stdio: "inherit",
});

if (generation.error) {
  console.error(`Failed to run mise run generate: ${generation.error.message}`);
  process.exit(1);
}
if (generation.status !== 0) {
  process.exit(generation.status ?? 1);
}

const after = createSnapshot();
const changes = describeChanges(before, after);
const untracked = findUntrackedGeneratedPaths();
let failed = false;

if (changes.length > 0) {
  console.error("Generated files changed during generation:");
  for (const change of changes) {
    console.error(`  ${change}`);
  }
  failed = true;
}

if (untracked.length > 0) {
  console.error("Untracked files found in generated package paths:");
  for (const file of untracked) {
    console.error(`  ${file}`);
  }
  failed = true;
}

if (failed) {
  console.error("Run `mise run generate` and commit the resulting generated files.");
  process.exit(1);
}

console.log("Generated files are up to date.");
