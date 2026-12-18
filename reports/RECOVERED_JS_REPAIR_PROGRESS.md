# AppStart 1.31 — recovered JavaScript repair progress

Target: iPhone 5s (A7 arm64), iOS 12.5.7.

## Recovered module graph

The archived Hermes extraction contains 3,452 Metro modules. A local audit of the source headers confirmed:

- 3,452 unique module IDs.
- 15,284 dependency edges in the conservative static closure from entry module 0.
- 12,342 import statements with numeric module IDs checked after the new startup-path imports were added.
- Zero missing dependency IDs.
- Zero import references whose numeric ID is absent or missing from the owning module's dependency header.

This proves the extracted numeric dependency graph is internally complete. It does not prove that every module executes during startup or that the recovered JavaScript is semantically identical to the original.

## Applied source repairs

The current patch sequence makes these narrow, guarded corrections:

- 116 invalid yield expressions converted to await in 31 modules.
- Three malformed keyed JSX fragments restored.
- 59 async-wrapper assignments corrected in 31 modules. The decompiler had assigned an asyncToGenerator result to the helper variable while the returned closure called an uninitialized closure_* variable.
- 15 doubled NativeModules.NativeModules references corrected in the affected modules.
- Missing Babel-style _interopRequireWildcard helper restored in 543 modules.
- 119 obj.resume() placeholder branches removed in 51 modules, but only when AST scope analysis found no obj binding in the current or enclosing function. Bound and non-matching cases are preserved.
- A further 116 uninitialized _default* aliases repaired in 43 modules. Each changed read occurred before its first same-scope assignment, and the replacement was taken from a simple, explicit assignment such as module_1145.default, normal.default or isFocused.default. Six non-simple initializers and 12 non-property references were skipped.
- The active pipeline deliberately preserves closure_0(dependencyMap[index]) calls. Many are legitimate Metro require closures; a previous global rewrite prototype was removed rather than risk changing runtime behavior.

### Root component repairs

Hermes disassembly of function 12656 and nested closures was used to reconstruct module 1064:

- Restored the React2 JSX-runtime namespace from dependency 706.
- Restored explicit references to InitialComponent and InitialLoader from dependency 1274, including their props objects.
- Reconnected the class-constructor guard to _classCallCheck, the superclass call to _callSuper, and createRef to the imported React namespace.
- Captured the constructed React component instance as uiStore, removing two dangling decompiler assignments.
- Rebuilt the deep-link handler's static imports from Metro dependency indexes: analytics (1165), URL utilities (1316), MUtils (1319), app state (1152), request API (1083), error predicates (1161) and retry constants (1154). The root module no longer calls its async wrapper where a Metro module loader was intended.

### Device and native bridge repairs

Module 1152 was also checked against Hermes function 14101 and nested functions:

