"""Simulate interruption at each external write without network credentials."""

import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from release import Release, digest, main


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.release = Release("operator/gateway", "a" * 40, "v1.2.3", Path(temp.name))
        self.expected = digest(b"manifest")
        (self.release.directory / "manifest.json").write_bytes(b"manifest")
        self.tags = {}
        self.api = {}
        self.writes = []
        self.failure = None
        self.release.remote = self.tags.get
        self.release.api = self.api.get
        patcher = patch("release.run", side_effect=self.write)
        patcher.start()
        self.addCleanup(patcher.stop)

    def write(self, *args):
        if len(self.writes) == self.failure:
            raise RuntimeError("interrupted")
        self.writes.append(args)
        if args[:2] == ("skopeo", "copy"):
            self.tags[args[-1].split(":")[-1]] = self.expected
        elif args[:2] == ("gh", "api"):
            self.assertIn("sha=" + self.release.sha, args)
            self.api["git/ref/tags/v1.2.3"] = {"object": {"type": "commit", "sha": self.release.sha}}
        elif args[:3] == ("gh", "release", "create"):
            self.assertIn("--verify-tag", args)
            self.api["releases/tags/v1.2.3"] = {"draft": False, "prerelease": False, "body": args[-1]}
        else:
            self.fail(f"Unexpected write {args[:2]}")

    def test_interrupted_and_completed_runs(self):
        for index in range(4):
            self.failure = index
            with self.assertRaises(RuntimeError):
                self.release.publish(self.expected)
        self.failure = None
        self.release.publish(self.expected)
        self.release.publish(self.expected)
        self.assertEqual(len(self.writes), 4)
        self.assertEqual(self.tags, {self.release.sha_tag: self.expected, "v1.2.3": self.expected})

    def test_conflicts_before_writes(self):
        for tag in [self.release.sha_tag, self.release.version]:
            self.tags[tag] = "different"
            with self.assertRaisesRegex(ValueError, "Image tag conflict"):
                self.release.publish(self.expected)
            self.tags.clear()
        self.api["git/ref/tags/v1.2.3"] = {"object": {"type": "commit", "sha": "b" * 40}}
        with self.assertRaisesRegex(ValueError, "Git tag conflict"):
            self.release.publish(self.expected)
        self.api.clear()
        self.api["releases/tags/v1.2.3"] = {"draft": True}
        with self.assertRaisesRegex(ValueError, "Release metadata conflict"):
            self.release.publish(self.expected)
        self.assertFalse(self.writes)

    def test_artifact_integrity(self):
        with self.assertRaisesRegex(ValueError, "verified manifest"):
            self.release.publish(digest(b"other"))
        self.assertFalse(self.writes)

    def test_invalid_versions(self):
        for tag in ["v01.2.3", "v1.2", "latest", "v1.2.3-rc.1", "v1.2.3\n"]:
            with self.assertRaises(ValueError):
                Release("operator/gateway", self.release.sha, tag, self.release.directory)


class PackageVersionTests(unittest.TestCase):
    def setUp(self):
        env = {"GITHUB_REF": "refs/heads/main", "GITHUB_REPOSITORY": "operator/gateway",
               "GITHUB_SHA": "a" * 40, "VERSION": "v1.2.3", "RUNNER_TEMP": "/tmp",
               "GITHUB_ACTOR": "operator", "GH_TOKEN": "fixture", "EXPECTED_DIGEST": "fixture"}
        self.enterContext(patch.dict(os.environ, env))
        self.command = self.enterContext(patch("release.run"))
        self.command.return_value.stdout = env["GITHUB_SHA"]

    def test_exact_match_reaches_publication(self):
        with patch("sys.argv", ["release.py", "publish"]), patch.object(
            Path, "read_text", return_value='{"version":"1.2.3"}'
        ), patch.object(Release, "publish") as publish:
            main()
        publish.assert_called_once_with("fixture")

    def test_rejects_mismatch_and_invalid_manifest_before_registry_login(self):
        for phase in ("prepare", "publish"):
            for manifest in ('{"version":"1.2.4"}', '{"version":"v1.2.3"}',
                             '{"version":123}', '{}', '[]', 'invalid json'):
                with self.subTest(phase=phase, manifest=manifest), patch(
                    "sys.argv", ["release.py", phase]
                ), patch.object(Path, "read_text", return_value=manifest):
                    self.command.reset_mock()
                    with self.assertRaises(ValueError):
                        main()
                    self.command.assert_called_once_with("git", "rev-parse", "HEAD", capture_output=True)
