# Reanimated / Worklets version findings — AppStart 1.31

## Confirmed from recovered Hermes modules

- Reanimated JavaScript version: **3.19.5**.
- Evidence: extracted Metro module **1699**, named `jsVersion`, exports `jsVersion = "3.19.5"`.
- Reanimated native module lookup: module **1688** calls `TurboModuleRegistry.get("ReanimatedModule")`.
- Worklets native module lookup: module **1689** calls `TurboModuleRegistry.get("WorkletsModule")`.
- Reanimated startup module **1668** calls `initializeUIRuntime(ReanimatedModule.ReanimatedModule)` while the Reanimated barrel is evaluated.
- Native wrapper modules **1685** and **1698** require the Worklets/Reanimated native proxies and throw if those proxies are not installed.
- Module **3138** contains an explicit feature branch for `Platform.constants.reactNativeVersion.minor >= 82`. This proves the bundle contains an RN 0.82+ compatibility path; it does **not** by itself prove the exact RN version used to build the IPA.

## Port implications

1. The original app is not using a plain legacy NativeModules-only Reanimated interface. Its JS expects ReanimatedModule and WorkletsModule through TurboModuleRegistry.
2. A fake module that merely returns an object, or a no-op Worklets shim, will fail when UI runtime initialization or worklet scheduling is reached.
3. Reanimated 3.19.5 must not be mechanically downgraded to Reanimated 2.x while keeping this recovered JS unchanged. The API and native initialization contracts differ.
4. The current RN 0.63.4 shell proves only that a basic arm64/iOS 12 React Native project can compile. It does not prove that this AppStart bundle can run in it.
5. The practical route is a source-level port: reconstruct/validate app JS, move it onto the selected iOS-12-compatible RN generation, and replace or adapt Reanimated/Worklets, gesture-handler and bottom-sheet dependencies as a matched set. The bundle must then be rebuilt with a compatible Metro/Hermes toolchain (or JSC if selected).

## Remaining unknowns

- Exact React Native version from the original binary.
- Exact native Worklets/Reanimated pod versions and their native compile-time configuration.
- Which Reanimated APIs are actually exercised on the initial screen versus optional screens.
- Whether the recovered JS can be reconstructed into valid source without manual repairs beyond the known parser errors.

These unknowns must be resolved before selecting replacement pod versions or claiming an integrated build.


## Confirmed hard startup failure without the Reanimated 3 JSI runtime

Recovered module `1668` evaluates `initializers.initializeUIRuntime(ReanimatedModule.ReanimatedModule)` immediately when the AppStart entry module imports the Reanimated barrel.

The native module wrapper is not a simple `NativeModules` lookup:
- module `1698` constructs `NativeReanimatedModule`;
- it requires `WorkletsModule`;
- it attempts `ReanimatedTurboModule.installTurboModule()`;
- if `NativeReanimatedModule.__reanimatedModuleProxy` remains undefined, it throws: `Native part of Reanimated doesn't seem to be initialized.`

A dummy proxy class exists in the recovered JS, but `createNativeReanimatedModule()` currently always constructs the native class and does not select that dummy. Consequently, adding an Objective-C module with the right name is not sufficient: Reanimated 3.19.5 requires its JSI runtime and Worklets integration. The shell currently pins Reanimated 2.2.4, so it cannot satisfy this JS contract unchanged.

The next viable paths are either:
1. port/build the matching Reanimated 3.19.5 + Worklets native JSI layer against an iOS-12-capable RN baseline; or
2. patch the recovered JS into a deliberate JS-driven fallback, selecting a dummy runtime and replacing UI-runtime hooks where required.

This is an entry-time blocker, before AppRegistry registration, not merely a missing animation feature later in the UI.


## JS-thread fallback prototype

A reproducible patcher now exists at `scripts/patch-reanimated-js-fallback.py`. It forces the recovered Worklets wrapper onto its JS implementation, makes shareable cloning identity-based, and selects the existing dummy Reanimated proxy with immediate JS-thread scheduling. The decompilation workflow now creates a separate `modules-js-fallback` copy and runs Node syntax checks on the three changed modules; the original extracted modules remain untouched.

The patch was also applied locally to the recovered module artifact. The three patched files passed Node's ES-module syntax check. This verifies the patch operation and syntax only; it does not prove that the entire AppStart dependency graph bundles or launches. Reanimated-driven interactions and animation performance will be degraded, and any APIs that require native view updates still need call-site testing.
