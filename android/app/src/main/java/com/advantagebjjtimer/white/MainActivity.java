package com.advantagebjjtimer.white;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.core.graphics.Insets;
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

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        View root = findViewById(android.R.id.content);
        if (root != null) {
            root.setBackgroundColor(NAVY_BG);
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(root);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        // A timer that asked to keep the screen on gets it back after the app returns.
        AdvantageDevicePlugin.reapplyKeepAwake(this);
    }
}
