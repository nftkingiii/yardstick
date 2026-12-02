# Yardstick scorecard

Generated 2026-12-02T17:58:00.288Z from run(s) telegraph 2026-12-02T17:58:00.212Z.

Providers:
- **telegraph-r1**: Telegraph rank-1 miner for the intent (live ranking, latest epoch), paid in test USDC via escrow (Sepolia)
- **telegraph-r2**: Telegraph rank-2 miner for the intent (live ranking, latest epoch), paid in test USDC via escrow (Sepolia)
- **telegraph-r3**: Telegraph rank-3 miner for the intent (live ranking, latest epoch), paid in test USDC via escrow (Sepolia)
- **telegraph-routed**: Ranks 1-3 in order, first answer that passes the usability check (Kiosk routing); pays for every answer bought

## Overall

| Provider | Tasks | Usable | Correct | Fulfilled (usable and correct) | Spend | Cost per fulfilled task | Latency p50 / p90 | Tokens |
|---|---|---|---|---|---|---|---|---|
| telegraph-r1 | 4 | 1 (25%) | 0 (0%) | 0 (0%) | $0.0400 | n/a (0 fulfilled) | 5.3 s / 14.8 s | - |
| telegraph-r2 | 4 | 4 (100%) | 3 (75%) | 3 (75%) | $0.0400 | $0.0133 | 5.2 s / 17.0 s | - |
| telegraph-r3 | 4 | 2 (50%) | 2 (50%) | 2 (50%) | $0.0300 | $0.0150 | 7.6 s / 13.3 s | - |
| telegraph-routed | 4 | 4 (100%) | 3 (75%) | 3 (75%) | $0.0700 | $0.0233 | 10.5 s / 14.8 s | - |

## Live facts vs static facts (fulfilled / tasks)

| Class | telegraph-r1 | telegraph-r2 | telegraph-r3 | telegraph-routed |
|---|---|---|---|---|
| static | 0/1 | 0/1 | 0/1 | 0/1 |
| live | 0/3 | 3/3 | 2/3 | 3/3 |

## Per intent (fulfilled / tasks; cost per fulfilled task)

| Intent | telegraph-r1 | telegraph-r2 | telegraph-r3 | telegraph-routed |
|---|---|---|---|---|
| SANCTIONS_SCREENING_MATCH_GENERAL | 0/1; - | 0/1; - | 0/1; - | 0/1; - |
| TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL | 0/3; - | 3/3; $0.010 | 2/3; $0.010 | 3/3; $0.020 |

## Failure modes

| Provider | Modes |
|---|---|
| telegraph-r1 | missing_field 3, no_truth 1 |
| telegraph-r2 | ok 3, no_truth 1 |
| telegraph-r3 | ok 2, missing_field 1, error_503 1 |
| telegraph-routed | ok 3, no_truth 1 |

## Every answer

| Task | Provider | Who | Value | Mode | Detail | Cost | Latency | Receipt / signal |
|---|---|---|---|---|---|---|---|---|
| sanctions-nvidia | telegraph-r1 | 6209 cachet-sanctions | - | no_truth | truth unavailable | $0.010 | 14.8 s | 0xd618a385… / 0x460cc247… |
| sanctions-nvidia | telegraph-r2 | 4860 zk-sanctions | - | no_truth | truth unavailable | $0.010 | 17.0 s | 0x999fbecd… / 0x30e583fd… |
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
