package com.advantagebjjtimer.white;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/** Shows the round-end notification when the scheduled alarm fires. */
public class RoundEndAlertReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            AdvantageRoundEndAlertsPlugin.ensureChannel(context);
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");
            Intent open = new Intent(context, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent content = PendingIntent.getActivity(
                context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, AdvantageRoundEndAlertsPlugin.CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title != null ? title : "Round ended")
                .setContentText(body != null ? body : "The round is over.")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setDefaults(NotificationCompat.DEFAULT_SOUND | NotificationCompat.DEFAULT_VIBRATE)
                .setAutoCancel(true)
                .setContentIntent(content);
            NotificationManagerCompat.from(context).notify(AdvantageRoundEndAlertsPlugin.ALERT_ID, builder.build());
        } catch (SecurityException ignored) {
            // Notifications were turned off; nothing to show.
        }
    }
}
