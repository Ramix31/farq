# Farq for Steam Deck

See Steam Store prices in your own currency in Gaming Mode. It is a [Decky Loader](https://decky.xyz/) plugin.

![Store prices converted to US dollars](docs/home.png)

- **Your currency** on the home page, search, sales, game, bundle, wishlist and cart pages. The cart always keeps Steam's own price next to it.
- **Second currency**, if you want two. It is left out on cards too small for both.
- **Region comparison** for up to five regions on game pages and in the cart.
- **Last price** you saw on a game page.
- **Steam Family** games are marked.
- **Free now on Epic and GOG** marks, off until you turn them on.
- Works with the controller. English and Arabic.

![Region comparison on a game page](docs/region.png)

## Install

You need Decky Loader. Farq is not in Decky's own plugin store, so install it from the file:

1. Download **Farq-Deck-1.0.1.zip** from the [Farq Deck 1.0.1 release](https://github.com/Ramix31/farq/releases/tag/deck-v1.0.1) to the Deck.
2. Open Decky, press the gear, and turn on **Developer mode** under **General**.
3. Open **Developer**, choose **Install Plugin from ZIP File** and pick the file.
4. Open Farq in Decky and choose your currency. You can turn Developer mode off again.

It does not update itself. To update, install the new ZIP the same way. To remove it, use Decky's plugin list.

## Good to know

- Conversions are estimates. Steam charges its own price in your store currency.
- 1.0.0 was tested on one Steam Deck with Decky Loader 4.0.0. 1.0.1 was tested on the Deck store pages in a PC browser.
- A Steam update can change the store pages and break parts of it.

## Build

`python build.py` puts `extension/farq.js` and `src/` into `Farq-deck.zip`. It needs Python 3 only.

[Privacy](PRIVACY.md) · [MIT license](../LICENSE) · Rates by ExchangeRate-API · Not affiliated with Valve
