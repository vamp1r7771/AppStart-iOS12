#!/usr/bin/env bash
set -euo pipefail
if [[ ! -f input/AppStart.ipa ]]; then
  echo "Missing input/AppStart.ipa" >&2
  exit 2
fi
echo "IPA SHA256:"
shasum -a 256 input/AppStart.ipa
