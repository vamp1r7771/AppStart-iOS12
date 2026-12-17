# AppStart 1.31 — recovered startup-path findings

Source: the private `appstart-decompiled-source-analysis` artifact from workflow run 50130500493. Findings below were checked against the extracted Metro module files, not inferred from framework names alone. The generated 15,284-edge graph is a conservative static over-approximation: Metro barrel modules expose many lazy getters, so graph membership alone does not prove that a module executes during startup.

## Startup registration

- Metro module `0` is named `ios-app`.
- It registers the React Native component `ios-app` through `AppRegistry.registerComponent`.
- The registered root component is the default export from module `1064`.
- Module `1064` is the application root component and imports React Native, React, and app module `1065`.

## A boot-critical blocker: Reanimated / Worklets

The entry module imports module `1668` and immediately calls `configureReanimatedLogger({ level: ReanimatedLogLevel.error, strict: true })`.

Module `1668` imports `ReanimatedModule` (module `1691`) and calls:

```js
initializers.initializeUIRuntime(ReanimatedModule.ReanimatedModule);
```

This happens while the app entry module is being evaluated, before `AppRegistry.registerComponent` completes. Therefore Reanimated/Worklets compatibility is not an optional screen-level cleanup: the current startup path expects the modern UI runtime to initialize at launch. Simply omitting Reanimated native modules or replacing their UI calls later will not be sufficient. The port must either provide a legacy-compatible adapter for the exact startup and animation APIs used, or remove/replace the Reanimated-dependent application code and its initialization path.

## Other startup-path observations

- The entry module imports Sentry initialization (module `2`) and configures it during startup.
- It imports date/time locale extensions (modules `1060` and `1061`).
- It imports the app root (module `1064`) and a random-values helper (module `1062`).
- Network logging is conditional on `CAN_SHOW_HIDDEN_SETTINGS`, so that path is not required for ordinary startup.
- The root app component and its transitive modules still need a separate pass for storage, navigation, networking and app-specific native bridge calls.

## Consequence for the iOS 12 port

1. Do not try to feed the original HBC v96 bundle to the legacy React Native shell. The recovered source must be normalized/transformed and rebundled with a Hermes/Metro toolchain compatible with the selected legacy runtime, or a compatible JavaScriptCore setup.
2. Resolve the Reanimated/Worklets startup dependency before expecting the root component to mount.
3. Implement and validate boot-critical app-specific bridges (storage, device identity, VPN state, navigation, cookies and splash) from their actual JS call sites.
4. Only then connect the recovered root component to the iOS 12 shell and audit the final arm64 binary for post-iOS-12 imports.

This report identifies concrete work from the recovered entry point. It does not claim the decompiler output is directly buildable or that a working IPA exists.


## First iOS 12 compatibility bridge implementation

A local CocoaPods package now exists at `compat/AppStartCompatibilityModules` and is attached to the RN 0.63.4 shell build.

Implemented in Objective-C for iOS 12:
- `DeviceUtils`: persist/read/reset a generated device ID and return IDFV.
- `LangUtils`: persist/read selected language.
- `CookiesUtils`: clear shared HTTP cookies and WKWebView website data.
- `VpnUtils`: detect common VPN interface names (`utun*`, `ppp*`, `ipsec*`, `tun*`).
- `MUtils`: simple boolean persisted state.
- `SplashUtils` and `NavigationUtils`: minimal method-presence stubs.

Important limitations:
- These are compatibility scaffolds, not verified replicas of the original proprietary native modules.
- The generated device ID uses NSUserDefaults, not Keychain; reinstall/reset behavior may differ from AppStart's original.
- VPN interface-name detection is heuristic and may miss certain VPN implementations.
- Navigation and splash methods currently do not reproduce the original native UI transitions.
- The bridge pod must compile and link in the macOS CI build before any of these modules can be considered build-validated.
