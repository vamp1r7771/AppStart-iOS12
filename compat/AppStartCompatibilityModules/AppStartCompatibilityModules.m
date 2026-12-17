#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <WebKit/WebKit.h>
#import <SystemConfiguration/SystemConfiguration.h>
#import <AdSupport/AdSupport.h>
#import <Security/Security.h>
#import <ifaddrs.h>
#import <net/if.h>
#import <TargetConditionals.h>
#import <CoreImage/CoreImage.h>

static NSString * const ASDeviceIDKey = @"com.appstart.compat.device-id";
static NSString * const ASLanguageKey = @"com.appstart.compat.language";
static NSString * const ASMKey = @"com.appstart.compat.m";

@interface ASDeviceUtils : NSObject <RCTBridgeModule>
@end
@implementation ASDeviceUtils
RCT_EXPORT_MODULE(DeviceUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(getDeviceId, getDeviceIdWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSString *value = [[NSUserDefaults standardUserDefaults] stringForKey:ASDeviceIDKey];
  if (value.length == 0) {
    value = [UIDevice currentDevice].identifierForVendor.UUIDString ?: [NSUUID UUID].UUIDString;
    [[NSUserDefaults standardUserDefaults] setObject:value forKey:ASDeviceIDKey];
  }
  resolve(value);
}
RCT_REMAP_METHOD(persistDeviceId, persistDeviceId:(NSString *)value resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (![value isKindOfClass:[NSString class]] || value.length == 0) {
    reject(@"invalid_device_id", @"Device ID must be a non-empty string", nil);
    return;
  }
  [[NSUserDefaults standardUserDefaults] setObject:value forKey:ASDeviceIDKey];
  resolve(@YES);
}
RCT_REMAP_METHOD(resetDeviceId, resetDeviceIdWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  [[NSUserDefaults standardUserDefaults] removeObjectForKey:ASDeviceIDKey];
  resolve(@YES);
}
RCT_REMAP_METHOD(getIDFV, getIDFVWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve([UIDevice currentDevice].identifierForVendor.UUIDString ?: @"");
}
RCT_REMAP_METHOD(getTrackingId, getTrackingIdWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  // The original bridge exposes a tracking identifier. IDFV is the closest
  // stable, non-advertising identifier available on iOS 12 without IDFA consent.
  resolve([UIDevice currentDevice].identifierForVendor.UUIDString ?: @"");
}
@end


@interface ASIdfaUtils : NSObject <RCTBridgeModule>
@end
@implementation ASIdfaUtils
RCT_EXPORT_MODULE(IdfaUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(getIdfa, getIdfaWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  ASIdentifierManager *manager = [ASIdentifierManager sharedManager];
  NSString *identifier = manager.isAdvertisingTrackingEnabled ? manager.advertisingIdentifier.UUIDString : @"";
  resolve(identifier ?: @"");
}
RCT_REMAP_METHOD(getIdfaStatus, getIdfaStatusWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  // iOS 12 has no App Tracking Transparency prompt; respect Limit Ad Tracking.
  resolve([ASIdentifierManager sharedManager].isAdvertisingTrackingEnabled ? @"allowed" : @"denied");
}
RCT_REMAP_METHOD(requestIdfaStatus, requestIdfaStatusWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  // There is no per-app tracking authorization prompt before iOS 14.
  resolve([ASIdentifierManager sharedManager].isAdvertisingTrackingEnabled ? @"allowed" : @"denied");
}
@end

@interface ASVpnUtils : NSObject <RCTBridgeModule>
@end
@implementation ASVpnUtils
RCT_EXPORT_MODULE(VpnUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(checkVPN, checkVPNWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  struct ifaddrs *interfaces = NULL;
  BOOL found = NO;
  if (getifaddrs(&interfaces) == 0) {
    for (struct ifaddrs *item = interfaces; item != NULL; item = item->ifa_next) {
      if (!item->ifa_name) continue;
      NSString *name = [NSString stringWithUTF8String:item->ifa_name];
      if ([name hasPrefix:@"utun"] || [name hasPrefix:@"ppp"] || [name hasPrefix:@"ipsec"] || [name hasPrefix:@"tun"]) {
        found = YES;
        break;
      }
    }
    freeifaddrs(interfaces);
  }
  resolve(@(found));
}
@end

@interface ASCookiesUtils : NSObject <RCTBridgeModule>
@end
@implementation ASCookiesUtils
RCT_EXPORT_MODULE(CookiesUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(clearAllCookies, clearAllCookiesWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSHTTPCookieStorage *storage = [NSHTTPCookieStorage sharedHTTPCookieStorage];
  for (NSHTTPCookie *cookie in storage.cookies ?: @[]) [storage deleteCookie:cookie];
  if (@available(iOS 9.0, *)) {
    NSSet *types = [WKWebsiteDataStore allWebsiteDataTypes];
    [[WKWebsiteDataStore defaultDataStore] removeDataOfTypes:types
      modifiedSince:[NSDate dateWithTimeIntervalSince1970:0]
      completionHandler:^{ resolve(@YES); }];
  } else {
    resolve(@YES);
  }
}
@end

@interface ASLangUtils : NSObject <RCTBridgeModule>
@end
@implementation ASLangUtils
RCT_EXPORT_MODULE(LangUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(getPersistedLanguage, getPersistedLanguageWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve([[NSUserDefaults standardUserDefaults] stringForKey:ASLanguageKey] ?: [NSNull null]);
}
RCT_REMAP_METHOD(persistLanguage, persistLanguage:(NSString *)language resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (![language isKindOfClass:[NSString class]] || language.length == 0) {
    reject(@"invalid_language", @"Language must be a non-empty string", nil);
    return;
  }
  [[NSUserDefaults standardUserDefaults] setObject:language forKey:ASLanguageKey];
  resolve(@YES);
}
@end

@interface ASMUtils : NSObject <RCTBridgeModule>
@end
@implementation ASMUtils
RCT_EXPORT_MODULE(MUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(getM, getMWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  // AppStart distinguishes an unset value (null) from an explicit false.
  // Returning NO for a missing key skips the initial device-registration flow.
  id value = [[NSUserDefaults standardUserDefaults] objectForKey:ASMKey];
  resolve(value ?: [NSNull null]);
}
RCT_REMAP_METHOD(setM, setM:(BOOL)value resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  [[NSUserDefaults standardUserDefaults] setBool:value forKey:ASMKey];
  resolve(@YES);
}
RCT_EXPORT_METHOD(resetM) {
  [[NSUserDefaults standardUserDefaults] removeObjectForKey:ASMKey];
}
@end

@interface ASSplashUtils : NSObject <RCTBridgeModule>
@end
@implementation ASSplashUtils
RCT_EXPORT_MODULE(SplashUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_EXPORT_METHOD(hideSplash) { }
@end

static NSString * const ASNavigationViewKey = @"com.appstart.compat.navigation.current-view";
static NSString * const ASNavigationInitialLinkKey = @"com.appstart.compat.navigation.initial-link";

@interface ASNavigationUtils : NSObject <RCTBridgeModule>
@end
@implementation ASNavigationUtils
RCT_EXPORT_MODULE(NavigationUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_EXPORT_METHOD(goToNativeView) {
  [[NSUserDefaults standardUserDefaults] setObject:@"NATIVE_VIEW" forKey:ASNavigationViewKey];
}

RCT_EXPORT_METHOD(stayInRnView) {
  [[NSUserDefaults standardUserDefaults] setObject:@"RN_VIEW" forKey:ASNavigationViewKey];
}

RCT_EXPORT_METHOD(resetCurrentView) {
  [[NSUserDefaults standardUserDefaults] setObject:@"RN_VIEW" forKey:ASNavigationViewKey];
}

RCT_REMAP_METHOD(getCurrentView, getCurrentViewWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSString *view = [[NSUserDefaults standardUserDefaults] stringForKey:ASNavigationViewKey];
  resolve(view ?: @"RN_VIEW");
}

RCT_REMAP_METHOD(getInitialLink, getInitialLinkWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSString *link = [[NSUserDefaults standardUserDefaults] stringForKey:ASNavigationInitialLinkKey];
  resolve(link ?: @"");
}

RCT_REMAP_METHOD(clearInitialLink, clearInitialLinkWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  [[NSUserDefaults standardUserDefaults] removeObjectForKey:ASNavigationInitialLinkKey];
  resolve(@YES);
}
@end


// These modules are intentionally conservative fallbacks. They keep the JS
// bridge callable on iOS 12; StoreKit/native app-launch behavior still needs
// a proper implementation before those features can be considered supported.
@interface ASAppUtils : NSObject <RCTBridgeModule>
@property (nonatomic, weak) RCTBridge *bridge;
@end
@implementation ASAppUtils
RCT_EXPORT_MODULE(AppUtils)
+ (BOOL)requiresMainQueueSetup { return YES; }
RCT_EXPORT_METHOD(res) {
  // AppStart calls this to reload the React Native runtime.
  [self.bridge reload];
}
RCT_REMAP_METHOD(check, checkBundleId:(id)bundleId lsa:(id)lsa dw:(id)dw oaw:(id)oaw resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (![bundleId isKindOfClass:[NSString class]] || [(NSString *)bundleId length] == 0) {
    resolve(@NO);
    return;
  }

  // AppStart uses this bridge to open an installed offer/session app by bundle
  // identifier. UIApplication has no public bundle-ID launch API, so use the
  // LaunchServices workspace entry point dynamically. This keeps the pod
  // buildable with the public iOS 12 SDK and safely fails if unavailable.
  dispatch_async(dispatch_get_main_queue(), ^{
    Class workspaceClass = NSClassFromString(@"LSApplicationWorkspace");
    SEL defaultWorkspaceSelector = NSSelectorFromString(@"defaultWorkspace");
    if (workspaceClass == Nil || ![workspaceClass respondsToSelector:defaultWorkspaceSelector]) {
      resolve(@NO);
      return;
    }

    id workspace = ((id (*)(id, SEL))[workspaceClass methodForSelector:defaultWorkspaceSelector])(workspaceClass, defaultWorkspaceSelector);
    if (workspace == nil) {
      resolve(@NO);
      return;
    }

    SEL proxySelector = NSSelectorFromString(@"applicationProxyForIdentifier:");
    if ([workspace respondsToSelector:proxySelector]) {
      id proxy = ((id (*)(id, SEL, id))[workspace methodForSelector:proxySelector])(workspace, proxySelector, bundleId);
      if (proxy == nil) {
        resolve(@NO);
        return;
      }
    }

    SEL openSelector = NSSelectorFromString(@"openApplicationWithBundleID:");
    if (![workspace respondsToSelector:openSelector]) {
      resolve(@NO);
      return;
    }
    BOOL opened = ((BOOL (*)(id, SEL, id))[workspace methodForSelector:openSelector])(workspace, openSelector, bundleId);
    resolve(@(opened));
  });
}
RCT_REMAP_METHOD(shareTextFile, shareTextFile:(id)fileName htmlReport:(id)htmlReport resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSString *name = [fileName isKindOfClass:[NSString class]] ? [fileName lastPathComponent] : @"AppStart-Report.html";
  if (name.length == 0) name = @"AppStart-Report.html";
  if (name.pathExtension.length == 0) name = [name stringByAppendingPathExtension:@"html"];
  NSString *html = [htmlReport isKindOfClass:[NSString class]] ? htmlReport : @"";
  NSURL *fileURL = [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:name]];
  NSError *writeError = nil;
  if (![html writeToURL:fileURL atomically:YES encoding:NSUTF8StringEncoding error:&writeError]) {
    reject(@"share_file_write_failed", writeError.localizedDescription ?: @"Could not write report file", writeError);
    return;
  }
  dispatch_async(dispatch_get_main_queue(), ^{
    UIViewController *presenter = UIApplication.sharedApplication.keyWindow.rootViewController;
    while (presenter.presentedViewController != nil) presenter = presenter.presentedViewController;
    if (presenter == nil) {
      reject(@"share_presenter_missing", @"No view controller is available to present the share sheet", nil);
      return;
    }
    UIActivityViewController *activity = [[UIActivityViewController alloc] initWithActivityItems:@[fileURL] applicationActivities:nil];
    UIPopoverPresentationController *popover = activity.popoverPresentationController;
    if (popover != nil) {
      popover.sourceView = presenter.view;
      popover.sourceRect = CGRectMake(CGRectGetMidX(presenter.view.bounds), CGRectGetMidY(presenter.view.bounds), 1, 1);
    }
    activity.completionWithItemsHandler = ^(UIActivityType activityType, BOOL completed, NSArray *returnedItems, NSError *activityError) {
      if (activityError != nil) reject(@"share_sheet_failed", activityError.localizedDescription, activityError);
      else resolve(@(completed));
    };
    [presenter presentViewController:activity animated:YES completion:nil];
  });
}
@end

static NSString *ASStoreCountryCode(void) {
  NSString *country = [[NSLocale currentLocale] objectForKey:NSLocaleCountryCode];
  return country.length > 0 ? country.lowercaseString : @"us";
}
@interface ASStoreUtils : NSObject <RCTBridgeModule>
@end
@implementation ASStoreUtils
RCT_EXPORT_MODULE(StoreUtils)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(get, getStorefrontWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSString *active = [[NSUserDefaults standardUserDefaults] stringForKey:@"com.appstart.compat.active-store"];
  resolve(active ?: ASStoreCountryCode());
}
RCT_REMAP_METHOD(getStorefrontState, getStorefrontStateWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSString *country = ASStoreCountryCode();
  NSString *active = [[NSUserDefaults standardUserDefaults] stringForKey:@"com.appstart.compat.active-store"];
  resolve(@{ @"current": active ?: country, @"currentCountry": country, @"latestUpdate": @"" });
}
RCT_EXPORT_METHOD(setActiveStore:(NSString *)store) {
  if ([store isKindOfClass:[NSString class]] && store.length > 0) {
    [[NSUserDefaults standardUserDefaults] setObject:store.lowercaseString forKey:@"com.appstart.compat.active-store"];
  }
}
RCT_REMAP_METHOD(getAppleSubscription, getAppleSubscriptionWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve([NSNull null]);
}
RCT_REMAP_METHOD(requestPermission, requestPermissionWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve(@"undefined");
}
RCT_REMAP_METHOD(permissionState, permissionStateWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve(@"undefined");
}
@end

@interface ASEmulatorDetector : NSObject <RCTBridgeModule>
@end
@implementation ASEmulatorDetector
RCT_EXPORT_MODULE(EmulatorDetector)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(check, checkWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
#if TARGET_OS_SIMULATOR
  resolve(@YES);
#else
  resolve(@NO);
#endif
}
@end


// Small platform bridges recovered directly from AppStart's JS call sites.
// These use only APIs available on iOS 12.
@interface ASClipboardUtils : NSObject <RCTBridgeModule>
@end
@implementation ASClipboardUtils
RCT_EXPORT_MODULE(ClipboardUtils)
+ (BOOL)requiresMainQueueSetup { return YES; }
RCT_EXPORT_METHOD(setString:(NSString *)value) {
  [UIPasteboard generalPasteboard].string = [value isKindOfClass:[NSString class]] ? value : @"";
}
RCT_REMAP_METHOD(getString, getStringWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve([UIPasteboard generalPasteboard].string ?: @"");
}
@end

@interface ASRNI18n : NSObject <RCTBridgeModule>
@end
@implementation ASRNI18n
RCT_EXPORT_MODULE(RNI18n)
+ (BOOL)requiresMainQueueSetup { return NO; }
- (NSDictionary *)constantsToExport {
  NSArray<NSString *> *languages = [NSLocale preferredLanguages] ?: @[];
  return @{ @"languages": languages };
}
RCT_REMAP_METHOD(getLanguages, getLanguagesWithResolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve([NSLocale preferredLanguages] ?: @[]);
}
@end

@interface ASRNVersionNumber : NSObject <RCTBridgeModule>
@end
@implementation ASRNVersionNumber
RCT_EXPORT_MODULE(RNVersionNumber)
+ (BOOL)requiresMainQueueSetup { return NO; }
- (NSDictionary *)constantsToExport {
  NSDictionary *info = [[NSBundle mainBundle] infoDictionary] ?: @{};
  return @{
    @"appVersion": info[@"CFBundleShortVersionString"] ?: @"",
    @"buildVersion": info[@"CFBundleVersion"] ?: @"",
    @"bundleIdentifier": [[NSBundle mainBundle] bundleIdentifier] ?: @""
  };
}
@end


// Emits the screenshot event consumed by AppStart's screenshot-detection hook.
@interface ASScreenshotUtils : RCTEventEmitter <RCTBridgeModule>
@end
@implementation ASScreenshotUtils
RCT_EXPORT_MODULE(ScreenshotUtils)
+ (BOOL)requiresMainQueueSetup { return YES; }
- (NSArray<NSString *> *)supportedEvents {
  return @[@"SCREENSHOT_DETECTION_EVENT"];
}
- (void)startObserving {
  [[NSNotificationCenter defaultCenter] addObserver:self
    selector:@selector(as_handleScreenshot:)
    name:UIApplicationUserDidTakeScreenshotNotification
    object:nil];
}
- (void)stopObserving {
  [[NSNotificationCenter defaultCenter] removeObserver:self
    name:UIApplicationUserDidTakeScreenshotNotification
    object:nil];
}
- (void)as_handleScreenshot:(NSNotification *)notification {
  [self sendEventWithName:@"SCREENSHOT_DETECTION_EVENT" body:@{}];
}
@end


// Lightweight iOS 12 fallback for the AppStart text-mask bridge.
// It supports the common digit/letter/alphanumeric notation for formatting
// and extraction. setMask is deliberately a no-op: live caret-aware editing
// still requires the upstream InputMask UITextField delegate integration.
static BOOL ASMaskCharacterMatches(unichar value, unichar token) {
  NSCharacterSet *set = nil;
  switch (token) {
    case '0': case '9': set = [NSCharacterSet decimalDigitCharacterSet]; break;
    case 'A': case 'a': set = [NSCharacterSet letterCharacterSet]; break;
    case '*': set = [NSCharacterSet alphanumericCharacterSet]; break;
    default: return value == token;
  }
  return [set characterIsMember:value];
}

static NSString *ASMaskText(NSString *input, NSString *format) {
  if (![input isKindOfClass:[NSString class]] || ![format isKindOfClass:[NSString class]]) return @"";
  NSMutableString *raw = [NSMutableString string];
  for (NSUInteger i = 0; i < input.length; i++) {
    unichar ch = [input characterAtIndex:i];
    if ([[NSCharacterSet alphanumericCharacterSet] characterIsMember:ch]) {
      [raw appendFormat:@"%C", ch];
    }
  }
  NSMutableString *output = [NSMutableString string];
  NSUInteger inputIndex = 0;
  BOOL inMask = NO;
  for (NSUInteger i = 0; i < format.length; i++) {
    unichar ch = [format characterAtIndex:i];
    if (ch == '[') { inMask = YES; continue; }
    if (ch == ']') { inMask = NO; continue; }
    if (inMask && (ch == '0' || ch == '9' || ch == 'A' || ch == 'a' || ch == '*')) {
      while (inputIndex < raw.length) {
        unichar candidate = [raw characterAtIndex:inputIndex++];
        if (ASMaskCharacterMatches(candidate, ch)) {
          [output appendFormat:@"%C", candidate];
          break;
        }
      }
      continue;
    }
    if (!inMask && inputIndex < raw.length) {
      [output appendFormat:@"%C", ch];
    }
  }
  return output;
}

@interface ASRNTextInputMask : NSObject <RCTBridgeModule>
@end
@implementation ASRNTextInputMask
RCT_EXPORT_MODULE(RNTextInputMask)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_REMAP_METHOD(mask, maskWithFormat:(NSString *)format inputValue:(NSString *)inputValue autocomplete:(BOOL)autocomplete resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  resolve(ASMaskText(inputValue ?: @"", format ?: @""));
}
RCT_REMAP_METHOD(unmask, unmaskWithFormat:(NSString *)format inputValue:(NSString *)inputValue autocomplete:(BOOL)autocomplete resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  NSMutableString *value = [NSMutableString string];
  NSString *source = [inputValue isKindOfClass:[NSString class]] ? inputValue : @"";
  for (NSUInteger i = 0; i < source.length; i++) {
    unichar ch = [source characterAtIndex:i];
    if ([[NSCharacterSet alphanumericCharacterSet] characterIsMember:ch]) [value appendFormat:@"%C", ch];
  }
  resolve(value);
}
RCT_EXPORT_METHOD(setMask:(nonnull NSNumber *)reactNode mask:(NSString *)format options:(NSDictionary *)options) {
  // TextInput remains usable; native live-formatting/caret management is not
  // emulated here. The JS wrapper still uses mask/unmask for initial values.
}
@end


// Cryptographically secure random bytes required by AppStart's crypto polyfill.
@interface ASRNGetRandomValues : NSObject <RCTBridgeModule>
@end
@implementation ASRNGetRandomValues
RCT_EXPORT_MODULE(RNGetRandomValues)
+ (BOOL)requiresMainQueueSetup { return NO; }
RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(getRandomBase64:(nonnull NSNumber *)byteLength) {
  long long requested = [byteLength longLongValue];
  if (requested < 0 || requested > 65536) {
    return @""; // Match the JS polyfill's maximum request size.
  }
  NSUInteger length = (NSUInteger)requested;
  NSMutableData *data = [NSMutableData dataWithLength:length];
  if (length == 0) return @"";
  int status = SecRandomCopyBytes(kSecRandomDefault, length, data.mutableBytes);
  if (status != errSecSuccess) {
    return @""; // The JS decoder will fail rather than receiving predictable bytes.
  }
  return [data base64EncodedStringWithOptions:0];
}
@end


// QR generation/detection used by the AppStart "share QR" flow.
// Core Image's QR filter and detector are available on iOS 12.
@interface ASRNQrGenerator : NSObject <RCTBridgeModule>
@end
@implementation ASRNQrGenerator
RCT_EXPORT_MODULE(RNQrGenerator)
+ (BOOL)requiresMainQueueSetup { return NO; }

RCT_EXPORT_METHOD(generate:(NSDictionary *)options
                  successCallback:(RCTResponseSenderBlock)success
                  errorCallback:(RCTResponseSenderBlock)failure) {
  NSDictionary *settings = [options isKindOfClass:[NSDictionary class]] ? options : @{};
  id rawValue = settings[@"value"];
  if (![rawValue isKindOfClass:[NSString class]] || [(NSString *)rawValue length] == 0) {
    failure(@[@"QR value is missing"]);
    return;
  }

  CIFilter *filter = [CIFilter filterWithName:@"CIQRCodeGenerator"];
  [filter setDefaults];
  [filter setValue:[(NSString *)rawValue dataUsingEncoding:NSUTF8StringEncoding] forKey:@"inputMessage"];
  NSString *level = [settings[@"correctionLevel"] isKindOfClass:[NSString class]] ? settings[@"correctionLevel"] : @"H";
  if (![@[@"L", @"M", @"Q", @"H"] containsObject:level]) level = @"H";
  [filter setValue:level forKey:@"inputCorrectionLevel"];
  CIImage *output = filter.outputImage;
  if (output == nil) {
    failure(@[@"Core Image could not generate the QR code"]);
    return;
  }

  CGFloat width = [settings[@"width"] respondsToSelector:@selector(doubleValue)] ? [settings[@"width"] doubleValue] : 300.0;
  CGFloat height = [settings[@"height"] respondsToSelector:@selector(doubleValue)] ? [settings[@"height"] doubleValue] : 300.0;
  CGFloat target = MAX(1.0, MIN(width, height));
  CGRect extent = CGRectIntegral(output.extent);
  CGFloat scale = MAX(1.0, floor(target / MAX(extent.size.width, extent.size.height)));
  CIImage *scaled = [output imageByApplyingTransform:CGAffineTransformMakeScale(scale, scale)];
  CIContext *context = [CIContext contextWithOptions:nil];
  CGImageRef cgImage = [context createCGImage:scaled fromRect:scaled.extent];
  if (cgImage == NULL) {
    failure(@[@"Could not render the QR image"]);
    return;
  }

  UIImage *image = [UIImage imageWithCGImage:cgImage];
  CGImageRelease(cgImage);
  NSData *png = UIImagePNGRepresentation(image);
  if (png == nil) {
    failure(@[@"Could not encode the QR image"]);
    return;
  }

  NSString *base64 = [png base64EncodedStringWithOptions:0];
  NSMutableDictionary *result = [NSMutableDictionary dictionary];
  result[@"base64"] = base64;
  if (![settings[@"base64"] respondsToSelector:@selector(boolValue)] || ![settings[@"base64"] boolValue]) {
    NSString *fileName = [NSString stringWithFormat:@"appstart-qr-%@.png", NSUUID.UUID.UUIDString];
    NSURL *fileURL = [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:fileName]];
    NSError *writeError = nil;
    if (![png writeToURL:fileURL options:NSDataWritingAtomic error:&writeError]) {
      failure(@[writeError.localizedDescription ?: @"Could not save the QR image"]);
      return;
    }
    result[@"uri"] = fileURL.absoluteString;
  }
  success(@[result]);
}

RCT_EXPORT_METHOD(detect:(NSDictionary *)options
                  successCallback:(RCTResponseSenderBlock)success
                  errorCallback:(RCTResponseSenderBlock)failure) {
  NSDictionary *settings = [options isKindOfClass:[NSDictionary class]] ? options : @{};
  UIImage *image = nil;
  NSString *uri = [settings[@"uri"] isKindOfClass:[NSString class]] ? settings[@"uri"] : nil;
  NSString *base64 = [settings[@"base64"] isKindOfClass:[NSString class]] ? settings[@"base64"] : nil;
  if (base64.length > 0) {
    NSString *encoded = base64;
    NSRange comma = [encoded rangeOfString:@","];
    if (comma.location != NSNotFound && [encoded hasPrefix:@"data:"]) encoded = [encoded substringFromIndex:comma.location + 1];
    NSData *data = [[NSData alloc] initWithBase64EncodedString:encoded options:NSDataBase64DecodingIgnoreUnknownCharacters];
    if (data != nil) image = [UIImage imageWithData:data];
  } else if (uri.length > 0) {
    NSURL *url = [NSURL URLWithString:uri];
    if (url.isFileURL) image = [UIImage imageWithContentsOfFile:url.path];
    else if (url == nil || url.scheme.length == 0) image = [UIImage imageWithContentsOfFile:uri];
  }
  if (image == nil || image.CIImage == nil && image.CGImage == nil) {
    failure(@[@"QR image could not be loaded; use a local file URI or base64 image"]);
    return;
  }

  CIImage *ciImage = image.CIImage ?: [CIImage imageWithCGImage:image.CGImage];
  CIDetector *detector = [CIDetector detectorOfType:CIDetectorTypeQRCode
                                            context:[CIContext contextWithOptions:nil]
                                            options:@{CIDetectorAccuracy: CIDetectorAccuracyHigh}];
  NSMutableArray *values = [NSMutableArray array];
  for (CIFeature *feature in [detector featuresInImage:ciImage]) {
    if ([feature isKindOfClass:[CIQRCodeFeature class]]) {
      NSString *message = ((CIQRCodeFeature *)feature).messageString;
      if (message.length > 0) [values addObject:message];
    }
  }
  success(@[@{@"values": values}]);
}
@end
