#!/usr/bin/env bash
# Creates the GitHub Release for one package with its npm tarball attached,
# and optionally publishes it so the publish-plugin workflow ships it to npm.
#
#   scripts/release.sh <package-name>            # create a draft release and stop
#   scripts/release.sh <package-name> --publish  # create the release and publish it now
#   scripts/release.sh <package-name> --dry-run  # check and pack without creating a release
#   scripts/release.sh <package-name> --target <rev>  # release an earlier commit, for one bump per package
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
TARGET=''

say() { printf '%s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

run() {
  say "  \$ $*"
  if [ "$DRY_RUN" = false ]; then
    "$@"
  fi
}

usage() {
  sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-0}"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --publish) PUBLISH=true; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    --target) [ -n "${2:-}" ] || die "--target needs a commit"; TARGET="$2"; shift 2 ;;
    -h|--help) usage 0 ;;
    -*) die "Unknown option: $1" ;;
    *) [ -z "$PACKAGE" ] || die "Unexpected argument: $1"; PACKAGE="$1"; shift ;;
  esac
done

[ -n "$PACKAGE" ] || usage 1

PACKAGE_DIR=''
for candidate in "plugins/$PACKAGE" "packages/$PACKAGE"; do
  if [ -f "$candidate/package.json" ]; then PACKAGE_DIR="$candidate"; break; fi
done
[ -n "$PACKAGE_DIR" ] || die "No package.json for \"$PACKAGE\". List packages with: ls plugins packages"

if [ -n "$TARGET" ]; then
  RELEASE_COMMIT=$(git rev-parse --verify --quiet "$TARGET^{commit}") || die "Unknown commit: $TARGET"
else
  RELEASE_COMMIT=$(git rev-parse HEAD)
fi

manifest_at() {
  git show "$RELEASE_COMMIT:$PACKAGE_DIR/package.json" \
    | node -e 'const m=JSON.parse(require("fs").readFileSync(0,"utf8"));process.stdout.write(String(m[process.argv[1]] ?? ""))' "$1"
}

NAME=$(manifest_at name)
VERSION=$(manifest_at version)
[ -n "$NAME" ] || die "$PACKAGE_DIR/package.json has no name"
[ -n "$VERSION" ] || die "$PACKAGE_DIR/package.json has no version"
[ "$NAME" = "$PACKAGE" ] || die "$PACKAGE_DIR/package.json is named \"$NAME\"; run the script with that name."

TAG="$NAME@$VERSION"
BRANCH=$(git rev-parse --abbrev-ref HEAD)

say "Package: $NAME"
say "Version: $VERSION"
say "Tag:     $TAG"
say "Branch:  $BRANCH"
say "Commit:  $RELEASE_COMMIT"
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
git merge-base --is-ancestor "$RELEASE_COMMIT" "refs/remotes/origin/$BRANCH" \
  || die "Commit $RELEASE_COMMIT is not on origin/$BRANCH. Push it first."
say "  $RELEASE_COMMIT is on origin/$BRANCH"
[ -z "$(git ls-remote --tags origin "refs/tags/$TAG")" ] || die "Tag $TAG already exists on origin."
[ ! -e ".git/refs/tags/$TAG" ] || die "Tag $TAG already exists locally."
say "  tag $TAG is new"

say ''
say 'Checking the release commit'
[ -n "$(git ls-tree --name-only "$RELEASE_COMMIT" -- "$PACKAGE_DIR")" ] || die "$PACKAGE_DIR does not exist at $RELEASE_COMMIT."
RELEASE_SUBJECT="chore(release): $NAME $VERSION"
SUBJECT=$(git log -1 --format=%s "$RELEASE_COMMIT")
if [ "$SUBJECT" != "$RELEASE_SUBJECT" ]; then
  printf 'ERROR: %s is "%s".\n' "${RELEASE_COMMIT:0:7}" "$SUBJECT" >&2
  printf 'The version bump is a commit of its own, and the tag points at it:\n' >&2
  printf "  git commit --only %s -m '%s'\n" "$PACKAGE_DIR/package.json" "$RELEASE_SUBJECT" >&2
  exit 1
fi
CHANGED=$(git show --name-only --format= "$RELEASE_COMMIT")
if [ "$CHANGED" != "$PACKAGE_DIR/package.json" ]; then
  printf 'ERROR: %s must only change %s. It changes:\n' "$RELEASE_SUBJECT" "$PACKAGE_DIR/package.json" >&2
  printf '%s\n' "$CHANGED" | sed 's/^/  /' >&2
  exit 1
fi
say "  ${RELEASE_COMMIT:0:7} is $RELEASE_SUBJECT"
say "  it changes only $PACKAGE_DIR/package.json"

say ''
say 'Checking npm'
PUBLISHED=$(npm view "$NAME@$VERSION" version 2>/dev/null || true)
[ -z "$PUBLISHED" ] || die "$NAME@$VERSION is already on npm."
say "  $NAME@$VERSION is not published yet"
node scripts/resolve-package.mjs "$TAG" >/dev/null || die "The tag does not resolve to this package; check package.json name and version."
say "  the tag resolves to $PACKAGE_DIR"

say ''
say "Building and testing $NAME"
PACK_DIR=$(mktemp -d "${TMPDIR:-/tmp}/dsh-release.XXXXXX")
WORKTREE=''
cleanup_release() {
  rm -f -- "${PACK_DIR:?}"/*.tgz
  rmdir -- "$PACK_DIR" || true
  if [ -n "$WORKTREE" ] && [ -d "$WORKTREE" ]; then
    git worktree remove --force "$WORKTREE" || true
  fi
}
trap cleanup_release EXIT
SOURCE_DIR=$ROOT
if [ "$RELEASE_COMMIT" != "$(git rev-parse HEAD)" ]; then
  WORKTREE=$(mktemp -d "${TMPDIR:-/tmp}/dsh-release-tree.XXXXXX")/tree
  git worktree add --detach --quiet "$WORKTREE" "$RELEASE_COMMIT" || die "Could not check out $RELEASE_COMMIT."
  SOURCE_DIR=$WORKTREE
  say "  checked out $RELEASE_COMMIT in a temporary worktree"
fi
(cd "$SOURCE_DIR/$PACKAGE_DIR" && pnpm install --frozen-lockfile && pnpm run build && pnpm test) || die "The build or tests failed. Fix them before releasing."
say "  build and tests passed"

say ''
say "Packing $NAME for the release"
(cd "$SOURCE_DIR/$PACKAGE_DIR" && npm pack --pack-destination "$PACK_DIR") || die "Could not pack $NAME."
ASSETS=("$PACK_DIR"/*.tgz)
[ "${#ASSETS[@]}" -eq 1 ] && [ -s "${ASSETS[0]}" ] || die "Expected one nonempty npm tarball."
say "  package asset: ${ASSETS[0]##*/}"

say ''
say "Creating draft release $TAG"
PREV_TAG=$(git tag --list "$NAME@*" --sort=-v:refname | head -n 1 || true)
CREATE=(
  gh release create "$TAG" "${ASSETS[0]}"
  --draft
  --target "$RELEASE_COMMIT"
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
