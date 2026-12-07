package com.aigold.analyzer;

import android.content.Context;
import android.util.Log;
import org.json.JSONObject;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class FcmTokenRegistrar {
    private static final String REGISTER_URL =
        "https://lucent-pavlova-ee8cac.netlify.app/.netlify/functions/register-fcm";
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    private FcmTokenRegistrar() {}

    public static void register(Context context, String token) {
        if (token == null || token.isEmpty()) return;
        EXECUTOR.execute(() -> {
            HttpURLConnection connection = null;
            try {
                JSONObject payload = new JSONObject();
                payload.put("token", token);
                connection = (HttpURLConnection) new URL(REGISTER_URL).openConnection();
                connection.setRequestMethod("POST");
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(15000);
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(bytes);
                }
                int status = connection.getResponseCode();
                if (status < 200 || status >= 300) {
                    Log.w("AI_GOLD_FCM", "Token registration failed: HTTP " + status);
                }
            } catch (Exception error) {
                Log.e("AI_GOLD_FCM", "Token registration error", error);
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
    }
}
