# AppStart 1.31 native bridge call inventory

This inventory is derived from the recovered JavaScript module tree. It lists names and member calls observed in JS; it does not prove the implementation exists in the original binary or document native method argument types.

## App-specific bridges
- AppUtils: check, res, shareTextFile
- DeviceUtils: getDeviceId, getIDFV, getTrackingId, persistDeviceId, resetDeviceId
- EmulatorDetector: check
- IdfaUtils: referenced from the app's device/privacy utility flow
- LangUtils: used for language/device localization
- MUtils: resetM
- NavigationUtils: goToNativeView, resetCurrentView, stayInRnView
- SplashUtils: hideSplash
- StoreUtils: get, getAppleSubscription, getStorefrontState, permissionState, requestPermission
- VpnUtils: checkVPN
- CookiesUtils: cookie-related bridge
- ClipboardUtils: setString
- ScreenshotUtils: screenshot event bridge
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
