package com.advantagebjjtimer.white;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Android speech recognition for the website voice commands.
 *
 * The Android WebView has no window.SpeechRecognition. android-overrides.js adds one
 * backed by this plugin, so the shared website voice code (voice switch, command
 * parser, Listening label) runs unchanged. Audio goes only to the device's own
 * speech recognition service; the app never records or stores it.
 *
 * Continuous listening (1.0.1): the website voice code always asks for continuous
 * recognition. On Android 13+ a continuous session uses a segmented session, so each
 * spoken phrase is delivered as a final result while the same session keeps listening.
 * On older Android the session asks for longer silence timeouts. The SpeechRecognizer
 * is reused between sessions, and the notification and system streams are muted only
 * for the moment listening starts, so Android's start tone is not heard on every
 * restart. The music stream (timer bells and buzzers) is never touched.
 *
 * Events sent to JavaScript (each carries the session id from start):
 *   voiceStart, voiceAudioStart, voiceSpeechEnd,
 *   voiceResult { results: [[{ transcript, confidence }]], isFinal },
 *   voiceError { error }, voiceEnd.
 */
@CapacitorPlugin(
    name = "AdvantageVoice",
    permissions = { @Permission(alias = AdvantageVoicePlugin.MICROPHONE, strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class AdvantageVoicePlugin extends Plugin {

    static final String MICROPHONE = "microphone";

    /** Silence timeouts for continuous sessions that are not segmented (Android 7-12, or fallback). */
    private static final int CONTINUOUS_SILENCE_MS = 12000;
    /** Minimum session length for a continuous segmented session (Google's recognizer caps this at 5 minutes). */
    private static final int CONTINUOUS_MINIMUM_LENGTH_MS = 5 * 60 * 1000;
    /** Safety net that unmutes the start tone streams if onReadyForSpeech never arrives. */
    private static final long UNMUTE_FALLBACK_MS = 400;
    /** Streams that carry Android's speech start tone. Never STREAM_MUSIC. */
    private static final int[] TONE_STREAMS = { AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM };

    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer = null;
    private boolean recognizerOnDevice = false;
    private int session = 0;
    private boolean active = false;
    private boolean stopping = false;
    private boolean ended = true;
    private String lang = "en-US";
    private int maxAlternatives = 5;
    private boolean partial = false;
    private boolean continuous = false;
    /** True while the running session was started with a segmented session extra. */
    private boolean segmented = false;
    /** Set after a segmented or on-device attempt fails, so later sessions skip that path. */
    private boolean segmentedDisabled = false;
    private boolean onDeviceDisabled = false;
    /** True once the running session has reported it is ready (or produced anything). */
    private boolean sessionReady = false;
    /** Last final phrase delivered from a partial result, so onResults does not repeat it. */
    private String lastPartialFinal = null;
    private final boolean[] toneStreamMuted = new boolean[TONE_STREAMS.length];
    private final Runnable unmuteFallback = this::unmuteToneStreams;

    private boolean micGranted() {
        return getPermissionState(MICROPHONE) == PermissionState.GRANTED;
    }

    @PluginMethod
    public void available(PluginCall call) {
        JSObject ret = new JSObject();
        boolean ok;
        try {
            ok = SpeechRecognizer.isRecognitionAvailable(getContext())
                || (Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext()));
        } catch (Exception e) {
            ok = false;
        }
        ret.put("available", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!micGranted()) {
            requestPermissionForAlias(MICROPHONE, call, "microphoneResult");
            return;
        }
        beginSession(call);
    }

    @PermissionCallback
    private void microphoneResult(PluginCall call) {
        if (!micGranted()) {
            // Same as a browser that blocks the microphone: the switch turns itself off.
            int id = call.getInt("session", 0);
            emitError(id, "not-allowed");
            emit(id, "voiceEnd", null);
            call.resolve();
            return;
        }
        beginSession(call);
    }

    private void beginSession(final PluginCall call) {
        final int id = call.getInt("session", 0);
        lang = call.getString("lang", "en-US");
        if (lang == null || lang.isEmpty()) lang = "en-US";
        Integer max = call.getInt("maxAlternatives", 5);
        maxAlternatives = max == null ? 5 : Math.max(1, Math.min(max, 5));
        partial = Boolean.TRUE.equals(call.getBoolean("interimResults", false));
        continuous = Boolean.TRUE.equals(call.getBoolean("continuous", false));
        main.post(() -> {
            // Reuse the existing recognizer between sessions; only the listener changes.
            if (active && recognizer != null) {
                try {
                    recognizer.cancel();
                } catch (Exception ignored) {}
            }
            active = false;
            session = id;
            ended = false;
            stopping = false;
            sessionReady = false;
            try {
                boolean hasDefault = SpeechRecognizer.isRecognitionAvailable(getContext());
                boolean hasOnDevice = Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
                if (!hasDefault && !hasOnDevice) {
                    fail(id, "service-not-allowed");
                    call.resolve();
                    return;
                }
                startListeningForSession(id, hasDefault);
            } catch (Exception e) {
                active = false;
                unmuteToneStreams();
                fail(id, "audio-capture");
            }
            call.resolve();
        });
    }

    private boolean wantOnDevice(boolean hasDefault) {
        if (Build.VERSION.SDK_INT < 33 || onDeviceDisabled) return false;
        boolean hasOnDevice;
        try {
            hasOnDevice = SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
        } catch (Exception e) {
            hasOnDevice = false;
        }
        if (!hasOnDevice) return false;
        // Continuous listening prefers the on-device recognizer, which supports segmented sessions.
        return continuous || !hasDefault;
    }

    private boolean wantSegmented() {
        return Build.VERSION.SDK_INT >= 33 && continuous && !segmentedDisabled;
    }

    /** Creates or reuses the recognizer and starts listening. Throws if the recognizer cannot be created. */
    private void startListeningForSession(int id, boolean hasDefault) {
        boolean onDevice = wantOnDevice(hasDefault);
        if (recognizer != null && recognizerOnDevice != onDevice) destroyRecognizer();
        if (recognizer == null) {
            recognizer = onDevice
                ? SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext())
                : SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizerOnDevice = onDevice;
        }
        recognizer.setRecognitionListener(new Listener(id));
        segmented = wantSegmented();
        sessionReady = false;
        lastPartialFinal = null;
        active = true;
        muteToneStreams();
        try {
            recognizer.startListening(recognizerIntent());
        } catch (RuntimeException e) {
            unmuteToneStreams();
            throw e;
        }
    }

    private Intent recognizerIntent() {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, maxAlternatives);
        // Continuous sessions on Android 7-12 get final phrases through partial results.
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, partial || continuous);
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
        if (continuous) {
            if (segmented && Build.VERSION.SDK_INT >= 33) {
                // Segmented by minimum length: the session stays open across pauses and each
                // finished phrase arrives in onSegmentResults. (Segmenting by complete silence
                // would end the session after that silence, which is single-phrase behavior.)
                intent.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, CONTINUOUS_MINIMUM_LENGTH_MS);
            } else {
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, CONTINUOUS_SILENCE_MS);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, CONTINUOUS_SILENCE_MS);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, CONTINUOUS_SILENCE_MS);
            }
        }
        return intent;
    }

    // ---- Start tone muting (notification + system streams only) ----

    private AudioManager audioManager() {
        try {
            return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        } catch (Exception e) {
            return null;
        }
    }

    private void muteToneStreams() {
        AudioManager am = audioManager();
        if (am == null) return;
        for (int i = 0; i < TONE_STREAMS.length; i += 1) {
            if (toneStreamMuted[i]) continue;
            try {
                if (am.isStreamMute(TONE_STREAMS[i])) continue; // already muted by the user; leave it
                am.adjustStreamVolume(TONE_STREAMS[i], AudioManager.ADJUST_MUTE, 0);
                toneStreamMuted[i] = true;
            } catch (SecurityException ignored) {
                // Do Not Disturb can refuse the change; the tone may play, listening still works.
            } catch (Exception ignored) {}
        }
        main.removeCallbacks(unmuteFallback);
        main.postDelayed(unmuteFallback, UNMUTE_FALLBACK_MS);
    }

    private void unmuteToneStreams() {
        main.removeCallbacks(unmuteFallback);
        AudioManager am = audioManager();
        for (int i = 0; i < TONE_STREAMS.length; i += 1) {
            if (!toneStreamMuted[i]) continue;
            toneStreamMuted[i] = false;
            if (am == null) continue;
            try {
                am.adjustStreamVolume(TONE_STREAMS[i], AudioManager.ADJUST_UNMUTE, 0);
            } catch (SecurityException ignored) {
            } catch (Exception ignored) {}
        }
    }

    // ---- Fallback ----

    /** True for errors that mean this recognizer or segmented mode cannot run here. */
    private static boolean isModeFailure(int error) {
        if (error == SpeechRecognizer.ERROR_CLIENT) return true;
        if (Build.VERSION.SDK_INT >= 31 && error == SpeechRecognizer.ERROR_SERVER_DISCONNECTED) return true;
        if (Build.VERSION.SDK_INT >= 33 && error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED) return true;
        if (Build.VERSION.SDK_INT >= 33 && error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE) return true;
        if (Build.VERSION.SDK_INT >= 31 && error == SpeechRecognizer.ERROR_CANNOT_CHECK_SUPPORT) return true;
        return false;
    }

    /**
     * If the on-device or segmented path failed before it was listening, retry the same
     * session on the default recognizer and/or without segmented mode. Returns true if retried.
     */
    private boolean tryFallback(int id, int error) {
        if (id != session || ended || stopping || sessionReady) return false;
        if (!isModeFailure(error)) return false;
        boolean changed = false;
        if (recognizerOnDevice && SpeechRecognizer.isRecognitionAvailable(getContext())) {
            onDeviceDisabled = true;
            changed = true;
        }
        if (segmented && !changed) {
            segmentedDisabled = true;
            changed = true;
        }
        if (!changed) return false;
        destroyRecognizer();
        active = false;
        try {
            startListeningForSession(id, true);
            return true;
        } catch (Exception e) {
            active = false;
            unmuteToneStreams();
            return false;
        }
    }

    /** Finish the utterance and deliver its result (browser stop()). */
    @PluginMethod
    public void stop(PluginCall call) {
        final int id = call.getInt("session", session);
        main.post(() -> {
            if (id == session && recognizer != null && active) {
                stopping = true;
                try {
                    recognizer.stopListening();
                } catch (Exception e) {
                    finish(id);
                }
            } else if (id == session && !ended) {
                finish(id);
            }
            call.resolve();
        });
    }

    /** Drop the session without a result (browser abort()). */
    @PluginMethod
    public void abort(PluginCall call) {
        final int id = call.getInt("session", session);
        main.post(() -> {
            if (id == session) {
                // Cancel, but keep the recognizer so the next start can reuse it.
                if (recognizer != null) {
                    try {
                        recognizer.cancel();
                    } catch (Exception ignored) {}
                }
                active = false;
                unmuteToneStreams();
                if (!ended) {
                    ended = true;
                    emitError(id, "aborted");
                    emit(id, "voiceEnd", null);
                }
            }
            call.resolve();
        });
    }

    private void destroyRecognizer() {
        if (recognizer == null) return;
        try {
            recognizer.cancel();
        } catch (Exception ignored) {}
        try {
            recognizer.destroy();
        } catch (Exception ignored) {}
        recognizer = null;
    }

    private void finish(int id) {
        if (id != session || ended) return;
        ended = true;
        active = false;
        unmuteToneStreams();
        emit(id, "voiceEnd", null);
    }

    private void fail(int id, String error) {
        if (id != session || ended) return;
        emitError(id, error);
        finish(id);
    }

    private void emit(int id, String event, JSObject data) {
        JSObject payload = data == null ? new JSObject() : data;
        payload.put("session", id);
        notifyListeners(event, payload);
    }

    private void emitError(int id, String error) {
        JSObject data = new JSObject();
        data.put("error", error);
        emit(id, "voiceError", data);
    }

    /** Emits a voiceResult. Returns true if a non-empty transcript was sent. */
    private boolean emitResults(int id, Bundle results, boolean isFinal) {
        if (results == null) return false;
        ArrayList<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (texts == null || texts.isEmpty()) return false;
        float[] scores = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
        JSArray alternatives = new JSArray();
        for (int i = 0; i < texts.size() && i < maxAlternatives; i += 1) {
            String text = texts.get(i);
            if (text == null || text.trim().isEmpty()) continue;
            JSObject guess = new JSObject();
            guess.put("transcript", text);
            if (scores != null && i < scores.length && scores[i] >= 0f) guess.put("confidence", scores[i]);
            alternatives.put(guess);
        }
        if (alternatives.length() == 0) return false;
        JSArray rows = new JSArray();
        rows.put(alternatives);
        JSObject data = new JSObject();
        data.put("results", rows);
        data.put("isFinal", isFinal);
        emit(id, "voiceResult", data);
        return true;
    }

    private static String mapError(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no-speech";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
            case SpeechRecognizer.ERROR_SERVER:
                return "network";
            case SpeechRecognizer.ERROR_AUDIO:
                return "audio-capture";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "not-allowed";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
            case SpeechRecognizer.ERROR_CLIENT:
                return "aborted";
            default:
                if (Build.VERSION.SDK_INT >= 31 && error == SpeechRecognizer.ERROR_SERVER_DISCONNECTED) return "network";
                if (Build.VERSION.SDK_INT >= 31 && error == SpeechRecognizer.ERROR_TOO_MANY_REQUESTS) return "network";
                if (Build.VERSION.SDK_INT >= 33 && error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED) return "language-not-supported";
                if (Build.VERSION.SDK_INT >= 33 && error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE) return "language-not-supported";
                if (Build.VERSION.SDK_INT >= 31 && error == SpeechRecognizer.ERROR_CANNOT_CHECK_SUPPORT) return "service-not-allowed";
                return "network";
        }
    }

    private static boolean isFatal(int error) {
        return error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
            || error == SpeechRecognizer.ERROR_CLIENT
            || error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS
            || (Build.VERSION.SDK_INT >= 31 && error == SpeechRecognizer.ERROR_SERVER_DISCONNECTED);
    }

    private final class Listener implements RecognitionListener {
        private final int id;

        Listener(int id) {
            this.id = id;
        }

        private boolean stale() {
            return id != session;
        }

        @Override
        public void onReadyForSpeech(Bundle params) {
            if (stale()) return;
            sessionReady = true;
            unmuteToneStreams();
            emit(id, "voiceStart", null);
        }

        @Override
        public void onBeginningOfSpeech() {
            if (stale()) return;
            sessionReady = true;
            emit(id, "voiceAudioStart", null);
        }

        @Override
        public void onRmsChanged(float rmsdB) {}

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {
            // In a continuous segmented session this fires after every phrase; the session goes on.
            if (!stale() && !ended && !(continuous && segmented)) emit(id, "voiceSpeechEnd", null);
        }

        @Override
        public void onError(int error) {
            if (stale() || ended) return;
            if (tryFallback(id, error)) return;
            active = false;
            unmuteToneStreams();
            if (isFatal(error)) destroyRecognizer();
            if (stopping && (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || error == SpeechRecognizer.ERROR_CLIENT)) {
                finish(id);
                return;
            }
            fail(id, mapError(error));
        }

        @Override
        public void onResults(Bundle results) {
            if (stale() || ended) return;
            active = false;
            unmuteToneStreams();
            ArrayList<String> texts = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            String top = texts == null || texts.isEmpty() ? null : texts.get(0);
            boolean repeat = lastPartialFinal != null && top != null && lastPartialFinal.trim().equalsIgnoreCase(top.trim());
            lastPartialFinal = null;
            if (!repeat) emitResults(id, results, true);
            finish(id);
        }

        @Override
        public void onPartialResults(Bundle partialResults) {
            if (stale() || ended) return;
            sessionReady = true;
            // Without segmented sessions (Android 7-12, or fallback) a continuous session can
            // deliver each finished phrase as a partial result flagged final.
            if (continuous && !segmented && partialResults != null && partialResults.getBoolean("final_result", false)) {
                if (emitResults(id, partialResults, true)) {
                    ArrayList<String> texts = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    lastPartialFinal = texts == null || texts.isEmpty() ? null : texts.get(0);
                }
                return;
            }
            if (partial) emitResults(id, partialResults, false);
        }

        @Override
        public void onSegmentResults(Bundle segmentResults) {
            if (stale() || ended) return;
            sessionReady = true;
            // A finished phrase. Deliver it as a final result and keep the session listening.
            emitResults(id, segmentResults, true);
            if (stopping && !continuous) {
                finish(id);
            }
        }

        @Override
        public void onEndOfSegmentedSession() {
            if (stale() || ended) return;
            active = false;
            finish(id);
        }

        @Override
        public void onEvent(int eventType, Bundle params) {}
    }

    @Override
    protected void handleOnPause() {
        // Leaving the app ends listening; the website voice code stops on a hidden page too.
        final int id = session;
        main.post(() -> {
            if (active || !ended) {
                if (recognizer != null) {
                    try {
                        recognizer.cancel();
                    } catch (Exception ignored) {}
                }
                active = false;
                finish(id);
            }
            unmuteToneStreams();
        });
    }

    @Override
    protected void handleOnDestroy() {
        main.post(() -> {
            destroyRecognizer();
            unmuteToneStreams();
        });
    }
}
