# AppStart 1.31 native bridge call inventory

This inventory is derived from the recovered JavaScript module tree. It lists names and member calls observed in JS; it does not prove the implementation exists in the original binary or document native method argument types.

## App-specific bridges
- AppUtils: check, res, shareTextFile
- DeviceUtils: getDeviceId, getIDFV, getTrackingId, persistDeviceId, resetDeviceId
- EmulatorDetector: check
- IdfaUtils: getIdfa, getIdfaStatus, requestIdfaStatus (implemented for iOS 12 via AdSupport; iOS 12 has no per-app ATT prompt)
- ClipboardUtils: setString, getString (implemented with UIPasteboard)
- RNI18n: getLanguages, languages (implemented from NSLocale.preferredLanguages)
- RNVersionNumber: appVersion, buildVersion, bundleIdentifier (implemented from Info.plist)
- RNGetRandomValues: getRandomBase64 (implemented with SecRandomCopyBytes)
- RNTextInputMask: mask, unmask, setMask (fallback implemented; live native text-field formatting remains incomplete)
- ScreenshotUtils: SCREENSHOT_DETECTION_EVENT (implemented with UIApplicationUserDidTakeScreenshotNotification)
- LangUtils: used for language/device localization
- MUtils: resetM
- NavigationUtils: goToNativeView, resetCurrentView, stayInRnView
- SplashUtils: hideSplash
- StoreUtils: get, getAppleSubscription, getStorefrontState, permissionState, requestPermission
- VpnUtils: checkVPN
- CookiesUtils: cookie-related bridge
- ClipboardUtils: setString
- RNQrGenerator: detect, generate
- RNI18n: getLanguages, languages
- RNTextInputMask: mask, setMask, unmask
- RNVersionNumber: appVersion, buildVersion, bundleIdentifier

## Storage, networking and device packages
- AsyncStorage variants: PlatformLocalStorage, RNC_AsyncSQLiteDBStorage, RNCAsyncStorage, AsyncSQLiteDBStorage, AsyncLocalStorage
- RNCNetInfo
- RNDeviceInfo
- RNGetRandomValues / ExpoRandom
- RNCConfigModule
- RNCPushNotificationIOS
- JailMonkey
- RNFBUtilsModule
- ImagePicker
- RNCWebViewModule
- RNGestureHandlerModule
- RNCSafeAreaContext

## Analytics, attribution and diagnostics
- AmplitudeReactNative: createInstance
- AmplitudeReactNativeConnectivity: getNetworkConnectivityStatus
- RNAppsFlyer: multiple attribution, deep-link, event and consent methods
- PCAppsFlyer: purchase and transaction observer methods
- SingularBridge
- YandexAppmetrica
- RNSentry and Sentry on-draw reporter
- CodePush / CodePushDialog: update lifecycle, metadata, restart and user confirmation methods

## New-architecture / modern animation surface
- ReanimatedModule: configureProps, configureLayoutAnimationBatch, executeOnUIRuntimeSync, createWorkletRuntime, scheduleOnUI, scheduleOnRuntime, event and sensor registration, view-prop and layout-animation methods
- WorkletsModule: makeShareableClone
- Native view managers: RNCMaskedView, RNSpinkit, BVLinearGradient, RCTVideo, RNSentryOnDrawReporter, Apple sign-in buttons

## Port implications
The current bundle references TurboModuleRegistry and Worklets APIs. React Native 0.63-era bridge modules do not expose these interfaces. The port therefore needs either:
1. JS adapters that route the required subset through the legacy NativeModules bridge, plus replacement packages compiled for iOS 12; or
2. replacement UI/animation implementations that remove dependencies on modern Reanimated/Worklets.

App-specific methods should be reconstructed from their call sites, then implemented in Objective-C/Objective-C++ or Swift constrained to iOS 12 APIs. Optional analytics and diagnostics are candidates for temporary no-op adapters during the first bootable build.

## Additional method-level call-site evidence

The following method names were verified in the recovered Metro modules. This is a JS call-site inventory; native argument types, return types and side effects still need confirmation against the original native binary or runtime behavior.

