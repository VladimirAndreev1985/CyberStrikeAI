# Frontend i18n

[中文](../zh-CN/frontend-i18n.md) · [Русский: ветка ru](../ru-RU/localization.md)

The web UI is a React + Semi Design single-page app. Translations come from
`web/frontend/src/lib/i18n.jsx`, backed by the same JSON files the backend ships.

## Files

```text
web/static/i18n/zh-CN.json
web/static/i18n/en-US.json
web/static/i18n/ru-RU.json
web/static/i18n/ar-SA.json
web/frontend/src/lib/i18n.jsx
```

## Runtime behavior

- Preference is stored in `localStorage['csai_lang']`; otherwise it follows `navigator.language`, defaulting to `zh-CN`.
- The provider loads the active language plus `zh-CN` and `en-US` fallbacks; Russian lookups fall back `ru-RU → en-US → zh-CN → caller default`; other locales retain `active → zh-CN → en-US → caller default`.
- Switching language updates `<html lang>`, sets `dir="rtl"` for Arabic, and swaps Semi's `ConfigProvider` locale.
- No page reload is required; `useT()` re-renders consumers.

## Usage

```jsx
const t = useT();
t('vulnerability.title');
t('common.minutesAgo', { n: 5 });          // {{n}} interpolation
t('chat.unknownKey', null, '中文兜底');     // explicit Chinese fallback
```

Rules:

1. Every visible string goes through `t(...)` with a Chinese fallback as the third argument.
2. Add new keys to `zh-CN.json` and `en-US.json` together; this branch also requires matching `ru-RU.json` entries. Arabic may rely on the fallback chain.
3. Format dates with `formatDateTime`/`relativeTime` from `src/lib/format.js`.
4. Keep keys stable across releases; new presentation-only entries use `ui.<domain>.<key>`.


Module-level display metadata uses `localized(t => ...)` from `i18n-core.js`.
The returned getter caches values per translator so object identity remains stable
within a locale. Components consume `useT()` and pass `t` into getters; presentation
helpers can use the active translator. Include `t` in memo dependencies when the
computed result contains translated labels. Do not add locale dependencies to
network or mutation effects merely to translate their messages.

Never translate persisted identifiers, executable query examples, prompt templates
or parser aliases. Built-in role labels and known login errors are translated only
at the display boundary. User-authored descriptions and unknown server text retain
their original content.

Run `node --test tests/*.test.mjs` and the Russian Playwright suite from
`web/frontend`, then `npm run build`. Commit `web/static/app` with its corresponding
sources because server updates do not build React assets.
