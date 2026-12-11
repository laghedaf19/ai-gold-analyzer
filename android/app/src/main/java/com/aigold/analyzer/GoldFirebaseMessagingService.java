package com.aigold.analyzer;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class GoldFirebaseMessagingService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) {
        super.onNewToken(token);
        FcmTokenRegistrar.register(getApplicationContext(), token);
    }

    @Override public void onMessageReceived(RemoteMessage message) {
        String title = message.getNotification() != null &&
            message.getNotification().getTitle() != null
            ? message.getNotification().getTitle() : "AI GOLD ANALYZER";
        String body = message.getNotification() != null &&
            message.getNotification().getBody() != null
            ? message.getNotification().getBody() : "وصل تنبيه تداول جديد";
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(
                "gold_signals", "Gold signals", NotificationManager.IMPORTANCE_HIGH));
        }
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        manager.notify((int) System.currentTimeMillis(),
            new NotificationCompat.Builder(this, "gold_signals")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title).setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true).setContentIntent(pending)
                .setPriority(NotificationCompat.PRIORITY_HIGH).build());
    }
}
