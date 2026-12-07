package com.aigold.analyzer;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;

public class MainActivity extends AppCompatActivity {
    private static final String SITE_URL = "https://lucent-pavlova-ee8cac.netlify.app/";

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setupNotifications();
        initializeFirebaseIfConfigured();

        WebView web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        setContentView(web);
        web.loadUrl(SITE_URL);
    }

    private void setupNotifications() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(
                "gold_signals", "Gold signals", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("AI GOLD ANALYZER trading alerts");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this,
                new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
        }
    }

    private void initializeFirebaseIfConfigured() {
        try {
            String appId = getString(R.string.firebase_app_id);
            String apiKey = getString(R.string.firebase_api_key);
            String projectId = getString(R.string.firebase_project_id);
            String senderId = getString(R.string.firebase_sender_id);
            if (appId.contains("replace_me") || apiKey.startsWith("REPLACE_") ||
                projectId.startsWith("REPLACE_") || senderId.equals("000000000000")) return;
            FirebaseOptions options = new FirebaseOptions.Builder()
                .setApplicationId(appId).setApiKey(apiKey)
                .setProjectId(projectId).setGcmSenderId(senderId).build();
            if (FirebaseApp.getApps(this).isEmpty()) FirebaseApp.initializeApp(this, options);
        } catch (Exception ignored) { }
    }

    @Override public void onBackPressed() {
        WebView web = findViewById(android.R.id.content).findViewById(0);
        super.onBackPressed();
    }
}
