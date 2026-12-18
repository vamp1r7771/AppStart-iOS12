#!/usr/bin/env node
"use strict";

// Reconnect wrappers to the matching NativeModules objects already declared
// in each recovered module. Every replacement is guarded by an exact match.
const fs = require("fs");
const path = require("path");

const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-core-bridge-wrappers.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((item) => item.endsWith(".js"));

function moduleFile(moduleId) {
  const pattern = new RegExp("^// Module ID: " + moduleId + "\\s*$", "m");
  const matches = files.filter((name) => pattern.test(fs.readFileSync(path.join(root, name), "utf8")));
  if (matches.length !== 1) {
    throw new Error("Module " + moduleId + ": expected one file, found " + matches.length);
  }
  return path.join(root, matches[0]);
}

function patch(moduleId, replacements) {
  const file = moduleFile(moduleId);
  let source = fs.readFileSync(file, "utf8");
  for (const [before, after, label] of replacements) {
    const count = source.split(before).length - 1;
    if (count !== 1) {
      throw new Error(label + ": expected one recovered pattern, found " + count);
    }
    source = source.replace(before, after);
  }
  fs.writeFileSync(file, source);
}

patch(1308, [
  ['closure_0 = _asyncToGenerator.default(async () => {\n    try {\n      return await closure_2_1.getIdfa();\n    } catch (err) {\n      return "";\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await IdfaUtils.getIdfa());',
   "IdfaUtils.getIdfa"],
  ['closure_0 = _asyncToGenerator.default(async () => {\n    try {\n      return await closure_2_1.getIdfaStatus();\n    } catch (err) {\n      return "undefined";\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await IdfaUtils.getIdfaStatus());',
   "IdfaUtils.getIdfaStatus"],
  ['closure_0 = _asyncToGenerator.default(async () => {\n    try {\n      return await closure_2_1.requestIdfaStatus();\n    } catch (err) {\n      return "undefined";\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await IdfaUtils.requestIdfaStatus());',
   "IdfaUtils.requestIdfaStatus"],
]);
patch(1159, [
  ['closure_0 = _asyncToGenerator.default(async () => await closure_2_1.checkVPN());',
   'closure_0 = _asyncToGenerator.default(async () => await VpnUtils.checkVPN());',
   "VpnUtils.checkVPN"],
]);
patch(1163, [
  ['await closure_2_1.clearAllCookies();', 'await CookiesUtils.clearAllCookies();', "CookiesUtils.clearAllCookies"],
]);
patch(1371, [
  ['closure_0 = _asyncToGenerator.default(async () => {\n    const tmp = persistedLanguage;\n    if (tmp) {\n      return await closure_2_1.getPersistedLanguage();\n    } else {\n      return null;\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await LangUtils.getPersistedLanguage());',
   "LangUtils.getPersistedLanguage"],
  ['closure_0 = _asyncToGenerator.default(async (arg0) => {\n    const tmp = LangUtils;\n    if (tmp) {\n      return await closure_2_1.persistLanguage(arg0);\n    } else {\n      return false;\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async (arg0) => await LangUtils.persistLanguage(arg0));',
   "LangUtils.persistLanguage"],
]);
patch(1319, [
  ['closure_0 = _asyncToGenerator.default(async () => {\n    const tmp = m;\n    if (tmp) {\n      return await closure_2_1.getM();\n    } else {\n      return false;\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await MUtils.getM());',
   "MUtils.getM"],
  ['closure_0 = _asyncToGenerator.default(async (arg0) => {\n    const tmp = m;\n    if (tmp) {\n      return await closure_2_1.setM(arg0);\n    } else {\n      return false;\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async (arg0) => await MUtils.setM(arg0));',
   "MUtils.setM"],
]);
patch(2696, [
  ['closure_0 = _asyncToGenerator.default(async () => {\n    const tmp = initialLink;\n    if (tmp) {\n      const tmp2 = closure_2_2;\n      if (tmp2) {\n        return await closure_2_1.getInitialLink();\n      }\n    }\n    return "";\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await NavigationUtils.getInitialLink());',
   "NavigationUtils.getInitialLink"],
  ['closure_0 = _asyncToGenerator.default(async () => {\n    const tmp = NavigationUtils;\n    if (tmp) {\n      const tmp2 = closure_2_2;\n      if (tmp2) {\n        return await closure_2_1.clearInitialLink();\n      }\n    }\n    return true;\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await NavigationUtils.clearInitialLink());',
   "NavigationUtils.clearInitialLink"],
  ['closure_0 = _asyncToGenerator.default(async () => {\n    const tmp = currentView;\n    if (tmp) {\n      return await closure_2_1.getCurrentView();\n    } else {\n      return "RN_VIEW";\n    }\n  });',
   'closure_0 = _asyncToGenerator.default(async () => await NavigationUtils.getCurrentView());',
   "NavigationUtils.getCurrentView"],
]);

console.log("Restored core bridge wrappers: IDFA 3, VPN 1, cookies 1, language 2, MUtils 2, navigation 3");
