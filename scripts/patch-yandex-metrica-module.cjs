#!/usr/bin/env node
"use strict";
const fs=require("fs"),path=require("path"),root=process.argv[2];
if(!root||!fs.existsSync(root)||!fs.statSync(root).isDirectory()) throw new Error("Usage: patch-yandex-metrica-module.cjs <modules-directory>");
const files=fs.readdirSync(root).filter(n=>n.endsWith(".js"));
const m=files.filter(n=>/^\/\/ Module ID: 1254\s*$/m.test(fs.readFileSync(path.join(root,n),"utf8")));
if(m.length!==1) throw new Error("Module 1254: expected one file");
const file=path.join(root,m[0]); let s=fs.readFileSync(file,"utf8");
function once(a,b,label){const n=s.split(a).length-1;if(n!==1)throw new Error(label+": expected one occurrence, found "+n);s=s.replace(a,b);}
once("  let authStore;","  const authStore = YandexAppmetrica;","native module capture");
once("YandexMetrica.default(this, YandexMetrica);","_classCallCheck.default(this, YandexMetrica);","class constructor");
if(s.includes("let authStore")||s.includes("YandexMetrica.default(this"))throw new Error("Module 1254 unresolved class binding");
fs.writeFileSync(file,s); console.log("Restored YandexMetrica native bridge (Hermes function 15752)");
