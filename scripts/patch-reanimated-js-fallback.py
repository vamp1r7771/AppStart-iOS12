#!/usr/bin/env python3
"""Patch recovered Reanimated 3.19.5 modules for an iOS 12 JS-thread fallback.

This is deliberately degraded: it removes the requirement for the native JSI
Worklets/Reanimated proxies and executes scheduled worklets on the JS thread.
Native/UI-thread animations, sensors, native event handlers, layout animations,
and separate worklet runtimes are not supported by this fallback.
"""
from pathlib import Path
import argparse


def replace_once(text: str, old: str, new: str, label: str) -> str:
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"{label}: expected exactly one match, found {count}")
    return text.replace(old, new, 1)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("modules_dir", type=Path)
    root = parser.parse_args().modules_dir

    path = root / "module_1684.js"
    source = path.read_text()
    source = replace_once(
        source,
        'const reanimatedError = new JSWorklets(dependencyMap[3]).ReanimatedError("makeShareableClone should never be called in JSWorklets.");\n      throw reanimatedError;',
        "return arg0;",
        "JSWorklets.makeShareableClone",
    )
    path.write_text(source)

    path = root / "module_1683.js"
    source = path.read_text()
    source = replace_once(
        source,
        'if (_mod1673.shouldBeUseWeb()) {\n  jSWorkletsModule = _mod1684.createJSWorkletsModule();\n} else {\n  jSWorkletsModule = _mod1685.createNativeWorkletsModule();\n}',
        "jSWorkletsModule = _mod1684.createJSWorkletsModule();",
        "WorkletsModule selection",
    )
    path.write_text(source)

    path = root / "module_1698.js"
    source = path.read_text()
    replacements = [
        (
            "value: function scheduleOnUI() {\n\n    }",
            'value: function scheduleOnUI(worklet) { if (typeof worklet === "function") worklet(); }',
        ),
        (
            "value: function executeOnUIRuntimeSync() {\n      return null;\n    }",
            'value: function executeOnUIRuntimeSync(worklet) { return typeof worklet === "function" ? worklet() : null; }',
        ),
        (
            "value: function createWorkletRuntime() {\n      return null;\n    }",
            "value: function createWorkletRuntime() { return {}; }",
        ),
        (
            "value: function scheduleOnRuntime() {\n\n    }",
            'value: function scheduleOnRuntime(runtime, worklet) { if (typeof worklet === "function") worklet(); }',
        ),
    ]
    for old, new in replacements:
        source = replace_once(source, old, new, "DummyReanimatedModuleProxy method")
    source = replace_once(
        source,
        "export function createNativeReanimatedModule() {\n  const tmp = new closure_8();\n  return tmp;\n}",
        "export function createNativeReanimatedModule() {\n  return new closure_9();\n}",
        "Reanimated native-to-JS fallback",
    )
    path.write_text(source)

    # The recovered Reanimated initializer lost four closure bindings during
    # Hermes decompilation. In the JS-thread fallback scheduleOnUI executes
    # this initializer immediately, so undefined bindings crash app startup.
    path = root / "1709_initializers.js"
    source = path.read_text()
    source = replace_once(
        source,
        "  let SHOULD_BE_USE_WEB;\n  let setupCallGuard;\n  let setupConsole;\n  let setupRequestAnimationFrame;",
        "  let SHOULD_BE_USE_WEB = shouldBeUseWebResult;\n  let setupCallGuard = tmp12;\n  let setupConsole = tmp13;\n  let setupRequestAnimationFrame = closure_17;",
        "Reanimated startup closure bindings",
    )
    path.write_text(source)

    print("Patched Reanimated 3.19.5 to use JS-thread fallback.")
    print("Restored Reanimated initializer closure bindings required at app startup.")
    print("Animations and worklets are degraded; native JSI features are unavailable.")


if __name__ == "__main__":
    main()
