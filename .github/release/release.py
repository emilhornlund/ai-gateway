"""Prepare and publish a single-platform release without replacing existing tags."""

import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys


def run(*args, **kwargs):
    return subprocess.run(args, check=True, text=True, **kwargs)


def optional(args, *missing):
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode == 0:
        return result.stdout
    if any(marker in result.stderr for marker in missing):
        return None
    raise RuntimeError(result.stderr.strip())


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


class Release:
    def __init__(self, repo, sha, version, directory):
        require(re.fullmatch(r"v(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", version),
                "Expected a stable vMAJOR.MINOR.PATCH version")
        require(re.fullmatch(r"[a-f0-9]{40}", sha), "Invalid commit SHA")
        self.repo = repo
        self.sha = sha
        self.version = version
        self.image = "ghcr.io/" + repo.lower()
        self.sha_tag = "sha-" + sha
        self.directory = directory

    def remote(self, tag):
        raw = optional(["skopeo", "inspect", "--raw", f"docker://{self.image}:{tag}"],
                       "manifest unknown", "name unknown")
        return None if raw is None else digest(raw.encode())

    def prepare(self):
        target = f"dir:{self.directory}"
        existing = self.remote(self.sha_tag)
        if existing:
            run("skopeo", "copy", "--preserve-digests", f"docker://{self.image}@{existing}", target)
        else:
            run("docker", "build", "--platform", "linux/amd64",
                "--label", f"org.opencontainers.image.revision={self.sha}",
                "--label", f"org.opencontainers.image.source=https://github.com/{self.repo}",
                "-t", "ai-gateway:build", ".")
            run("skopeo", "copy", "--dest-compress", "--format", "v2s2", "docker-daemon:ai-gateway:build", target)
        metadata = json.loads(run("skopeo", "inspect", target, capture_output=True).stdout)
        require(metadata["Architecture"] == "amd64" and metadata["Os"] == "linux"
                and metadata["Labels"].get("org.opencontainers.image.revision") == self.sha
                and metadata["Labels"].get("org.opencontainers.image.source") == f"https://github.com/{self.repo}",
                "Candidate platform or source mismatch")
        current = digest((self.directory / "manifest.json").read_bytes())
        require(existing in (None, current), "Existing manifest changed")
        run("skopeo", "copy", target, "docker-daemon:ai-gateway:candidate")
        return current

    def api(self, endpoint):
        raw = optional(["gh", "api", f"repos/{self.repo}/{endpoint}"], "(HTTP 404)")
        return None if raw is None else json.loads(raw)

    def publish(self, expected):
        require(digest((self.directory / "manifest.json").read_bytes()) == expected,
                "Artifact differs from verified manifest")
        tags = {tag: self.remote(tag) for tag in (self.sha_tag, self.version)}
        require(all(value in (None, expected) for value in tags.values()), "Image tag conflict")
        ref_path = f"git/ref/tags/{self.version}"
        ref = self.api(ref_path)
        require(ref is None or (ref["object"]["type"] == "commit" and ref["object"]["sha"] == self.sha),
                "Git tag conflict")
        release_path = f"releases/tags/{self.version}"
        release = self.api(release_path)
        pull = f"{self.image}@{expected}"
        note = f"Container image: `{pull}`"
        if release is not None:
            require(ref and not release["draft"] and not release["prerelease"]
                    and note in release["body"].splitlines(), "Release metadata conflict")
        for tag, value in tags.items():
            if value is None:
                run("skopeo", "copy", "--preserve-digests", f"dir:{self.directory}",
                    f"docker://{self.image}:{tag}")
            require(self.remote(tag) == expected, "Published image digest mismatch")
        if ref is None:
            run("gh", "api", f"repos/{self.repo}/git/refs", "-f",
                f"ref=refs/tags/{self.version}", "-f", f"sha={self.sha}", "--silent")
        if release is None:
            run("gh", "release", "create", self.version, "--repo", self.repo, "--verify-tag",
                "--target", self.sha, "--title", self.version, "--generate-notes", "--notes", note)


def main():
    require(os.environ["GITHUB_REF"] == "refs/heads/main", "Select main for release")
    release = Release(os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_SHA"],
                      os.environ["VERSION"], Path(os.environ["RUNNER_TEMP"]) / "release-image")
    require(run("git", "rev-parse", "HEAD", capture_output=True).stdout.strip() == release.sha,
            "Checkout differs from dispatch commit")
    manifest = json.loads(Path("package.json").read_text(encoding="utf-8"))
    package_version = manifest.get("version") if isinstance(manifest, dict) else None
    require(isinstance(package_version, str), "package.json must declare a string version")
    require(package_version == release.version[1:],
            f"Requested tag {release.version} does not match package.json version {package_version!r}")
    run("skopeo", "login", "ghcr.io", "--username", os.environ["GITHUB_ACTOR"],
        "--password-stdin", input=os.environ["GH_TOKEN"])
    if sys.argv[1:] == ["prepare"]:
        result = release.prepare()
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            print(f"digest={result}", file=output)
    elif sys.argv[1:] == ["publish"]:
        release.publish(os.environ["EXPECTED_DIGEST"])
    else:
        raise ValueError("Expected prepare or publish")


if __name__ == "__main__":
    main()
