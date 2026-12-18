#!/usr/bin/env node
"use strict";
const fs=require("fs"),path=require("path"),root=process.argv[2];
if(!root||!fs.existsSync(root)||!fs.statSync(root).isDirectory()) throw new Error("Usage: patch-profile-id-module.cjs <modules-directory>");
const files=fs.readdirSync(root).filter(n=>n.endsWith(".js"));
const m=files.filter(n=>/^\/\/ Module ID: 2623\s*$/m.test(fs.readFileSync(path.join(root,n),"utf8")));
if(m.length!==1) throw new Error("Module 2623: expected one file");
const file=path.join(root,m[0]); let s=fs.readFileSync(file,"utf8");
const anchor='import react_native from "react-native" /* 497 */;';
if(s.split(anchor).length-1!==1) throw new Error("Module 2623: import anchor mismatch");
s=s.replace(anchor,anchor+'\nimport * as ApiMethods from "module_2624" /* 2624 */;');
const start=s.indexOf("export const getProfileId = (() => {");
if(start<0||s.indexOf("export const getProfileId = (() => {",start+1)>=0) throw new Error("Module 2623: wrapper marker mismatch");
s=s.slice(0,start)+[
"export async function getProfileId() {",
"  try {",
"    const nativeId = await getProfileIdNative();",
"    if (nativeId) return nativeId;",
'    const stored = await module_1085.default.getItem("TRACKERS_KEY");',
"    if (stored) return stored;",
'    const generated = "apb:" + ApiMethods.v4();',
'    await module_1085.default.setItem("TRACKERS_KEY", generated);',
"    return generated;",
"  } catch (error) {",
'    return "apb:" + ApiMethods.v4();',
"  }",
"}",
""
].join("\n");
if(/closure_2_5|closure_2_1|dependencyMap\[4\]/.test(s)) throw new Error("Module 2623: unresolved profile-ID aliases remain");
fs.writeFileSync(file,s); console.log("Restored getProfileId from Hermes functions 30539/30543");
