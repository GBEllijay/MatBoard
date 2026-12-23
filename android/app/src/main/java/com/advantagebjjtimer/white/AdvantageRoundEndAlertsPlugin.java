package com.advantagebjjtimer.white;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Round-end alerts: a notification when the round ends while the app is in the background.
 * Same JavaScript name and methods as the iPhone AdvantageRoundEndAlerts plugin.
 * The bell itself stays on the web audio path, exactly as on the iPhone.
 */
@CapacitorPlugin(
    name = "AdvantageRoundEndAlerts",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class AdvantageRoundEndAlertsPlugin extends Plugin {

    static final String CHANNEL_ID = "advantage-round-end";
    static final int ALERT_ID = 4101;
    static final int ALARM_REQUEST = 4102;

    @Override
    public void load() {
        ensureChannel(getContext());
    }

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Round-end alerts", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Tells you when a round ends while Advantage is in the background.");
        manager.createNotificationChannel(channel);
    }

    private String status() {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
                return NotificationManagerCompat.from(context).areNotificationsEnabled() ? "granted" : "denied";
            }
            SharedAsked asked = new SharedAsked(context);
            return asked.wasAsked() ? "denied" : "undetermined";
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled() ? "granted" : "denied";
    }

    static final class SharedAsked {
        private final Context context;
        SharedAsked(Context context) { this.context = context; }
        boolean wasAsked() {
            return context.getSharedPreferences("advantage_alerts", Context.MODE_PRIVATE).getBoolean("asked", false);
        }
        void markAsked() {
            context.getSharedPreferences("advantage_alerts", Context.MODE_PRIVATE).edit().putBoolean("asked", true).apply();
        }
    }

    @PluginMethod
    public void permissionStatus(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("status", status());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && "undetermined".equals(status())) {
            new SharedAsked(getContext()).markAsked();
            requestPermissionForAlias("notifications", call, "permissionResult");
            return;
        }
        permissionStatus(call);
    }

    @PermissionCallback
    private void permissionResult(PluginCall call) {
        permissionStatus(call);
    }

    static PendingIntent alarmIntent(Context context, String title, String body) {
        Intent intent = new Intent(context, RoundEndAlertReceiver.class);
        intent.setAction("com.advantagebjjtimer.app.ROUND_END");
        if (title != null) intent.putExtra("title", title);
        if (body != null) intent.putExtra("body", body);
        return PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    @PluginMethod
    public void scheduleRoundEnd(PluginCall call) {
        Double raw = call.getDouble("secondsFromNow", 0d);
        double secondsFromNow = raw == null ? 0 : raw;
        Context context = getContext();
        JSObject ret = new JSObject();
        if (secondsFromNow <= 0) {
            cancelAlarm(context);
            ret.put("scheduled", false);
            call.resolve(ret);
            return;
        }
        double seconds = Math.max(secondsFromNow, 1);
        try {
            AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pending = alarmIntent(context, call.getString("title", "Round ended"), call.getString("body", "The round is over."));
            long at = System.currentTimeMillis() + (long) (seconds * 1000);
            boolean exact = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms();
            if (exact) {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            } else {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            }
            ret.put("scheduled", true);
        } catch (Exception e) {
            ret.put("scheduled", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "The alert could not be scheduled.");
        }
        call.resolve(ret);
    }

    static void cancelAlarm(Context context) {
        try {
            AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            alarms.cancel(alarmIntent(context, null, null));
            NotificationManagerCompat.from(context).cancel(ALERT_ID);
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void cancelRoundEnd(PluginCall call) {
        cancelAlarm(getContext());
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            ret.put("opened", true);
        } catch (Exception e) {
            ret.put("opened", false);
        }
        call.resolve(ret);
    }
}
