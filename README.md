<div align="center">

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:1b2838,100:66c0f4&height=6&section=header" width="100%" alt="">

# 💱 Steam Currency Converter

**See Steam prices in your currency and compare up to five regions without leaving the Store.**

<a href="https://github.com/Ramix31/steam-currency-converter/stargazers"><img src="https://img.shields.io/github/stars/Ramix31/steam-currency-converter?style=for-the-badge&colorA=171a21&color=66c0f4&logo=github&logoColor=c7d5e0" alt="Stars"></a>
<a href="https://github.com/Ramix31/steam-currency-converter/releases/latest"><img src="https://img.shields.io/github/v/release/Ramix31/steam-currency-converter?style=for-the-badge&colorA=171a21&color=a4d007&label=release" alt="Release"></a>
<a href="https://github.com/Ramix31/steam-currency-converter/releases"><img src="https://img.shields.io/github/downloads/Ramix31/steam-currency-converter/total?style=for-the-badge&colorA=171a21&color=4c6b22" alt="Downloads"></a>
<img src="https://img.shields.io/badge/platform-Steam%20%7C%20Windows-1b2838?style=for-the-badge&colorA=171a21&logo=steam&logoColor=c7d5e0" alt="Platform: Steam | Windows">
<img src="https://img.shields.io/badge/currencies-44-66c0f4?style=for-the-badge&colorA=171a21" alt="44 currencies">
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

Choose from 39 regions. Pick a primary region and add up to four more under **Extra regions**. On game pages, prices are sorted from lowest to highest. The **Cheapest** label includes your own store price. Flags identify each region.

![ELDEN RING prices in five regions compared in USD](docs/multi-region.png)

### Compare your whole cart

The cart page shows what the same cart would cost in each region you picked, next to your own store. If something is not sold in a region, the row says how many items are missing and the percentage only counts the rest.

<img src="docs/cart.png" width="420" alt="The same cart priced in five regions">

### Wishlist budget
On your own wishlist a box adds up what the games on sale cost right now, how much you save, and the price of the whole list.

### Share a comparison
Press **Share as image** under a comparison, then **Copy image**, and paste it into any chat.

<img src="docs/share.png" width="600" alt="A shareable image comparing ELDEN RING prices">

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

### Security & reliability

- **Signed updates.** Before installing an update, the plugin checks its digital signature and verifies the destination paths. If either check fails, installation stops.
- **Recovery.** If a file replacement fails, the updater tries to restore the previous files and checks their contents. If it cannot confirm recovery, it warns you and pauses updates for that session.
- **Independent features.** If a cart, wishlist or comparison panel fails, price conversion can keep working. The plugin skips prices it cannot interpret reliably.
- **Installer safeguards.** Setup backs up Millennium’s configuration before changing it. If it cannot read the plugin list safely, it leaves the file alone. You may need to enable the plugin manually.

The plugin skips login, account and checkout pages. It does not change what Steam charges. See [Privacy](PRIVACY.md) for details on requests to Steam and exchange-rate providers.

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
| Cart | ✅ (total) |

<sub>An ambiguous symbol such as `$` or `¥` needs a one-time manual pick.</sub>

## 📥 Install

