#!/usr/bin/env python3
"""Static contract check for AppStart's iOS 12 React Native bridge.

This does not prove runtime behavior; it catches missing module registrations and
method exports before spending time on CocoaPods/Xcode.
"""
from pathlib import Path
import re
import sys

source_path = Path("compat/AppStartCompatibilityModules/AppStartCompatibilityModules.m")
source = source_path.read_text(encoding="utf-8")

# Module names are the public JS-facing names, not Objective-C class names.
required = {
    "DeviceUtils": {"getDeviceId", "persistDeviceId", "resetDeviceId", "getIDFV", "getTrackingId"},
    "IdfaUtils": {"getIdfa", "getIdfaStatus", "requestIdfaStatus"},
    "VpnUtils": {"checkVPN"},
    "CookiesUtils": {"clearAllCookies"},
    "LangUtils": {"getPersistedLanguage", "persistLanguage"},
    "MUtils": {"getM", "setM", "resetM"},
    "NavigationUtils": {"goToNativeView", "stayInRnView", "resetCurrentView", "getCurrentView", "getInitialLink", "clearInitialLink"},
    "AppUtils": {"res", "check", "shareTextFile"},
    "StoreUtils": {"get", "getStorefrontState", "setActiveStore", "getAppleSubscription", "requestPermission", "permissionState"},
    "EmulatorDetector": {"check"},
    "ClipboardUtils": {"setString", "getString"},
    "RNI18n": {"getLanguages"},
    "RNVersionNumber": set(),
    "ScreenshotUtils": {"SCREENSHOT_DETECTION_EVENT"},
    "RNTextInputMask": {"mask", "unmask", "setMask"},
    "RNGetRandomValues": {"getRandomBase64"},
}

errors = []
for module, methods in required.items():
    match = re.search(r"@implementation\\s+\\w+\\s+RCT_EXPORT_MODULE\\(" + re.escape(module) + r"\\)(.*?)(?=\\n@implementation|\\Z)", source, re.S)
    if not match:
        errors.append(f"module not registered: {module}")
        continue
    body = match.group(1)
    for method in sorted(methods):
        if method == "SCREENSHOT_DETECTION_EVENT":
            if method not in body and method not in source:
                errors.append(f"{module}: event not declared: {method}")
        elif not re.search(r"\\b" + re.escape(method) + r"\\b", body):
            errors.append(f"{module}: missing method export/implementation: {method}")

# Ensure the compatibility pod remains pinned to the device's minimum OS.
podspec = Path("compat/AppStartCompatibilityModules/AppStartCompatibilityModules.podspec").read_text()
if not re.search(r":ios,\\s*['\"]12\\.0['\"]", podspec):
    errors.append("compatibility pod deployment target is not iOS 12.0")

if errors:
    print("Native bridge contract: FAILED")
    for error in errors:
        print(" - " + error)
    sys.exit(1)

print(f"Native bridge contract: OK ({len(required)} modules checked)")
print("NOTE: static export presence is not proof of runtime correctness; see NATIVE_BRIDGE_INVENTORY.md for known fallbacks.")
