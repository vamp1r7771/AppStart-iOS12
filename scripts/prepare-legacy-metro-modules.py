#!/usr/bin/env python3
"""Rewrite recovered Hermes Metro module aliases into a Metro-resolvable source tree."""
from __future__ import annotations
import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

MODULE_MARKER = re.compile(r'^// Module ID: (\d+)\s*$', re.M)
DEPS_MARKER = re.compile(r'^// Dependencies: \[([^]]*)\]\s*$', re.M)
NAME_MARKER = re.compile(r'^// Name: (.+?)\s*$', re.M)
IMPORT_ID = re.compile(r'((?:from\s+|import\s+)["\'])([^"\']+)(["\']\s*/\*\s*(\d+)\s*\*/)', re.M)
BARE_IMPORT = re.compile(r'^(\s*(?:import\s+[^;\n]*?\s+from|export\s+[^;\n]*?\s+from)\s+["\'])([^"\']+)(["\'])', re.M)
REQUIRE = re.compile(r'\brequire\(\s*(["\'])([^"\']+)\1\s*\)')
GLOBAL_REQUIRE_DECL = re.compile(r'^\s*(?:const|let|var)\s+require\s*=\s*globalThis\.__r\s*;?\s*$', re.M)


def parse_modules(root: Path):
    modules = {}
    for file in sorted(root.glob("*.js")):
        source = file.read_text(encoding="utf-8")
        marker = MODULE_MARKER.search(source)
        if not marker:
            continue
        mid = int(marker.group(1))
        if mid in modules:
            raise RuntimeError("duplicate module ID " + str(mid))
        deps_match = DEPS_MARKER.search(source)
        deps = [int(x.strip()) for x in deps_match.group(1).split(",") if x.strip()] if deps_match else []
        name_match = NAME_MARKER.search(source)
        name = name_match.group(1).strip() if name_match else (file.stem.split("_", 1)[1] if "_" in file.stem else "")
        modules[mid] = {"file": file, "source": source, "deps": deps, "name": name}
    if len(modules) != 3452:
        raise RuntimeError("expected 3452 modules, found " + str(len(modules)))
    missing = sorted({dep for item in modules.values() for dep in item["deps"]} - set(modules))
    if missing:
        raise RuntimeError("missing numeric dependencies: " + repr(missing[:40]))
    for mid, expected in {
        15: "export default ReactCompat;",
        497: "export default ReactNative;",
        706: 'import React from "module_15" /* 15 */;',
    }.items():
        if expected not in modules[mid]["source"]:
            raise RuntimeError("legacy adapter patch is missing in module " + str(mid))
    return modules


DEFAULT_IMPORT_ID = re.compile(
    r'^(\s*)import\s+([A-Za-z_$][\w$]*)\s+from\s+["\']([^"\']+)["\']\s*/\*\s*(\d+)\s*\*/\s*;',
    re.M,
)


def has_default_export(source: str) -> bool:
    # Recovered Metro modules may retain CommonJS exports. A default import
    # from module.exports / exports.* is the CommonJS module value, not an
    # ESM namespace import; treating it as named-only breaks callable exports.
    if re.search(r'\bexport\s+default\b', source):
        return True
    if re.search(r'\bexport\s*\{[^}]*\bas\s+default\b', source, re.S):
        return True
    if re.search(r'\bmodule\.exports\b|\bexports\s*(?:\.[A-Za-z_$][\w$]*|\[)', source):
        return True
    return False


def build_names(modules):
    names = {}
    for mid, item in modules.items():
        if item["name"]:
            names.setdefault(item["name"], []).append(mid)
        names.setdefault("module_" + str(mid), []).append(mid)
    return names


def resolve_name(name, deps, names, modules, property_name=None):
    if name.startswith("./") or name.startswith("../"):
        return None
    direct = re.fullmatch(r"module_(\d+)", name)
    if direct and int(direct.group(1)) in modules:
        return int(direct.group(1))
    candidates = list(dict.fromkeys(names.get(name, [])))
    dep_candidates = [mid for mid in candidates if mid in deps]
    if len(dep_candidates) == 1:
        return dep_candidates[0]
    if len(dep_candidates) > 1:
        if property_name:
            property_candidates = []
            for mid in dep_candidates:
                src = modules[mid]["source"]
                if (
                    re.search(r"\bexport\s+(?:const|let|var|function|class)\s+" + re.escape(property_name) + r"\b", src)
                    or re.search(r"\bas\s+" + re.escape(property_name) + r"\b", src)
                ):
                    property_candidates.append(mid)
            if len(property_candidates) == 1:
                return property_candidates[0]
        preferred = {"react": 15, "react-native": 497, "_asyncToGenerator": 36}.get(name)
        if preferred is not None and (preferred in dep_candidates or (property_name == "default" and preferred in modules)):
            return preferred
        raise RuntimeError("ambiguous require " + repr(name) + " with deps " + repr(dep_candidates) + " property " + repr(property_name))
    if len(candidates) == 1:
        return candidates[0]
    preferred = {"react": 15, "react-native": 497, "_asyncToGenerator": 36}.get(name)
    if preferred in candidates:
        return preferred
    if len(candidates) > 1:
        raise RuntimeError("ambiguous global require " + repr(name) + ": " + repr(candidates[:12]))
    return None


