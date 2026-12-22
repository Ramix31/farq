<div align="center">

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:1b2838,100:66c0f4&height=6&section=header" width="100%" alt="">

# 💱 Steam Currency Converter

**See every Steam Store price in your own currency, right next to the original.**

<a href="https://github.com/Ramix31/steam-currency-converter/stargazers"><img src="https://img.shields.io/github/stars/Ramix31/steam-currency-converter?style=for-the-badge&colorA=171a21&color=66c0f4&logo=github&logoColor=c7d5e0" alt="Stars"></a>
<a href="https://github.com/Ramix31/steam-currency-converter/releases/latest"><img src="https://img.shields.io/github/v/release/Ramix31/steam-currency-converter?style=for-the-badge&colorA=171a21&color=a4d007&label=release" alt="Release"></a>
<a href="https://github.com/Ramix31/steam-currency-converter/releases"><img src="https://img.shields.io/github/downloads/Ramix31/steam-currency-converter/total?style=for-the-badge&colorA=171a21&color=4c6b22" alt="Downloads"></a>
<img src="https://img.shields.io/badge/platform-Steam%20%7C%20Windows-1b2838?style=for-the-badge&colorA=171a21&logo=steam&logoColor=c7d5e0" alt="Platform: Steam | Windows">
<img src="https://img.shields.io/badge/currencies-46-66c0f4?style=for-the-badge&colorA=171a21" alt="46 currencies">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-c7d5e0?style=for-the-badge&colorA=171a21" alt="MIT license"></a>

<br><br>

<a href="https://github.com/Ramix31/steam-currency-converter/releases/latest"><img src="https://img.shields.io/badge/download-latest%20release-a4d007?style=for-the-badge&colorA=4c6b22&logo=github&logoColor=white" height="40" alt="Download latest release"></a>
<a href="https://ko-fi.com/rahk_04"><img src="https://img.shields.io/badge/support-Ko--fi-FF5E5B?style=for-the-badge&colorA=171a21&logo=ko-fi&logoColor=white" height="40" alt="Support on Ko-fi"></a>

<br><br>

<img src="https://socialify.git.ci/Ramix31/steam-currency-converter/image?description=1&font=Inter&name=1&owner=1&pattern=Circuit%20Board&theme=Dark" width="640" alt="Steam Currency Converter">

