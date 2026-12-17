#!/usr/bin/env python3
"""Static contract check for AppStart's iOS 12 React Native bridge."""
from pathlib import Path
import re
import sys

source = Path("compat/AppStartCompatibilityModules/AppStartCompatibilityModules.m").read_text(encoding="utf-8")
required = {
    "DeviceUtils": {"getDeviceId", "persistDeviceId", "resetDeviceId", "getIDFV", "getTrackingId"},
    "IdfaUtils": {"getIdfa", "getIdfaStatus", "requestIdfaStatus"},
    "VpnUtils": {"checkVPN"},
    "CookiesUtils": {"clearAllCookies"},
    "LangUtils": {"getPersistedLanguage", "persistLanguage"},
    "MUtils": {"getM", "setM", "resetM"},
    "SplashUtils": {"hideSplash"},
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
    "RNQrGenerator": {"generate", "detect"},
}
errors = []
for module, methods in required.items():
    pattern = r"@implementation\s+\w+\s+RCT_EXPORT_MODULE\(" + re.escape(module) + r"\)(.*?)(?=\n@implementation|\Z)"
    match = re.search(pattern, source, re.S)
    if not match:
        errors.append(f"module not registered: {module}")
        continue
    body = match.group(1)
    for method in sorted(methods):
        if method == "SCREENSHOT_DETECTION_EVENT":
            if method not in body and method not in source:
                errors.append(f"{module}: event not declared: {method}")
        elif not re.search(r"\b" + re.escape(method) + r"\b", body):
            errors.append(f"{module}: missing method export/implementation: {method}")

# Guard against the previous NavigationUtils placeholder implementation. Merely
# exporting the selectors is insufficient: AppStart reads the state back from JS.
navigation = re.search(
    r"@implementation\\s+\\w+\\s+RCT_EXPORT_MODULE\\(NavigationUtils\\)(.*?)(?=\\n@implementation|\\Z)",
    source,
    re.S,
)
if navigation:
    body = navigation.group(1)
    for token, description in (
        ("ASNavigationViewKey", "persistent current-view key"),
        ("ASNavigationInitialLinkKey", "initial-link key"),
        ("setObject:@\\"NATIVE_VIEW\\" forKey:ASNavigationViewKey", "native-view state write"),
        ("setObject:@\\"RN_VIEW\\" forKey:ASNavigationViewKey", "RN-view state write"),
        ("stringForKey:ASNavigationViewKey", "current-view state read"),
        ("removeObjectForKey:ASNavigationInitialLinkKey", "initial-link clearing"),
    ):
        if token not in body and token not in source:
            errors.append(f"NavigationUtils: missing {description}")

# QR callbacks are part of the recovered JS contract, not Promise methods.
qr = re.search(
    r"@implementation\\s+\\w+\\s+RCT_EXPORT_MODULE\\(RNQrGenerator\\)(.*?)(?=\\n@implementation|\\Z)",
    source,
    re.S,
)
if qr:
    body = qr.group(1)
    for selector in ("generate:(NSDictionary *)options", "detect:(NSDictionary *)options"):
        if selector not in body:
            errors.append(f"RNQrGenerator: callback selector mismatch: {selector}")

podspec = Path("compat/AppStartCompatibilityModules/AppStartCompatibilityModules.podspec").read_text()
if not re.search(r":ios,\s*['\"]12\.0['\"]", podspec):
    errors.append("compatibility pod deployment target is not iOS 12.0")

if errors:
    print("Native bridge contract: FAILED")
    for error in errors:
        print(" - " + error)
    sys.exit(1)
print(f"Native bridge contract: OK ({len(required)} modules checked)")
print("NOTE: static export presence is not proof of runtime correctness; see NATIVE_BRIDGE_INVENTORY.md for known fallbacks.")
