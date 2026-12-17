#!/usr/bin/env python3
"""Restore the tiny interop helper omitted by Hermes decompilation."""
from pathlib import Path
import argparse

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("modules_dir", type=Path)
    root = parser.parse_args().modules_dir
    path = root / "module_1.js"
    source = path.read_text()
    if "export default function _interopRequireDefault" in source:
        print("module_1 interop helper already restored.")
        return
    expected = "// Module ID: 1\n// Function ID: 86\n"
    if not source.startswith(expected):
        raise SystemExit("Unexpected module_1 header; refusing to overwrite.")
    source += """
// Reconstructed from Hermes function 86 / closure 87.
// Equivalent to Babel's _interopRequireDefault helper.
export default function _interopRequireDefault(value) {
  return value && value.__esModule ? value : { default: value };
}
"""
    path.write_text(source)
    print("Restored module_1 default interop helper.")

if __name__ == "__main__":
    main()
