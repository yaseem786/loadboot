// The hidden 1x1 WebView that runs the web's Telnyx SDK (lib/agent-dialer-engine.ts builds its page). It stays mounted
// as long as the dock is, so a call survives every tab change in the workspace. The browser preview has no WebView:
// nothing is drawn there and the dock says calls work in the app.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { ENGINE_BASE_URL, engineAttach, engineGone, engineMessage, enginePage } from '@/lib/agent-dialer-engine';

export function DialerEngine() {
  if (Platform.OS === 'web') return null;
  return <EngineView />;
}

function EngineView() {
  const ref = useRef<ComponentRef<typeof WebView>>(null);
  const [gen, setGen] = useState(0);
  const [html] = useState(enginePage);
  useEffect(() => {
    const wv = ref.current;
    engineAttach(wv ? { injectJavaScript: (js) => wv.injectJavaScript(js) } : null);
    return () => engineAttach(null);
  }, [gen]);
  const restart = () => {
    engineGone();
    setGen((g) => g + 1);
  };
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: 0, top: 0, overflow: 'hidden' }}>
      <WebView
        key={gen}
        ref={ref}
        source={{ html, baseUrl: ENGINE_BASE_URL }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        mediaCapturePermissionGrantType="grant"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        onMessage={(e: WebViewMessageEvent) => engineMessage(e.nativeEvent.data)}
        onRenderProcessGone={restart}
        onContentProcessDidTerminate={restart}
        style={{ width: 1, height: 1, backgroundColor: 'transparent' }}
      />
    </View>
  );
}
