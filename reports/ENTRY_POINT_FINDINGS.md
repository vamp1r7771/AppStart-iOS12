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


## Additional boot-path blockers confirmed from recovered modules

The first registered root also evaluates the initial loader dependency:
- Module `1274` imports `InitialLoader` (module `3443`).
- Module `3443` imports and renders `LottieView`.
- The recovered Lottie wrapper (module `3447`) uses `codegenNativeComponent` for the native view name `LottieAnimationView` and `codegenNativeCommands` for play/reset/pause/resume.

The RN 0.63.4 shell does not provide the modern Codegen surface expected by this wrapper. The initial loader therefore needs a legacy-compatible Lottie implementation: either an older `lottie-react-native` package/native manager that registers `LottieAnimationView`, or a small replacement view manager and JS wrapper using the legacy `requireNativeComponent` / `UIManager.dispatchViewManagerCommand` APIs. The app's splash loader is on the root path, so this cannot be deferred as an optional screen.

The recovered root component module `1275` also imports screenshot detection and clipboard helpers (modules `2698` and `2653`). The compatibility pod now registers `ScreenshotUtils` and `ClipboardUtils`. Module `1938` (text input mask) throws during evaluation if `NativeModules.RNTextInputMask` is absent; a limited fallback bridge is now registered, but it does not yet provide live caret-aware formatting while typing.

These are static module/call-site findings. They identify required compatibility work; they do not demonstrate a successful integrated launch.

The entry module also imports the random-values helper (module `1062`), whose native fallback explicitly calls `NativeModules.RNGetRandomValues.getRandomBase64(byteLength)` (or ExpoRandom). The compatibility pod now supplies `RNGetRandomValues` with `SecRandomCopyBytes`, returning base64-encoded secure bytes synchronously, matching that call site's contract.

The root component's first two dependency levels also include the `DeviceInfo` package (module `1139`). Its native wrapper (module `1142`) throws immediately if `NativeModules.RNDeviceInfo` is absent. The legacy shell now installs `react-native-device-info` 8.7.0; its podspec declares iOS 9.0 and provides the expected `RNDeviceInfo` native module. The recovered JS is newer than that native package, so newer device-info methods still need call-site validation before being considered fully supported.

The first app component also imports the modern screens stack (`RNSModalScreen`, `RNSScreenStack`) and safe-area context. The shell now includes legacy Paper-compatible `react-native-screens` 2.18.1 (documented for RN 0.60+) and `react-native-safe-area-context` 3.4.1, so the native view managers are present in the compatibility build. The recovered JS uses a newer screens API and still needs a source adapter before it can be run unchanged against these older packages.


## Legacy Lottie Paper adapter

The recovered Lottie wrapper in module `3447` registers `LottieAnimationView` through the newer NativeComponentRegistry path. The compatibility patcher `scripts/patch-legacy-lottie-component.py` switches that registration to the already-imported `codegenNativeComponent` helper, which resolves through the legacy `requireNativeComponent` path. The existing play/reset/pause/resume command exports are retained. This is a source-level adapter; it still requires the matching native Lottie 4.0.3 / lottie-ios 3.2.3 pods and a successful device build to verify runtime behavior.
