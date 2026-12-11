package com.aigold.analyzer;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.webkit.WebChromeClient;
import android.webkit.JavascriptInterface;
import android.content.Intent;
import android.provider.Settings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends AppCompatActivity {
    private static final String SITE_URL = "https://ai-gold-analyzer.laghedaf19.workers.dev/";
    private static final int GOOGLE_SIGN_IN_REQUEST = 701;
    private WebView webView;
    private FirebaseAuth auth;
    private GoogleSignInClient googleSignInClient;
    private Button googleButton;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(5, 8, 14));
        getWindow().setNavigationBarColor(Color.rgb(5, 8, 14));
        FirebaseApp.initializeApp(this);
        auth = FirebaseAuth.getInstance();
        setupNotifications();

        if (auth.getCurrentUser() != null) {
            registerPushToken();
            openAnalyzer();
        } else {
            showLoginScreen();
        }
    }

    private void showLoginScreen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28), dp(30), dp(28), dp(30));
        root.setBackgroundColor(Color.rgb(5, 8, 14));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_launcher);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        LinearLayout.LayoutParams logoParams = new LinearLayout.LayoutParams(dp(142), dp(142));
        logoParams.gravity = Gravity.CENTER;
        root.addView(logo, logoParams);

        TextView title = new TextView(this);
        title.setText("AI GOLD ANALYZER");
        title.setTextColor(Color.rgb(244, 199, 110));
        title.setTextSize(24);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        title.setLetterSpacing(0.04f);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        titleParams.topMargin = dp(20);
        root.addView(title, titleParams);

        TextView subtitle = new TextView(this);
        subtitle.setText("مرحبا بك\nسجّل الدخول للولوج إلى منصة تحليل الذهب");
        subtitle.setTextColor(Color.rgb(205, 216, 231));
        subtitle.setTextSize(15);
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setLineSpacing(dp(7), 1.0f);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        subtitleParams.topMargin = dp(13);
        root.addView(subtitle, subtitleParams);

        googleButton = new Button(this);
        googleButton.setText("المتابعة باستخدام Google");
        googleButton.setTextColor(Color.rgb(20, 23, 29));
        googleButton.setTextSize(15);
        googleButton.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        googleButton.setAllCaps(false);
        GradientDrawable buttonBg = new GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT,
            new int[]{Color.rgb(255, 224, 154), Color.rgb(211, 160, 75)});
        buttonBg.setCornerRadius(dp(14));
        googleButton.setBackground(buttonBg);
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(54));
        buttonParams.topMargin = dp(30);
        root.addView(googleButton, buttonParams);
        googleButton.setOnClickListener(v -> startGoogleSignIn());

        TextView privacy = new TextView(this);
        privacy.setText("دخول آمن عبر حساب Google · لا نطلب كلمة مرور Google منك");
        privacy.setTextColor(Color.rgb(133, 151, 176));
        privacy.setTextSize(11);
        privacy.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams privacyParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        privacyParams.topMargin = dp(18);
        root.addView(privacy, privacyParams);

        setContentView(root);
    }

    private void startGoogleSignIn() {
        int clientIdResource = getResources().getIdentifier(
            "default_web_client_id", "string", getPackageName());
        if (clientIdResource == 0) {
            Toast.makeText(this,
                "خاص تفعيل Google فـ Firebase وإضافة OAuth Web Client ID أولاً.",
                Toast.LENGTH_LONG).show();
            return;
        }
        String webClientId = getString(clientIdResource);
        if (webClientId.trim().isEmpty() || webClientId.startsWith("REPLACE")) {
            Toast.makeText(this,
                "إعداد Google OAuth مازال ناقص فـ Firebase.",
                Toast.LENGTH_LONG).show();
            return;
        }

        GoogleSignInOptions options = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(webClientId)
            .requestEmail()
            .build();
        googleSignInClient = GoogleSignIn.getClient(this, options);
        googleButton.setEnabled(false);
        googleButton.setText("جاري فتح Google...");
        startActivityForResult(googleSignInClient.getSignInIntent(), GOOGLE_SIGN_IN_REQUEST);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, @Nullable Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != GOOGLE_SIGN_IN_REQUEST) return;
        try {
            GoogleSignInAccount account = GoogleSignIn.getSignedInAccountFromIntent(data)
                .getResult(ApiException.class);
            if (account == null || account.getIdToken() == null) {
                throw new IllegalStateException("Google did not return an ID token");
            }
            AuthCredential credential = GoogleAuthProvider.getCredential(account.getIdToken(), null);
            auth.signInWithCredential(credential).addOnCompleteListener(this, task -> {
                if (task.isSuccessful()) {
                    registerPushToken();
                    openAnalyzer();
                } else {
                    resetGoogleButton();
                    Toast.makeText(this, "تعذر تسجيل الدخول. راجع إعدادات Firebase وحاول مجدداً.",
                        Toast.LENGTH_LONG).show();
                }
            });
        } catch (ApiException | IllegalStateException e) {
            resetGoogleButton();
            Toast.makeText(this, "لم يكتمل تسجيل الدخول عبر Google. حاول مرة أخرى.",
                Toast.LENGTH_LONG).show();
        }
    }

    private void resetGoogleButton() {
        if (googleButton != null) {
            googleButton.setEnabled(true);
            googleButton.setText("المتابعة باستخدام Google");
        }
    }

    private void registerPushToken() {
        FirebaseMessaging.getInstance().getToken()
            .addOnSuccessListener(token -> FcmTokenRegistrar.register(getApplicationContext(), token));
    }

    private void openAnalyzer() {
        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.setWebViewClient(new WebViewClient());
        webView.addJavascriptInterface(new NativeBridge(), "AndroidGold");
        webView.setWebChromeClient(new WebChromeClient());
        setContentView(webView);
        webView.loadUrl(SITE_URL);
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    public class NativeBridge {
        @JavascriptInterface
        public boolean isNativeApp() { return true; }

        @JavascriptInterface
        public boolean notificationsEnabled() {
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) return false;
            NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return manager != null && manager.areNotificationsEnabled();
        }

        @JavascriptInterface
        public void requestNotifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(MainActivity.this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
                } else if (!notificationsEnabled()) {
                    Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(intent);
                }
            });
        }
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

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
