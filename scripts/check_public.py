"""Check the static publishing directory without reading or printing file contents."""
from pathlib import Path


PUBLIC_FILES = {
    ".nojekyll", "CNAME", "_headers", "_redirects", "robots.txt", "sitemap.xml",
    "404.html", "index.html", "leaderboards/index.html", "live/index.html",
    "data/sites.json", "snapshots/index.json", ".well-known/security.txt",
    ".well-known/assetlinks.json", ".well-known/apple-app-site-association",
}
ASSET_TYPES = {".css", ".js", ".svg", ".jpg", ".webp", ".png", ".woff2", ".ico"}


def permitted(path):
    if path.as_posix() in PUBLIC_FILES:
        return True
    if any(part.startswith(".") for part in path.parts):
        return False
    if path.parts[0] == "assets":
        return path.suffix in ASSET_TYPES
    return path.parts[0] == "snapshots" and path.suffix == ".jpg"


def check_public(site):
    if site.is_symlink() or not site.is_dir():
        raise ValueError("Expected a local site directory")

    def visit(folder):
        for entry in folder.iterdir():
            path = entry.relative_to(site)
            if entry.is_symlink():
                raise ValueError(f"Symlink in public build: {path!s}")
            if entry.is_dir():
                visit(entry)
            elif not entry.is_file() or not permitted(path):
                raise ValueError(f"Unexpected file in public build: {path!s}")

    visit(site)


if __name__ == "__main__":
    try:
        check_public(Path("site"))
    except ValueError as error:
        raise SystemExit(str(error)) from None
