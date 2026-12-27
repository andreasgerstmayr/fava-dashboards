#!/usr/bin/env bash
set -euo pipefail

version=${1:?Usage: release.sh v2.1.1}
git fetch origin --tags main
if [[ $(git branch --show-current) != main || $(git rev-parse HEAD) != "$(git rev-parse origin/main)" ]]; then
    echo "Start from main at origin/main." >&2
    exit 1
fi

if git diff --quiet HEAD -- CHANGELOG.md; then
    python3 scripts/update_changelog.py "$version"
fi
vim CHANGELOG.md
if [[ $(sed -n '3p' CHANGELOG.md) != "## $version ("* ]]; then
    echo "Expected a changelog entry for $version." >&2
    exit 1
fi

git diff HEAD -- CHANGELOG.md
read -r -p "Push $version and publish to PyPI and GitHub? [y/N] " answer
[[ $answer == [yY] ]] || exit 0

git commit -m "Prepare $version release" -- CHANGELOG.md
git tag "$version"
git push --atomic origin main "refs/tags/$version"
