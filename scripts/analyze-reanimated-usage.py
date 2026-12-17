#!/usr/bin/env python3
"""Inventory the Reanimated/Worklets API surface used by recovered AppStart JS."""
from collections import defaultdict
from pathlib import Path
import re
import sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else "output/modules")
files = sorted(root.glob("*.js"))
symbols = [
    "useSharedValue", "useAnimatedStyle", "useAnimatedProps",
    "useAnimatedScrollHandler", "useAnimatedGestureHandler",
    "useDerivedValue", "useAnimatedReaction", "useAnimatedRef",
    "useAnimatedKeyboard", "useAnimatedSensor", "useFrameCallback",
    "useWorkletCallback", "withTiming", "withSpring", "withDelay",
    "withRepeat", "withSequence", "withDecay", "withClamp",
    "runOnJS", "runOnUI", "runOnRuntime", "executeOnUIRuntimeSync",
    "createWorkletRuntime", "makeMutable", "makeShareableCloneRecursive",
    "measure", "scrollTo", "dispatchCommand", "setNativeProps",
    "configureReanimatedLogger", "initializeUIRuntime",
]
hits = defaultdict(list)
direct = []
reanimated_version = None
rn82_gate = []
worklets_turbo_refs = []
for path in files:
    source = path.read_text(errors="replace")
    mid = re.search(r"^// Module ID: (\d+)", source, re.M)
    name = re.search(r"^// Name: (.+)$", source, re.M)
    label = f'{mid.group(1) if mid else "?"} ({name.group(1) if name else path.stem})'
    if re.search(r'from ["\'](?:module_1668|react-native-reanimated)["\']|require\(["\'](?:module_1668|react-native-reanimated)', source):
        direct.append(label)
    if name and name.group(1).strip() == "jsVersion":
        version = re.search(r'jsVersion\s*=\s*["\']([^"\']+)["\']', source)
        if version:
            reanimated_version = version.group(1)
    if "reactNativeVersion.minor >= 82" in source:
        rn82_gate.append(label)
    if "WorkletsTurboModule" in source or 'TurboModuleRegistry.get("WorkletsModule")' in source:
        worklets_turbo_refs.append(label)
    for symbol in symbols:
        if re.search(r"\b" + re.escape(symbol) + r"\b", source):
            hits[symbol].append(label)

lines = [
    "# AppStart Reanimated / Worklets compatibility inventory",
    "",
    f"- Recovered module files scanned: {len(files)}",
    f"- Modules directly importing the Reanimated barrel: {len(direct)}",
    "",
    "## Version and runtime evidence",
    "",
    f"- Reanimated JavaScript package version recovered from its jsVersion module: **{reanimated_version or 'not found'}**.",
    f"- Modules containing an explicit React Native 0.82+ feature gate: {len(rn82_gate)}.",
    *[f"- {x}" for x in rn82_gate],
    f"- Modules referencing the Worklets TurboModule installation/registry path: {len(worklets_turbo_refs)}.",
    *[f"- {x}" for x in worklets_turbo_refs],
    "",
    "The RN 0.82 check is a compatibility branch, not proof of the exact React Native version. The JS bundle's native Worklets path expects TurboModule installation; a legacy NativeModules-only shim is not equivalent.",
    "",
    "## Direct importers",
    *[f"- {x}" for x in direct],
    "",
    "## API references (occurrence is a source-level reference, not proof of runtime execution)",
]
for symbol in symbols:
    if hits[symbol]:
        lines += ["", f"### {symbol} ({len(hits[symbol])} modules)", *[f"- {x}" for x in hits[symbol]]]
lines += [
    "",
    "## Port decision",
    "",
    "The entry module imports the Reanimated barrel and calls configureReanimatedLogger during module evaluation. The barrel initializes the UI runtime immediately. Therefore a no-op native-module stub alone cannot boot this app.",
    "",
    "The recovered code uses a broad Reanimated surface, including shared values, animated styles/props, scroll and gesture handlers, worklets, runtime scheduling, and bottom-sheet/collapsible-screen integrations. A small hand-written shim is not sufficient.",
    "",
    f"Confirmed JS-side Reanimated version: {reanimated_version or 'unknown'}. Do not downgrade this source blindly to Reanimated 2.x: the recovered code expects the newer Worklets TurboModule installation path and a broad Reanimated 3 API surface. The viable iOS 12 route is to adapt/rebuild the JavaScript against a legacy React Native runtime and replace Reanimated/Worklets plus dependent gesture and bottom-sheet packages with versions and APIs that actually support that runtime. This is a substantial source-port, not a pod-version swap.",
    "",
    "Do not attempt to run HBC v96 directly in RN 0.63.4. Rebuild a Metro bundle from valid recovered source using the selected legacy Hermes/JSC runtime. Decompiled module wrappers are analysis artifacts, not a ready-to-bundle source tree.",
]
out = Path("output/APPSTART_REANIMATED_COMPATIBILITY.md")
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text("\n".join(lines) + "\n")
print(f"Wrote {out}; Reanimated JS {reanimated_version or 'unknown'}; {len(direct)} direct importers; {sum(map(len, hits.values()))} symbol/module references.")
