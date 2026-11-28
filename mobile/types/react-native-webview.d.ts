declare module 'react-native-webview' {
  import type React from 'react';
  import type {
    AndroidWebViewProps,
    IOSWebViewProps,
    WindowsWebViewProps,
  } from 'react-native-webview/lib/WebViewTypes';

  export * from 'react-native-webview/lib/WebViewTypes';

  export type WebViewProps = IOSWebViewProps & AndroidWebViewProps & WindowsWebViewProps;

  export interface WebView {
    goForward: () => void;
    goBack: () => void;
    reload: () => void;
    stopLoading: () => void;
    postMessage: (data: string) => void;
    injectJavaScript: (script: string) => void;
    requestFocus: () => void;
    clearFormData: () => void;
    clearCache: (includeDiskFiles: boolean) => void;
    clearHistory: () => void;
  }

  export const WebView: React.ForwardRefExoticComponent<
    WebViewProps & React.RefAttributes<WebView>
  > & {
    isFileUploadSupported: () => Promise<boolean>;
  };

  export default WebView;
}
