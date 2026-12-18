#!/usr/bin/env python3
"""Restore the missing Babel-style wildcard interop helper in extracted modules."""
from __future__ import annotations

from pathlib import Path
import argparse
import re
import sys

HELPER = r'''
// Restored Babel-style wildcard interop helper omitted by Hermes decompilation.
function _interopRequireWildcard(value) {
  if (value && value.__esModule) return value;
  if (value === null || (typeof value !== "object" && typeof value !== "function")) {
    return { default: value };
  }
  const result = {};
  for (const key of Object.keys(value)) {
    if (key === "default") continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor && (descriptor.get || descriptor.set)) {
      Object.defineProperty(result, key, descriptor);
    } else {
      result[key] = value[key];
    }
  }
  result.default = value;
  return result;
}
'''

USAGE = re.compile(r"\b_interopRequireWildcard\s*\(")
BINDING = re.compile(
    r"(?:\bfunction\s+_interopRequireWildcard\b|"
    r"\b(?:const|let|var)\s+_interopRequireWildcard\b|"
    r"\bimport\s+_interopRequireWildcard\b)"
)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("modules_dir", type=Path)
    args = parser.parse_args()
    root = args.modules_dir
    if not root.is_dir():
        print(f"module directory not found: {root}", file=sys.stderr)
        return 2

    added = 0
    already_bound = 0
    for path in sorted(root.glob("*.js")):
        source = path.read_text(encoding="utf-8", errors="replace")
        if not USAGE.search(source):
            continue
        if BINDING.search(source):
            already_bound += 1
            continue
        path.write_text(source.rstrip() + "\n" + HELPER.lstrip() + "\n", encoding="utf-8")
        added += 1

    if added == 0:
        print("No unbound _interopRequireWildcard helper references found.", file=sys.stderr)
        return 1

    print(
        "Restored _interopRequireWildcard in "
        f"{added} modules; already locally bound in {already_bound} modules."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
