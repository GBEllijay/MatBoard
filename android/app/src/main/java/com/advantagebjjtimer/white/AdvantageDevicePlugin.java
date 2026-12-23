package com.advantagebjjtimer.white;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;

/**
 * Android side of the AdvantageDevice plugin the iPhone app uses.
 * Same JavaScript name and method names, so the shared Advantage bundle calls it unchanged:
 * haptics, keep screen awake, the share sheet, bundled bell / cue sounds, and page zoom.
 */
@CapacitorPlugin(name = "AdvantageDevice")
public class AdvantageDevicePlugin extends Plugin {

    private static final Pattern CUE_NAME = Pattern.compile("^[A-Za-z0-9._-]+\\.(mp3|wav|m4a)$");
    private static volatile boolean keepAwake = false;

    private Boolean savedSupportZoom = null;

    static void reapplyKeepAwake(Activity activity) {
        if (activity == null || !keepAwake) return;
        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @PluginMethod
    public void setIdleTimerDisabled(PluginCall call) {
        final boolean disabled = Boolean.TRUE.equals(call.getBoolean("disabled", false));
        keepAwake = disabled;
        final Activity activity = getActivity();
        if (activity == null) {
            JSObject ret = new JSObject();
            ret.put("disabled", disabled);
            call.resolve(ret);
            return;
        }
        activity.runOnUiThread(() -> {
            if (disabled) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            JSObject ret = new JSObject();
            ret.put("disabled", disabled);
            call.resolve(ret);
        });
    }

    private Vibrator vibrator() {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager manager = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return manager != null ? manager.getDefaultVibrator() : null;
        }
        return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    /** kind is light, medium, warning or end, the same kinds the iPhone app sends. */
    @PluginMethod
    public void playHaptic(PluginCall call) {
        String kind = call.getString("kind", "medium");
        boolean played = false;
        try {
            Vibrator v = vibrator();
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    VibrationEffect effect;
                    switch (kind) {
                        case "light":
                            effect = VibrationEffect.createOneShot(12, 80);
                            break;
                        case "warning":
                            effect = VibrationEffect.createWaveform(new long[] { 0, 40, 70, 40, 70, 40 }, -1);
                            break;
                        case "end":
                            effect = VibrationEffect.createWaveform(new long[] { 0, 120, 80, 260 }, -1);
                            break;
                        default:
                            effect = VibrationEffect.createOneShot(25, VibrationEffect.DEFAULT_AMPLITUDE);
                            break;
                    }
                    v.vibrate(effect, new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                } else {
                    long ms = "light".equals(kind) ? 12 : "end".equals(kind) ? 300 : "warning".equals(kind) ? 150 : 25;
                    v.vibrate(ms);
                }
                played = true;
            }
            if (!played) {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                    played = true;
                }
            }
        } catch (Exception ignored) {
            // A phone with vibration turned off simply does not buzz.
        }
        JSObject ret = new JSObject();
        ret.put("played", played);
        call.resolve(ret);
    }

    @PluginMethod
    public void shareText(final PluginCall call) {
        String rawName = call.getString("filename", "advantage.txt");
        if (rawName == null) rawName = "advantage.txt";
        String filename = new File(rawName).getName();
        if (filename.isEmpty() || filename.equals(".") || filename.equals("..")) filename = "advantage.txt";
        String text = call.getString("text", "");
        if (text == null) text = "";
        String mime = call.getString("mime", "text/plain");
        if (mime == null || mime.isEmpty()) mime = "text/plain";
        int semi = mime.indexOf(';');
        if (semi > 0) mime = mime.substring(0, semi).trim();
        try {
            Context context = getContext();
            File dir = new File(context.getCacheDir(), "advantage-share");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("The share folder could not be made.");
            File file = new File(dir, filename);
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_SUBJECT, filename);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, filename);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Activity activity = getActivity();
            if (activity != null) {
                activity.startActivity(chooser);
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(chooser);
            }
            JSObject ret = new JSObject();
            ret.put("shared", true);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("shared", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "The share sheet could not open.");
            call.resolve(ret);
        }
    }

    /**
     * Android plays web audio through the media volume, with no silent switch to work around.
     * The page still calls this before the first bell, so it answers ready.
     */
    @PluginMethod
    public void preparePlayback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ready", true);
        call.resolve(ret);
    }

    /** Bytes of one file in the bundled public/sounds folder, base64 encoded. */
    @PluginMethod
    public void readBundledCue(PluginCall call) {
        String raw = call.getString("file", "");
        JSObject ret = new JSObject();
        if (raw == null || !CUE_NAME.matcher(raw).matches()) {
            ret.put("ok", false);
            call.resolve(ret);
            return;
        }
        try (InputStream in = getContext().getAssets().open("public/sounds/" + raw)) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[16 * 1024];
            int n;
            while ((n = in.read(chunk)) > 0) buffer.write(chunk, 0, n);
            byte[] data = buffer.toByteArray();
            if (data.length == 0) {
                ret.put("ok", false);
            } else {
                ret.put("ok", true);
                ret.put("base64", Base64.encodeToString(data, Base64.NO_WRAP));
            }
        } catch (Exception e) {
            ret.put("ok", false);
        }
        call.resolve(ret);
    }

    /** Hold page zoom at 1 while the bracket is open; the bracket's own pinch is a CSS transform. */
    @PluginMethod
    public void setPageZoomLocked(final PluginCall call) {
        final boolean locked = Boolean.TRUE.equals(call.getBoolean("locked", false));
        final Activity activity = getActivity();
        if (activity == null || getBridge() == null || getBridge().getWebView() == null) {
            JSObject ret = new JSObject();
            ret.put("locked", locked);
            call.resolve(ret);
            return;
        }
        activity.runOnUiThread(() -> {
            WebSettings settings = getBridge().getWebView().getSettings();
            if (locked) {
                if (savedSupportZoom == null) savedSupportZoom = settings.supportZoom();
                settings.setSupportZoom(false);
            } else {
                settings.setSupportZoom(savedSupportZoom == null || savedSupportZoom);
                savedSupportZoom = null;
            }
            JSObject ret = new JSObject();
            ret.put("locked", locked);
            call.resolve(ret);
        });
    }

    /** One-shot page scale 1 after the camera or photo sheet closes. */
    @PluginMethod
    public void resetPageZoom(final PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null || getBridge() == null || getBridge().getWebView() == null) {
            JSObject ret = new JSObject();
            ret.put("reset", false);
            call.resolve(ret);
            return;
        }
        activity.runOnUiThread(() -> {
            WebView webView = getBridge().getWebView();
            try {
                webView.zoomBy(1f / Math.max(0.01f, webView.getScale()));
            } catch (Exception ignored) {
                // Older WebView builds without zoomBy keep their scale.
            }
            JSObject ret = new JSObject();
            ret.put("reset", true);
            call.resolve(ret);
        });
    }
}
