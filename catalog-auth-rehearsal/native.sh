#!/usr/bin/env bash
set -euo pipefail
: "${PB_ORIGINAL_SWIFT:?set the original iOS branch SharedCatalog.swift path}"
: "${PB_CUSTOM_SWIFT:?set the Custom iOS branch SharedCatalog.swift path}"
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/home"
for product in original custom; do
 if [ "$product" = original ]; then source="$PB_ORIGINAL_SWIFT"; else source="$PB_CUSTOM_SWIFT"; fi
 xcrun --sdk macosx swiftc -parse-as-library "$source" "$here/NativeAuthSmoke.swift" -o "$tmp/$product"
 HOME="$tmp/home" CFFIXED_USER_HOME="$tmp/home" "$tmp/$product" "$1" "$product"
done
