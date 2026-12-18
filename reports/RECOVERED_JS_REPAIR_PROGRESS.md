# AppStart 1.31 — recovered JavaScript repair progress

Target: iPhone 5s (A7 arm64), iOS 12.5.7.

## Recovered module graph

The archived Hermes extraction contains 3,452 Metro modules. A graph integrity pass confirms:

- 3,452 unique module IDs.
- 15,284 dependency edges in the static closure from entry module 0.
- 12,334 import statements with numeric module IDs checked.
- Zero missing dependency IDs.
- Zero imports whose numeric ID is absent or omitted from the owning module's dependency header.

This proves that the extraction's numeric module graph is internally complete. It does not prove that the decompiled functions are semantically correct or that the graph's full conservative closure executes during startup.

## Applied source repairs

The local repair pipeline now makes these deterministic corrections:

- 116 invalid `yield` expressions converted to `await` in 31 modules.
- Three malformed keyed JSX fragments restored. The root module 1064 now binds its recovered JSX runtime alias to dependency 706 (the `jsx`/`jsxs`/`Fragment` runtime wrapper).
- 59 async-wrapper assignments corrected in 31 modules. In each case the decompiler assigned an `asyncToGenerator` result to the helper variable even though the returned function called an uninitialized `closure_*` variable.
- Fifteen doubled `NativeModules.NativeModules.*` lookups redirected to the React Native namespace in the matching modules.
- AppStart wrapper contracts reconnected to the existing native bridges:
  - Device ID persistence and reset.
  - IDFA value/status/request.
  - VPN detection and cookie clearing.
  - Language persistence and MUtils state.
  - Navigation initial-link and current-view methods.
  - Storefront access and active-store selection.
  - Splash hiding, clipboard reads, and HTML report sharing.
  - RNCConfigModule APP_SECRET and the installed store-switcher scan.

The existing JS-thread Reanimated fallback and legacy Lottie registration patch are also applied to a separate `modules-js-fallback` tree. The original extracted modules remain untouched.

## Local validation

On a fresh copy of the archived extraction, the full patch sequence completed. The TypeScript parser accepted all 3,452 modules after repair. Node's module parser also accepted the selected boot/native-bridge modules, including modules 0's core dependencies, StoreUtils, IDFA, VPN, cookies, language, navigation, Reanimated and Lottie.

This remains source-level validation. It is not a Metro bundle, native compilation, simulator launch or device test.

## Remaining decompiler artifacts

A residual scan after the current patch sequence still finds:

- 199 `obj.resume()` references in 86 modules.
- 82 `closure_2_2` references in 36 modules.
- 40 `obj.return()` references in 25 modules.
- Six `closure_2_1` references in four modules.

These need call-site/function-level reconstruction. They must not be replaced globally: many appear in async state machines and Sentry internals, where blindly removing them could change behavior. A guarded AST pass now removes 119 `obj.resume()` branches only when `obj` is not declared in the current or enclosing function scope.

## Next required work

1. Trace and repair the remaining startup-path and app-store/session state methods, prioritizing modules imported by the registered root component.
2. Build a real module transformer/Metro bundle from the repaired source; syntax validity alone is not enough.
3. Resolve the Reanimated 3.19.5 startup contract and native dependencies for the chosen iOS 12 runtime.
4. Integrate the app bundle with the legacy native shell, compile arm64, inspect minimum OS and linked frameworks, then test on the iPhone 5s.

The decompiler workflow has been updated to run these checks and repairs. GitHub Actions attempts for both the macOS build and the decompiler pipeline have repeatedly failed before their first step with `runner_id: 0`; this is a runner allocation failure, not a source or compiler diagnostic.
