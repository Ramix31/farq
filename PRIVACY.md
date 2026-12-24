# Farq 1.2.0

Formerly Steam Currency Converter.

On supported Steam store pages the plugin reads price text, currency metadata and language. Display preferences, onboarding state and a reference-rate cache are saved in Steam Store local storage. This storage can be shared between accounts in the same profile. Reset settings clears these items, the spending settings and the basket budget. Price history and price targets have their own button, described below. Cached rates older than 72 hours are ignored.
The backend requests https://open.er-api.com/v6/latest/USD and, when necessary, https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json . Providers see network metadata such as IP address. The requests include no cart contents, account identifiers or individual price data. Flags are embedded. Clicking the attribution opens the provider site. Rates are requested directly by your PC at most about once an hour while they load normally, as the ExchangeRate-API open access terms allow with attribution. The backup data is published under CC0.

Currency detection may query Steam appdetails using three fixed app IDs and the store country, even when regional comparison is off. These requests omit cookies.
Regional comparison requests prices from Steam using appdetails, packagedetails and ajaxresolvebundles for visible app, package or bundle IDs and the selected country. Explicit regional requests omit cookies. When no country is available, the current-store price request can use the normal Steam session. Turn off Compare with region to disable regional comparisons.

Cart comparison reads the item IDs of your cart from the Steam cart page and may reload that page when the cart changes. The wishlist box runs only on your own wishlist page and reads its app IDs from Steam's own user data. Both then request prices from https://api.steampowered.com (IStoreBrowseService/GetItems) with only the item IDs and a country, without cookies. These IDs are sent to Steam only and are not stored. A budget you type for the basket is saved in the same local storage and is not sent. Cart comparison stops when Compare with region is off; hiding converted prices stops both.

Hovering over a game requests its price in your selected regions from Steam appdetails, together with up to 40 other games on screen so that later previews need fewer requests. These requests omit cookies and contain only app IDs and a country. Results are kept for the browsing session.

Price history on game pages is on by default. It saves the app ID, dates, price and currency of game pages you visit, for up to 400 games, in the same local storage. You can turn it off under Appearance. Price targets save the app ID, game name, your target and the last price for up to 50 games. While a supported store page is open, targets are checked at most about every 30 minutes through GetItems with only item IDs and your store country, without cookies. Neither list is sent anywhere else. Delete price history and targets, in the Budget tab, removes both.

Spending is off until you press Turn on in the Budget tab. It then reads your purchase history from your own Steam account page with your normal Steam session, up to about six months back, and adds it up on your PC. Only the date, type, amount and currency of each purchase are kept, for the current browsing session, together with your Steam ID to avoid mixing accounts. It is read again after about 10 minutes when needed. The on/off choice and your monthly limit are saved in local storage. Nothing is sent to anyone other than Steam. Turn off and clear removes it. The cart page also reads the wallet balance shown by Steam to tell you if it is short; the balance is not stored or sent.

Sale dates are built into the plugin and need no request.

Share as image draws the picture on your PC and copies it only when you press Copy image. It shows your store country, the prices and the selected regions. Nothing is uploaded.

The Windows setup file makes no network requests. It copies the plugin into Millennium's plugins folder, adds it to Millennium's enabled list and keeps a copy of that settings file as config.json.scc-backup.

Update checks request https://raw.githubusercontent.com/Ramix31/steam-currency-converter/main/updates-v2.json when a supported store page is open, at most once every six hours unless you check manually. GitHub sees network metadata such as IP address. No account, cart or price data is sent. Choose Manual only under Updates to stop scheduled checks. The chosen update mode is saved in the same local storage and cleared by Reset settings. Updates are installed only if their digital signature is valid, and the previous plugin files are kept beside the new ones as .scc-bak files.