| Native module | Recovered methods | Example call-site modules |
|---|---|---|
| AppUtils | `check`, `res`, `shareTextFile` | 1368, 2651, 2652 |
| DeviceUtils | `getDeviceId`, `persistDeviceId`, `resetDeviceId`, `getIDFV`, `getTrackingId` | 1306, 1311, 1320, 1357, 2623 |
| StoreUtils | `get`, `getStorefrontState`, `getAppleSubscription`, `requestPermission`, `permissionState` | 1370 |
| NavigationUtils | `goToNativeView`, `stayInRnView`, `resetCurrentView` | 2696 |
| VpnUtils | `checkVPN` | 1159 |
| CookiesUtils | `clearAllCookies` | 1163 |
| IdfaUtils | `getIdfa`, `getIdfaStatus`, `requestIdfaStatus` | 1308 |
| EmulatorDetector | `check` | 1152 |
| IdfaUtils | `getIdfa`, `getIdfaStatus`, `requestIdfaStatus` | 1308, 1305 |
| LangUtils | `persistLanguage` (guarded call site); `getPersistedLanguage` is referenced through a persisted-language path | 1371 |
| MUtils | `resetM`, `getM`, `setM` | 1319 |
| SplashUtils | `hideSplash` | 3450 |

### Porting priority

1. **Boot and session essentials:** `DeviceUtils`, `NavigationUtils`, `SplashUtils`, `VpnUtils`, `CookiesUtils`, and language persistence.
2. **Application functionality:** `StoreUtils`, `AppUtils`, QR generation, clipboard and screenshot bridges.
3. **Can be stubbed temporarily only if guarded by JS:** attribution/IDFA, emulator detection and analytics. Confirm each call path before stubbing.

Do not implement these as empty no-op modules blindly. Several calls return values used by login, device identity, storefront selection or navigation; incorrect defaults can prevent the app from functioning even if the process launches.

## IDFA bridge implementation note

The compatibility pod now includes IdfaUtils backed by AdSupport. On iOS 12, getIdfa returns the advertising identifier only when the system-wide Limit Ad Tracking setting permits it; getIdfaStatus and requestIdfaStatus report allowed/denied from that same system setting. iOS 12 does not provide the per-app App Tracking Transparency prompt introduced in iOS 14, so requestIdfaStatus intentionally does not fabricate a prompt or authorization. This implementation still requires the macOS build to confirm the framework linkage and method export.


## Additional bridge implementations

The compatibility pod also now implements:
- `ClipboardUtils` using `UIPasteboard` (`setString` and Promise-based `getString`).
- `RNI18n` using `NSLocale preferredLanguages` for both exported `languages` and `getLanguages`.
- `RNVersionNumber` using the app's `Info.plist` version, build and bundle identifier.
- `RNGetRandomValues` using `SecRandomCopyBytes` and base64 encoding, for the app's cryptographic random-values polyfill.
- `AppUtils.res` reloads the RN bridge, and `AppUtils.shareTextFile` writes the HTML report to a temporary file and presents the iOS share sheet.
- `AppUtils.check` now attempts to launch the requested installed bundle ID through the dynamically resolved iOS 12 `LSApplicationWorkspace` API on the main thread; it returns `false` when the workspace, app proxy, or launch selector is unavailable. This private LaunchServices call still needs an on-device jailbreak test.
- `ScreenshotUtils` as an `RCTEventEmitter`, forwarding `UIApplicationUserDidTakeScreenshotNotification` as `SCREENSHOT_DETECTION_EVENT`.

The RNTextInputMask fallback implements Promise-based formatting/extraction for common digit, letter and alphanumeric mask tokens and registers setMask so the JS wrapper does not fail at module lookup. Its setMask method does not yet attach the upstream caret-aware UITextField delegate, so live formatting while typing remains incomplete.

These additions are source-level implementations. They remain pending a successful CI compile because recent GitHub Actions jobs have failed before runner assignment (GitHub job metadata reports runner_id 0 and no executed steps).

The `StoreUtils` storefront lookup now falls back to the device locale's country code and persists an explicitly selected active store in `NSUserDefaults`. Apple subscription and permission methods remain placeholders pending the purchase-flow API contract.

The `EmulatorDetector.check` fallback now reports simulator status using `TARGET_OS_SIMULATOR` instead of hard-coding false. The legacy build workflow also no longer tries to install `lottie-ios` as an npm package; Lottie iOS is resolved through CocoaPods from the React Native Lottie podspec.


## QR bridge implementation

RNQrGenerator.generate now uses Core Image's CIQRCodeGenerator to create PNG QR images, returning a temporary-file URI (and PNG base64 data). RNQrGenerator.detect uses CIDetectorTypeQRCode to decode QR payloads from base64 images or local file URIs. Both APIs use the callback shape recovered from the JS wrapper. Remote image URLs are not downloaded by this fallback. The bridge requires CoreImage and still needs a successful device build/runtime test.


## Navigation bridge fallback

NavigationUtils no longer discards all state-changing calls: goToNativeView records NATIVE_VIEW, stayInRnView and resetCurrentView restore RN_VIEW, getCurrentView reports the stored state, and clearInitialLink clears the stored link. This is a bridge-level state fallback only; the repository still has no recovered native host-view controller or AppDelegate URL-ingress integration, so it does not itself present a native screen or capture launch URLs.
