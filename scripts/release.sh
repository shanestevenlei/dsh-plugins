#!/usr/bin/env bash
# Creates the GitHub Release for one plugin, and optionally publishes it so the
# publish-plugin workflow ships that version to npm.
#
#   scripts/release.sh <plugin-name>            # create a draft release and stop
#   scripts/release.sh <plugin-name> --publish  # create the release and publish it now
#   scripts/release.sh <plugin-name> --dry-run  # run every check, change nothing
#
# The version comes from plugins/<plugin-name>/package.json. Nothing here publishes to
# npm directly; npm publishing happens in GitHub Actions from the published release.
set -euo pipefail

ROOT=$(cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

PLUGIN=''
PUBLISH=false
DRY_RUN=false

say() { printf '%s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

run() {
  say "  \$ $*"
  if [ "$DRY_RUN" = false ]; then
    "$@"
  fi
}

usage() {
  sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

for arg in "$@"; do
  case "$arg" in
    --publish) PUBLISH=true ;;
    --dry-run) DRY_RUN=true ;;
    -h|--help) usage 0 ;;
    -*) die "Unknown option: $arg" ;;
    *) [ -z "$PLUGIN" ] || die "Unexpected argument: $arg"; PLUGIN="$arg" ;;
  esac
done

[ -n "$PLUGIN" ] || usage 1

manifest_field() {
  node -e 'const fs=require("fs");const m=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));process.stdout.write(String(m[process.argv[2]] ?? ""))' "$1" "$2"
}

PLUGIN_DIR="plugins/$PLUGIN"
[ -f "$PLUGIN_DIR/package.json" ] || die "No $PLUGIN_DIR/package.json. List plugins with: ls plugins"

NAME=$(manifest_field "$PLUGIN_DIR/package.json" name)
VERSION=$(manifest_field "$PLUGIN_DIR/package.json" version)
[ -n "$NAME" ] || die "$PLUGIN_DIR/package.json has no name"
[ -n "$VERSION" ] || die "$PLUGIN_DIR/package.json has no version"
[ "$NAME" = "$PLUGIN" ] || die "$PLUGIN_DIR/package.json is named \"$NAME\"; run the script with that name."

TAG="$NAME@$VERSION"
BRANCH=$(git rev-parse --abbrev-ref HEAD)

say "Plugin:  $NAME"
say "Version: $VERSION"
say "Tag:     $TAG"
say "Branch:  $BRANCH"
say ''

say 'Checking the working tree and the remote'
[ -z "$(git status --porcelain)" ] || die "The working tree has uncommitted changes. Commit or stash them first."
say "  working tree is clean"
command -v gh >/dev/null 2>&1 || die "GitHub CLI (gh) is not installed: https://cli.github.com/"
gh auth status --hostname github.com >/dev/null 2>&1 || die "Run 'gh auth login --hostname github.com --web' first."
say "  gh is authenticated"
REPO=$(gh repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null || true)
[ -n "$REPO" ] || die "Could not resolve the GitHub repository from this checkout."
say "  repository is $REPO"
git fetch --quiet --tags origin
REMOTE_HEAD=$(git rev-parse --verify --quiet "refs/remotes/origin/$BRANCH" || true)
[ -n "$REMOTE_HEAD" ] || die "origin/$BRANCH does not exist. Push the branch first."
[ "$REMOTE_HEAD" = "$(git rev-parse HEAD)" ] || die "origin/$BRANCH is not at this commit. Push first: git push origin $BRANCH"
say "  origin/$BRANCH matches HEAD"
[ -z "$(git ls-remote --tags origin "refs/tags/$TAG")" ] || die "Tag $TAG already exists on origin."
[ ! -e ".git/refs/tags/$TAG" ] || die "Tag $TAG already exists locally."
say "  tag $TAG is new"

say ''
say 'Checking npm'
PUBLISHED=$(npm view "$NAME@$VERSION" version 2>/dev/null || true)
[ -z "$PUBLISHED" ] || die "$NAME@$VERSION is already on npm."
say "  $NAME@$VERSION is not published yet"
node scripts/resolve-plugin.mjs "$TAG" >/dev/null || die "The tag does not resolve to this package; check package.json name and version."
say "  the tag resolves to $PLUGIN_DIR"

say ''
say "Building and testing $NAME"
(cd "$PLUGIN_DIR" && pnpm install --frozen-lockfile && pnpm run build && pnpm test) || die "The build or tests failed. Fix them before releasing."
say "  build and tests passed"

say ''
say "Creating draft release $TAG"
PREV_TAG=$(git tag --list "$NAME@*" --sort=-v:refname | head -n 1 || true)
CREATE=(
  gh release create "$TAG"
  --draft
  --target "$(git rev-parse HEAD)"
  --title "$NAME v$VERSION"
  --generate-notes
)
if [ -n "$PREV_TAG" ]; then
  CREATE+=(--notes-start-tag "$PREV_TAG")
  say "  notes compare $PREV_TAG..$TAG"
else
  say "  no earlier $NAME tag; notes cover the whole history"
fi
run "${CREATE[@]}"

if [ "$PUBLISH" = true ]; then
  say ''
  say "Publishing $TAG"
  run gh release edit "$TAG" --draft=false
  say ''
  say "Watch the npm run: gh run watch --repo $REPO"
else
  say ''
  say "Next steps"
  if [ -n "$PREV_TAG" ]; then
    say "  1. Review the notes (compared with $PREV_TAG) and add the sections from .github/RELEASE_TEMPLATE.md:"
  else
    say "  1. Review the notes and add the sections from .github/RELEASE_TEMPLATE.md:"
  fi
  say "     gh release view $TAG --web"
  say "  2. Publish it, which starts the npm workflow:"
  say "     gh release edit $TAG --draft=false"
  say "  3. Watch the run: gh run watch --repo $REPO"
fi
