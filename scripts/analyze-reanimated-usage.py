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
for path in files:
    source = path.read_text(errors="replace")
    mid = re.search(r"^// Module ID: (\d+)", source, re.M)
    name = re.search(r"^// Name: (.+)$", source, re.M)
    label = f'{mid.group(1) if mid else "?"} ({name.group(1) if name else path.stem})'
    if re.search(r'from ["\'](?:module_1668|react-native-reanimated)["\']|require\(["\'](?:module_1668|react-native-reanimated)', source):
        direct.append(label)
    for symbol in symbols:
        if re.search(r"\b" + re.escape(symbol) + r"\b", source):
            hits[symbol].append(label)

lines = [
    "# AppStart Reanimated / Worklets compatibility inventory",
    "",
    f"- Recovered module files scanned: {len(files)}",
    f"- Modules directly importing the Reanimated barrel: {len(direct)}",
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
    "Recommended path: first identify the exact original Reanimated version from the IPA Pod/JS metadata; then test the nearest Reanimated 2.x release compatible with React Native 0.63 on iOS 12. If the recovered JS expects Reanimated 3 APIs, add a narrowly scoped JS adapter and replace unsupported APIs only after call-site review. Keep gesture-handler and bottom-sheet versions aligned with that Reanimated release.",
    "",
    "Do not attempt to run HBC v96 directly in RN 0.63.4. Rebuild a Metro bundle from valid recovered source using the selected legacy Hermes/JSC runtime. Decompiled module wrappers are analysis artifacts, not a ready-to-bundle source tree.",
]
out = Path("output/APPSTART_REANIMATED_COMPATIBILITY.md")
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text("\n".join(lines) + "\n")
print(f"Wrote {out}; {len(direct)} direct importers; {sum(map(len, hits.values()))} symbol/module references.")
