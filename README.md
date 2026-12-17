# AppStart iOS 12 compatibility work

Target: iPhone 5s (Apple A7, arm64), iOS 12.5.7.

## Input

Upload the already-decrypted AppStart 1.31 IPA to this private repository at:

`input/AppStart.ipa`

Use **Add file → Upload files** on GitHub. Keep this repository private; the IPA is proprietary application content. Do not commit credentials, signing certificates, provisioning profiles, or personal data.

## Run

After the IPA is committed, the workflow starts automatically. You can also open **Actions → Inspect AppStart IPA → Run workflow**.

The workflow currently performs a read-only inventory:
- Info.plist deployment target and bundle metadata
- Mach-O architectures and minimum OS load commands
- linked frameworks and dylibs
- chained-fixup / exports-trie load commands
- locations of Hermes / JavaScript bundles

Download the `appstart-ios12-diagnostics` artifact from the completed workflow run.

## Important

This is a diagnostic stage, not an iOS 12 port. Lowering MinimumOSVersion or Mach-O minos alone does not make an iOS 15+ React Native application compatible with iOS 12. A real port may require replacing/rebuilding React Native, Hermes and native modules, plus rebuilding the JavaScript bundle. No modified IPA will be labelled working until it is actually tested on iOS 12.5.7.
