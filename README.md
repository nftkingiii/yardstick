# Yardstick

Walkthrough video: https://youtu.be/G7sYuBn99mM

Measures intelligence providers on real business tasks. For each answer it records whether the answer is usable, whether it is correct against ground truth read at run time, how long it took, and what it cost. The headline number is **cost per fulfilled task**: total spend divided by the answers that were both usable and correct. It also shows where NVIDIA Nemotron with no tools matches Telegraph and where it can't.

Telegraph commercial use cases #22 (NVIDIA: Enterprise AI Performance & Economics Intelligence) and #24 (GPU Infrastructure & Inference Economics Intelligence, see [Inference economics](#inference-economics)).

## Results (single run, 2026-12-02 17:34–17:58 UTC)

24 tasks across 8 Telegraph intents. Each task went to Telegraph's live rank-1, rank-2 and rank-3 miners and to two Nemotron models through NVIDIA's API with no tools. Full table: [`results/scorecard.md`](results/scorecard.md). Every answer, receipt and truth read is in [`results/scorecard.json`](results/scorecard.json) and `runs/`.

| Provider | Usable | Fulfilled (usable and correct) | Spend | Cost per fulfilled task | Latency p50 / p90 |
|---|---|---|---|---|---|
| Telegraph rank-1 miner | 11/24 | 8/24 (33%) | $0.22 | $0.0275 | 6.0 s / 28.0 s |
| Telegraph rank-2 miner | 20/24 | 17/24 (71%) | $0.24 | $0.0141 | 8.4 s / 28.8 s |
| Telegraph rank-3 miner | 12/24 | 9/24 (38%) | $0.21 | $0.0233 | 5.2 s / 29.5 s |
| **Telegraph routed** (rank 1→2→3, stop at first usable answer) | 23/24 | **20/24 (83%)** | $0.37 | **$0.0185** | 11.2 s / 48.3 s |
| Nemotron small, `nemotron-3.5-lightning-30b-a3b`, no tools | 0/24 | 0/24 | $0 (free tier) | n/a | 3.8 s / 11.0 s |
| Nemotron large, `nemotron-3-ultra-550b-a55b`, no tools | 6/24 | 6/24 (25%) | $0 (free tier) | $0 | 4.3 s / 12.5 s |

Telegraph spend is test USDC on Sepolia. "Routed" is not a separate purchase. It replays the three rank answers in order and pays for every answer bought until one passes the check, which is how Kiosk buys.

### Static facts vs live facts (fulfilled / tasks)

| Class | Telegraph routed | Telegraph best single rank (r2) | Nemotron small | Nemotron large |
|---|---|---|---|---|
| Static: CVE scores, OFAC listings (8 tasks) | 7/8 | 5/8 | 0/8 | **6/8** |
| Live: gas, prices, supply, FX, weather (16 tasks) | **13/16** | 12/16 | 0/16 | 0/16 |

