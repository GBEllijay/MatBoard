/** Expected App Store FAQ questions 1 and 14, written out so a reworded catalog fails the tests. */
import type { DndLanguage } from './doNotDisturbFaq.testdata.ts';

export const ABOUT_OLD_ANSWER_EN =
  "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, listed on the App Store as Advantage BJJ Scoreboard, is an iPhone app from Advantage App, LLC. It gives you a Brazilian jiu-jitsu scoreboard, a round timer, mock tournament brackets, and Bracket Roster, which lets you save competitor lists on this device and export a JSON backup.";

export const ABOUT_QUESTION: Record<DndLanguage, string> = {
  en: "What is this app?",
  'pt-BR': "O que é este app?",
  'es-419': "¿Qué es esta app?",
  'es-ES': "¿Qué es esta app?",
  ja: "これはどんなアプリですか？",
};

export const ABOUT_ANSWER: Record<DndLanguage, string> = {
  en: "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, listed on the App Store as Advantage BJJ Scoreboard, is an iPhone app from Advantage App, LLC. It gives you a Brazilian jiu-jitsu scoreboard, a round timer, mock tournament brackets, and Bracket Roster, which saves competitor lists on this device and exports them as a CSV spreadsheet file.",
  'pt-BR': "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, listado na App Store como Advantage BJJ Scoreboard, é um app para iPhone da Advantage App, LLC. Ele oferece um placar de jiu-jitsu brasileiro, um cronômetro de rounds, chaves de torneio simulado e o Bracket Roster, que salva listas de atletas neste aparelho e as exporta como uma planilha em arquivo CSV.",
  'es-419': "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, que aparece en el App Store como Advantage BJJ Scoreboard, es una app para iPhone de Advantage App, LLC. Te da un marcador de jiu-jitsu brasileño, un temporizador de rounds, llaves de torneo simulado y el Bracket Roster, que guarda listas de atletas en este dispositivo y las exporta como una hoja de cálculo en un archivo CSV.",
  'es-ES': "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, que aparece en el App Store como Advantage BJJ Scoreboard, es una app para iPhone de Advantage App, LLC. Te da un marcador de jiu-jitsu brasileño, un temporizador de rounds, llaves de torneo simulado y el Bracket Roster, que guarda listas de atletas en este dispositivo y las exporta como una hoja de cálculo en un archivo CSV.",
  ja: "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software（App Storeでの名前はAdvantage BJJ Scoreboard）は、Advantage App, LLCのiPhoneアプリです。ブラジリアン柔術のスコアボード、ラウンドタイマー、模擬トーナメントのトーナメント表、Bracket Rosterが使えます。Bracket Rosterは選手名簿をこのデバイスに保存し、表計算用のCSVファイルとして書き出せます。",
};

/** Question 1 never mentions these roster columns or the backup, in English or in translation. */
export const ABOUT_BANNED =
  /\b(weight|age|rank|ranks|JSON|backup|peso|idade|faixa|gradua\w*|edad|cintur\w*|rango|copia de seguridad|columns?|colunas|columnas)\b|体重|年齢|ランク|帯|バックアップ|列/i;

export const ROSTER_OLD_QUESTION_EN = "Where are my competitor lists stored?";
export const ROSTER_OLD_ANSWER_EN =
  "Only on this iPhone. Bracket Roster entries (name, gym, weight, division, age, and rank) are entered by you and kept in the app’s on-device storage, along with mock tournament brackets, timer settings, match length, and sound choices. Age and weight can be a minor’s, and they stay on the device only. Any rank you enter in Bracket Roster is self-reported and is there only to help you organize your roster and brackets. It is not a certification or a verification of anyone’s level. Nothing in that storage is sent to Advantage App, LLC. You can export a JSON backup to the Files app or AirDrop it, and import it on another device. Importing a backup replaces the data already on the device you import into.";

export const ROSTER_QUESTION: Record<DndLanguage, string> = {
  en: "Where is my bracket roster stored?",
  'pt-BR': "Onde fica salvo o meu Bracket Roster?",
  'es-419': "¿Dónde se guarda mi Bracket Roster?",
  'es-ES': "¿Dónde se guarda mi Bracket Roster?",
  ja: "Bracket Rosterはどこに保存されますか？",
};

export const ROSTER_ANSWER: Record<DndLanguage, string> = {
  en: "Only on this iPhone. Your Bracket Roster entries are kept in the app's on-device storage, and nothing in that storage is sent to Advantage App, LLC. You can export your Bracket Roster entries as a CSV spreadsheet file. That is the only way to export them on their own.",
  'pt-BR': "Somente neste iPhone. Suas entradas do Bracket Roster ficam no armazenamento do app neste aparelho, e nada desse armazenamento é enviado à Advantage App, LLC. Você pode exportar suas entradas do Bracket Roster como uma planilha em arquivo CSV. Essa é a única forma de exportá-las separadamente.",
  'es-419': "Solo en este iPhone. Tus entradas del Bracket Roster se guardan en el almacenamiento de la app en el dispositivo, y nada de ese almacenamiento se envía a Advantage App, LLC. Puedes exportar tus entradas del Bracket Roster como una hoja de cálculo en un archivo CSV. Es la única forma de exportarlas por separado.",
  'es-ES': "Solo en este iPhone. Tus entradas del Bracket Roster se guardan en el almacenamiento de la app en el dispositivo, y nada de ese almacenamiento se envía a Advantage App, LLC. Puedes exportar tus entradas del Bracket Roster como una hoja de cálculo en un archivo CSV. Es la única forma de exportarlas por separado.",
  ja: "このiPhoneの中だけです。Bracket Rosterの項目はアプリのデバイス内ストレージに保存され、そのストレージの内容がAdvantage App, LLCに送信されることはありません。Bracket Rosterの項目は表計算用のCSVファイルとして書き出せます。単独で書き出す方法はこれだけです。",
};

/**
 * Question 14 leaves out age, weight, rank, the backup and its JSON file, AirDrop, the Files app, import,
 * mock tournament brackets, timer settings, match length, and sound choices, in English and in translation.
 * 「ファイル」 is the Files app; the CSVファイル in the answer is a file.
 */
export const ROSTER_BANNED = new RegExp(
  [
    String.raw`\b(age|ages|weight|weights|rank|ranks|minor'?s?|JSON|backups?|AirDrop|Files|import\w*|brackets|mock tournament|timer|match length|sound|sounds)\b`,
    String.raw`\b(idade|peso|faixa|gradua\w*|menor|chaves|torneio|cronômetro|duração|som|sons|Arquivos|importa\w*)\b`,
    String.raw`\b(edad|cintur\w*|rango|llaves|torneo|temporizador|duración|sonido|sonidos|Archivos|copia de seguridad)\b`,
    '年齢|体重|ランク|帯|未成年|バックアップ|読み込|インポート|「ファイル」|ファイルApp|トーナメント|タイマー|試合時間|サウンド',
  ].join('|'),
  'i',
);
