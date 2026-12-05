#!/usr/bin/env bash
set -euo pipefail

# Run from the repository root. Keep output outside the working tree.
out=${1:?Pass an absolute release output directory}
version=$(node -p "require('./package.json').version")
[[ $version =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]
node -e "const lock = require('./package-lock.json'); if ([lock.version, lock.packages[''].version].some(v => v !== process.argv[1])) process.exit(1)" "$version"
mkdir -p "$out"
awk -v heading="## $version" '$0 == heading { found=1; next } found && /^## / { exit } found { print }' CHANGELOG.md > "$out/notes.md"
if ! grep -q '[^[:space:]]' "$out/notes.md"; then
  echo "Missing CHANGELOG.md entry for $version" >&2
  exit 1
fi

npm pack --pack-destination "$out"
# Both registries receive the exact same compiled files. GitHub requires an owner scope.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
tar -xzf "$out/gontainer-$version.tgz" -C "$work"
(
  cd "$work/package"
  npm pkg set 'name=@t0miii/gontainer'
  npm pack --ignore-scripts --pack-destination "$out"
)
(
  cd "$out"
  sha256sum "gontainer-$version.tgz" "t0miii-gontainer-$version.tgz" > SHA256SUMS
)
cat >> "$out/notes.md" <<END

### Install this version

- [npm · gontainer@$version](https://www.npmjs.com/package/gontainer/v/$version) — \`npm install gontainer@$version\`
- [GitHub Packages · @t0miii/gontainer](https://github.com/T0miii/GONtainer/packages) — \`npm install @t0miii/gontainer@$version\` with the GitHub registry configured.

Both archives and their SHA-256 checksums are attached below.
END
