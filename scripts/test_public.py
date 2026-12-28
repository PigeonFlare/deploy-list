import subprocess
import tempfile
import unittest
from pathlib import Path

from check_public import check_public

ROOT = Path(__file__).resolve().parents[1]


class PublicBuildTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.site = Path(tmp.name) / "site"
        self.site.mkdir()

    def test_public_metadata_and_generated_assets(self):
        for name in (".nojekyll", "_headers", "_redirects", ".well-known/security.txt",
                     "leaderboards/index.html", "assets/app.js", "data/sites.json",
                     "snapshots/phone/example.org.jpg", "snapshots/index.json"):
            path = self.site / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch()
        check_public(self.site)

    def test_unexpected_files_stop_publication_without_logging_contents(self):
        for name in (".env", ".env.production", "assets/.dev.vars.preview",
                     "live/.ENV.local", "data/credentials.json", "assets/server.key",
                     ".well-known/.env", "snapshots/backup.sql", "snapshots/.git/config"):
            with self.subTest(name=name):
                path = self.site / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("private test value")
                with self.assertRaises(ValueError) as error:
                    check_public(self.site)
                self.assertNotIn("private test value", str(error.exception))
                path.unlink()

    def test_symlinks_cannot_publish_files_from_outside_the_site(self):
        private = self.site.parent / "private"
        private.mkdir()
        (private / "app.js").touch()
        assets = self.site / "assets"
        assets.symlink_to(private, target_is_directory=True)
        with self.assertRaises(ValueError):
            check_public(self.site)
        assets.unlink()
        assets.mkdir()
        (assets / "app.js").symlink_to(private / "app.js")
        with self.assertRaises(ValueError):
            check_public(self.site)

    def test_release_rejects_private_files_before_generating_pages(self):
        (self.site / ".env").write_text("private test value")
        (self.site.parent / "scripts").symlink_to(ROOT / "scripts", target_is_directory=True)
        result = subprocess.run(
            ["sh", "scripts/version-assets.sh", "12345678"], cwd=self.site.parent,
            capture_output=True, text=True,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Unexpected file in public build: .env", result.stderr)
        self.assertNotIn("private test value", result.stdout + result.stderr)
