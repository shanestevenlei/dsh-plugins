#!/usr/bin/env bash
# Creates the GitHub Release for one package with its npm tarball attached,
# and optionally publishes it so the publish-plugin workflow ships it to npm.
#
#   scripts/release.sh <package-name>            # create a draft release and stop
#   scripts/release.sh <package-name> --publish  # create the release and publish it now
#   scripts/release.sh <package-name> --dry-run  # check and pack without creating a release
#
# The version comes from plugins/<package-name>/package.json or
# packages/<package-name>/package.json. Nothing here publishes to npm directly;
# npm publishing happens in GitHub Actions from the published release.
set -euo pipefail

ROOT=$(cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT"

PACKAGE=''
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
    *) [ -z "$PACKAGE" ] || die "Unexpected argument: $arg"; PACKAGE="$arg" ;;
  esac
done

[ -n "$PACKAGE" ] || usage 1

manifest_field() {
  node -e 'const fs=require("fs");const m=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));process.stdout.write(String(m[process.argv[2]] ?? ""))' "$1" "$2"
}

PACKAGE_DIR=''
for candidate in "plugins/$PACKAGE" "packages/$PACKAGE"; do
  if [ -f "$candidate/package.json" ]; then PACKAGE_DIR="$candidate"; break; fi
done
[ -n "$PACKAGE_DIR" ] || die "No package.json for \"$PACKAGE\". List packages with: ls plugins packages"

NAME=$(manifest_field "$PACKAGE_DIR/package.json" name)
VERSION=$(manifest_field "$PACKAGE_DIR/package.json" version)
[ -n "$NAME" ] || die "$PACKAGE_DIR/package.json has no name"
[ -n "$VERSION" ] || die "$PACKAGE_DIR/package.json has no version"
[ "$NAME" = "$PACKAGE" ] || die "$PACKAGE_DIR/package.json is named \"$NAME\"; run the script with that name."

TAG="$NAME@$VERSION"
BRANCH=$(git rev-parse --abbrev-ref HEAD)

say "Package: $NAME"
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
node scripts/resolve-package.mjs "$TAG" >/dev/null || die "The tag does not resolve to this package; check package.json name and version."
say "  the tag resolves to $PACKAGE_DIR"

say ''
say "Building and testing $NAME"
(cd "$PACKAGE_DIR" && pnpm install --frozen-lockfile && pnpm run build && pnpm test) || die "The build or tests failed. Fix them before releasing."
say "  build and tests passed"

say ''
say "Packing $NAME for the release"
PACK_DIR=$(mktemp -d "${TMPDIR:-/tmp}/dsh-release.XXXXXX")
cleanup_package() {
  rm -f -- "${PACK_DIR:?}"/*.tgz
  rmdir -- "$PACK_DIR"
}
trap cleanup_package EXIT
(cd "$PACKAGE_DIR" && npm pack --pack-destination "$PACK_DIR") || die "Could not pack $NAME."
ASSETS=("$PACK_DIR"/*.tgz)
[ "${#ASSETS[@]}" -eq 1 ] && [ -s "${ASSETS[0]}" ] || die "Expected one nonempty npm tarball."
say "  package asset: ${ASSETS[0]##*/}"

say ''
say "Creating draft release $TAG"
PREV_TAG=$(git tag --list "$NAME@*" --sort=-v:refname | head -n 1 || true)
CREATE=(
  gh release create "$TAG" "${ASSETS[0]}"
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