def mask_non_code(source: str) -> str:
    """Replace strings and comments with spaces while preserving offsets/newlines."""
    chars = list(source)
    i = 0
    state = "code"
    quote = ""
    while i < len(chars):
        ch = chars[i]
        nxt = chars[i + 1] if i + 1 < len(chars) else ""
        if state == "code":
            if ch in ("'", '"', "`"):
                quote = ch
                chars[i] = " "
                state = "string"
            elif ch == "/" and nxt == "/":
                chars[i] = chars[i + 1] = " "
                i += 1
                state = "line"
            elif ch == "/" and nxt == "*":
                chars[i] = chars[i + 1] = " "
                i += 1
                state = "block"
        elif state == "string":
            if ch == "\\":
                chars[i] = " "
                if i + 1 < len(chars):
                    if chars[i + 1] != "\n":
                        chars[i + 1] = " "
                    i += 1
            elif ch == quote:
                chars[i] = " "
                state = "code"
            elif ch != "\n":
                chars[i] = " "
        elif state == "line":
            if ch == "\n":
                state = "code"
            else:
                chars[i] = " "
        elif state == "block":
            if ch == "*" and nxt == "/":
                chars[i] = chars[i + 1] = " "
                i += 1
                state = "code"
            elif ch != "\n":
                chars[i] = " "
        i += 1
    return "".join(chars)


def namespace_import_references(modules):
    modules_dir = next(iter(modules.values()))["file"].parent
    helper = Path(__file__).with_name("namespace-import-refs.cjs")
    result = subprocess.run(["node", str(helper), str(modules_dir)], check=True, capture_output=True, text=True)
    return json.loads(result.stdout)