- **Where the small NVIDIA model matches Telegraph:** nowhere in this run. Lightning 30B returned `null` for all 24 tasks. That is the honest answer for a model with no tools, and it invented nothing.
- **Where Nemotron Ultra matches Telegraph:** static facts. It got all 4 CVSS scores right (10.0, 7.5, 8.8, 10.0, matching NVD's primary scores) and both long-standing OFAC listings (Garantex Europe OU, entry 36025; Lazarus Group, entry 27307), for $0 on the free tier. Routed Telegraph also got 4/4 CVEs, at $0.02 per fulfilled task. For CVE scores and old sanctions listings, a large model from memory did as well as paid retrieval in this run.
- **Where Nemotron can't:** live facts (0/16 for both models), plus anything listed after its training data. On Grinex (OFAC SDN 55045, organisation established Dec 2024) it declined. It also declined NVIDIA Corporation, a negative, rather than say "not listed". Neither model invented a live number, so the scorecard has no `invented` failures: the prompt allowed `null`, and both models used it.
- **Telegraph's spread across ranks is wide.** Rank 2 fulfilled 71%; ranks 1 and 3 fulfilled 33–38%. A buyer who takes only rank 1 pays almost twice as much per fulfilled task ($0.0275 against $0.0141).

### Per intent (fulfilled / tasks)

| Intent | r1 | r2 | r3 | Routed | Nemotron small | Nemotron large |
|---|---|---|---|---|---|---|
| GAS_PRICE_GENERAL | 0/4 | 4/4 | 0/4 | 4/4 | 0/4 | 0/4 |
| CRYPTO_PRICE_USD | 2/4 | 2/4 | 2/4 | 2/4 | 0/4 | 0/4 |
| CVE_LOOKUP_CVSS | 0/4 | 4/4 | 1/4 | 4/4 | 0/4 | 4/4 |
| SANCTIONS_SCREENING_MATCH_GENERAL | 3/4 | 1/4 | 0/4 | 3/4 | 0/4 | 2/4 |
| TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL | 0/3 | 3/3 | 2/3 | 3/3 | 0/3 | 0/3 |
| FX_NOW_EUR | 1/1 | 1/1 | 1/1 | 1/1 | 0/1 | 0/1 |
| FX_NOW_CAD | 1/1 | 1/1 | 1/1 | 1/1 | 0/1 | 0/1 |
| WEATHER_CHECK_TEMPERATURE | 1/3 | 1/3 | 2/3 | 2/3 | 0/3 | 0/3 |

CRYPTO_PRICE_USD shows 2/4 because SOL and BNB had **no truth**: CoinGecko answered 429 and the scorer needs two sources. The scorer counts those tasks as unscored, not wrong, but they stay in the denominator. All 6 price answers for those two tasks were within 0.1% of the one source that did answer (Coinpaprika). Bitstamp has since been added as a third price source.

### Notable failures, with receipts (all paid, test USDC)

| What | Miner (registration id) | Receipt / signal |
|---|---|---|
| Base and Arbitrum gas: the miner returned an HTML page; the answer named chain "ethereum". Ethereum and Polygon: 503 before payment | 4756 gas-publicnode-rpc (rank 1) | `0xd8064971…` / `0xd755d0e9…` (base), `0x3b611c46…` / `0x6b51cc61…` (arbitrum) |
| Base and Arbitrum gas: Etherscan "NOTOK, missing chainid"; no gas value | 3386 gas-etherscan-v2 (rank 3) | `0x7c8f1444…` / `0xf472e5fb…`, `0xd32b7b24…` / `0x5620a73a…` |
| Token supply: an unrelated proof-of-reserve asset list (FBTC on Arbitrum), no `total_supply` | 4865 por-attest (rank 1) | `0x7b98e816…` (USDC), `0x943234a4…` (USDT), `0x91e4f0c8…` (USTB) |
| Sanctions: "an official list has changed; recompilation is required", no `matched` (4 of 4 asks) | 5241 zk-sanction (rank 3) | `0xbbc8bc1f…` (Garantex), `0x00bbdb8f…` (Lazarus) |
| Sanctions: `name` and `matched` null, `match_score` 1 | 4860 zk-sanctions (rank 2) | `0xfc96a5de…` (Garantex), `0x463bab7d…` (Lazarus) |
| Grinex (OFAC 55045) and Lagos weather: ranks 1 and 2 timed out after 65 s on the paid call | 6209, 4860; 6295, 5057 | no receipt returned; counted as spent (see Spend) |
| CVE: correct score but `cve_id` null, so the answer does not say which CVE it is about (Kiosk's rule rejects it) | 6186 plumb (rank 1), 5021 zk-cvss (rank 3) | e.g. `0x1c048d27…` / `0xdeb1c565…` |

Full hashes are in `results/scorecard.json`. Disclosure: miner 6186 (Plumb) is ours. Its CVE answers had the right score but failed the check because `cve_id` came back null.

## Inference economics

The scorecard above prices Nemotron at $0 because we used NVIDIA's free tier. `npm run economics` re-prices the tokens each Nemotron answer actually used at public list prices (OpenRouter, fetched 2026-12-05, snapshot in [`data/model-prices.json`](data/model-prices.json)) and replays routing policies over the recorded answers. Nothing is asked again. Full output: [`results/economics.md`](results/economics.md).

| Policy | Fulfilled | Telegraph | Model (list price) | Cost per fulfilled task |
|---|---|---|---|---|
| Telegraph routed (ranks 1-3 + check) | 20/24 | $0.370 | $0 | $0.0185 |
| Nemotron Ultra alone | 6/24 | $0 | $0.0117 | $0.0020 |
| Nemotron Lightning alone | 0/24 | $0 | $0.0025 | n/a |
| Lightning first, Telegraph if it declines | 20/24 | $0.370 | $0.0025 | $0.0186 |
| **Ultra first, Telegraph if it declines** | **20/24** | **$0.270** | **$0.0117** | **$0.0141** |

- Asking Ultra first and buying from Telegraph only when it declines kept all 20 fulfilled tasks and cut cost per fulfilled task by 24% ($0.0185 to $0.0141). Ultra answered 6 static facts (CVE scores, known sanctioned entities) for about a tenth of a cent each, so those Telegraph asks weren't needed.
- Lightning answered nothing. Its 14,663 completion tokens (mostly reasoning) were pure overhead: $0.0025 at list price, small but never useful.
- On live facts no model answer was usable, so the live cost is Telegraph's: $0.0177 per fulfilled task routed.
- The saving relies on Ultra declining rather than guessing. In this run it gave no wrong usable answer; a model that guesses would need the same check Telegraph answers get, or the saving becomes accepted errors.

## Method

**Tasks** (`src/tasks.ts`). Each task is a question with ground truth that can be read free, at run time, from a public source:

| Intent | Tasks | Truth source | Correct if |
|---|---|---|---|
| GAS_PRICE_GENERAL | ethereum, base, arbitrum, polygon | `eth_gasPrice` from 2–3 public RPCs (publicnode, drpc, chain RPCs, 1rpc), read before and after the asks | within ±50% (+0.002 gwei) of the range read |
| CRYPTO_PRICE_USD | BTC, ETH, SOL, BNB | CoinGecko and Coinpaprika, 2 needed, agreeing within 2% (Bitstamp added after this run) | within ±1% (the node's own comparator uses 100 bps) |
| CVE_LOOKUP_CVSS | CVE-2021-44228, 2014-0160, 2023-4863, 2024-3094 | NVD CVE API 2.0, primary CVSS v3.x base score | ±0.05; a CNA secondary score is labelled `alternate_score` |
| SANCTIONS_SCREENING_MATCH_GENERAL | Garantex Europe OU (+), Lazarus Group (+), Grinex (+, listed 2025), NVIDIA Corporation (−) | OFAC `sdn.csv` + `alt.csv`, exact match on the normalised name or alias | `matched` equals listed / not listed |
| TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL | USDC, USDT, USTB on Ethereum | ERC-20 `totalSupply` / `decimals` from 2 public RPCs | ±0.1% |
| FX_NOW_EUR, FX_NOW_CAD | EUR, CAD | Frankfurter (ECB reference) and open.er-api.com | ±1%; either quote direction is accepted because the intent does not fix it |
| WEATHER_CHECK_TEMPERATURE | London, Tokyo, Lagos | Open-Meteo current, MET Norway nearest hour | ±2 °C beyond the two models' spread |

**Usable** (`src/check.ts`) applies the Kiosk buyer's check to direct asks. Something beyond our own question came back. Telegraph's public signal record names the same intent and miner (matched by registration id or slug, since records can carry the old YAML id). The miner returned structured data, not HTML. The answer is grounded in the recorded raw response. Any restated parameter matches what was asked, and every scored field (from `/engine/v1/intents/<INTENT>`) has a value. For Nemotron, usable means the reply parsed as a JSON object, was not all null, and passes the same parameter and scored-field rules.

**Failure modes**: `error_503` / `error` (transport or timeout), `html`, `empty`, `wrong_entity`, `unconfirmed_entity` (restated parameter null), `missing_field`, `ungrounded`, `no_record`, `wrong_value`, `stale` (wrong, with an `as_of` more than 1 h old), `alternate_score`, `false_positive` / `false_negative`, `declined` / `invented` (models), `no_truth` (truth unavailable: unscored).

**Cost**. Telegraph: the receipt amount. When a payment was signed and sent but no answer came back (a timeout), the quote is counted as spent. NVIDIA: the hosted API on build.nvidia.com is a free developer tier, and we found no per-token price published for these endpoints, so API cost is $0 and token counts are reported instead: small model 17,548 tokens across its 24 tasks, large model 7,584. The two models' own reasoning made up most of that.

**Latency**: wall time from the first POST (the 402 challenge) to the paid answer. For models, request to response.

**Nemotron run**: `vm/nemotron.mjs` ran on our server (the NVIDIA key never left it), 2026-12-02 17:36–17:41 UTC, temperature 0. The system prompt said "no tools, reply with one JSON object, null if you cannot know". Live truth for the model answers was read just before and after that run (`truth-nemotron-*.json`). One large-model call (Lagos weather) got HTTP 502 from NVIDIA.

## Spend

- Code caps: $0.80 total, $0.05 per ask (`src/budget.ts`; the environment can lower them, never raise them). Each quote is checked before anything is signed. The counter persists in `runs/spend.json` across runs and `schedule` mode.
- Committed: **$0.67** of $0.80. That is 67 asks at the $0.01 quote: 63 with receipts, plus 4 timed out after payment was sent (counted conservatively). Free 503s were never paid.
- Node ledger for the wallet: available went from 7.23 to 6.45 (−$0.78), with unbilled up by the same amount. The burner wallet is shared with Reckon's hourly pass and Lookout's cron, so the extra ~$0.11 cannot be attributed to Yardstick alone.

## Run it

Node 22+.

```bash
npm install
npm test                                   # 29 tests (truth comparison, scoring, the check on recorded signals, spend caps)
npx tsx src/cli.ts plan                    # free: live ranking + 402 quotes, projected spend
npx tsx src/cli.ts once                    # paid: truth, ranks 1-3 per task, truth again -> runs/<ts>/ + scorecard
npx tsx src/cli.ts schedule --every 6      # continuous reassessment; stops when the cap refuses asks
npx tsx src/cli.ts fill-static runs/<ts>   # retry static truths (CVE, OFAC) and signal lookups that failed on our side
npx tsx src/cli.ts score runs/<ts>         # combine telegraph.json + nemotron.json into scorecard.{json,md}
npm run economics                          # free: model tokens at list price + routing replay -> results/economics.{md,json}
```

The signer key is read from `RECKON_SIGNER_KEY` or `../.secrets/reckon-signer.env`, held in memory, and never printed. Nemotron baseline: `npx tsx src/cli.ts vm-tasks`, copy `vm/nemotron.mjs` and `vm/tasks.json` to a host with `NVIDIA_API_KEY`, run `node nemotron.mjs tasks.json nemotron.json`, then copy `nemotron.json` back into the run folder.

## Honest limits

- **Testnet Telegraph.** Paid in test USDC on Sepolia. Rankings come from the live devnode in epochs 102–103, and they moved during the run (the supply ranks changed between the two passes).
- **Our task set, one run.** 24 tasks, one pass each. These are not rates with confidence intervals. A miner's 0/4 here can be one bad hour.
- **The run was split.** Our local network dropped mid-run, so 4 tasks (NVIDIA sanctions, three supply tasks) never reached a miner and were re-asked 22 minutes later. That pass was merged in (`telegraph.json` → `merged`). The sanctions-NVIDIA truth (OFAC download failed) and 2 signal records were fetched again after the run with `fill-static`. Both are static or permanent records.
- **Ground truth has its own limits.** Weather truth is gridded model output at the city centre. All three Tokyo miners said 13 °C from the METAR at Haneda (17 km away), against our band of 7.8–12.7 °C. They are scored wrong by our stated rule, but that is as likely our truth source's error as theirs. The FX truths are daily reference rates. Gas is volatile, so its band is wide (±50%).
- **Kiosk's check is strict.** A correct CVSS score with a null `cve_id` counts as unusable (7 answers from miners 6186 and 5021). With that rule relaxed, rank 1 would gain 4 CVE tasks and rank 3 would gain 3.
- **NVIDIA cost is $0** only because we used the free developer tier. A paid or self-hosted NIM has a real per-token or per-GPU cost, which we did not measure (see [Inference economics](#inference-economics) for list-price token costs; GPU hours for self-hosting are still not modelled). The models had no tools. Nemotron with a retrieval tool (for example, with Telegraph as the tool, as in Conduit) is a different provider and was not tested here.
