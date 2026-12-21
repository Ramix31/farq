# Steam Currency Converter

A [Millennium](https://steambrew.app/) plugin that shows Steam Store prices converted into the currency you choose, next to the original price. It supports 47 Steam currencies.

- Converts prices on store, cart, wishlist, search and sale pages
- Detects the store currency automatically, or lets you choose it
- Interface in English, Arabic, Spanish and Simplified Chinese
- Appearance options: color, size, placement and rounding
- Does not run on login, account or checkout pages and never changes what Steam charges

## Install
1. Install [Millennium](https://steambrew.app/).
2. Close Steam completely.
3. Download the latest release ZIP and copy the `steam-currency-converter` folder into `Steam/millennium/plugins`.
4. Start Steam and enable the plugin in Millennium settings.
5. Open the Store, pick your display currency and press **Save and start**.

## Exchange rates
Rates come from [ExchangeRate-API](https://www.exchangerate-api.com/), with [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) as a backup. They are daily reference rates, so prices are estimates only. See [PRIVACY.md](PRIVACY.md).

## Notes
- Millennium is an unofficial Steam client modification; use it at your own risk.
- This plugin was written with AI assistance (Claude).
- Flags adapted from flag-icons by Lipis, see [FLAGS-LICENSE.txt](FLAGS-LICENSE.txt).

## License
MIT
