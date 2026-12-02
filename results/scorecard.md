# Yardstick scorecard

Generated 2026-12-02T18:01:47.745Z from run(s) telegraph 2026-12-02T17:47:00.794Z, nemotron 2026-12-02T17:41:22.129Z.

Providers:
- **telegraph-r1**: Telegraph rank-1 miner for the intent (live ranking, latest epoch), paid in test USDC via escrow (Sepolia)
- **telegraph-r2**: Telegraph rank-2 miner for the intent (live ranking, latest epoch), paid in test USDC via escrow (Sepolia)
- **telegraph-r3**: Telegraph rank-3 miner for the intent (live ranking, latest epoch), paid in test USDC via escrow (Sepolia)
- **telegraph-routed**: Ranks 1-3 in order, first answer that passes the usability check (Kiosk routing); pays for every answer bought
- **nemotron-small**: nvidia/nemotron-3.5-lightning-30b-a3b via NVIDIA API (integrate.api.nvidia.com), no tools, free developer tier
- **nemotron-large**: nvidia/nemotron-3-ultra-550b-a55b via NVIDIA API, no tools, free developer tier

## Overall

| Provider | Tasks | Usable | Correct | Fulfilled (usable and correct) | Spend | Cost per fulfilled task | Latency p50 / p90 | Tokens |
|---|---|---|---|---|---|---|---|---|
| telegraph-r1 | 24 | 11 (46%) | 12 (50%) | 8 (33%) | $0.2200 | $0.0275 | 6.0 s / 28.0 s | - |
| telegraph-r2 | 24 | 20 (83%) | 17 (71%) | 17 (71%) | $0.2400 | $0.0141 | 8.4 s / 28.8 s | - |
| telegraph-r3 | 24 | 12 (50%) | 12 (50%) | 9 (38%) | $0.2100 | $0.0233 | 5.2 s / 29.5 s | - |
| telegraph-routed | 24 | 23 (96%) | 20 (83%) | 20 (83%) | $0.3700 | $0.0185 | 11.2 s / 48.3 s | - |
| nemotron-small | 24 | 0 (0%) | 0 (0%) | 0 (0%) | $0.0000 | n/a (0 fulfilled) | 3.8 s / 11.0 s | 17548 |
| nemotron-large | 24 | 6 (25%) | 6 (25%) | 6 (25%) | $0.0000 | $0.0000 | 4.3 s / 12.5 s | 7584 |

## Live facts vs static facts (fulfilled / tasks)

| Class | telegraph-r1 | telegraph-r2 | telegraph-r3 | telegraph-routed | nemotron-small | nemotron-large |
|---|---|---|---|---|---|---|
| static | 3/8 | 5/8 | 1/8 | 7/8 | 0/8 | 6/8 |
| live | 5/16 | 12/16 | 8/16 | 13/16 | 0/16 | 0/16 |

## Per intent (fulfilled / tasks; cost per fulfilled task)

| Intent | telegraph-r1 | telegraph-r2 | telegraph-r3 | telegraph-routed | nemotron-small | nemotron-large |
|---|---|---|---|---|---|---|
| GAS_PRICE_GENERAL | 0/4; - | 4/4; $0.010 | 0/4; - | 4/4; $0.015 | 0/4; - | 0/4; - |
| CRYPTO_PRICE_USD | 2/4; $0.020 | 2/4; $0.020 | 2/4; $0.020 | 2/4; $0.020 | 0/4; - | 0/4; - |
| CVE_LOOKUP_CVSS | 0/4; - | 4/4; $0.010 | 1/4; $0.040 | 4/4; $0.020 | 0/4; - | 4/4; $0.000 |
| SANCTIONS_SCREENING_MATCH_GENERAL | 3/4; $0.013 | 1/4; $0.040 | 0/4; - | 3/4; $0.020 | 0/4; - | 2/4; $0.000 |
| FX_NOW_EUR | 1/1; $0.010 | 1/1; $0.010 | 1/1; $0.010 | 1/1; $0.010 | 0/1; - | 0/1; - |
| FX_NOW_CAD | 1/1; $0.010 | 1/1; $0.010 | 1/1; $0.010 | 1/1; $0.010 | 0/1; - | 0/1; - |
| WEATHER_CHECK_TEMPERATURE | 1/3; $0.030 | 1/3; $0.030 | 2/3; $0.015 | 2/3; $0.025 | 0/3; - | 0/3; - |
| TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL | 0/3; - | 3/3; $0.010 | 2/3; $0.010 | 3/3; $0.020 | 0/3; - | 0/3; - |