[English](#english) · [العربية](#arabic)

</div>

---

<a id="english"></a>

## ✨ Features

### Every price, in your currency
Store pages, cart and total, wishlist, search and sales: each price gets a small badge with the converted amount. Struck-through prices are skipped, so you only see what you would actually pay.

![Converted prices on the Steam Store specials page](docs/store.png)

<sub>Ukrainian store prices converted to US dollars.</sub>

### Set it up in seconds
On your first store visit a panel asks which currency you want. The store currency is detected automatically. For an ambiguous symbol like `$` or `¥`, the plugin asks instead of guessing. Search works by country, currency name or code.

![The settings panel](docs/settings.png)

### Compare up to five regions

Pick a primary region and add up to four more under **Extra regions**. On game pages, prices are sorted from lowest to highest. The **Cheapest** label includes your own store price. Flags identify each region.

![ELDEN RING prices in five regions compared in USD](docs/multi-region.png)

### Compare with another region
Is a game cheaper in another Steam region? On every game page a box shows the official Steam price of the same game in the region you pick (Ukraine by default, 39 regions available), converted to your currency and labelled cheaper, about the same or more expensive.

![Region comparison on a game page](docs/compare.png)

<sub>US store compared with Ukraine: dollars and hryvnias.</sub>

Both prices are shown in both currencies, so you can compare at a glance.

You can also make the badge next to every price show the compare-region price instead of the converted price, on game pages, editions, DLC rows, search and sales:

![Region price on every edition](docs/compare-badges.png)

<sub>US store compared with China: dollars and yuan.</sub>

![Region prices in search results](docs/compare-search.png)

<sub>US store compared with Japan.</sub>

<sub>Comparison is for information only. Buying from another region needs an account and payment method from that region; changing your account region to get lower prices breaks Steam's rules.</sub>

### Updates inside Steam
When a new version is out, a `↑` appears on the currency button. Open the panel and press **Update now** under **Updates**, then restart Steam. You can also switch to automatic updates or manual checks only. Every update is digitally signed, and the plugin refuses any file whose signature does not match.

### Make it yours
Pick the color, font size, placement and rounding of converted prices. Hide them with one click, or reset everything.

### Reliable rates
Daily reference rates from ExchangeRate-API, with a backup provider. If both are unreachable, the last valid rates are kept for up to 72 hours with a clear warning.

### Safe by design
The plugin never runs on login, account or checkout pages and never changes what Steam charges. It sends no account data, cart contents or prices anywhere.

### What works where

| Page | Converted | Currency auto-detected |
|---|:-:|:-:|
| Game, DLC and bundle pages | ✅ | ✅ |
| Cart and cart total | ✅ | ✅ |
| Wishlist | ✅ | ✅ |
| Search, sales and categories | ✅ | ✅ |
| Struck-through original prices | ❌ on purpose | - |
| Login, account and checkout | ❌ on purpose | - |

| Page | Region comparison |
|---|:-:|
| Game pages (box and every edition) | ✅ |
| Search, sales and game lists | ✅ (badge mode) |
| Cart | ❌ converted price only |

<sub>An ambiguous symbol such as `$` or `¥` needs a one-time manual pick.</sub>

## 📥 Install

1. Install [Millennium](https://steambrew.app/).
2. Close Steam completely (right-click the tray icon, then **Exit**).
3. Download **Steam-Currency-Converter-1.0.1.zip** from the [latest release](https://github.com/Ramix31/steam-currency-converter/releases/latest) and extract it.
4. Copy the `steam-currency-converter` folder into `Steam/millennium/plugins`, so that you get `plugins/steam-currency-converter/plugin.json`.
5. Start Steam and enable **Steam Currency Converter** in Millennium's plugin settings.
6. Open the Store, pick your display currency and press **Save and start**.

To change settings later, click the currency button at the bottom right of the Store.

## 🛠️ Reporting a problem

- **Nothing shows up:** check the folder layout from step 4 and that the plugin is enabled, then fully restart Steam.
- **A `?` badge:** the store symbol is ambiguous. Open the panel and choose the store currency.
- **A warning badge:** rates could not be refreshed. Check your connection and press **Retry**.

Still stuck? [Open an issue](https://github.com/Ramix31/steam-currency-converter/issues/new) with the page link, your store currency, your display currency and a screenshot.

## 🔒 Privacy

Daily reference rates come from [ExchangeRate-API](https://www.exchangerate-api.com/), with [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) as a backup. Currency detection and price comparison use Steam's own store API. Requests for a specific country omit cookies. If the store country is unknown, the current price request may use your Steam session. Exchange-rate providers receive no account or cart data. Update checks download a public file from GitHub and can be set to manual only. Full details are in [PRIVACY.md](PRIVACY.md).

## ☕ Support

The plugin is free and always will be. If it saved you some maths (or some money), you can buy me a coffee:

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/rahk_04)

## ⚠️ Disclaimer

- Converted prices are estimates based on daily reference rates. Your bank's rate and fees may differ.
- Millennium is an unofficial Steam client modification and is not affiliated with Valve. Use it at your own risk.

---

<a id="arabic"></a>

<div dir="rtl">

## 🇸🇦 بالعربي

**Steam Currency Converter** إضافة لـ Millennium تعرض سعر كل لعبة في متجر ستيم بعملتك، جنب السعر الأصلي مباشرة.

![الأسعار المحوّلة في متجر ستيم](docs/store.png)

### المميزات
- دعم 46 عملة.
- مقارنة سعر اللعبة بسعرها الرسمي في منطقة ثانية، مثل أوكرانيا أو تركيا.
- تتعرف على عملة المتجر تلقائيا.
- تشتغل في صفحات الألعاب والعربة وقائمة الأمنيات والبحث والتخفيضات.
- تقدر تغير لون السعر وحجمه ومكانه وطريقة التقريب.
- الواجهة بالعربي والإنجليزي.
- التحديث من داخل ستيم: يطلع سهم `↑` على زر العملة، تفتحه وتضغط **تحديث الآن** وتعيد تشغيل ستيم. وتقدر تخليه تلقائي.
- ما تحوّل الأسعار المشطوبة.
- ما تشتغل في صفحات الدخول والحساب والدفع، وما تغير السعر اللي تدفعه.

### مقارنة السعر مع منطقة ثانية
في صفحة أي لعبة يطلع مربع فيه سعرها الرسمي في المنطقة اللي تختارها، وسعرك، والسعرين بالعملتين، ومعه أرخص أو أغلى بكم بالمية.

وتقدر تخلي الرقم اللي جنب كل سعر هو سعر المنطقة الثانية، حتى في صفحة البحث والتخفيضات.

![سعر المنطقة جنب كل لعبة](docs/compare-search.png)

من الإعدادات تختار المنطقة ووش يطلع جنب السعر:

![نافذة الإعدادات](docs/settings.png)

المقارنة للمعلومة بس، وتغيير منطقة حسابك عشان الأسعار مخالف لشروط ستيم.

### طريقة التركيب
1. ثبّت [Millennium](https://steambrew.app/).
2. اقفل ستيم بالكامل.
3. حمّل الملف من [آخر إصدار](https://github.com/Ramix31/steam-currency-converter/releases/latest) وفك الضغط عنه.
4. انقل مجلد `steam-currency-converter` إلى `Steam\millennium\plugins`.
5. شغّل ستيم وفعّل الإضافة من إعدادات Millennium.
6. افتح المتجر واختر عملتك واضغط **حفظ وبدء التحويل**.

إذا استفدت من الإضافة، تقدر تدعمني من <a href="https://ko-fi.com/rahk_04">Ko-fi</a>.

الأسعار المحوّلة تقديرية، وMillennium أداة غير رسمية من Valve فاستخدامه على مسؤوليتك.

</div>

---

<div align="center">

[MIT](LICENSE) · Flags adapted from flag-icons by Lipis, see [FLAGS-LICENSE.txt](FLAGS-LICENSE.txt)

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:66c0f4,100:1b2838&height=6&section=footer" width="100%" alt="">

</div>