1. Install [Millennium](https://steambrew.app/).
2. Download **Steam-Currency-Converter-Setup-1.1.1.exe** from the [latest release](https://github.com/Ramix31/steam-currency-converter/releases/latest) and open it. It closes Steam, installs and enables the plugin, then opens Steam again.
3. Open the Store, pick your display currency and press **Save and start**.

The Windows installer is not Authenticode-signed, so Windows may show an unknown publisher warning. If you prefer manual installation, use the ZIP below.

To remove the plugin later, use Windows **Installed apps**.

<details>
<summary><b>Manual install (ZIP)</b></summary>

1. Install [Millennium](https://steambrew.app/).
2. Close Steam completely (right-click the tray icon, then **Exit**).
3. Download **Steam-Currency-Converter-1.1.1.zip** from the [latest release](https://github.com/Ramix31/steam-currency-converter/releases/latest) and extract it.
4. Copy the `steam-currency-converter` folder into `Steam/millennium/plugins`, so that you get `plugins/steam-currency-converter/plugin.json`.
5. Start Steam and enable **Steam Currency Converter** in Millennium's plugin settings.
6. Open the Store, pick your display currency and press **Save and start**.

</details>

To change settings later, click the currency button at the bottom right of the Store.

## 🛠️ Reporting a problem

- **Nothing shows up:** check that the plugin is enabled in Millennium (and the folder layout if you installed manually), then fully restart Steam.
- **A `?` badge:** the store symbol is ambiguous. Open the panel and choose the store currency.
- **A warning badge:** rates could not be refreshed. Check your connection and press **Retry**.

Still stuck? [Open an issue](https://github.com/Ramix31/steam-currency-converter/issues/new) with the page link, your store currency, your display currency and a screenshot.

## 🔒 Privacy

Daily reference rates come from [ExchangeRate-API](https://www.exchangerate-api.com/), with [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) as a backup. Currency detection and price comparison use Steam's own store API. Requests for a specific country omit cookies. If the store country is unknown, the current price request may use your Steam session. Cart comparison and the wishlist budget send item IDs to Steam only. Exchange-rate providers receive no account or cart data. Update checks download a public file from GitHub and can be set to manual only. Full details are in [PRIVACY.md](PRIVACY.md).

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
- دعم 44 عملة.
- قارن سعر اللعبة في 5 مناطق كحد أقصى من أصل 39، وشوف إذا كان متجرك هو الأرخص.
- مقارنة إجمالي العربة كاملة بين المناطق.
- ميزانية قائمة الأمنيات: مجموع الألعاب المخفّضة وكم توفّر.
- مشاركة المقارنة كصورة جاهزة.
- تتعرف على عملة المتجر تلقائيا.
- تشتغل في صفحات الألعاب والعربة وقائمة الأمنيات والبحث والتخفيضات.
- تقدر تغير لون السعر وحجمه ومكانه وطريقة التقريب.
- الواجهة بالعربي والإنجليزي.
- التحديث من داخل ستيم: يطلع سهم `↑` على زر العملة، تفتحه وتضغط **تحديث الآن** وتعيد تشغيل ستيم. وتقدر تخليه تلقائي.
- ما تحوّل الأسعار المشطوبة.
- ما تشتغل في صفحات الدخول والحساب والدفع، وما تغير السعر اللي تدفعه.

### كيف تقارن الأسعار بين المناطق؟

اختر منطقة أساسية، ثم أضف حتى 4 مناطق من **مناطق إضافية**. في صفحة اللعبة بتشوف علم كل دولة وسعرها، مرتبة من الأرخص للأغلى. علامة **الأرخص** تشمل سعر متجرك، فإذا كان سعرك الأقل تظهر بجانبه.

![مقارنة خمس مناطق بالدولار](docs/multi-region.png)

### المقارنة مع منطقة واحدة
في صفحة أي لعبة يطلع مربع فيه سعرها الرسمي في المنطقة اللي تختارها، وسعرك، والسعرين بالعملتين، ومعه أرخص أو أغلى بكم بالمية.

وتقدر تخلي الرقم اللي جنب كل سعر هو سعر المنطقة الثانية، حتى في صفحة البحث والتخفيضات.

![سعر المنطقة جنب كل لعبة](docs/compare-search.png)

من الإعدادات تختار المنطقة ووش يطلع جنب السعر:

![نافذة الإعدادات](docs/settings.png)

المقارنة للمعلومة بس، وتغيير منطقة حسابك عشان الأسعار مخالف لشروط ستيم.

### الأمان واستقرار الإضافة

- **التحديثات الموقّعة** — تتحقق الإضافة من التوقيع الرقمي ومسارات الملفات قبل التثبيت، وتوقف التحديث إذا تعذّر التحقق.
- **استرجاع الملفات** — إذا فشل استبدال ملف، تحاول الإضافة استرجاع الملفات السابقة وتفحص محتواها. إذا تعذّر تأكيد الاسترجاع، يظهر تنبيه وتتوقف التحديثات خلال الجلسة.
- **استقلال المميزات** — إذا تعطّلت مقارنة العربة أو ميزانية الأمنيات، يقدر تحويل الأسعار يستمر. وإذا ما قدرت الإضافة تقرأ السعر بثقة، ما تعرض قيمة محوّلة له.
- **حماية إعدادات Millennium** — يحتفظ المثبّت بنسخة احتياطية قبل التعديل. إذا تعذّرت قراءة قائمة الإضافات بأمان، يترك الملف كما هو، وقد تحتاج تفعّل الإضافة يدويًا.

### طريقة التركيب
1. ثبّت [Millennium](https://steambrew.app/).
2. حمّل ملف **Setup** من [آخر إصدار](https://github.com/Ramix31/steam-currency-converter/releases/latest) وافتحه، وهو يركّب الإضافة ويفعّلها ويشغّل ستيم.
3. افتح المتجر واختر عملتك واضغط **حفظ وبدء التحويل**.

ملف التثبيت غير موقّع بشهادة ويندوز، لذلك قد يظهر تحذير «ناشر غير معروف». تقدر تستخدم ملف ZIP للتركيب اليدوي. التحديثات من داخل ستيم لها توقيع رقمي مستقل.

**التركيب اليدوي (ZIP):**
1. ثبّت Millennium واقفل ستيم بالكامل.
2. حمّل ملف ZIP من [آخر إصدار](https://github.com/Ramix31/steam-currency-converter/releases/latest) وفك الضغط عنه.
3. انقل مجلد `steam-currency-converter` إلى `Steam\millennium\plugins`.
4. شغّل ستيم وفعّل الإضافة من إعدادات Millennium.
5. افتح المتجر واختر عملتك واضغط **حفظ وبدء التحويل**.

إذا استفدت من الإضافة، تقدر تدعمني من <a href="https://ko-fi.com/rahk_04">Ko-fi</a>.

الأسعار المحوّلة تقديرية، وMillennium أداة غير رسمية من Valve فاستخدامه على مسؤوليتك.

</div>

---

<div align="center">

[MIT](LICENSE) · Flags adapted from flag-icons by Lipis, see [FLAGS-LICENSE.txt](FLAGS-LICENSE.txt)

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:66c0f4,100:1b2838&height=6&section=footer" width="100%" alt="">

</div>
