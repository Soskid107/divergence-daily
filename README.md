# Divergence Daily

**Solana is busy, but most coins are losing.** A live CoinGecko
divergence dashboard that checks whether chain activity matches market
breadth.

**Live demo:** https://soskid107.github.io/divergence-daily/
**Demo thread:** https://x.com/AmagasakiLA/status/2132610263933235202

![Divergence Daily](assets/screenshot-nav-hero.png)

## Serious vs sample

- **Live:** CoinGecko public market data and Solana mainnet RPC, refreshed
  in the browser. No account, no wallet, no key needed.
- **Sample:** the labelled snapshots in `sample/`, captured
  14 December 2026, shown only when a live call fails or is rate-limited,
  always with their capture time. Cached data is never presented as live.
- **Poll:** the sentiment vote is stored only in your browser for that
  day. This is a static site with no vote server, so no crowd total is
  shown. A made-up percentage would be worse than none.

I built Divergence Daily to answer one question in about 30 seconds: is
Solana busy because the market is broadly healthy, or is the chain busy while
most coins are still down?

The page puts CoinGecko market data next to Solana network data and gives a
plain verdict first, then the evidence behind it. No account, no wallet, and
nothing to install. It is a static site.

Built during the Superteam Earn CoinGecko Long Tail bounty, Analytics, Data
and Media track. Everything in this repo is new work from the bounty window.


## What I found in the sample

Sample captured 14 December 2026, shown in the app with its timestamp:

- The chain was busy: about 1,502 non-vote transactions per second.
- The market was narrow: only 17 of 67 filtered altcoins were up over
  30 days, and the typical coin was down about 20.6%.
- Most of the headline value was parked: about $268.7B of the $346.4B
  top-100 Solana-ecosystem market cap was stablecoin-like, roughly 78%.
- Trading was heavy in thin pools. In the seeded pool snapshot, BROK/WBTC
  held about $107,753 in reserve against about $4.40M traded in 24 hours.

Those numbers change as the data refreshes. The point of the tool is the
comparison, not any single day's figures.

## What the page does

- **Verdict and evidence.** A plain-language verdict, the counts behind it,
  counter-evidence, and what would have to change for the verdict to flip.
- **Breadth.** How many filtered altcoins are up over 24 hours, 7 days and
  30 days, the median move, and how many beat SOL over 7 days. Every claim
  shows its count and denominator.
- **Stablecoin share.** Raw category market cap next to the figure after
  stablecoin-like tokens are removed, so parked dollars are not mistaken
  for risk capital.
- **Coin groups.** DeFi, DePIN and Memes scored from pinned CoinGecko IDs,
  with the formula shown in the app. A group only counts as leading when
  its breadth is at least 60%, so one token cannot carry the label.
- **Pools.** Trending Solana DEX pools with reserve, 24-hour volume, unique
  traders and price move. Pools under $250,000 reserve are flagged thin.
  That threshold is mine, and it is stated on the page.
- **Act today.** Short action lists for a creator, a trader and a writer,
  generated from the day's numbers.
- **Exit-door checker.** Enter a trade size and see it as a percentage of a
  pool's reserve, with 1% and 2% size guides. It is a rough depth check,
  not a price quote.
- **My coins.** A watchlist stored only in your browser, with 24-hour and
  7-day moves from the same market snapshot.
- **Sentiment poll.** "How bullish are you about the market?" Super bullish,
  Bullish, Bearish, or We are cooked. The vote is stored only in your
  browser for that day, and the page puts your feeling next to 30-day
  breadth. This is a static site with no vote server, so no crowd total is
  shown. A made-up percentage would be worse than none.
- **Since yesterday.** The page saves a dated snapshot in your browser and
  compares the next visit against it. The first visit is labelled a
  baseline day. Nothing is backfilled.
- **Share tools.** A dated evidence link, a share card image, snapshot JSON,
  CSV, a 60-second recap script and an X thread, all built from the numbers
  on screen with CoinGecko credit included.
- **Plain words / Calm view.** Same numbers either way. Calm view removes
  motion and softens contrast.

## Data sources

