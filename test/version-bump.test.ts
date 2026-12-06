import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const script = resolve("scripts/bump-version.sh");
let cwd: string;

function command(name: string, ...args: string[]) {
  return execFileSync(name, args, {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
}

function manifest() {
  return readFileSync(join(cwd, "package.json"), "utf8");
}

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "gateway-bump-"));
  command("git", "init", "-q");
  command("git", "config", "user.name", "Fixture");
  command("git", "config", "user.email", "fixture@example.invalid");
  command("git", "config", "commit.gpgSign", "false");
  writeFileSync(
    join(cwd, "package.json"),
    '{"name":"fixture","version":"1.2.3"}\n',
  );
  command("git", "add", "package.json");
  command("git", "commit", "-qm", "fixture");
});

afterEach(() => rmSync(cwd, { recursive: true, force: true }));

it.each([
  ["patch", "1.2.4"],
  ["minor", "1.3.0"],
  ["major", "2.0.0"],
])(
  "commits a %s bump without including other staged changes",
  (increment, version) => {
    writeFileSync(join(cwd, "pending"), "unrelated");
    command("git", "add", "pending");
    command("sh", script, increment);
    expect(JSON.parse(manifest()).version).toBe(version);
    expect(command("git", "log", "-1", "--format=%s")).toBe(
      `chore(release): bump version to v${version}`,
    );
    expect(command("git", "status", "--porcelain")).toBe("A  pending");
    expect(command("git", "tag")).toBe("");
  },
);

it("preserves the manifest on invalid input, a rejected commit or pending edits", () => {
  const original = manifest();
  expect(() => command("sh", script, "latest")).toThrow();
  expect(manifest()).toBe(original);
  writeFileSync(join(cwd, ".git/hooks/pre-commit"), "#!/bin/sh\nexit 1\n", {
    mode: 0o755,
  });
  command("git", "config", "core.hooksPath", ".git/hooks");
  expect(() => command("sh", script, "patch")).toThrow();
  expect(command("git", "status", "--porcelain")).toBe("");
  rmSync(join(cwd, ".git/hooks/pre-commit"));
  writeFileSync(join(cwd, "package.json"), original + "\n");
  expect(() => command("sh", script, "minor")).toThrow();
  expect(manifest()).toBe(original + "\n");
  expect(command("git", "rev-list", "--count", "HEAD")).toBe("1");
});
