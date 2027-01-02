# Farq for Steam Deck: privacy

Farq has no server, no account, no ads and no statistics. Nothing about you is sent to the developer.

**Kept on the Deck**
- Your settings, in Steam's own local storage.
- The prices of game pages you visit (app ID, dates, price, currency, store country), for up to 400 games, in the store page's local storage. Turn it off with "Last price".
- Your Steam Family's shared games and DLC, and the name of the family member who owns them. Steam already lists these. Farq keeps them in memory only and never sends them anywhere. Turn it off with "Steam Family games".

**Requests**
- `open.er-api.com`, or `cdn.jsdelivr.net` as a backup: exchange rates, at most about once an hour.
- `store.steampowered.com` and `api.steampowered.com`: prices for the regions you pick, last price, cart and wishlist totals. Regional requests send item IDs and a country, without cookies. Your cart, your wishlist and the list of apps you own are read from Steam with your normal Steam session.
- `store-site-backend-static.ak.epicgames.com`, `sections.gog.com`, `gamesdb.gog.com`: only if you turn on "Free now on Epic and GOG". They get a two-letter country code and the public number of the GOG giveaway, not your games.

These services see your IP address, as with any website.

**How it reaches the store page**
Farq uses the same local Steam connection that Decky Loader uses (`localhost:8080`, on the Deck itself). It only attaches to Steam Store pages. It does not add to your cart or buy anything.
