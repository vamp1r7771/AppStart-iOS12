#!/usr/bin/env node
"use strict";

// AppAnalytics module 1165 repairs reconstructed from Hermes functions
// 14184, 14196-14218, 14226-14239 and 14240-14246.
// Captured environment slots map to imported React Native config and the
// module's own Amplitude/AppsFlyer/Singular initialization flags.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-app-analytics-module.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 1165\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1165: expected one file, found " + matches.length);

const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceMany(before, after, expected, label) {
  const count = source.split(before).length - 1;
  if (count !== expected) throw new Error(label + ": expected " + expected + " matches, found " + count);
  source = source.split(before).join(after);
}
function replaceOnce(before, after, label) {
  replaceMany(before, after, 1, label);
}

// Environment slot 7 is the React Native config module (dependency 1076).
replaceMany("closure_2_7.default.", "react_native2.default.", 5, "React Native config reads");

// Dependency index 8 resolves to YandexMetrica (module 1254).
replaceMany(
  "closure_0(dependencyMap[8]).YandexMetrica",
  "YandexMetrica3.YandexMetrica",
  2,
  "Yandex Metrica namespace lookups"
);

// Captured environment flags are the module-level SDK readiness booleans.
replaceMany("closure_2_11", "c11", 5, "Amplitude SDK readiness flag");
replaceMany("closure_2_21", "c21", 1, "Singular SDK readiness flag");
replaceMany("closure_2_20", "c20", 1, "AppsFlyer SDK readiness flag");
replaceMany("closure_3_20", "c20", 1, "AppsFlyer UID readiness flag");

// Environment slot 4 is the Amplitude Types namespace (dependency 1166).
replaceMany("closure_2_4.identify", "Types.identify", 2, "Amplitude identify calls");
replaceOnce("userId.setUserId(String(arg0));", "Types.setUserId(String(arg0));", "Amplitude user ID setter");
replaceOnce("navigation.reset();", "Types.reset();", "Amplitude reset");

// Hermes 14195 contains no obj.resume branch: it filters only session_end.
replaceOnce(
  '    let closure_0 = _asyncToGenerator.default(async (arg0) => {\n      if (obj) {\n        return obj.resume();\n      } else if (arg0.event_type === "session_end") {\n        return null;\n      } else {\n        return arg0;\n      }\n    });',
  '    let closure_0 = _asyncToGenerator.default(async (arg0) => {\n      if (arg0.event_type === "session_end") {\n        return null;\n      }\n      return arg0;\n    });',
  "session-end event filter"
);

// Hermes 14206/14210 show direct calls on the Amplitude Types namespace, guarded by c11.
replaceOnce(
  'export const setAmplitudeUserId = (() => {\n  let userId;\n  let closure_0 = _asyncToGenerator.default(async (arg0) => {\n    if (obj) {\n      return obj.resume();\n    } else {\n      const tmp = c11;\n      if (tmp) {\n        const _String = String;\n        Types.setUserId(String(arg0));\n      }\n    }\n  });\n  return function setAmplitudeUserId(user_id) {\n    return closure_0(...arguments);\n  };\n})();',
  'export const setAmplitudeUserId = (() => {\n  let closure_0 = _asyncToGenerator.default(async (arg0) => {\n    if (c11) {\n      Types.setUserId(String(arg0));\n    }\n  });\n  return function setAmplitudeUserId(user_id) {\n    return closure_0(...arguments);\n  };\n})();',
  "setAmplitudeUserId async wrapper"
);
replaceOnce(
  'export const resetAmplitude = (() => {\n  let navigation;\n  let closure_0 = _asyncToGenerator.default(async () => {\n    if (obj) {\n      return obj.resume();\n    } else {\n      const tmp = c11;\n      if (tmp) {\n        Types.reset();\n      }\n    }\n  });\n  return function resetAmplitude() {\n    return closure_0(...arguments);\n  };\n})();',
  'export const resetAmplitude = (() => {\n  let closure_0 = _asyncToGenerator.default(async () => {\n    if (c11) {\n      Types.reset();\n    }\n  });\n  return function resetAmplitude() {\n    return closure_0(...arguments);\n  };\n})();',
  "resetAmplitude async wrapper"
);

// Hermes 14232/14233 captures the Promise resolver, not the outer async function variable.
replaceOnce(
  'export const getAppsFlyerUID = (() => {\n  let closure_0 = _asyncToGenerator.default(async function() {\n    if (obj) {\n      return obj.resume();\n    } else {\n      let tmp = globalThis;\n      const self = this;\n      const self2 = this;\n      const promise = new Promise((fn) => {\n        closure_0 = fn;\n        const tmp = c20;\n        if (tmp) {\n          const _default = AFParseJSONException.default;\n          const appsFlyerUID = _default.getAppsFlyerUID((arg0, arg1) => {\n            const tmp2 = arg0;\n            if (tmp2) {\n              closure_0(null);\n            } else {\n              closure_0(arg1);\n            }\n          });\n        } else {\n          let tmp2 = null;\n          fn(null);\n        }\n      });\n      return promise;\n    }\n  });\n  return function getAppsFlyerUID() {\n    return closure_0(...arguments);\n  };\n})();',
  'export const getAppsFlyerUID = (() => {\n  let closure_0 = _asyncToGenerator.default(async function() {\n    const promise = new Promise((fn) => {\n      if (c20) {\n        const _default = AFParseJSONException.default;\n        _default.getAppsFlyerUID((arg0, arg1) => {\n          if (arg0) {\n            fn(null);\n          } else {\n            fn(arg1);\n          }\n        });\n      } else {\n        fn(null);\n      }\n    });\n    return promise;\n  });\n  return function getAppsFlyerUID() {\n    return closure_0(...arguments);\n  };\n})();',
  "getAppsFlyerUID resolver closure"
);

replaceOnce(
  'c20 = await _default.initSdk(obj)[0] === "Success";',
  'c20 = (await _default.initSdk(obj))[0] === "Success";',
  "AppsFlyer initSdk Promise result"
);
// The setter updates the captured outer flag, not a newly-created local.
replaceOnce(
  "export function setShouldFlushAmplitudeEvents(arg0) {\n  let closure_12 = arg0;\n}",
  "export function setShouldFlushAmplitudeEvents(arg0) {\n  c12 = arg0;\n}",
  "Amplitude flush flag setter"
);

// Hermes function 14212 stores its argument directly in environment slot 12.
if (/let closure_12 = arg0;/.test(source)) {
  throw new Error("setShouldFlushAmplitudeEvents still shadows its captured flag");
}

fs.writeFileSync(file, source);
console.log("Restored AppAnalytics module 1165 imports, SDK flags and Amplitude methods");
