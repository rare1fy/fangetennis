package com.heatwave.tennis.events;

import android.app.Activity;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public final class TennisActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private WebView web;
    private long backAt = -3000;
    private Toast prompt;
    private boolean background;

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        immersive();
        web = new WebView(this);
        web.setBackgroundColor(0xff071a38);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return !HOME.equals(req.getUrl().toString());
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }

    @Override public void onBackPressed() {
        final long now = SystemClock.elapsedRealtime();
        web.evaluateJavascript("typeof window.heatwaveBack === 'function' && window.heatwaveBack()", handled -> {
            if (background || isFinishing() || isDestroyed()) return;
            if (prompt != null) prompt.cancel();
            if (!"false".equals(handled)) {
                backAt = -3000;
                return;
            }
            if (now - backAt < 1500) {
                finish();
                return;
            }
            backAt = now;
            prompt = Toast.makeText(this, "再次按返回键退出热浪网球", Toast.LENGTH_SHORT);
            prompt.show();
        });
    }

    @Override protected void onPause() {
        background = true;
        if (prompt != null) prompt.cancel();
        backAt = -3000;
        web.evaluateJavascript("window.dispatchEvent(new Event('pagehide'))", null);
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        if (background) web.evaluateJavascript("window.dispatchEvent(new Event('pageshow'))", null);
        background = false;
        immersive();
    }

    @Override protected void onDestroy() {
        if (prompt != null) prompt.cancel();
        setContentView(new View(this));
        web.destroy();
        super.onDestroy();
    }
}
