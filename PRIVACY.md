# Steam Currency Converter 1.1.0
On supported Steam store pages the plugin reads price text, currency metadata and language. Display preferences, onboarding state and a reference-rate cache are saved in Steam Store local storage. This storage can be shared between accounts in the same profile. Reset settings clears these items. Cached rates older than 72 hours are ignored.
The backend requests https://open.er-api.com/v6/latest/USD and, when necessary, https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json . Providers see network metadata such as IP address. The requests include no cart contents, account identifiers or individual price data. Flags are embedded. Clicking the attribution opens the provider site.

Currency detection may query Steam appdetails using three fixed app IDs and the store country, even when regional comparison is off. These requests omit cookies.
Regional comparison requests prices from Steam using appdetails, packagedetails and ajaxresolvebundles for visible app, package or bundle IDs and the selected country. Explicit regional requests omit cookies. When no country is available, the current-store price request can use the normal Steam session. Turn off Compare with region to disable regional comparisons.

Cart comparison reads the item IDs of your cart from the Steam cart page and may reload that page when the cart changes. The wishlist budget runs only on your own wishlist page and reads its app IDs from Steam's own user data. Both then request prices from https://api.steampowered.com (IStoreBrowseService/GetItems) with only the item IDs and a country, without cookies. These IDs are sent to Steam only and are not stored. Cart comparison stops when Compare with region is off; hiding converted prices stops both.

Share as image draws the picture on your PC and copies it only when you press Copy image. It shows your store country, the prices and the selected regions. Nothing is uploaded.

The Windows setup file makes no network requests. It copies the plugin into Millennium's plugins folder, adds it to Millennium's enabled list and keeps a copy of that settings file as config.json.scc-backup.

Update checks request https://raw.githubusercontent.com/Ramix31/steam-currency-converter/main/updates-v2.json when a supported store page is open, at most once every six hours unless you check manually. GitHub sees network metadata such as IP address. No account, cart or price data is sent. Choose Manual only under Updates to stop scheduled checks. The chosen update mode is saved in the same local storage and cleared by Reset settings. Updates are installed only if their digital signature is valid, and the previous plugin files are kept beside the new ones as .scc-bak files.
