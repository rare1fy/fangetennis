package com.heatwave.tennis.preview;
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;

public final class TennisActivity extends Activity {
    private WebView web;
    private final TennisLink link=new TennisLink();
    public final class MatchBridge {
        @JavascriptInterface public void start(String invite,int hero){link.start(invite,hero);}
        @JavascriptInterface public void send(String packet){link.send(packet);}
        @JavascriptInterface public String poll(){return link.poll();}
        @JavascriptInterface public void stop(){link.stop();}
        @JavascriptInterface public void quit(){runOnUiThread(()->finish());}
    }
    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        immersive();
        web = new WebView(this);
        web.setBackgroundColor(0xff17233a);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){ return true; }
        });
        setContentView(web);
        web.addJavascriptInterface(new MatchBridge(),"PhoneCourt");
        web.loadUrl("file:///android_asset/index.html");
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused) immersive();
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.gameBack ? gameBack() : false", answer->{
            if(!"true".equals(answer)) finish();
        });
    }
    @Override protected void onPause(){
        web.evaluateJavascript("window.freezeMatch && freezeMatch(); window.muteStage && muteStage()",null);
        web.onPause();
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.unmuteStage && unmuteStage()",null);
        immersive();
    }
    @Override protected void onDestroy(){
        link.stop();
        web.removeJavascriptInterface("PhoneCourt");
        setContentView(new View(this));
        web.destroy();
        super.onDestroy();
    }
}