- App API/session setters now update the module's captured state rather than creating local shadow variables.
- The device-language regex reference is restored to re18.
- The Axios timeout predicate in module 1161 now reads the original error object, its code, message and request response text, as confirmed by Hermes function 14161.
- The URL parser's lost regex captures in module 1316 are reconnected: re2 for URL matching, re3 for query-string matching, and re4 for key/value parts.
- Optional Shopify FlashList references in modules 3030 and 2502 were resolved as optional fallbacks, removing the two remaining dynamic dependencyMap require calls that Metro cannot statically bundle.
- Module 2623's profile-ID recovery was rebuilt from Hermes functions 30539/30543, including native tracking ID preference, AsyncStorage persistence, and UUID v4 fallback. YandexMetrica module 1254 now captures the actual native YandexAppmetrica module and uses the real classCallCheck helper.
- App-start module 2622 was reconstructed from Hermes functions 30517-30537: CodePush sync/label, AB tests, Amplitude setup, AppMetrica profile binding, AppsFlyer/Singular initialization, store refresh sequence, hacked-device gate, reset/onboarding branch, one-time push-notification read, login/register gate and main-menu transition. The login result is module 2565 (`{canLogin,error}`); the main-menu transition is module 2618 (returns `main-menu`/`error`).
- The Metro preprocessor now repairs namespace-style default imports when their target has named exports only, provided every use is a property access; it refuses ambiguous or callable cases rather than emitting an undefined ESM default. BottomSheet retains its explicit error when a FlashList component is actually requested but the optional package is not installed.\n- Module 1319's MUtils Promise wrappers were reconstructed against Hermes functions 17898 and 17902; getM/setM now call the captured NativeModules.MUtils methods and return false when the bridge is unavailable. Module 2696's getInitialLink, clearInitialLink and getCurrentView wrappers were reconstructed against Hermes functions 30984, 30988 and 30994, including their original build-type/native-module guards.
- App activation module 1275 was further repaired against Hermes functions 17384 and 17386: its hidden-settings guard now reads module 1150 directly, and app-store synchronization calls the exported function from module 2563 instead of treating the runAndWait controller as a Metro module loader.
- The root component dependency map was checked against Hermes functions 17413-17444: 17 damaged `InitialComponent(dependencyMap[index])` references were replaced with imports for NavigationUtils, Task, Clipboard, UI icons, screenshot detection, MobX, Coachmarks, SafeArea, Gesture Handler, Bottom Sheet and MainNavigator. Bare `RN` references now resolve to the module-497 default export (not a namespace import).
- Hermes function 17438 also proves that `onEnterApp(flag, shouldResetData, resetDataStatus)` must run before initial scene selection; its awaited result is now bound to `tmp10`, the value passed to `Router.setCurrentScene`.
- React runtime module 706 no longer forwards the extracted React 19 transitional JSX runtime. It now adapts `jsx`/`jsxs` to `React.createElement` and `React.Fragment` from the selected runtime package; the rebundler must resolve that import to the shell's React version rather than include extracted React 19 module 16.
- The root component’s React Native facade bindings in module 1275 were restored from Hermes functions 17374, 17395, 17406 and 17409: Alert, Linking and InteractionManager now resolve through module 497; APP_BUILD_TYPE resolves through module 1076 (RNCConfig).
- AppAnalytics module 1165 was reconstructed against Hermes functions 14184-14246: React Native config reads, Yandex Metrica imports, Amplitude/AppsFlyer/Singular readiness flags, Amplitude Types methods, the flush flag setter, and the AppsFlyer UID Promise resolver are restored.
- Three additional obj.resume() placeholders in the session-end filter, Amplitude user-ID/reset methods, and AppsFlyer UID lookup were removed based on their generator bytecode; the resolver callback now closes over the Promise resolver instead of overwriting the outer async function.
- The AppsFlyer initialization result indexing was also corrected from awaiting the first array element to awaiting the initialization Promise and then reading element zero, matching Hermes function 14228.
- The first 59 calls in getFullDeviceInfo now read from DeviceInfo.default; the decompiler had placed their alias assignments after the object literal that used them.

The recovered wrappers are also reconnected to the native bridges for Device ID persist/reset, IDFA, VPN detection, cookie clearing, language persistence, MUtils, NavigationUtils, StoreUtils, splash hiding, clipboard reads, HTML report sharing, CodePush restart and app launching. These are source-level restorations; their complete native behavior still needs runtime verification.

## Local validation

On a fresh copy of the archived extraction, the repair sequence was reproduced locally:

- All 3,452 modules passed the TypeScript parser after the source repairs.
- The selected root, bridge, Reanimated and Lottie modules passed Node's module parser.
- The AppAnalytics 1165 patch was replayed from a clean extraction of the archived module; Node's module parser accepted the patched file, and the targeted unresolved closure references and all four obj.resume() placeholders were eliminated.
- MUtils module 1319 and NavigationUtils module 2696 patches were replayed on clean extracted sources and both passed Node's ES-module parser.
- The app-activation and React Native facade patches for module 1275 were replayed together from a clean extraction; TypeScript 5.8.3 parsed the resulting TSX module with zero parse diagnostics, and all targeted stale aliases were absent.
- The recovered module graph still had no missing numeric dependency references.
- A semantic contract checker was added for the root component and the DeviceInfo repairs; it is now part of the decompiler workflow.

This is source-level validation. It is not a rebuilt Metro bundle, native compilation, simulator launch or iPhone test.

## Remaining decompiler artifacts

A residual scan after the current local repair sequence reports:

- 77 obj.resume() references.
- 85 closure_2_1 references.
- 57 closure_2_2 references.
- 40 obj.return() references.

These are not all necessarily defects: some appear in valid helper/state-machine paths. They require call-site or disassembly analysis, not global replacement.

## Next required work

1. Continue tracing unresolved aliases on the true startup path, especially the root app component and its initial dependencies.
2. Reconstruct the Metro module-loader/import layer and produce a real JavaScript bundle for the selected legacy React Native runtime.
3. Resolve the Reanimated 3.19.5 startup contract and native dependencies for iOS 12.
4. Integrate the recovered app bundle with the legacy shell, compile arm64, inspect minimum OS and linked frameworks, then test on the iPhone 5s.

The decompiler workflow runs the source repairs, semantic contract checks and final syntax pass, including the additional module-1275 component and module-706 JSX compatibility repairs. The latest decompiler run #58 and IPA inspection run #222 both completed as failures before executing any step (the jobs expose no steps and no downloadable logs). The macOS build run #66 also failed without step output. These are runner-allocation/infrastructure failures, not compiler diagnostics. No current IPA build or device test has succeeded.
