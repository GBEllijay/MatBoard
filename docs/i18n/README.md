# White edition i18n

English is the source of truth and the fallback. `pt-BR`, `es-419`, and `ja` repeat the keys with empty strings so a translation can be dropped in later. Empty strings fall back to English. Plurals use i18next and `Intl.PluralRules`: pt-BR treats 0 and 1 as `one`, es-419 treats only 1 as `one`, and ja has only `other`.

`src/locales/ios-en/` is the slice shipped in the iPhone bundle. It omits strings that must not appear there (other editions, browser, website).

## Adding a string

1. Call `t('namespace:key')` from `src/i18n/t.ts`. Use `{{name}}` for values. Do not glue translated pieces together in code.
2. Put the current English in `src/locales/en/<namespace>.json`. Do not reword it.
3. Run `npm run i18n:csv` and commit the CSV.

Namespaces: `common`, `scoreboard`, `timer`, `brackets`, `roster`, `settings`, `help`, `ios`.

`npm run i18n:check` fails if a White TSX file grows a new hardcoded user-visible string. The file list is `scripts/i18n/white-tsx.txt`.

## Do not translate

Leave these in English inside every language: Advantage, Coach, Pro, Student Edition, Media. The edition name White stays English. The competitor side White is a different word (the label key is `scoreboard:whiteSide`).

**Bracket Roster** is the product name of that screen. The glossary says to keep the words “Bracket Roster” in pt-BR and put Portuguese around them (“o Bracket Roster”). The key is still in the catalog so the note travels with the string.

**Parou** and **Combate** are recorded audio cues. Do not retitle them. The button labels `PAROU! ("STOP!")` and `COMBATE! ("FIGHT!")` stay as written.

Timer skins already say **Ordem e Progresso**, **Brasil**, and **Calçadão**. Those stay as literals and are not keys.

CSV column headers for Bracket Roster stay `name,gym,weight,division,age,rank` so a file saved in one language imports in another. The export starts with a UTF-8 BOM for Excel. Shift_JIS / CP932 import is not in this change.

Roster order uses `Intl.Collator` for the active language. Stored division and weight strings stay English. `matchLongestFirst` is longest-phrase-first and does not use `\\b`, for the day a label alias is matched. The penalty and division parsers are not run on translated text.

`:lang(ja)` turns off CSS uppercase and letter-spacing and uses Hiragino Sans, Hiragino Kaku Gothic ProN, Yu Gothic, Noto Sans JP. Ma Shan Zheng is not used for Japanese.

## Stored values

Round menu values, win and DQ enums, and division and weight class strings are stored in English. `t()` is only the label. `canonicalRoundValue`, `ibjjfPenalties.ts`, and `divisionFields.ts` must keep receiving the stored English. `storedClassLabel()` is for the screen only.

## Plurals

Count sentences use i18next suffixes `_one`, `_other`, and `_many`. Portuguese treats 0 and 1 as `one` (“0 atleta”, “1 atleta”, “2 atletas”).

## Language switch

The Settings control stays hidden until a translation ships (`LANGUAGES_ENABLED` is false). The language still follows the browser or phone: the first match in `navigator.languages` wins (`pt-BR` and other Portuguese tags, `ja`). Spanish uses `es-ES` only for `es-ES` (language `es`, region `ES`). Every other `es` and `es-*` uses `es-419`. Anything else stays English. A saved choice in `advantage.language` overrides that. `?lang=` overrides the saved choice for that visit and shows the control. `pseudo` wraps extracted copy in ⟦ ⟧. `<html lang>` follows the active language. Empty catalogs still fall back to the English words.

`es-419` is the full Spanish catalog. `es-ES` is sparse: it holds only the keys that differ, and a missing key resolves `es-ES` → `es-419` → English. The catalog check allows that sparseness and fails if `es-ES` contains a key that is not in English.

Numbers and weights use `Intl.NumberFormat` for the active language, so es-ES writes `7,5 kg` and es-419 keeps a point. Time of day uses `Intl.DateTimeFormat`; es-ES is 24-hour (`hourCycle: h23`). Countdown clocks such as `05:00` stay fixed. Prices stay US dollars.

The iPhone project lists `en`, `pt-BR`, `es-419`, `es-ES`, and `ja` so Settings can offer a per-app language. WKWebView then reports that choice through `navigator.languages`.

TV uppercase goes through `localeUpper` or CSS `text-transform: uppercase`, which uses that `lang`.

## Translator file

`docs/i18n/white-en-for-translation.csv` columns: `key`, `english`, `context`, `max_length`. `max_length` is the hard limit from the pt-BR tone guide when the surface is known (button 18, chip 12, TV column 8, splash 34, toast 80, helper 120).
