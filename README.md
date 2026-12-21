<div align="center">

# Steam Currency Converter

**See every Steam Store price in your own currency, right next to the original.**

[![Release](https://img.shields.io/github/v/release/Ramix31/steam-currency-converter?label=release)](https://github.com/Ramix31/steam-currency-converter/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Ramix31/steam-currency-converter/total)](https://github.com/Ramix31/steam-currency-converter/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
![Millennium](https://img.shields.io/badge/Millennium-plugin-1b2838)
![Currencies](https://img.shields.io/badge/currencies-47-66c0f4)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/rahk_04)

[English](#english) | [العربية](#arabic)

</div>

---

<a id="english"></a>

## Why

Buying on a Steam region that uses a different currency? Then every price is a mental calculation. This [Millennium](https://steambrew.app/) plugin does the maths for you, directly inside the Steam client, without screenshots, OCR or a separate app.

![Converted prices on the Steam Store specials page](docs/store.png)

## Screenshots

| Converted prices | Settings panel |
|---|---|
| ![Store](docs/store.png) | ![Settings](docs/settings.png) |

<sub>Ukrainian store prices converted to Saudi Riyal (SAR).</sub>

## Features

| | |
|---|---|
| 💱 **47 currencies** | Every currency Steam sells in, from USD and EUR to UAH, SAR, TRY and ARS |
| 🔍 **Auto-detect** | Reads the store currency from the page; asks you only when a symbol like `$` or `¥` is ambiguous |
| 🛒 **Everywhere you shop** | Store pages, cart and total, wishlist, search, sales, bundles and DLC |
| 🎨 **Your style** | Pick the color, size, placement and rounding of converted prices |
| 🌍 **4 languages** | English, Arabic, Spanish and Simplified Chinese, with search by country or currency name |
| 🚫 **Skips struck-through prices** | Only the price you actually pay gets converted |
| 🔁 **Backup rate source** | Falls back to a second provider and keeps the last valid rates for up to 72 hours |
| 🔒 **Stays out of payments** | Never runs on login, account or checkout pages and never changes what Steam charges |

## Install

1. Install [Millennium](https://steambrew.app/).
2. Close Steam completely (right-click the tray icon, then **Exit**).
3. Download **Steam-Currency-Converter-1.0.0.zip** from the [latest release](https://github.com/Ramix31/steam-currency-converter/releases/latest) and extract it.
4. Copy the `steam-currency-converter` folder into `Steam/millennium/plugins`, so that you get `plugins/steam-currency-converter/plugin.json`.
5. Start Steam and enable **Steam Currency Converter** in Millennium's plugin settings.
6. Open the Store, pick your display currency and press **Save and start**.

To change settings later, click the currency button at the bottom right of the Store.

## Troubleshooting

- **Nothing shows up:** check the folder layout from step 4 and that the plugin is enabled, then fully restart Steam.
- **A `?` badge:** the store symbol is ambiguous. Open the panel and choose the store currency.
- **A warning badge:** rates could not be refreshed. Check your connection and press **Retry**.

## Privacy

The plugin only reads price text on supported store pages. It sends no account data, cart contents or prices anywhere. The only network requests are for daily reference rates from [ExchangeRate-API](https://www.exchangerate-api.com/), with [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) as a backup. Full details are in [PRIVACY.md](PRIVACY.md).

## Disclaimer

- Converted prices are estimates based on daily reference rates. Your bank's rate and fees may differ.
- Millennium is an unofficial Steam client modification and is not affiliated with Valve. Use it at your own risk.
- This plugin was written with AI assistance (Claude).

---

<a id="arabic"></a>

<div dir="rtl">

## بالعربي

**Steam Currency Converter** إضافة لـ Millennium تعرض سعر كل لعبة في متجر ستيم بعملتك، جنب السعر الأصلي مباشرة.

![الأسعار المحوّلة في متجر ستيم](docs/store.png)

### المميزات
- دعم 47 عملة، كل العملات اللي يبيع فيها ستيم.
- تتعرف على عملة المتجر تلقائيا.
- تشتغل في صفحات الألعاب والعربة وقائمة الأمنيات والبحث والتخفيضات.
- تقدر تغير لون السعر وحجمه ومكانه وطريقة التقريب.
- الواجهة بالعربي والإنجليزي والإسباني والصيني.
- ما تحوّل الأسعار المشطوبة.
- ما تشتغل في صفحات الدخول والحساب والدفع، وما تغير السعر اللي تدفعه.

### طريقة التركيب
1. ثبّت [Millennium](https://steambrew.app/).
2. اقفل ستيم بالكامل.
3. حمّل الملف من [آخر إصدار](https://github.com/Ramix31/steam-currency-converter/releases/latest) وفك الضغط عنه.
4. انقل مجلد `steam-currency-converter` إلى `Steam\millennium\plugins`.
5. شغّل ستيم وفعّل الإضافة من إعدادات Millennium.
6. افتح المتجر واختر عملتك واضغط **حفظ وبدء التحويل**.

الأسعار المحوّلة تقديرية، وMillennium أداة غير رسمية من Valve فاستخدامه على مسؤوليتك.

</div>

## Support

The plugin is free and always will be. If it saved you some maths (or some money), you can buy me a coffee:

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/rahk_04)

<div dir="rtl">

إذا استفدت من الإضافة، تقدر تدعمني من <a href="https://ko-fi.com/rahk_04">Ko-fi</a>.

</div>

## License

[MIT](LICENSE). Flags adapted from flag-icons by Lipis, see [FLAGS-LICENSE.txt](FLAGS-LICENSE.txt).
