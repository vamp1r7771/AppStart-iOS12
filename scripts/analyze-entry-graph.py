#!/usr/bin/env python3
"""Build a reachable-module map from hermes-decomp's extracted Metro modules."""
from collections import deque
from pathlib import Path
import re
import sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else "output/modules")
out = Path(sys.argv[2] if len(sys.argv) > 2 else "output")
files = list(root.glob("*.js"))
modules = {}
for path in files:
    text = path.read_text(errors="replace")
    mid = re.search(r"^// Module ID: (\\d+)", text, re.M)
    if not mid:
        continue
    deps = re.search(r"^// Dependencies: \\[([^]]*)\\]", text, re.M)
    name = re.search(r"^// Name: (.+)$", text, re.M)
    modules[int(mid.group(1))] = {
        "file": path.name,
        "name": name.group(1).strip() if name else path.stem,
        "deps": [int(x) for x in re.findall(r"\\d+", deps.group(1))] if deps else [],
        "text": text,
    }

if 0 not in modules:
    raise SystemExit("Module 0 (ios-app) not found; extraction is incomplete.")

seen, queue = set(), deque([0])
edges = []
while queue:
    mid = queue.popleft()
    if mid in seen or mid not in modules:
        continue
    seen.add(mid)
    for dep in modules[mid]["deps"]:
        edges.append((mid, dep))
        if dep not in seen:
            queue.append(dep)

reachable = [modules[i] for i in sorted(seen) if i in modules]
(out / "app-entry-reachable-modules.txt").write_text(
    "\n".join(f'{i}\t{modules[i]["name"]}\t{modules[i]["file"]}' for i in sorted(seen) if i in modules) + "\n"
)
(out / "app-entry-dependency-edges.csv").write_text(
    "from_id,from_name,to_id,to_name\n" + "".join(
        f'{a},"{modules[a]["name"]}",{b},"{modules[b]["name"] if b in modules else "MISSING"}"\n'
        for a,b in edges
    )
)

patterns = {
    "Reanimated / Worklets": r"ReanimatedModule|WorkletsModule|createWorkletRuntime|scheduleOnUI|makeShareableClone",
    "TurboModule / new architecture": r"TurboModuleRegistry|global\\.nativeModuleProxy|__turboModuleProxy",
    "Native bridge": r"NativeModules|requireNativeComponent|NativeEventEmitter",
    "Apple sign-in / modern auth": r"AuthenticationServices|appleAuth|AppleAuthentication",
    "Photos picker": r"PhotosUI|PHPicker|ImagePicker",
    "Tracking / IDFA": r"AppTrackingTransparency|ATTrackingManager|IdfaUtils",
    "Modern Swift / crypto": r"CryptoKit|SwiftUI|Combine|libswift_Concurrency",
}
report = [
    "# AppStart 1.31 entry-point dependency reachability",
    "",
    f"- Extracted module files: {len(modules)}",
    f"- Modules reachable from Metro entry module 0 (ios-app): {len(seen)}",
    f"- Dependency edges in reachable graph: {len(edges)}",
    "",
    "This graph is based on recovered module headers. It is a dependency map, not a claim that the decompiled files are directly buildable.",
    "",
    "## Compatibility hotspots in reachable modules",
]
for label, pattern in patterns.items():
    hits = []
    rx = re.compile(pattern, re.I)
    for mid in sorted(seen):
        item = modules.get(mid)
        if item and rx.search(item["text"]):
            hits.append(f'{mid} ({item["name"]})')
    report += ["", f"### {label}", *(f"- {x}" for x in hits[:100])] if hits else ["", f"### {label}", "- No matches in reachable modules."]
report += [
    "",
    "## Next porting action",
    "Use the reachable graph to prioritize the actual startup path and its transitive imports. Keep optional analytics and diagnostics separate from boot-critical stores, navigation, storage, networking and app-specific native bridges. Replace the modern animation/native interfaces before attempting to bundle this recovered source with a legacy React Native runtime.",
]
(out / "APP_ENTRY_COMPATIBILITY_MAP.md").write_text("\n".join(report) + "\n")
print(f"Analyzed {len(seen)} reachable modules from entry module 0; wrote graph and compatibility map.")