CoinGecko is the core data source. The browser calls:

- `GET /api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem`
  with 24h, 7d and 30d price changes. This drives breadth, movers, volume
  leaders and the stablecoin share.
- `GET /api/v3/coins/markets?vs_currency=usd&ids=...` for the pinned DeFi,
  DePIN and Memes coin IDs.
- `GET /api/v3/coins/solana/market_chart?vs_currency=usd&days=30` as a
  labelled fallback for SOL's 7-day move. The main comparison uses SOL from
  the same markets snapshot as the altcoins, because the daily chart can
  lag that snapshot by hours.
- `GET /api/v3/search/trending` for trending search interest.
- `GET /api/v3/global` for total market cap and BTC dominance.
- `GET /api/v3/onchain/networks/solana/trending_pools` for Solana DEX pools.

Solana network data comes from public mainnet RPC, no key required:
`getHealth`, `getSlot`, `getRecentPerformanceSamples`, `getEpochInfo` and
`getVoteAccounts`. The page tries several public RPC endpoints in order and
uses the first that answers. TPS here means non-vote transactions per
second, averaged over the last five performance samples. It includes failed
transactions, and the page says so.

Data refreshes every three minutes. If a live call fails or is rate-limited,
the page falls back to the labelled snapshots in `sample/` and says they are
cached, with the capture time. It never presents cached data as live.

Attribution: market and pool data are credited to CoinGecko in the page
footer, in the label under each section, and in every generated recap,
thread and share card.

## Keys

No API key is committed to this repo, and none is needed to run the site.

`config.js` ships with an empty value. If you have your own CoinGecko Demo
key, you can put it there for local use with the public market endpoints.
Do not commit a real key.

The onchain pools endpoint needs an Analyst key, so the browser cannot call
it directly without exposing one. I verified that endpoint server-side with
my own key, which is not in this repo or in the page, and seeded
`sample/onchain-snapshot.json` from the response, captured
14 December 2026 at 16:58 UTC. The page first tries the endpoint without a
key. If that does not answer, it shows the seeded snapshot, labelled cached
with its capture time.

## Method and limits

- Altcoin breadth excludes stablecoin-like tokens (priced $0.90 to $1.10
  with a 30-day move under 3%), wrapped BTC and SOL, liquid staking tokens,
  and SOL itself. Cross-chain names that CoinGecko lists in the category
  stay in, and the page does not hide that.
- Denominators are the coins with a non-null change for that window, so
  they differ by window. In the sample: 65 coins at 24 hours, 67 at 7 and
  30 days.
- Stale rows are flagged, not dropped. In the sample, 3 of 100 coins were
  more than 7 days behind the newest update.
- The remainder after removing stablecoin-like tokens still includes SOL
  and wrapped tokens, so the page never calls it the filtered altcoin cap.
  Filtered altcoin cap is shown separately.
- A pool ratio uses that one pool's reserve as the denominator. The top
  seeded pool, BROK/WBTC, does not contain SOL, so nothing here is a claim
  about SOL liquidity.
- Scores and verdicts are descriptive. They summarise what the data shows
  now. They do not predict prices, and this is not financial advice.

## Run it

Static site, no build step and no dependencies:

```bash
cd divergence-daily
python3 -m http.server 8765
# open http://localhost:8765
```

Any static host works, including GitHub Pages. Serve it over HTTP rather
than opening the file directly, because the page fetches the sample JSON.

## Tests

```bash
node --check js/app.js
node tests/worked-example.js   # cohort score worked example, expects 0.925
node tests/consensus.js        # since-yesterday diff, evidence link, thin-pool check
node tests/poll.js             # sentiment poll messages, no fake crowd total
```

## Repo contents

- `index.html`, `css/style.css`, `js/app.js` - the site.
- `config.js` - empty by default, optional local Demo key.
- `.env.example` - documents that no key is required.
- `sample/` - labelled fallback snapshots and sample output captured
  14 December 2026.
- `tests/` - the checks above.
- `assets/` - page images and screenshots.

The demo video is linked from the Superteam submission. Video files and
build scripts are not in this repo.
