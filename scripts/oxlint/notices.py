"""Write notices for the bundled Oxlint WASM from its locked Cargo build."""
import os
import re
import subprocess
from collections import defaultdict
from pathlib import Path

tree = subprocess.check_output([
    "cargo", "+stable", "tree", "--locked", "--offline", "-p", "oxc_linter",
    "--target", "wasm32-wasip1", "-e", "normal", "--prefix", "none", "-f", "{p}|{l}",
], text=True)
registry = Path(os.environ.get("CARGO_HOME", Path.home() / ".cargo")) / "registry/src"
notices = defaultdict(set)
for package in sorted(set(tree.splitlines())):
    match = re.match(r"^([\w-]+) v([\w.+-]+)\|", package)
    if not match:
        continue  # Local Oxc crates share the upstream notices printed below.
    name, version = match.groups()
    folder = next(registry.glob(f"*/{name}-{version}"))
    for file in sorted(folder.rglob("*")):
        if file.is_file() and file.name.lower().startswith(("license", "licence", "copying", "notice", "copyright")):
            notices[file.read_text(errors="replace").strip()].add(f"{name} {version}")

print(Path("LICENSE").read_text(), Path("THIRD-PARTY-LICENSE").read_text(), sep="\n")
for notice, packages in notices.items():
    print("\n" + ", ".join(sorted(packages)), notice, sep="\n\n")
