package com.ludoo.game;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int BG_EMERALD = Color.parseColor("#061C1D");
    private static final String PREFS_NAME = "ludoo_persistent_storage";
    private static final int MAX_VALUE_LENGTH = 4096;
    private static final int MAX_CHECKPOINT_LENGTH = 24576;
    private static final String SAVED_MATCH_KEY = "ludoo_saved_match_v1";

    private static final Set<String> WRITE_KEYS = new HashSet<>(Arrays.asList(
        "ludoo_identity_v1",
        "ludoo_prefs_v1",
        "ludoo_stats_v1",
        SAVED_MATCH_KEY
    ));

    private static final Set<String> READ_KEYS = new HashSet<>(Arrays.asList(
        "ludoo_identity_v1",
        "ludoo_prefs_v1",
        "ludoo_stats_v1",
        SAVED_MATCH_KEY,
        "ludo_royal_identity_v1",
        "ludo_royal_prefs_v1",
        "ludo_royal_stats_v1",
        "ludo_identity_v1"
    ));

    private static final class NativeStorageBridge {
        private final SharedPreferences prefs;

        NativeStorageBridge(Context context) {
            this.prefs = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        }

        @JavascriptInterface
        public String getItem(String key) {
            if (key == null || !READ_KEYS.contains(key)) {
                return null;
            }
            return prefs.getString(key, null);
        }

        @JavascriptInterface
        public boolean setItem(String key, String value) {
            if (key == null || value == null || !WRITE_KEYS.contains(key)) {
                return false;
            }
            int maxLength = SAVED_MATCH_KEY.equals(key) ? MAX_CHECKPOINT_LENGTH : MAX_VALUE_LENGTH;
            if (value.length() > maxLength) {
                return false;
            }
            // Refuse to overwrite a permanently locked username with an unlocked/empty record
            if ("ludoo_identity_v1".equals(key)) {
                String existingRaw = prefs.getString(key, null);
                if (isLockedIdentityJson(existingRaw) && !isLockedIdentityJson(value)) {
                    return false;
                }
            }
            // Synchronous commit guarantees persistence before app updates or OS kills
            return prefs.edit().putString(key, value).commit();
        }

        private boolean isLockedIdentityJson(String raw) {
            if (raw == null || raw.isEmpty()) return false;
            try {
                JSONObject obj = new JSONObject(raw);
                String user = obj.optString("username", "").trim();
                return obj.optBoolean("locked", false) && !user.isEmpty();
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    /**
     * Small, capability-limited bridge for tactile feedback and keeping the screen
     * awake during a live match. Exposes no storage or data access.
     */
    private final class NativeBridge {
        private final WebView webView;

        NativeBridge(WebView webView) {
            this.webView = webView;
        }

        @JavascriptInterface
        public void haptic(String kind) {
            final int constant;
            if ("heavy".equals(kind)) {
                constant = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? HapticFeedbackConstants.CONFIRM
                    : HapticFeedbackConstants.LONG_PRESS;
            } else if ("medium".equals(kind)) {
                constant = HapticFeedbackConstants.VIRTUAL_KEY;
            } else {
                constant = HapticFeedbackConstants.KEYBOARD_TAP;
            }
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.performHapticFeedback(constant);
                }
            });
        }

        @JavascriptInterface
        public void setKeepAwake(final boolean active) {
            runOnUiThread(() -> {
                Window w = getWindow();
                if (w == null) return;
                if (active) {
                    w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
    }

    @SuppressWarnings("deprecation")
    private void disableLegacyFileAccess(WebSettings settings) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            settings.setAllowFileAccessFromFileURLs(false);
            settings.setAllowUniversalAccessFromFileURLs(false);
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null) {
            WindowCompat.setDecorFitsSystemWindows(window, false);
            View decorView = window.getDecorView();
            decorView.setBackgroundColor(BG_EMERALD);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
                window.setAttributes(lp);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(lp);
            }

            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(window, decorView);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(false);
                controller.setAppearanceLightNavigationBars(false);
            }
        }

        View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(BG_EMERALD);
            ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
                Insets safe = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                        | WindowInsetsCompat.Type.ime()
                );
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(content);
        }

        if (bridge != null) {
            WebView webView = bridge.getWebView();
            if (webView != null) {
                webView.setBackgroundColor(BG_EMERALD);
                WebSettings settings = webView.getSettings();
                settings.setDomStorageEnabled(true);
                settings.setAllowFileAccess(false);
                settings.setAllowContentAccess(false);
                disableLegacyFileAccess(settings);
                settings.setGeolocationEnabled(false);
                settings.setJavaScriptCanOpenWindowsAutomatically(false);
                settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
                webView.setHapticFeedbackEnabled(true);
                webView.addJavascriptInterface(new NativeStorageBridge(this), "LudooStorage");
                webView.addJavascriptInterface(new NativeBridge(webView), "LudooNative");
            }
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = bridge != null ? bridge.getWebView() : null;
                if (webView == null) {
                    moveTaskToBack(true);
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){try{return !!(window.__ludooHandleBack&&window.__ludooHandleBack());}catch(e){return false;}})()",
                    result -> {
                        if ("true".equals(result)) {
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            // Minimize cleanly instead of killing live WebView & socket session
                            moveTaskToBack(true);
                        }
                    }
                );
            }
        });
    }

    @Override
    public void onPause() {
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
            // Ignore if WebView unavailable
        }
        super.onPause();
    }

    @Override
    public void onStop() {
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
            // Ignore if WebView unavailable
        }
        super.onStop();
    }
}
