#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
@interface Editor : NSObject<NSApplicationDelegate,NSWindowDelegate,WKUIDelegate,WKNavigationDelegate,WKDownloadDelegate>
@property(nonatomic,strong) NSWindow *window;
@property(nonatomic,strong) WKWebView *view;
@property(nonatomic,strong) NSTask *service;
@property(nonatomic) BOOL closing;
@end
@implementation Editor
- (void)applicationDidFinishLaunching:(NSNotification *)note {
 NSMenu *bar=[NSMenu new]; NSMenuItem *item=[NSMenuItem new];[bar addItem:item];
 NSMenu *app=[NSMenu new];[app addItemWithTitle:@"退出叠光" action:@selector(performClose:) keyEquivalent:@"q"];item.submenu=app;
 NSMenuItem *edit=[NSMenuItem new];[bar addItem:edit]; NSMenu *menu=[[NSMenu alloc]initWithTitle:@"编辑"];edit.submenu=menu;
 for(NSString *key in @[@"x",@"c",@"v",@"a"]){
   NSDictionary *map=@{@"x":@"cut:",@"c":@"copy:",@"v":@"paste:",@"a":@"selectAll:"};
   [menu addItemWithTitle:@{@"x":@"剪切",@"c":@"复制",@"v":@"粘贴",@"a":@"全选"}[key] action:NSSelectorFromString(map[key]) keyEquivalent:key];
 }
 NSApp.mainMenu=bar;
 NSString *root=NSBundle.mainBundle.resourcePath;
 self.service=[NSTask new]; self.service.executableURL=[NSURL fileURLWithPath:[NSBundle.mainBundle.executablePath.stringByDeletingLastPathComponent stringByAppendingPathComponent:@"node"]];
 self.service.currentDirectoryURL=[NSURL fileURLWithPath:root];self.service.arguments=@[@"launch.js"];
 NSMutableDictionary *env=[NSProcessInfo.processInfo.environment mutableCopy];
 env[@"PATH"]=[@"/opt/homebrew/bin:/usr/local/bin:" stringByAppendingString:env[@"PATH"]?:@""];
 env[@"LUMA_PORT"]=@"4389";self.service.environment=env;
 NSError *error=nil;
 if(![self.service launchAndReturnError:&error]){[[NSAlert alertWithError:error] runModal];[NSApp terminate:nil];return;}
 NSRect rect=NSMakeRect(0,0,MIN(1480,NSScreen.mainScreen.visibleFrame.size.width-32),MIN(960,NSScreen.mainScreen.visibleFrame.size.height-60));
 self.window=[[NSWindow alloc]initWithContentRect:rect styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable|NSWindowStyleMaskMiniaturizable backing:NSBackingStoreBuffered defer:NO];
 self.window.releasedWhenClosed=NO;self.window.title=@"叠光 · LumaSplice";self.window.delegate=self;
 self.view=[[WKWebView alloc]initWithFrame:rect]; self.view.UIDelegate=self;self.view.navigationDelegate=self;self.window.contentView=self.view;
 if([NSProcessInfo.processInfo.arguments containsObject:@"--smoke"]){
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,6*NSEC_PER_SEC),dispatch_get_main_queue(),^{
      [self.view evaluateJavaScript:@"JSON.stringify([document.querySelectorAll('.lane').length,document.getElementById('viewSize')?.value,document.getElementById('toast')?.textContent,document.querySelector('canvas')?.width])" completionHandler:^(id v,NSError *e){
       NSLog(@"LumaSplice initialization %@ %@",v,e);[NSApp terminate:nil];
      }];
    });
 }
 [self.window center];[self.window makeKeyAndOrderFront:nil];[NSApp activateIgnoringOtherApps:YES];[self connect:60];
}
- (void)connect:(NSInteger)n {
 NSURL *url=[NSURL URLWithString:@"http://127.0.0.1:4389/"];
 NSMutableURLRequest *r=[NSMutableURLRequest requestWithURL:[NSURL URLWithString:@"api/status" relativeToURL:url]];
 [r setValue:@"1" forHTTPHeaderField:@"X-Luma"];r.timeoutInterval=2;
 [[[NSURLSession sharedSession] dataTaskWithRequest:r completionHandler:^(NSData *d, NSURLResponse *res,NSError *e){
  NSDictionary *json=d?[NSJSONSerialization JSONObjectWithData:d options:0 error:NULL]:nil;
  dispatch_async(dispatch_get_main_queue(),^{
   if([json isKindOfClass:NSDictionary.class]&&[json[@"desk"] boolValue]) [self.view loadRequest:[NSURLRequest requestWithURL:url]];
   else if(n>0) dispatch_after(dispatch_time(DISPATCH_TIME_NOW,150*NSEC_PER_MSEC),dispatch_get_main_queue(),^{[self connect:n-1];});
   else {NSAlert *a=[NSAlert new];a.messageText=@"无法连接本地剪辑服务，请检查 4389 端口";[a runModal];[NSApp terminate:nil];}
  });
 }]resume];
}
- (BOOL)windowShouldClose:(NSWindow*)win {
 if(self.closing)return YES;
 NSAlert *a=[NSAlert new];a.messageText=@"退出叠光？";a.informativeText=@"未保存的修改和正在执行的任务会丢失。";[a addButtonWithTitle:@"继续编辑"];[a addButtonWithTitle:@"退出"];
 if([a runModal]!=NSAlertSecondButtonReturn)return NO;
 self.closing=YES;return YES;
}
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication*)app{return YES;}
- (void)applicationWillTerminate:(NSNotification*)n { if(self.service.running)[self.service terminate]; }
- (void)webView:(WKWebView*)web runOpenPanelWithParameters:(WKOpenPanelParameters*)params initiatedByFrame:(WKFrameInfo*)frame completionHandler:(void(^)(NSArray<NSURL*>*))reply {
 NSOpenPanel *p=[NSOpenPanel openPanel];p.allowsMultipleSelection=params.allowsMultipleSelection;
 [p beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse r){reply(r==NSModalResponseOK?p.URLs:nil);}];
}
- (void)webView:(WKWebView*)web runJavaScriptConfirmPanelWithMessage:(NSString*)text initiatedByFrame:(WKFrameInfo*)frame completionHandler:(void (^)(BOOL))reply {
 NSAlert *a=[NSAlert new];a.messageText=text;[a addButtonWithTitle:@"继续"];[a addButtonWithTitle:@"取消"];reply([a runModal]==NSAlertFirstButtonReturn);
}
- (void)webView:(WKWebView*)web decidePolicyForNavigationAction:(WKNavigationAction*)a decisionHandler:(void (^)(WKNavigationActionPolicy))reply {
 NSURL *url=a.request.URL;
 if(a.shouldPerformDownload&&[url.scheme isEqual:@"blob"])reply(WKNavigationActionPolicyDownload);
 else reply([url.host isEqual:@"127.0.0.1"]&&url.port.intValue==4389?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView*)web navigationAction:(WKNavigationAction*)action didBecomeDownload:(WKDownload*)d {d.delegate=self;}
- (void)download:(WKDownload*)d decideDestinationUsingResponse:(NSURLResponse*)res suggestedFilename:(NSString*)name completionHandler:(void (^)(NSURL*))reply {
 NSSavePanel *p=[NSSavePanel savePanel];p.nameFieldStringValue=name.lastPathComponent;
 [p beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse r){reply(r==NSModalResponseOK?p.URL:nil);}];
}
@end
int main(){@autoreleasepool{NSApplication *app=NSApplication.sharedApplication;__attribute__((objc_precise_lifetime)) Editor *editor=[Editor new];app.delegate=editor;[app run];}return 0;}
