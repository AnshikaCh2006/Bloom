package com.bloom.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Install Android 12+ splash screen cleanly and transition to NoActionBar theme
        SplashScreen.installSplashScreen(this);
        setTheme(R.style.AppTheme_NoActionBar);

        // Request no native window title / ActionBar before view inflation
        supportRequestWindowFeature(Window.FEATURE_NO_TITLE);

        // White status bar & navigation bar with dark system icons across Android versions
        EdgeToEdge.enable(
            this,
            SystemBarStyle.light(Color.WHITE, Color.WHITE),
            SystemBarStyle.light(Color.WHITE, Color.WHITE)
        );

        super.onCreate(savedInstanceState);

        // Guarantee neither AppCompat nor platform ActionBar is ever displayed
        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }
        if (getActionBar() != null) {
            getActionBar().hide();
        }

        // Explicitly ensure normal visible status bar with dark icons on white background
        Window window = getWindow();
        if (window != null) {
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(window, window.getDecorView());
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(true);
        }

        // Apply dynamic system bar + display cutout insets to the WebView container
        // so the Bloom website header sits cleanly below the status bar with no blank space.
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.WHITE);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets insets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                        | WindowInsetsCompat.Type.displayCutout()
                );
                view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }
    }
}
