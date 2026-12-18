#!/usr/bin/env python3
"""Validate the recovered Hermes/Metro module inventory and dependency IDs."""
from __future__ import annotations

from collections import Counter, deque
from pathlib import Path
import argparse
import json
import re
import sys


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("modules_dir", type=Path)
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()
    root = args.modules_dir
    if not root.is_dir():
        print(f"module directory not found: {root}", file=sys.stderr)
        return 2

    modules: dict[int, dict] = {}
    duplicates: list[tuple[int, str, str]] = []
    for path in sorted(root.glob("*.js")):
        source = path.read_text(encoding="utf-8", errors="replace")
        match = re.search(r"^// Module ID: (\d+)\s*$", source, re.M)
        if not match:
            continue
        module_id = int(match.group(1))
        if module_id in modules:
            duplicates.append((module_id, modules[module_id]["file"], path.name))
            continue
        dependency_match = re.search(r"^// Dependencies: \[([^]]*)\]\s*$", source, re.M)
        dependencies = [int(x) for x in re.findall(r"\d+", dependency_match.group(1))] if dependency_match else []
        name_match = re.search(r"^// Name: (.+)$", source, re.M)
        exports_match = re.search(r"^// Exports: (.*)$", source, re.M)
        imports = [
            {"source": item.group(1), "id": int(item.group(2))}
            for item in re.finditer(r"\bfrom\s+[\"']([^\"']+)[\"']\s*/\*\s*(\d+)\s*\*/", source)
        ]
        modules[module_id] = {
            "id": module_id,
            "file": path.name,
            "name": name_match.group(1).strip() if name_match else path.stem,
            "dependencies": dependencies,
            "exports": [x.strip() for x in exports_match.group(1).split(",")] if exports_match else [],
            "imports": imports,
            "source_bytes": len(source.encode("utf-8")),
        }

    errors: list[str] = []
    if duplicates:
        errors.extend(f"duplicate module ID {mid}: {left} and {right}" for mid, left, right in duplicates)
    if 0 not in modules:
        errors.append("entry module 0 (ios-app) is missing")

    missing_dependencies = []
    invalid_imports = []
    for module_id, item in modules.items():
        declared = set(item["dependencies"])
        for dependency in item["dependencies"]:
            if dependency not in modules:
                missing_dependencies.append((module_id, dependency))
        for imported in item["imports"]:
            dependency = imported["id"]
            if dependency not in modules:
                invalid_imports.append((module_id, imported["source"], dependency, "module is missing"))
            elif dependency not in declared:
                invalid_imports.append((module_id, imported["source"], dependency, "not listed in dependency header"))

    errors.extend(f"module {module_id} references absent dependency ID {dependency}" for module_id, dependency in missing_dependencies)
    errors.extend(f"module {module_id} import {source} ({dependency}) {reason}" for module_id, source, dependency, reason in invalid_imports)

    reachable: set[int] = set()
    queue = deque([0]) if 0 in modules else deque()
    reachable_edges = 0
    while queue:
        module_id = queue.popleft()
        if module_id in reachable or module_id not in modules:
            continue
        reachable.add(module_id)
        for dependency in modules[module_id]["dependencies"]:
            reachable_edges += 1
            if dependency not in reachable:
                queue.append(dependency)

    # Guard the two already-confirmed boot-time imports against accidental loss.
    if 0 in modules:
        for required in sorted({1064, 1668} - set(modules[0]["dependencies"])):
            errors.append(f"entry module 0 no longer declares expected boot dependency {required}")

    name_counts = Counter(item["name"] for item in modules.values())
    summary = {
        "module_count": len(modules),
        "reachable_from_entry": len(reachable),
        "dependency_edges_in_reachable_graph": reachable_edges,
        "import_edges_with_numeric_ids": sum(len(item["imports"]) for item in modules.values()),
        "missing_dependency_references": len(missing_dependencies),
        "invalid_import_edges": len(invalid_imports),
        "duplicate_module_ids": len(duplicates),
        "duplicate_module_names": sum(1 for count in name_counts.values() if count > 1),
        "unreachable_module_ids": sorted(set(modules) - reachable),
        "boot_modules": {
            str(module_id): modules[module_id]["name"]
            for module_id in (0, 1064, 1668, 3443, 3447, 1683, 1684, 1698)
            if module_id in modules
        },
    }
    manifest = {"summary": summary, "modules": [modules[module_id] for module_id in sorted(modules)]}
    report = [
        "# Recovered Metro module graph validation",
        "",
        f"- Module files parsed: {summary['module_count']}",
        f"- Reachable from entry module 0: {summary['reachable_from_entry']}",
        f"- Dependency edges in entry closure: {summary['dependency_edges_in_reachable_graph']}",
        f"- Imports with numeric module IDs checked: {summary['import_edges_with_numeric_ids']}",
        f"- Missing dependency references: {summary['missing_dependency_references']}",
        f"- Invalid import edges: {summary['invalid_import_edges']}",
        f"- Duplicate module IDs: {summary['duplicate_module_ids']}",
        f"- Duplicate module names: {summary['duplicate_module_names']}",
        "",
        "## Boot modules",
        "",
    ]
    report.extend(f"- `{module_id}` — `{name}`" for module_id, name in summary["boot_modules"].items())
    report.extend([
        "",
        "## Interpretation",
        "",
        "This validates the recovered module inventory and numeric dependency references only. Dependency headers are a conservative Metro closure and do not establish runtime evaluation order. The decompiler output still needs semantic repair and bundling; this report is not a runnable JavaScript bundle or an app build.",
        "",
    ])

    output = args.out or root.parent
    output.mkdir(parents=True, exist_ok=True)
    (output / "recovered-module-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    (output / "RECOVERED_MODULE_GRAPH_VALIDATION.md").write_text("\n".join(report), encoding="utf-8")
    print("\n".join(report))

    if errors:
        print("\nERRORS:", file=sys.stderr)
        for error in errors[:100]:
            print(f"- {error}", file=sys.stderr)
        if len(errors) > 100:
            print(f"... and {len(errors) - 100} more", file=sys.stderr)
        return 1
    if summary["reachable_from_entry"] != summary["module_count"]:
        print("warning: some extracted modules are outside the entry dependency closure", file=sys.stderr)
    print("Module graph integrity: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