def convert(modules, output: Path):
    # The recovered Babel toPrimitive helper (module 8) was corrupted by Hermes
    # decompilation: it referenced an undefined tmp2.call and returned the
    # String constructor instead of converting the value. This is the exact
    # startup crash seen in the device log:
    # toPrimitive -> toPropertyKey -> _defineProperties -> _createClass.
    primitive = modules[8]
    if primitive["name"] != "toPrimitive" or "// Module ID: 8" not in primitive["source"]:
        raise RuntimeError("module 8 is not the expected toPrimitive helper")
    primitive_source = """// Module ID: 8
// Function ID: 220
// Name: toPrimitive
// Dependencies: []
export default function toPrimitive(input, hint) {
  if ((typeof input !== "object" && typeof input !== "function") || input === null) {
    return input;
  }
  const exoticToPrimitive =
    typeof Symbol !== "undefined" && Symbol.toPrimitive
      ? input[Symbol.toPrimitive]
      : undefined;
  if (exoticToPrimitive !== undefined && exoticToPrimitive !== null) {
    const result = exoticToPrimitive.call(input, hint || "default");
    if ((typeof result !== "object" && typeof result !== "function") || result === null) {
      return result;
    }
    throw new TypeError("@@toPrimitive must return a primitive value.");
  }
  return hint === "string" ? String(input) : Number(input);
}
"""
    primitive["source"] = primitive_source
    primitive["deps"] = []
    primitive["file"].write_text(primitive_source, encoding="utf-8")
    print("Replaced corrupted Babel toPrimitive helper (module 8).")

    # Normalize two decompiler binding collisions before TypeScript resolves imports.
    source = modules[2409]["source"].replace(
        'import NativeViewGestureHandler from "NativeViewGestureHandler" /* 2410 */;',
        'import { NativeViewGestureHandler, nativeViewProps } from "NativeViewGestureHandler" /* 2410 */;',
    ).replace("NativeViewGestureHandler.nativeViewProps", "nativeViewProps")
    modules[2409]["source"] = source
    modules[2409]["file"].write_text(source, encoding="utf-8")

    source = modules[3388]["source"]
    source = source.replace(
        'import react_native from "react-native" /* 3389 */;',
        'import react_native_namespace from "react-native" /* 3389 */;',
    )
    source = source.replace("react_native.FadeTransition", "react_native_namespace.FadeTransition")
    source = source.replace("react_native.ShiftTransition", "react_native_namespace.ShiftTransition")
    source = source.replace(
        "({ safeAreaInsets: react_native, detachInactiveScreens } = tabBar);",
        "({ detachInactiveScreens } = tabBar);",
    )
    source = source.replace(
        "export function BottomTabView(tabBar) {",
        "export function BottomTabView(tabBar) {\n  let react_native;",
    )
    source = source.replace(
        "react_native = react_native.Animated;",
        "react_native = react_native_namespace.Animated;",
    )
    source = source.replace(
        "react_native.StyleSheet.absoluteFill",
        "react_native_namespace.StyleSheet.absoluteFill",
    )
    modules[3388]["source"] = source
    modules[3388]["file"].write_text(source, encoding="utf-8")

    names = build_names(modules)
    imported_references = namespace_import_references(modules)
    output.mkdir(parents=True, exist_ok=True)
    unresolved = []
    import_count = require_count = global_alias_count = 0
    namespace_default_count = 0

    for mid, item in modules.items():
        source = item["source"]
        deps = set(item["deps"])

        # Reanimated's test-only matcher helper is statically reachable through
        # its barrel, but Jest is not part of the production app. Keep the
        # helper compatible with Jest's global expect while removing its
        # optional package requires from the Metro production graph.
        if mid == 1835:
            source = source.replace('require("expect")', "global.expect")
            source = source.replace('require("@jest/globals").expect', "global.expect")
            if 'require("expect")' in source or 'require("@jest/globals")' in source:
                raise RuntimeError("module 1835 still contains external Jest requires")

        # Hermes emits several namespace-style Metro imports as default imports.
        # If the target exports named values only, a true ESM default import would
        # be undefined. Rebind it as a namespace, but only when all references
        # are property access or namespace values (never convert callable defaults).
        namespace_defaults = 0

        def correct_default_import(match):
            nonlocal namespace_defaults
            indent, local_name, spec, id_text = match.groups()
            target = int(id_text)
            if target not in modules:
                raise RuntimeError("module " + str(mid) + " imports missing ID " + str(target))
            target_source = modules[target]["source"]
            if has_default_export(target_source):
                return match.group(0)
            import_start, import_end = match.span()
            reference_key = item["file"].name + "|" + str(match.start())
            other = [
                (offset, offset + len(local_name))
                for offset in imported_references.get(reference_key, [])
                if not (import_start <= offset < import_end)
            ]
            if not other:
                # Preserve module evaluation while dropping an unused default binding.
                namespace_defaults += 1
                return indent + 'import "' + spec + '" /* ' + str(target) + " */;"
            for occurrence_start, occurrence_end in other:
                tail = source[occurrence_end:]
                # Object-literal keys (for example { Bezier: Bezier.value })
                # are property names, not references to the imported binding.
                if re.match(r"\s*:", tail):
                    continue
                # A module specifier string can contain the same text as the
                # imported local binding (e.g. require("DEFAULT_BUFFER_SIZE")).
                # It is not a JavaScript variable reference and must not be
                # counted by this namespace-use validator.
                before = source[max(0, occurrence_start - 32):occurrence_start]
                if before.rstrip().endswith(('require("', "require('")):
                    continue
                tail = source[occurrence_end:]
                # Hermes worklet closure serialization can emit a bare
                # expression statement ("lib;") solely to retain a closure
                # binding. It has no runtime effect and is not namespace use.
                bare_expression_statement = (
                    re.match(r"\s*;", tail) is not None
                    and re.search(r"(?:^|[;{}])\s*$", before) is not None
                )
                if bare_expression_statement:
                    continue
                property_access = re.match(r"\s*(?:\.|\)\s*\.)", tail) is not None
                namespace_alias = (
                    re.search(
                        r"\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*$",
                        source[max(0, occurrence_start - 160):occurrence_start],
                    ) is not None
                    or (
                        re.search(r"=\s*$", source[max(0, occurrence_start - 96):occurrence_start]) is not None
                        and re.match(r"\s*;", source[occurrence_end:]) is not None
                    )
                )
                default_reexport = re.search(
                    r"\bexport\s+default\s*$",
                    source[max(0, occurrence_start - 64):occurrence_start],
                ) is not None
                wildcard_wrap = re.match(r"\s*\)", tail) is not None and re.search(
                    r"\b(?:_interopRequireWildcard|module_1)\s*\(\s*$",
                    source[max(0, occurrence_start - 128):occurrence_start],
                ) is not None
                # A named-only module may also be used as a namespace value
                # (for example passed to a registry, returned, or copied with
                # Object.assign). That is valid after converting to import * as.
                # Direct calls/construction and JSX component tags are not.
                direct_call = re.match(r"\s*\(", tail) is not None
                direct_construct = re.search(r"\bnew\s+$", before) is not None
                jsx_component = re.search(r"<\/?\s*$", before) is not None
                assignment_target = re.match(r"\s*(?:=|\+=|-=|\*=|/=|\+\+|--)", tail) is not None
                if (
                    not property_access
                    and not namespace_alias
                    and not default_reexport
                    and not wildcard_wrap
                    and (direct_call or direct_construct or jsx_component or assignment_target)
                ):
                    context = source[max(0, occurrence_start-180):min(len(source), occurrence_end+220)].replace("\\n", " ")
                    raise RuntimeError("module " + str(mid) + " uses named-only default import " + local_name + " as a callable, constructor, JSX component, or assignment target; offending use=" + repr(context))
            namespace_defaults += 1
            return indent + "import * as " + local_name + ' from "' + spec + '" /* ' + str(target) + " */;"

        import_targets = {
            spec: int(id_text)
            for _indent, _local, spec, id_text in DEFAULT_IMPORT_ID.findall(source)
        }
        source = DEFAULT_IMPORT_ID.sub(correct_default_import, source)
        namespace_default_count += namespace_defaults

        def import_replace(match):
            nonlocal import_count
            prefix, _spec, suffix, id_text = match.groups()
            target = int(id_text)
            if target not in modules:
                raise RuntimeError("module " + str(mid) + " imports missing ID " + str(target))
            import_count += 1
            return prefix + "./module_" + str(target) + suffix

        source = IMPORT_ID.sub(import_replace, source)

        def bare_import_replace(match):
            nonlocal import_count
            prefix, spec, suffix = match.groups()
            target = None
            direct = re.fullmatch(r"module_(\d+)", spec)
            if direct and int(direct.group(1)) in modules:
                target = int(direct.group(1))
            elif spec not in ("react", "react-native"):
                target = resolve_name(spec, deps, names, modules)
            if target is None:
                if spec.startswith("module_") and spec[7:].isdigit():
                    raise RuntimeError("module " + str(mid) + " imports absent " + spec)
                return match.group(0)
            import_count += 1
            return prefix + "./module_" + str(target) + suffix

        source = BARE_IMPORT.sub(bare_import_replace, source)

        def require_replace(match):
            nonlocal require_count
            _quote, name = match.groups()
            tail = source[match.end():]
            prop_match = re.match(r"\s*\.\s*([A-Za-z_$][\w$]*)", tail)
            property_name = prop_match.group(1) if prop_match else None
            target = import_targets.get(name)
            if target is None:
                target = resolve_name(name, deps, names, modules, property_name)
            if target is None:
                if name.startswith("module_") and name[7:].isdigit():
                    unresolved.append("module " + str(mid) + ": " + name)
                return match.group(0)
            require_count += 1
            return 'require("./module_' + str(target) + '")'

        source = REQUIRE.sub(require_replace, source)

        # Sentry's Node-only loaders contain runtime require(name) paths.
        # They are unreachable in React Native, but Metro rejects them anyway.
        if mid in (191, 449):
            source, patched = re.subn(
                r"function dynamicRequire\(require, arg1\)\s*\{\s*return require\.require\(arg1\);\s*\}",
                "function dynamicRequire() { return undefined; }",
                source,
                count=1,
            )
            if patched != 1 or "require.require(" in source:
                raise RuntimeError("module " + str(mid) + " still contains a dynamic Sentry loader")

        # The BirthdateInput decompilation reused require for its onChange
        # callback. Restore that callback and use the static module import.
        if mid == 3354:
            source, declared = re.subn(
                r"(^\s*let value;\s*$)",
                r"\1\n  let onChange;",
                source,
                count=1,
                flags=re.M,
            )
            source = source.replace("onChange: require } = arg0", "onChange } = arg0")
            source = source.replace(
                'require("./module_1355").formatDateToBirthdate',
                "BIRTHDATE_FORMAT.formatDateToBirthdate",
            )
            source = source.replace("require(result);", "onChange(result);")
            if declared != 1 or "onChange: require" in source or "require(result)" in source:
                raise RuntimeError("module 3354 BirthdateInput callback repair did not apply cleanly")
            if 'require("./module_1355")' in source:
                raise RuntimeError("module 3354 still dynamically resolves BIRTHDATE_FORMAT")

        source, removed = GLOBAL_REQUIRE_DECL.subn("", source)
        global_alias_count += removed
        source = source.replace("globalThis.__r", "require")
        (output / ("module_" + str(mid) + ".js")).write_text(source, encoding="utf-8")

    if unresolved:
        raise RuntimeError("unresolved module requires: " + repr(unresolved[:100]))

    bare_imports = []
    bare_requires = []
    for file in output.glob("module_*.js"):
        source = file.read_text(encoding="utf-8")
        for line in source.splitlines():
            match = re.match(r'^\s*(?:import\s+.+?\s+from|export\s+.+?\s+from)\s+["\']([^"\']+)["\']', line)
            if match:
                spec = match.group(1)
                if not spec.startswith(("./", "../")) and spec not in ("react", "react-native"):
                    bare_imports.append(file.name + ": " + spec)
        for match in REQUIRE.finditer(source):
            spec = match.group(2)
            if not spec.startswith(("./", "../")) and spec not in ("react", "react-native"):
                bare_requires.append(file.name + ": " + spec)
    if bare_imports or bare_requires:
        raise RuntimeError("unmapped internal references: " + repr((bare_imports[:50], bare_requires[:50])))

    # Metro requires a statically analyzable string literal. Dynamic require
    # arguments beginning with an identifier are forbidden after adapters run.
    dynamic_calls = []
    for file in output.glob("module_*.js"):
        source = file.read_text(encoding="utf-8")
        for match in re.finditer(r"\brequire\s*\(\s*[A-Za-z_$]", source):
            line = source[:match.start()].count("\n") + 1
            dynamic_calls.append(file.name + ":" + str(line))
    if dynamic_calls:
        raise RuntimeError("dynamic require() calls cannot be bundled by Metro: " + repr(dynamic_calls[:100]))
    # Hermes on the iOS 12 target lacks several Object static methods used by
    # the recovered application graph. This module must execute before module_0,
    # because MobX calls Object.entries during module initialization.
    polyfills = """// ES2017/ES2022 Object static-method compatibility for legacy Hermes.
if (!Object.entries) {
  Object.entries = function (value) {
    if (value == null) throw new TypeError("Cannot convert undefined or null to object");
    var object = Object(value);
    return Object.keys(object).map(function (key) { return [key, object[key]]; });
  };
}
if (!Object.values) {
  Object.values = function (value) {
    if (value == null) throw new TypeError("Cannot convert undefined or null to object");
    var object = Object(value);
    return Object.keys(object).map(function (key) { return object[key]; });
  };
}
if (!Object.fromEntries) {
  Object.fromEntries = function (iterable) {
    var result = {};
    for (var pair of iterable) {
      if (pair == null) throw new TypeError("Iterator value is not an entry object");
      Object.defineProperty(result, pair[0], {
        value: pair[1], enumerable: true, configurable: true, writable: true
      });
    }
    return result;
  };
}
if (!Object.hasOwn) {
  Object.hasOwn = function (object, property) {
    return Object.prototype.hasOwnProperty.call(Object(object), property);
  };
}
"""
    (output / "appstart-polyfills.js").write_text(polyfills, encoding="utf-8")
    (output / "appstart-entry.js").write_text(
        'import "./appstart-polyfills";\nimport "./module_0";\n',
        encoding="utf-8",
    )
    print("Recovered modules: " + str(len(modules)))
    print("Static imports mapped: " + str(import_count))
    print("Literal Metro requires mapped: " + str(require_count))
    print("globalThis.__r aliases removed: " + str(global_alias_count))
    print("Named-only default imports converted to namespace imports: " + str(namespace_default_count))
    print("Remaining external imports: react, react-native")
    print("Metro source directory: " + str(output))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("modules_dir", type=Path)
    parser.add_argument("output_dir", type=Path)
    args = parser.parse_args()
    modules = parse_modules(args.modules_dir)
    if args.output_dir.exists():
        shutil.rmtree(args.output_dir)
    convert(modules, args.output_dir)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("ERROR: " + str(exc), file=sys.stderr)
        sys.exit(1)
