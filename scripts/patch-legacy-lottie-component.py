#!/usr/bin/env python3
"""Patch modern Lottie component registration to the legacy Paper path."""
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
    path = root / "module_3447.js"
    source = path.read_text()
    source = replace_once(
        source,
        'export default get.get("LottieAnimationView", () => obj);',
        'export default codegenNativeComponent.default("LottieAnimationView");',
        "Lottie legacy native component registration",
    )
    path.write_text(source)
    print("LottieAnimationView now uses the legacy requireNativeComponent path.")

if __name__ == "__main__":
    main()
