/** Expected App Store FAQ question 1, written out so a reworded catalog fails the tests. */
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
  en: "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, listed on the App Store as Advantage BJJ Scoreboard, is an iPhone app from Advantage App, LLC. It gives you a Brazilian jiu-jitsu scoreboard, a round timer, mock tournament brackets, and Bracket Roster, which saves competitor lists on this device and exports them as a CSV spreadsheet file with the columns name, gym, weight, division, age, and rank. The app's separate full backup is a JSON file.",
  'pt-BR': "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, listado na App Store como Advantage BJJ Scoreboard, é um app para iPhone da Advantage App, LLC. Ele oferece um placar de jiu-jitsu brasileiro, um cronômetro de rounds, chaves de torneio simulado e o Bracket Roster, que salva listas de atletas neste aparelho e as exporta como uma planilha em arquivo CSV com as colunas name, gym, weight, division, age e rank. O backup completo do app é separado e é um arquivo JSON.",
  'es-419': "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, que aparece en el App Store como Advantage BJJ Scoreboard, es una app para iPhone de Advantage App, LLC. Te da un marcador de jiu-jitsu brasileño, un temporizador de rounds, llaves de torneo simulado y el Bracket Roster, que guarda listas de atletas en este dispositivo y las exporta como una hoja de cálculo en un archivo CSV con las columnas name, gym, weight, division, age y rank. La copia de seguridad completa de la app es aparte y es un archivo JSON.",
  'es-ES': "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software, que aparece en el App Store como Advantage BJJ Scoreboard, es una app para iPhone de Advantage App, LLC. Te da un marcador de jiu-jitsu brasileño, un temporizador de rounds, llaves de torneo simulado y el Bracket Roster, que guarda listas de atletas en este dispositivo y las exporta como una hoja de cálculo en un archivo CSV con las columnas name, gym, weight, division, age y rank. La copia de seguridad completa de la app es aparte y es un archivo JSON.",
  ja: "Advantage BJJ Scoreboard, Round Timer, and Mock Tournament Software（App Storeでの名前はAdvantage BJJ Scoreboard）は、Advantage App, LLCのiPhoneアプリです。ブラジリアン柔術のスコアボード、ラウンドタイマー、模擬トーナメントのトーナメント表、Bracket Rosterが使えます。Bracket Rosterは選手名簿をこのデバイスに保存し、name, gym, weight, division, age, rankの列がある表計算用のCSVファイルとして書き出せます。アプリ全体のバックアップはこれとは別で、JSONファイルです。",
};

/** The roster export is a CSV with these headers (BRACKET_ROSTER_CSV_HEADERS). Only the backup is JSON. */
export const ABOUT_CSV_COLUMNS = 'name, gym, weight, division, age';
