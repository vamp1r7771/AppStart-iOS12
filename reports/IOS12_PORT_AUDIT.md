# AppStart 1.31 — iPhone 5s / iOS 12 audit

## Hermes recovery: SUCCESS
- Input bundle: Hermes bytecode v96.
- Functions: 35,011; strings: 42,422.
- Metro modules recovered: 3,452.
- Decompiled JS: 426,783 lines / about 15.9 MiB.
- Disassembly: about 31.3 MB.
- Decompiler: hermes-decomp 0.2.4.
- info, disasm, decompile, extract and dump all completed with exit code 0.
- GitHub Actions artifact: appstart-decompiled-source-analysis (run 50092517679).

This is reconstructed JavaScript, not yet a runnable iOS 12 app. Recovered source may contain imperfect variable names or expressions and requires validation.

### Runtime compatibility finding
- HBC v96 is not executable by the Hermes runtime bundled with the RN 0.63.4 shell. The recovered bytecode must not be copied into that shell.
- The recovered bundle contains code paths checking `Platform.constants.reactNativeVersion.minor >= 82`, indicating it was authored against a much newer React Native API surface (or deliberately supports that generation).
- Therefore the RN 0.63.4 shell is only a toolchain proof. The real port requires rebuilding the recovered JavaScript with a Hermes compiler matching the selected iOS-12-capable RN runtime, then resolving API differences in the recovered source.
- Do not treat the current Objective-C bridge classes as complete replacements: several methods are safe fallbacks only, and StoreKit, file sharing, app launching, and real navigation behavior remain unsupported.


## Target and binary constraints
- Device: iPhone 5s, A7, arm64.
- OS: iOS 12.5.7.
- Bundle: com.appstart.ios, version 1.31.
- MinimumOSVersion: 15.5.
- Main executable: arm64, LC_BUILD_VERSION minos 15.5, SDK 26.4.
- Hermes framework: arm64, minos 15.1, SDK 18.2.
- Both binaries include modern dyld metadata: LC_DYLD_CHAINED_FIXUPS and LC_DYLD_EXPORTS_TRIE.

The arm64 architecture matches A7. The deployment target, modern runtime and framework dependencies do not.

## Native dependencies requiring replacement or compatibility work
The main executable has strong dependencies on newer Apple frameworks, including AVFAudio, AppTrackingTransparency, AuthenticationServices, PhotosUI and MetricKit. Other modern frameworks are weak-linked, including Combine, SwiftUI, CryptoKit and Network. Weak linking does not make calls to unavailable APIs safe.

The executable also links many Swift runtime libraries, including libswift_Concurrency. The iOS 12 build must avoid strong imports of post-iOS-12 frameworks and unavailable runtime symbols.

## Recovered application logic
The bundle contains modules for:
- API/OAuth client (apiCall)
- UserStore, BalanceStore, OffersStore and BalanceHistoryStore
- Offer execution, offer details and offer status
- Withdrawals and payment providers
- Profile, account confirmation, promo codes and Apple sign-in
- Device, VPN, app, store, navigation and splash-screen utilities

## Native bridge surface found in JavaScript
AmplitudeReactNative, AmplitudeReactNativeConnectivity, AppUtils, AsyncLocalStorage, AsyncSQLiteDBStorage, ClipboardUtils, CodePush, CodePushDialog, CookiesUtils, DeviceUtils, EmulatorDetector, ExpoRandom, IdfaUtils, ImagePicker, JailMonkey, LangUtils, MUtils, NativeUnimoduleProxy, NavigationUtils, PCAppsFlyer, PlatformConstants, PlatformLocalStorage, RNAppleAuthModule, RNAppsFlyer, RNCAsyncStorage, RNCConfigModule, RNCNetInfo, RNCPushNotificationIOS, RNCSafeAreaContext, RNCWebViewModule, RNDeviceInfo, RNFBUtilsModule, RNGestureHandlerModule, RNGetRandomValues, RNI18n, RNQrGenerator, RNSentry, RNTextInputMask, RNVersionNumber, ReanimatedModule, ScreenshotUtils, SettingsManager, SingularBridge, SplashUtils, StoreUtils, VideoManager, VpnUtils, WorkletsModule and YandexAppmetrica.

Native view managers also include RNCMaskedView, RNSpinkit, BVLinearGradient, RCTVideo, RNSentryOnDrawReporter, and Apple sign-in buttons.

## Port strategy
1. Use the recovered Metro modules as the reference for application behavior.
2. Establish a legacy React Native iOS shell with an iOS 12 deployment target and arm64 support.
3. Rebuild the JS bundle using a Hermes/Metro version compatible with that runtime; do not ship HBC v96 to the old runtime.
4. Replace TurboModule / Worklets / modern Reanimated dependencies with legacy bridge-compatible implementations.
5. Reimplement app-specific native modules against iOS 12 APIs; analytics and diagnostics can be stubbed first.
6. Port and validate screens and business logic module-by-module.
7. Audit the resulting Mach-O for strong imports of unavailable frameworks, then package and test on a real iPhone 5s.

## Status
- [x] Legacy React Native 0.63.4 shell successfully compiled for arm64 with iOS 12.0 deployment target in GitHub Actions run 50127817084. This validates the toolchain/shell only; the AppStart JS and native bridge are not integrated.\n- [x] Entry-point dependency graph generated in run 50130500493 (3,452 extracted modules; 15,284 dependency edges).\n- [x] Startup-path findings documented in `reports/ENTRY_POINT_FINDINGS.md`.\n- [x] IPA and Mach-O inventory
- [x] HBC 96 identification
- [x] JS decompilation
- [x] 3,452 Metro modules extracted
- [x] Initial native bridge inventory
- [x] Legacy React Native shell (RN 0.63.4, arm64, deployment target iOS 12.0; build-only validation)
- [x] Initial iOS 12 native bridge scaffolds (DeviceUtils, VpnUtils, CookiesUtils, LangUtils, MUtils, SplashUtils, NavigationUtils; AppUtils/StoreUtils/EmulatorDetector fallbacks only)
- [ ] Complete native bridge replacements
- [ ] iOS 12 arm64 build
- [ ] IPA installation and device test

No working iOS 12 IPA has been produced yet.