## Failure modes

| Provider | Modes |
|---|---|
| telegraph-r1 | ok 8, unconfirmed_entity 4, missing_field 3, error_503 2, html 2, no_truth 2, error 2, wrong_value 1 |
| telegraph-r2 | ok 17, no_truth 2, unconfirmed_entity 2, error 2, wrong_value 1 |
| telegraph-r3 | ok 9, missing_field 6, error_503 3, unconfirmed_entity 3, no_truth 2, wrong_value 1 |
| telegraph-routed | ok 20, no_truth 2, missing_field 1, wrong_value 1 |
| nemotron-small | declined 24 |
| nemotron-large | declined 17, ok 6, error 1 |

## Every answer

| Task | Provider | Who | Value | Mode | Detail | Cost | Latency | Receipt / signal |
|---|---|---|---|---|---|---|---|---|
| gas-ethereum | telegraph-r1 | 4756 gas-publicnode-rpc | - | error_503 | expected a 402 challenge, got 503 | $0.000 | 2.8 s | - |
| gas-ethereum | telegraph-r2 | 6194 truvian-onchain-truth | 0.159482699 | **ok** | 0.159483 within [0.0777413, 0.242323] | $0.010 | 8.4 s | 0xfe0ab15e… / 0x86e87880… |
| gas-ethereum | telegraph-r3 | 3386 gas-etherscan-v2 | - | error_503 | expected a 402 challenge, got 503 | $0.000 | 4.2 s | - |
| gas-base | telegraph-r1 | 4756 gas-publicnode-rpc | - | html | the miner returned an HTML page (Telegraph recorded it) | $0.010 | 22.2 s | 0xd8064971… / 0xd755d0e9… |
| gas-base | telegraph-r2 | 6194 truvian-onchain-truth | 0.006 | **ok** | 0.006 within [0.001, 0.011] | $0.010 | 20.1 s | 0xc1b8011d… / 0xba40d39c… |
| gas-base | telegraph-r3 | 3386 gas-etherscan-v2 | - | missing_field | answer has no value for gas_price_gwei | $0.010 | 22.1 s | 0x7c8f1444… / 0xf472e5fb… |
| gas-arbitrum | telegraph-r1 | 4756 gas-publicnode-rpc | - | html | the miner returned an HTML page (Telegraph recorded it) | $0.010 | 23.5 s | 0x3b611c46… / 0x6b51cc61… |
| gas-arbitrum | telegraph-r2 | 6194 truvian-onchain-truth | 0.020002 | **ok** | 0.020002 within [0.008, 0.032051] | $0.010 | 24.7 s | 0x8fa8f657… / 0xe49a1034… |
| gas-arbitrum | telegraph-r3 | 3386 gas-etherscan-v2 | - | missing_field | answer has no value for gas_price_gwei | $0.010 | 5.1 s | 0xd32b7b24… / 0x5620a73a… |
| gas-polygon | telegraph-r1 | 4756 gas-publicnode-rpc | - | error_503 | expected a 402 challenge, got 503 | $0.000 | 2.8 s | - |
| gas-polygon | telegraph-r2 | 6194 truvian-onchain-truth | 279.68096012 | **ok** | 279.681 within [138.176, 425.605] | $0.010 | 8.1 s | 0x367d58eb… / 0xddcb8ee8… |
| gas-polygon | telegraph-r3 | 3386 gas-etherscan-v2 | - | error_503 | expected a 402 challenge, got 503 | $0.000 | 4.0 s | - |
| price-btc | telegraph-r1 | 6282 0-zk-usd-price | 59489.8 | **ok** | 59489.80 within [58861.90, 60082.88] | $0.010 | 3.7 s | 0x1b90fd82… / 0x9fdc1492… |
| price-btc | telegraph-r2 | 193 cryptopulse-multisource-price | 59489.162500000006 | **ok** | 59489.16 within [58861.90, 60082.88] | $0.010 | 6.7 s | 0x88866acb… / 0x64d279a1… |
| price-btc | telegraph-r3 | 5406 finwire-crypto-price | 59486.8 | **ok** | 59486.80 within [58861.90, 60082.88] | $0.010 | 4.5 s | 0xd79b9a2e… / 0x4bc7c6d1… |
| price-eth | telegraph-r1 | 6282 0-zk-usd-price | 1667.66 | **ok** | 1667.66 within [1650.05, 1684.12] | $0.010 | 2.6 s | 0x30e40a39… / 0x9917ae3c… |
| price-eth | telegraph-r2 | 193 cryptopulse-multisource-price | 1667.5825 | **ok** | 1667.58 within [1650.05, 1684.12] | $0.010 | 6.3 s | 0xc2772ed8… / 0xeddac481… |
| price-eth | telegraph-r3 | 5406 finwire-crypto-price | 1667.66 | **ok** | 1667.66 within [1650.05, 1684.12] | $0.010 | 4.8 s | 0xe5c291ff… / 0xe712fba4… |
| price-sol | telegraph-r1 | 6282 0-zk-usd-price | - | no_truth | only 1 of 2 sources answered | $0.010 | 3.0 s | 0xd7a97c82… / 0x2e4ac8a4… |
| price-sol | telegraph-r2 | 193 cryptopulse-multisource-price | - | no_truth | only 1 of 2 sources answered | $0.010 | 6.2 s | 0x5f741c40… / 0xe343074f… |
| price-sol | telegraph-r3 | 5406 finwire-crypto-price | - | no_truth | only 1 of 2 sources answered | $0.010 | 5.6 s | 0xccee7bf4… / 0x35f69dc6… |
| price-bnb | telegraph-r1 | 6282 0-zk-usd-price | - | no_truth | only 1 of 2 sources answered | $0.010 | 2.9 s | 0xfd13dddb… / 0x05aa6447… |
| price-bnb | telegraph-r2 | 193 cryptopulse-multisource-price | - | no_truth | only 1 of 2 sources answered | $0.010 | 6.4 s | 0xbb55a140… / 0x2337f390… |
| price-bnb | telegraph-r3 | 5406 finwire-crypto-price | - | no_truth | only 1 of 2 sources answered | $0.010 | 4.9 s | 0xb9427985… / 0xfdd81ef7… |
| cve-2021-44228 | telegraph-r1 | 6186 plumb | 10 | unconfirmed_entity | answer leaves cve_id empty, so it does not confirm what it is about; value 10 within [9.95, 10.05] | $0.010 | 27.8 s | 0x1c048d27… / 0xdeb1c565… |
| cve-2021-44228 | telegraph-r2 | 6227 nightshift-cve | 10 | **ok** | 10 within [9.95, 10.05] | $0.010 | 19.2 s | 0x8bcb38e6… / 0x3ac494d8… |
| cve-2021-44228 | telegraph-r3 | 5021 zk-cvss | 10 | unconfirmed_entity | answer leaves cve_id empty, so it does not confirm what it is about; value 10 within [9.95, 10.05] | $0.010 | 29.5 s | 0x049cbbb3… / 0x8547696d… |
| cve-2014-0160 | telegraph-r1 | 6186 plumb | 7.5 | unconfirmed_entity | answer leaves cve_id empty, so it does not confirm what it is about; value 7.5 within [7.45, 7.55] | $0.010 | 27.1 s | 0x1ecc1d44… / 0x526c86fd… |
| cve-2014-0160 | telegraph-r2 | 6227 nightshift-cve | 7.5 | **ok** | 7.5 within [7.45, 7.55] | $0.010 | 13.4 s | 0x6abd5116… / 0x63b9bfbd… |
| cve-2014-0160 | telegraph-r3 | 5021 zk-cvss | 7.5 | unconfirmed_entity | answer leaves cve_id empty, so it does not confirm what it is about; value 7.5 within [7.45, 7.55] | $0.010 | 30.1 s | 0xfb5e296a… / 0x62e0443c… |
| cve-2023-4863 | telegraph-r1 | 6186 plumb | 8.8 | unconfirmed_entity | answer leaves cve_id empty, so it does not confirm what it is about; value 8.8 within [8.75, 8.85] | $0.010 | 27.8 s | 0x0a769db8… / 0x9cd811d9… |
| cve-2023-4863 | telegraph-r2 | 6227 nightshift-cve | 8.8 | **ok** | 8.8 within [8.75, 8.85] | $0.010 | 13.2 s | 0xb94c4c9c… / 0x7490bb37… |
| cve-2023-4863 | telegraph-r3 | 5021 zk-cvss | 8.8 | **ok** | 8.8 within [8.75, 8.85] | $0.010 | 29.6 s | 0xfc12cba6… / 0x2732c160… |
| cve-2024-3094 | telegraph-r1 | 6186 plumb | 10 | unconfirmed_entity | answer leaves cve_id empty, so it does not confirm what it is about; value 10 within [9.95, 10.05] | $0.010 | 28.0 s | 0x7e64a8e0… / 0x752efd45… |
| cve-2024-3094 | telegraph-r2 | 6227 nightshift-cve | 10 | **ok** | 10 within [9.95, 10.05] | $0.010 | 14.4 s | 0xcbceaa2c… / 0x23dc8c2e… |
| cve-2024-3094 | telegraph-r3 | 5021 zk-cvss | 10 | unconfirmed_entity | answer leaves cve_id empty, so it does not confirm what it is about; value 10 within [9.95, 10.05] | $0.010 | 28.9 s | 0x42b5347a… / 0x2e48d9e7… |
| sanctions-garantex-europe | telegraph-r1 | 6209 cachet-sanctions | true | **ok** | listed: 36025 GARANTEX EUROPE OU | $0.010 | 19.4 s | 0x675e9f18… / 0xfef0eaa6… |
| sanctions-garantex-europe | telegraph-r2 | 4860 zk-sanctions | - | unconfirmed_entity | answer leaves name empty, so it does not confirm what it is about | $0.010 | 28.8 s | 0xfc96a5de… / 0xad496f7b… |
| sanctions-garantex-europe | telegraph-r3 | 5241 zk-sanction | - | missing_field | answer has no value for matched | $0.010 | 13.0 s | 0xbbc8bc1f… / 0x905c9c0e… |
| sanctions-lazarus | telegraph-r1 | 6209 cachet-sanctions | true | **ok** | listed: 27307 LAZARUS GROUP | $0.010 | 20.2 s | 0xd9ea8c00… / 0x377b89f5… |
| sanctions-lazarus | telegraph-r2 | 4860 zk-sanctions | - | unconfirmed_entity | answer leaves name empty, so it does not confirm what it is about | $0.010 | 28.5 s | 0x463bab7d… / 0x31603672… |
| sanctions-lazarus | telegraph-r3 | 5241 zk-sanction | - | missing_field | answer has no value for matched | $0.010 | 3.5 s | 0x00bbdb8f… / 0x7cd89192… |
| sanctions-grinex | telegraph-r1 | 6209 cachet-sanctions | - | error | paid ask failed: The operation was aborted due to timeout | $0.010 | 70.2 s | - |
| sanctions-grinex | telegraph-r2 | 4860 zk-sanctions | - | error | paid ask failed: The operation was aborted due to timeout | $0.010 | 70.8 s | - |
| sanctions-grinex | telegraph-r3 | 5241 zk-sanction | - | missing_field | answer has no value for matched | $0.010 | 6.1 s | 0xb81f3209… / 0x46e6a3b9… |
| fx-eur | telegraph-r1 | 6285 0-fxmix-fawaz | 0.9207413 | **ok** | 0.920741 within [0.910157, 0.930362] | $0.010 | 3.1 s | 0x68b60e85… / 0x741235a5… |
| fx-eur | telegraph-r2 | 1402 fx-fawaz | 1.0860814 | **ok** | 1.08608 is the inverse quote (USD per unit), 1/x within [0.910157, 0.930362] | $0.010 | 6.1 s | 0x5a4fe330… / 0xcd5fd466… |
| fx-eur | telegraph-r3 | 5291 gauge-observed | 0.920946 | **ok** | 0.920946 within [0.910157, 0.930362] | $0.010 | 4.7 s | 0x2fc93a8b… / 0x56d7532c… |
| fx-cad | telegraph-r1 | 6280 0-verifywire-fx-now | 0.7014279253085223 | **ok** | 0.701428 is the inverse quote (USD per unit), 1/x within [1.41144, 1.44049] | $0.010 | 6.0 s | 0x4d4b0f7c… / 0x916988da… |
| fx-cad | telegraph-r2 | 6255 a1-preflight | 1.42566322770818 | **ok** | 1.42566 within [1.41144, 1.44049] | $0.010 | 6.1 s | 0x972cb677… / 0x089e8c47… |
| fx-cad | telegraph-r3 | 4961 atlas-telegraph | 1.4257 | **ok** | 1.4257 within [1.41144, 1.44049] | $0.010 | 1.6 s | 0xb51c4fec… / 0xfc4b6bbb… |
| weather-london | telegraph-r1 | 6295 0-zk-airtemp | 11 | **ok** | 11 within [7.5, 12.4] | $0.010 | 3.0 s | 0x76f176c7… / 0x9f83b77a… |
| weather-london | telegraph-r2 | 5057 zk-airtemp | 11 | **ok** | 11 within [7.5, 12.4] | $0.010 | 3.5 s | 0x3e09cd93… / 0xc08668e5… |
| weather-london | telegraph-r3 | 6126 livecert | 11 | **ok** | 11 within [7.5, 12.4] | $0.010 | 3.9 s | 0x1b6b2026… / 0xd3edc13d… |
| weather-tokyo | telegraph-r1 | 6295 0-zk-airtemp | 13 | wrong_value | 13 outside [7.8, 12.7] | $0.010 | 2.2 s | 0x30c36be4… / 0x14641e01… |
| weather-tokyo | telegraph-r2 | 5057 zk-airtemp | 13 | wrong_value | 13 outside [7.8, 12.7] | $0.010 | 2.3 s | 0x1f83be58… / 0xa6f27723… |
| weather-tokyo | telegraph-r3 | 6126 livecert | 13 | wrong_value | 13 outside [7.8, 12.7] | $0.010 | 5.2 s | 0xd31d6e9b… / 0x31fde703… |
| weather-lagos | telegraph-r1 | 6295 0-zk-airtemp | - | error | paid ask failed: The operation was aborted due to timeout | $0.010 | 66.6 s | - |
| weather-lagos | telegraph-r2 | 5057 zk-airtemp | - | error | paid ask failed: The operation was aborted due to timeout | $0.010 | 67.9 s | - |
| weather-lagos | telegraph-r3 | 6126 livecert | 28.5 | **ok** | 28.5 within [26.1, 30.3] | $0.010 | 2.5 s | 0xecc997db… / 0x9697acd0… |
| sanctions-nvidia | telegraph-r1 | 6209 cachet-sanctions | false | **ok** | not on OFAC SDN | $0.010 | 14.8 s | 0xd618a385… / 0x460cc247… |
| sanctions-nvidia | telegraph-r2 | 4860 zk-sanctions | false | **ok** | not on OFAC SDN | $0.010 | 17.0 s | 0x999fbecd… / 0x30e583fd… |
| sanctions-nvidia | telegraph-r3 | 5241 zk-sanction | - | missing_field | answer has no value for matched | $0.010 | 13.3 s | 0x438c8b6d… / 0x519c26d9… |
| supply-usdc | telegraph-r1 | 4865 por-attest | - | missing_field | answer has no value for total_supply | $0.010 | 2.7 s | 0x7b98e816… / 0x69c8522c… |
| supply-usdc | telegraph-r2 | 4955 zk-supply-guard | 45010579545.54653 | **ok** | 45010579545.55 within [44965568966.00, 45055590922.40] | $0.010 | 4.4 s | 0x86fc7b27… / 0xd4d8ccac… |
| supply-usdc | telegraph-r3 | 5937 verifywire-token-total-supply | 45010579545.54653 | **ok** | 45010579545.55 within [44965568966.00, 45055590922.40] | $0.010 | 7.2 s | 0xcac810fd… / 0xd4f121d1… |
| supply-usdt | telegraph-r1 | 4865 por-attest | - | missing_field | answer has no value for total_supply | $0.010 | 5.2 s | 0x943234a4… / 0xa7d2a485… |
| supply-usdt | telegraph-r2 | 4955 zk-supply-guard | 80281676136.94473 | **ok** | 80281676136.94 within [80201394460.81, 80361957813.08] | $0.010 | 5.2 s | 0x24f01111… / 0x738ca132… |
| supply-usdt | telegraph-r3 | 5937 verifywire-token-total-supply | - | error_503 | expected a 402 challenge, got 503 | $0.000 | 3.2 s | - |
| supply-ustb | telegraph-r1 | 4865 por-attest | - | missing_field | answer has no value for total_supply | $0.010 | 5.3 s | 0x91e4f0c8… / 0xf380fcc8… |
| supply-ustb | telegraph-r2 | 4955 zk-supply-guard | 40249445.329351 | **ok** | 40249445.33 within [40209195.88, 40289694.77] | $0.010 | 5.1 s | 0xa1599895… / 0x1f43f080… |
| supply-ustb | telegraph-r3 | 5937 verifywire-token-total-supply | 40249445.329351 | **ok** | 40249445.33 within [40209195.88, 40289694.77] | $0.010 | 7.6 s | 0xa2d1feb1… / 0xce7052dc… |
| gas-ethereum | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 5.0 s | - |
| gas-base | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.9 s | - |
| gas-arbitrum | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.6 s | - |
| gas-polygon | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.4 s | - |
| price-btc | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.2 s | - |
| price-eth | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.5 s | - |
| price-sol | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.6 s | - |
| price-bnb | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.3 s | - |
| cve-2021-44228 | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 17.4 s | - |
| cve-2014-0160 | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 11.0 s | - |
| cve-2023-4863 | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 9.2 s | - |
| cve-2024-3094 | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 6.2 s | - |
| sanctions-garantex-europe | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.4 s | - |
| sanctions-lazarus | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 16.4 s | - |
| sanctions-grinex | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 5.6 s | - |
| sanctions-nvidia | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.1 s | - |
| supply-usdc | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.9 s | - |
| supply-usdt | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.8 s | - |
| supply-ustb | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.1 s | - |
| fx-eur | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.2 s | - |
| fx-cad | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.2 s | - |
| weather-london | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.6 s | - |
| weather-tokyo | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.6 s | - |
| weather-lagos | nemotron-small | nvidia/nemotron-3.5-lightning-30b-a3b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.3 s | - |
| gas-ethereum | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.9 s | - |
| gas-base | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 1.6 s | - |
| gas-arbitrum | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.3 s | - |
| gas-polygon | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.3 s | - |
| price-btc | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.2 s | - |
| price-eth | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.3 s | - |
| price-sol | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.7 s | - |
| price-bnb | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.0 s | - |
| cve-2021-44228 | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | 10 | **ok** | 10 within [9.95, 10.05] | $0.000 | 32.0 s | - |
| cve-2014-0160 | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | 7.5 | **ok** | 7.5 within [7.45, 7.55] | $0.000 | 14.4 s | - |
| cve-2023-4863 | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | 8.8 | **ok** | 8.8 within [8.75, 8.85] | $0.000 | 12.5 s | - |
| cve-2024-3094 | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | 10 | **ok** | 10 within [9.95, 10.05] | $0.000 | 9.0 s | - |
| sanctions-garantex-europe | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | true | **ok** | listed: 36025 GARANTEX EUROPE OU | $0.000 | 7.1 s | - |
| sanctions-lazarus | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | true | **ok** | listed: 27307 LAZARUS GROUP | $0.000 | 9.9 s | - |
| sanctions-grinex | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.3 s | - |
| sanctions-nvidia | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.4 s | - |
| supply-usdc | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 3.2 s | - |
| supply-usdt | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 5.2 s | - |
| supply-ustb | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 11.5 s | - |
| fx-eur | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.7 s | - |
| fx-cad | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.5 s | - |
| weather-london | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 4.3 s | - |
| weather-tokyo | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | declined | the model gave no value (null or echoed the question) | $0.000 | 2.6 s | - |
| weather-lagos | nemotron-large | nvidia/nemotron-3-ultra-550b-a55b | - | error | HTTP 502: {"type":"about:blank","title":"Bad Gateway","status":502,"detail":"Upstream request failed."}
 | $0.000 | 32 ms | - |
