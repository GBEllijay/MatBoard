package com.advantagebjjtimer.white;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int NAVY_BG = Color.parseColor("#071422");

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AdvantageDevicePlugin.class);
        registerPlugin(AdvantagePurchasesPlugin.class);
        registerPlugin(AdvantageRoundEndAlertsPlugin.class);
        registerPlugin(AdvantageVoicePlugin.class);
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        View decor = window.getDecorView();
        decor.setBackgroundColor(NAVY_BG);

        // Draw edge to edge, including into the display cutout, so the timer
        // is not framed by navy bars beside the status bar, nav bar, or camera.
        WindowCompat.setDecorFitsSystemWindows(window, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        View root = findViewById(android.R.id.content);
        if (root != null) {
            root.setBackgroundColor(NAVY_BG);
            // Do not pad the content view by the system bars or cutout.
            // That padding was the navy frame around the round timer.
            root.setPadding(0, 0, 0, 0);
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
                v.setPadding(0, 0, 0, 0);
                return windowInsets;
            });
        }

        hideSystemBars();
    }

    @Override
    public void onResume() {
        super.onResume();
        hideSystemBars();
        // A timer that asked to keep the screen on gets it back after the app returns.
        AdvantageDevicePlugin.reapplyKeepAwake(this);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        Window window = getWindow();
        View decor = window.getDecorView();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
        if (controller == null) return;
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);
        controller.setSystemBarsBehavior(
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        );
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
}
