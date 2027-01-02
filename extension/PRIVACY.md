# Privacy Policy: Farq (Browser Extension)

## English

Farq is a free, open source browser extension for `https://store.steampowered.com/*`. Converted prices are estimates based on public exchange rates. Farq does not read your Epic or GOG libraries or other Steam accounts.

### What is read on the page

On Steam Store pages, Farq reads:
- Displayed price text, currency metadata, store country code, and page language.
- App, package, and bundle IDs visible on the page, in your cart, or on your own wishlist page.
- Your Steam wallet balance shown in the store header, to show it in your currency and, on the cart page, to tell you if it is short for the cart total (not stored or sent).
- If you turn on the optional 30-day spending feature in the Budget tab, your Steam account ID and your Steam purchase history on `store.steampowered.com` (up to about 6 months back) to add up your spending locally.
- When you open your cart, the app IDs in it and the list of apps you own on Steam, so Farq can offer a picture of your new games after you buy them. This is on by default. Items marked as gifts are left out.
- Your Steam account ID, to keep family, giveaway, wishlist, spending and new purchase data matched to the signed-in account. It is never sent to the developer or to Epic or GOG.

Inside the Steam desktop client only (not in plain browsers):
- A script on `https://steamloopback.host` (Steam's own internal page that exists only inside the client) reads the list of family-shared and owned games, owner names, and copy counts.
- This data is kept only in the extension's in-memory session storage (`chrome.storage.session`), which is cleared when Steam closes.
- The store page asks only about the games it currently displays. Nothing from this list is sent over the network.
- After the first install or an extension update, Steam must be restarted once for Steam Family badges to work.

### What is stored in the browser and how to delete it

Farq stores data locally in your browser under `store.steampowered.com` and in extension session memory:
- **Local storage (`store.steampowered.com`):** display preferences, setup state, cached exchange rates (ignored if older than 72 hours), wishlist basket budget, spending on/off choice and monthly limit (saved under your Steam account ID, which stays until you use Reset settings or clear site data), price history for up to 400 visited games (app ID, dates, price, currency, store country), price targets for up to 50 games (app ID, game name, target, last price and its store country; a separate list for each Steam account, saved under its Steam account ID), and for Share your new games, separately for each Steam account ID: app IDs from your cart that you do not own yet (waited for up to 7 days), the app IDs of your last purchase, when each was saved and last checked and whether you closed the offer. The last purchase stays until the next one, Reset settings or clearing site data. Because this uses Steam Store local storage, it can be shared between accounts in the same browser profile.
- **Page session storage (`store.steampowered.com`):** regional price cache (up to 10 minutes), hover preview prices and rate-limit timestamps (up to 10 minutes), store currency per country (up to 6 hours), and cached 30-day spending rows (date, type, amount, currency, and Steam ID, refreshed after 10 minutes) while the browser session is active.
- **Extension session storage (`chrome.storage.session`):** kept in memory only and cleared when the browser or Steam client closes. Holds your Steam account ID, the Steam Family shared/owned game list, owner names, and copy counts (inside the Steam client only) and the cached public Epic/GOG giveaway list (when that feature is turned on, refreshed after 1 hour).

To delete stored data:
- Use **Reset settings** in Farq's panel to clear preferences, setup state, cached rates, spending settings, basket budget, saved cart items and last purchase, and session caches.
- Use **Delete price history and targets** in the Budget tab to remove saved price history and the price targets of the account you are signed in to.
- Use **Turn off and clear** in the spending section to disable spending tracking and clear its cached rows.
- Close the browser or Steam client to clear `chrome.storage.session`.
- You can also clear site data for `store.steampowered.com` in your browser settings. Uninstalling the extension alone does not remove data saved under `store.steampowered.com`.

### Network requests

Farq does not operate a developer server and does not collect analytics. However, the extension makes direct requests from your browser to the following hosts, which receive standard network metadata such as your IP address:

1. **`open.er-api.com`** (`/v6/latest/USD`) and backup **`cdn.jsdelivr.net`** (`/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json`)
   - **Purpose:** fetch public USD exchange rates as JSON, at most about once per hour.
   - **Sent:** no cookies, no referrer, no account IDs, no cart contents, and no game or price data.

2. **`store.steampowered.com`**
   - `/api/appdetails`, `/api/packagedetails`, `/actions/ajaxresolvebundles`: fetch public regional prices and detect store currency (using three fixed app IDs: 220, 620, 1245620). Explicit regional requests and hover previews (which include up to 40 nearby visible app IDs to reduce requests) omit cookies and send only item IDs and a country code. When no country code is known, the current-store price request uses your normal Steam session.
   - `/cart/` and `/dynamicstore/userdata/`: read your cart fallback, your wishlist app IDs and, when "Free now on Epic and GOG" is on, the app IDs you own on Steam so games you already have get no badge. The owned app IDs are also read when you open your cart, and on store pages while cart items are waiting, to notice what you bought. Uses your normal same-origin Steam session. The full owned list is not stored or sent; only the bought app IDs are kept, as described above.
   - `/account/history/` and `/account/AjaxLoadMoreHistory/`: used only when you turn on the 30-day spending feature. Uses your normal same-origin Steam session to read your purchase history locally.

3. **`api.steampowered.com`** (`/IStoreBrowseService/GetItems/v1/`)
   - **Purpose:** fetch public item prices and names for cart comparison, price history, wishlist basket, family cart check, giveaway matching, noticing which games are in your cart, the names and artwork for the new games picture, and price target checks (each target at most every 30 minutes while a store page is open).
   - **Sent:** only public item IDs (app, package, or bundle IDs) and a country code. Omits cookies.

4. **`shared.fastly.steamstatic.com`**
   - **Purpose:** load game cover images in the wishlist basket, in Share as image and in Share your new games.
   - **Sent:** standard browser image request for the public asset path returned by Steam.

5. **`store-site-backend-static.ak.epicgames.com`**, **`sections.gog.com`**, and **`gamesdb.gog.com`** (only when you turn on "Free now on Epic and GOG", off by default)
   - **Purpose:** fetch public lists of games currently given away for free on Epic Games Store and GOG, asked again after 1 hour, so Farq can show a badge on matching Steam game pages.
   - **Sent:** no cookies and no list of your games. Only a two-letter country code is sent, plus the public product number of the active GOG giveaway to `gamesdb.gog.com`.

### Share as image and sale dates

- **Share as image** draws the comparison on a local canvas in your browser and copies it to your clipboard only when you click Copy image. Nothing is uploaded.
- **Share your new games** draws names, artwork and the number of games on a local canvas, with no price, account name or date. It is copied or saved as a PNG file only when you click Copy image or Save image. Nothing is uploaded.
- **Sale countdown** uses dates built into the extension and makes no network requests.

### Limited Use and contact

- Farq's use of the information it reads complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including the Limited Use requirements. Your data is not sold, not used for ads, and no person reads it.
- Questions: [github.com/Ramix31/farq/issues](https://github.com/Ramix31/farq/issues). Last updated: December 29, 2026.

---

## العربية

فرق (Farq) إضافة متصفح مجانية ومفتوحة المصدر تعمل على `https://store.steampowered.com/*`. الأسعار المحوّلة تقديرية وتعتمد على أسعار صرف عامة. لا تقرأ الإضافة مكتباتك في Epic أو GOG أو حسابات ستيم أخرى.

### ما تقرأه الإضافة من الصفحة

في صفحات متجر ستيم، تقرأ الإضافة:
- نصوص الأسعار المعروضة، وبيانات العملة، ورمز دولة المتجر، ولغة الصفحة.
- معرفات الألعاب والحزم الظاهرة في الصفحة أو في سلة المشتريات أو في صفحة قائمة أمنياتك.
- رصيد محفظة ستيم الظاهر في أعلى المتجر، لعرضه بعملتك، ولإخبارك في صفحة السلة إن كان أقل من الإجمالي (لا يُحفظ ولا يُرسل).
- عند تفعيل ميزة الإنفاق خلال آخر 30 يومًا اختياريًا من تبويب الميزانية، تقرأ الإضافة معرف حسابك وسجل مشترياتك في `store.steampowered.com` (حتى نحو 6 أشهر سابقة) لحساب المجموع محليًا على جهازك.
- عند فتح السلة، معرفات الألعاب التي فيها وقائمة ما تملكه في ستيم، ليعرض عليك Farq صورة لألعابك الجديدة بعد شرائها. هذه الميزة مفعّلة افتراضيًا، ولا تشمل ما حُدد كهدية.
- معرف حسابك في ستيم، لربط بيانات العائلة والعروض المجانية وقائمة الأمنيات والإنفاق والمشتريات الجديدة بالحساب المسجل. لا يُرسل إلى المطور ولا إلى Epic أو GOG.

داخل تطبيق ستيم فقط (وليس في المتصفحات العادية):
- يقرأ سكربت على `https://steamloopback.host` (صفحة ستيم الداخلية التي توجد داخل التطبيق فقط) قائمة الألعاب المملوكة والمشارَكة عبر عائلة ستيم، وأسماء المالكين، وعدد النسخ.
- تُحفظ هذه القائمة في ذاكرة الإضافة المؤقتة فقط (`chrome.storage.session`) وتُمسح تلقائيًا عند إغلاق ستيم.
- تسأل صفحة المتجر فقط عن الألعاب الظاهرة فيها، ولا يُرسل أي جزء من هذه البيانات عبر الشبكة.
- بعد التثبيت الأول أو بعد تحديث الإضافة، يجب إعادة تشغيل ستيم مرة واحدة لتعمل شارات عائلة ستيم.

### ما يُحفظ في المتصفح وكيفية حذفه

تحفظ الإضافة بياناتها محليًا في متصفحك ضمن نطاق `store.steampowered.com` وفي ذاكرة الجلسة الخاصة بالإضافة:
- **التخزين المحلي (`store.steampowered.com`):** تفضيلات العرض، وحالة الإعداد الأولي، ونسخة مؤقتة من أسعار الصرف (تُهمل إذا مضى عليها أكثر من 72 ساعة)، وميزانية سلة قائمة الأمنيات، وحالة تفعيل الإنفاق والحد الشهري (تُحفظ تحت معرف حسابك في ستيم، ويبقى حتى تستعيد الإعدادات الافتراضية أو تمسح بيانات الموقع)، وسجل الأسعار حتى 400 لعبة زرتها (معرف اللعبة، التواريخ، السعر، العملة، بلد المتجر)، والأسعار المستهدفة حتى 50 لعبة (معرف اللعبة، اسمها، السعر المستهدف، آخر سعر وبلد متجره، في قائمة منفصلة لكل حساب ستيم تُحفظ تحت معرف الحساب)، ولميزة شارك ألعابك الجديدة، بشكل منفصل لكل معرف حساب ستيم: معرفات ما في سلتك ولا تملكه بعد (لمدة أقصاها 7 أيام)، ومعرفات آخر عملية شراء، ووقت حفظ كل منها وآخر فحص، وهل أغلقت العرض. تبقى آخر عملية شراء حتى العملية التالية أو استعادة الإعدادات الافتراضية أو مسح بيانات الموقع. وبما أن هذا التخزين مرتبط بنطاق متجر ستيم، فقد يكون مشتركًا بين الحسابات في نفس ملف تعريف المتصفح.
- **تخزين الجلسة للصفحة (`store.steampowered.com`):** ذاكرة مؤقتة لأسعار المناطق (حتى 10 دقائق)، وأسعار المعاينة عند التمرير وأوقات الحد الأقصى للطلبات (حتى 10 دقائق)، وعملة المتجر لكل دولة (حتى 6 ساعات)، وصفوف سجل الإنفاق المحسوبة (التاريخ، النوع، المبلغ، العملة، ومعرف ستيم، وتُحدّث بعد 10 دقائق) طوال جلسة التصفح فقط.
- **ذاكرة الجلسة للإضافة (`chrome.storage.session`):** تُحفظ في الذاكرة فقط وتُمسح عند إغلاق المتصفح أو تطبيق ستيم. تحتوي على معرف حسابك في ستيم وقائمة ألعاب عائلة ستيم وأسماء المالكين وعدد النسخ (داخل تطبيق ستيم فقط)، وقائمة العروض المجانية العامة لمتجري Epic وGOG (عند تفعيل الميزة، وتُحدّث بعد ساعة).

لحذف البيانات المحفوظة:
- استخدم **استعادة الإعدادات الافتراضية** في لوحة الإضافة لمسح التفضيلات وحالة الإعداد وأسعار الصرف المؤقتة وإعدادات الإنفاق وميزانية السلة وما حُفظ من السلة وآخر عملية شراء وذاكرة الجلسة.
- استخدم **حذف سجل الأسعار والأسعار المستهدفة** في تبويب الميزانية لحذف السجل وأهداف الحساب المسجل دخوله.
- استخدم **إيقاف وحذف** في قسم الإنفاق لإيقاف الميزة وحذف بياناتها المؤقتة.
- أغلق المتصفح أو تطبيق ستيم لمسح `chrome.storage.session`.
- يمكنك أيضًا مسح بيانات موقع `store.steampowered.com` من إعدادات المتصفح. إزالة الإضافة وحدها لا تمسح البيانات المحفوظة ضمن هذا الموقع.

### طلبات الشبكة

لا تدير الإضافة أي خادم خاص بالمطور ولا تجمع بيانات تحليلية. ومع ذلك، يرسل متصفحك طلبات مباشرة إلى المضيفين التاليين، ويتلقى كل مضيف بيانات الشبكة القياسية مثل عنوان IP الخاص بك:

1. **`open.er-api.com`** (`/v6/latest/USD`) والبديل **`cdn.jsdelivr.net`** (`/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json`)
   - **الغرض:** جلب أسعار الصرف العامة مقابل الدولار بصيغة JSON بمعدل لا يتجاوز مرة واحدة في الساعة تقريبًا.
   - **ما يُرسل:** لا ملفات تعريف ارتباط (cookies)، ولا مُحيل (referrer)، ولا معرفات حسابات، ولا محتويات سلة أو بيانات ألعاب.

2. **`store.steampowered.com`**
   - `/api/appdetails` و `/api/packagedetails` و `/actions/ajaxresolvebundles`: جلب الأسعار الإقليمية العامة واكتشاف عملة المتجر (باستخدام ثلاثة معرفات ألعاب ثابتة: 220 و620 و1245620). الطلبات الإقليمية الصريحة وطلبات المعاينة عند التمرير (التي قد تشمل حتى 40 لعبة مجاورة ظاهرة لتقليل الطلبات) لا ترسل ملفات تعريف الارتباط وترسل فقط معرفات العناصر ورمز الدولة. وعند عدم توفر رمز الدولة، قد يستخدم طلب سعر المتجر الحالي جلسة ستيم العادية.
   - `/cart/` و `/dynamicstore/userdata/`: قراءة بيانات السلة الاحتياطية ومعرفات قائمة الأمنيات، وعند تفعيل "المجاني الحين في Epic وGOG" معرفات الألعاب التي تملكها في ستيم حتى لا تظهر العلامة عليها. تُقرأ قائمة ما تملكه أيضًا عند فتح السلة، وفي صفحات المتجر ما دامت ألعاب من السلة في الانتظار، لمعرفة ما اشتريته. تُستخدم جلسة ستيم العادية لنفس النطاق، ولا تُحفظ القائمة الكاملة ولا تُرسل، وتُحفظ فقط معرفات ما اشتريته كما هو موضح أعلاه.
   - `/account/history/` و `/account/AjaxLoadMoreHistory/`: تُستخدم فقط عند تفعيل ميزة الإنفاق خلال 30 يومًا، وذلك عبر جلسة ستيم العادية لقراءة سجل المشتريات محليًا.

3. **`api.steampowered.com`** (`/IStoreBrowseService/GetItems/v1/`)
   - **الغرض:** جلب أسعار العناصر العامة وأسمائها لمقارنة السلة، وسجل الأسعار، وسلة قائمة الأمنيات، وفحص ألعاب العائلة في السلة، ومطابقة العروض المجانية، ومعرفة الألعاب التي في سلتك، وأسماء وصور ألعابك الجديدة، وفحص الأسعار المستهدفة (كل هدف بحد أقصى مرة كل 30 دقيقة أثناء فتح صفحة متجر).
   - **ما يُرسل:** معرفات العناصر العامة ورمز الدولة فقط، دون ملفات تعريف ارتباط.

4. **`shared.fastly.steamstatic.com`**
   - **الغرض:** تحميل صور أغلفة الألعاب في سلة قائمة الأمنيات وفي مشاركة كصورة وفي شارك ألعابك الجديدة.
   - **ما يُرسل:** طلب صورة قياسي من المتصفح لمسار الصورة العام الذي يعيده ستيم.

5. **`store-site-backend-static.ak.epicgames.com`** و **`sections.gog.com`** و **`gamesdb.gog.com`** (فقط عند تفعيل ميزة "المجاني الحين في Epic وGOG"، وهي متوقفة افتراضيًا)
   - **الغرض:** جلب القوائم العامة للألعاب المجانية الحالية على متجري Epic وGOG، مع إعادة الطلب بعد ساعة، لعرض شارة على صفحات الألعاب المطابقة في ستيم.
   - **ما يُرسل:** لا ملفات تعريف ارتباط ولا أي قائمة بألعابك. يُرسل فقط رمز الدولة المكون من حرفين، بالإضافة إلى رقم المنتج العام للعبة المجانية في GOG عند الاستعلام من `gamesdb.gog.com`.

### مشاركة الصورة ومواعيد التخفيضات

- **مشاركة كصورة** ترسم المقارنة محليًا في المتصفح وتنسخها إلى الحافظة فقط عند الضغط على نسخ الصورة، دون رفع أي شيء.
- **شارك ألعابك الجديدة** ترسم أسماء الألعاب وصورها وعددها محليًا، دون سعر أو اسم حساب أو تاريخ. تُنسخ أو تُحفظ كملف PNG فقط عند الضغط على نسخ الصورة أو حفظ الصورة، دون رفع أي شيء.
- **العدّاد التنازلي للتخفيضات** يعتمد على تواريخ مدمجة في الإضافة ولا يجري أي طلبات شبكة.

### الاستخدام المحدود والتواصل

- يلتزم استخدام Farq للمعلومات التي يقرؤها [بسياسة بيانات المستخدم في متجر Chrome](https://developer.chrome.com/docs/webstore/program-policies/policies)، بما فيها متطلبات الاستخدام المحدود. لا تُباع بياناتك ولا تُستخدم للإعلانات ولا يطّلع عليها أي شخص.
- للأسئلة: [github.com/Ramix31/farq/issues](https://github.com/Ramix31/farq/issues). آخر تحديث: 29 ديسمبر 2026.
