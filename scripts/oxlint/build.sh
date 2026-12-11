#!/usr/bin/env bash
# Maintainer-only rebuild. Normal installs use the bundled single-threaded WASM.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
upstream=$(mktemp -d)
curl --proto '=https' --proto-redir '=https' -fsSL https://codeload.github.com/oxc-project/oxc/tar.gz/refs/tags/oxlint_v1.96.0 |
  tar xz -C "$upstream" --strip-components=1
cd "$upstream"
mkdir -p crates/oxc_linter/src/bin
cp "$root/scripts/oxlint/gontainer-oxlint.rs" crates/oxc_linter/src/bin/
rustup target add wasm32-wasip1 --toolchain stable
CARGO_PROFILE_RELEASE_LTO=off CARGO_PROFILE_RELEASE_OPT_LEVEL=s CARGO_PROFILE_RELEASE_STRIP=symbols \
  cargo +stable build -p oxc_linter --locked --release --target wasm32-wasip1 --bin gontainer-oxlint
install -m 644 target/wasm32-wasip1/release/gontainer-oxlint.wasm "$root/src/assets/oxlint/oxlint.wasm"
python3 "$root/scripts/oxlint/notices.py" > "$root/public/licenses/oxlint.txt"
