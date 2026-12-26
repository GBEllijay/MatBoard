import { resources as iosResources } from './catalog.ios.ts';

/**
 * Android (Google Play) catalog. The White-safe iPhone catalog, plus the Android
 * voice-command strings, because Android uses the shared voice activation backed
 * by Android's built-in SpeechRecognizer (owner, Dec 19 2026). The iPhone catalog
 * and build are not changed.
 *
 * Only the voice keys are defined here. Importing the website locale files would
 * also bundle their other strings, which fail the White-only bundle check.
 */
const WEB_VOICE: Record<string, { timer: Record<string, string>; help: Record<string, string> }> = {
  "en": {
    timer: {
          "voiceSwitch": "Tap the checkbox once. Wait for the blue Listening label, then say \"Advantage, start\", \"Advantage, resume\", \"Advantage, stop\", \"Advantage, pause\", \"Advantage, reset\", or \"Advantage, next round\". Your device's built-in speech recognition processes your voice commands. Advantage never records or stores audio.",
          "scoreboardVoiceSwitch": "Tap the checkbox once. Wait for the blue Listening label, then say the color and the call, such as \"blue three\" or \"white advantage\". The clock does not need a color: say timer start, start, time, or pause. Say \"Combate, fight!\" to start the clock and \"Parou, stop!\" to stop it. The words are matched by how they sound, not only by spelling. Do not say Advantage first. Your device's built-in speech recognition processes your voice commands. Advantage never records or stores audio.",
          "scoreboardVoiceSwitchClock": "Tap the checkbox once. Wait for the blue Listening label, then say start or start timer, stop or stop timer, pause, or reset timer. You do not need to say Advantage when using the voice-activated scoreboard timer. Your device's built-in speech recognition processes your voice commands. Advantage never records or stores audio.",
          "theBrowserBlockedTheMicrophoneTapTheSwitch": "Microphone access is blocked. Tap the checkbox to try again."
    },
    help: {
          "turnOnVoiceCommandsThenSay": "Tap the checkbox once. Wait for the blue Listening label, then say one of these."
    },
  },
  "pt-BR": {
    timer: {
          "voiceSwitch": "Toque na caixa de seleção uma vez. Espere o rótulo azul Ouvindo e depois diga \"Advantage, iniciar\", \"Advantage, continuar\", \"Advantage, parar\", \"Advantage, pausar\", \"Advantage, zerar\" ou \"Advantage, próximo round\". O reconhecimento de fala integrado do seu dispositivo processa seus comandos de voz. O Advantage nunca grava nem guarda áudio.",
          "scoreboardVoiceSwitch": "Toque na caixa de seleção uma vez. Espere o rótulo azul Ouvindo e diga a cor e o comando, como \"blue three\" ou \"white advantage\". O relógio não precisa de cor: timer start, start, time ou pause. Diga \"Combate, fight!\" para iniciar o relógio e \"Parou, stop!\" para pará-lo. Vale o som, não só a escrita. Não diga Advantage primeiro. O reconhecimento de fala integrado do seu dispositivo processa seus comandos de voz. O Advantage nunca grava nem guarda áudio.",
          "scoreboardVoiceSwitchClock": "Toque na caixa de seleção uma vez. Espere o rótulo azul Ouvindo e diga start ou start timer, stop ou stop timer, pause, ou reset timer. Você não precisa dizer Advantage primeiro. O reconhecimento de fala integrado do seu dispositivo processa seus comandos de voz. O Advantage nunca grava nem guarda áudio.",
          "theBrowserBlockedTheMicrophoneTapTheSwitch": "O acesso ao microfone foi bloqueado. Toque na caixa de seleção para tentar de novo."
    },
    help: {
          "turnOnVoiceCommandsThenSay": "Toque na caixa de seleção uma vez. Espere o rótulo azul Ouvindo e depois diga um destes."
    },
  },
  "es-419": {
    timer: {
          "voiceSwitch": "Toca la casilla una vez. Espera la etiqueta azul Escuchando y luego di “Advantage, inicia”, “Advantage, reanuda”, “Advantage, detén”, “Advantage, pausa”, “Advantage, restablece” o “Advantage, siguiente round”. El reconocimiento de voz integrado de tu dispositivo procesa tus comandos de voz. Advantage nunca graba ni guarda audio.",
          "scoreboardVoiceSwitch": "Toca la casilla una vez. Espera la etiqueta azul Escuchando y di el color y la llamada, como “blue three” o “white advantage”. El reloj no necesita un color: timer start, start, time o pause. Di “Combate, fight!” para iniciar el reloj y “Parou, stop!” para detenerlo. Se reconocen por cómo suenan, no solo por cómo se escriben. No digas Advantage primero. El reconocimiento de voz integrado de tu dispositivo procesa tus comandos de voz. Advantage nunca graba ni guarda audio.",
          "scoreboardVoiceSwitchClock": "Toca la casilla una vez. Espera la etiqueta azul Escuchando y di start o start timer, stop o stop timer, pause, o reset timer. No necesitas decir Advantage primero. El reconocimiento de voz integrado de tu dispositivo procesa tus comandos de voz. Advantage nunca graba ni guarda audio.",
          "theBrowserBlockedTheMicrophoneTapTheSwitch": "El acceso al micrófono está bloqueado. Toca la casilla para intentarlo de nuevo."
    },
    help: {
          "turnOnVoiceCommandsThenSay": "Toca la casilla una vez. Espera la etiqueta azul Escuchando y luego di uno de estos."
    },
  },
  "es-ES": {
    timer: {},
    help: {},
  },
  "ja": {
    timer: {
          "voiceSwitch": "チェックボックスを一度タップし、青い「聞き取り中」が出てから「Advantage, start」「Advantage, resume」「Advantage, stop」「Advantage, pause」「Advantage, reset」「Advantage, next round」と話しかけてください。端末内蔵の音声認識が音声コマンドを処理します。Advantageが音声を録音・保存することはありません。",
          "scoreboardVoiceSwitch": "チェックボックスを一度タップし、青い「聞き取り中」が出てから色とコールを言います。例は「blue three」や「white advantage」です。時計に色は不要です。timer start、start、time、pause が使えます。時計を始めるには「Combate, fight!」、止めるには「Parou, stop!」と言います。つづりだけでなく、聞こえた音でも判別します。最初に Advantage とは言いません。端末内蔵の音声認識が音声コマンドを処理します。Advantageが音声を録音・保存することはありません。",
          "scoreboardVoiceSwitchClock": "チェックボックスを一度タップし、青い「聞き取り中」が出てから、start か start timer、stop か stop timer、pause、reset timer のいずれかを言います。最初に Advantage と言う必要はありません。端末内蔵の音声認識が音声コマンドを処理します。Advantageが音声を録音・保存することはありません。",
          "theBrowserBlockedTheMicrophoneTapTheSwitch": "マイクへのアクセスがブロックされています。チェックボックスをタップして、もう一度お試しください。"
    },
    help: {
          "turnOnVoiceCommandsThenSay": "チェックボックスを一度タップし、青い「聞き取り中」が出てから、次のように話します。"
    },
  },
};

type Bundle = Record<string, Record<string, string>>;

function withVoice(base: Bundle, lang: string): Bundle {
  const voice = WEB_VOICE[lang] ?? { timer: {}, help: {} };
  return {
    ...base,
    timer: { ...base.timer, ...voice.timer },
    help: { ...base.help, ...voice.help },
  };
}

const ios = iosResources as unknown as Record<string, Bundle>;

export const resources = {
  ...ios,
  en: withVoice(ios["en"], "en"),
  "pt-BR": withVoice(ios["pt-BR"], "pt-BR"),
  "es-419": withVoice(ios["es-419"], "es-419"),
  "es-ES": withVoice(ios["es-ES"], "es-ES"),
  ja: withVoice(ios["ja"], "ja"),
};
