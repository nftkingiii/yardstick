# Inference economics

From telegraph 2026-12-02T17:47:00.794Z, nemotron 2026-12-02T17:41:22.129Z (24 business tasks). Nothing was asked again: model tokens recorded in the run are priced at public list prices, and routing policies are replayed over the recorded answers.

- Telegraph cost: the receipt amount in test USDC (Sepolia escrow), the network's real quote.
- Model cost: list price from https://openrouter.ai/api/v1/models, fetched 2026-12-05T17:51:54Z. Public list prices for hosted Nemotron. Our runs used NVIDIA's free developer tier, so these are what the same tokens would cost at list price, not what we paid.
- Lightning was called as nemotron-3.5-lightning-30b-a3b and is priced as nvidia/nemotron-3.5-lightning.

## Model token use at list price

| Model | Tasks | Prompt tokens | Completion tokens | List cost | Spent on answers that fulfilled nothing | Per task |
|---|---|---|---|---|---|---|
| nvidia/nemotron-3.5-lightning-30b-a3b | 24 | 2885 | 14663 | $0.00252 | $0.00252 | $0.000105 |
| nvidia/nemotron-3-ultra-550b-a55b | 24 | 2774 | 4810 | $0.01173 | $0.00547 | $0.000489 |

## Cost per correctly fulfilled task, by policy

| Policy | Fulfilled | Accepted wrong | Telegraph | Model | Total | Per fulfilled task | Latency p50 |
|---|---|---|---|---|---|---|---|
| Telegraph rank 1 only | 8/24 | 3 | $0.220 | $0.00000 | $0.2200 | $0.0275 | 5.3 s |
| Telegraph routed (ranks 1-3 + check) | 20/24 | 3 | $0.370 | $0.00000 | $0.3700 | $0.0185 | 10.9 s |
| Nemotron Lightning alone | 0/24 | 0 | $0.000 | $0.00252 | $0.0025 | n/a | 3.6 s |
| Nemotron Ultra alone | 6/24 | 0 | $0.000 | $0.01173 | $0.0117 | $0.0020 | 3.7 s |
| Lightning first, Telegraph routed if it declines | 20/24 | 3 | $0.370 | $0.00252 | $0.3725 | $0.0186 | 14.6 s |
| Ultra first, Telegraph routed if it declines | 20/24 | 3 | $0.270 | $0.01173 | $0.2817 | $0.0141 | 10.6 s |

## Static facts vs live facts

| Policy | Static fulfilled | Static per fulfilled | Live fulfilled | Live per fulfilled |
|---|---|---|---|---|
| Telegraph rank 1 only | 3/8 | $0.02667 | 5/16 | $0.02800 |
| Telegraph routed (ranks 1-3 + check) | 7/8 | $0.02000 | 13/16 | $0.01769 |
| Nemotron Lightning alone | 0/8 | n/a | 0/16 | n/a |
| Nemotron Ultra alone | 6/8 | $0.00115 | 0/16 | n/a |
| Lightning first, Telegraph routed if it declines | 7/8 | $0.02017 | 13/16 | $0.01780 |
| Ultra first, Telegraph routed if it declines | 7/8 | $0.00670 | 13/16 | $0.01806 |

## Limits

- One recorded run of 24 tasks; the routing results are a replay, not a separate live run.
- "Accepted wrong" counts model answers taken without a check. In this run Ultra gave no usable wrong answers, so model-first lost nothing; that will not hold in general.
- List prices are one aggregator's public prices on one day; NVIDIA NIM self-hosting costs (GPU hours) are not modelled.
