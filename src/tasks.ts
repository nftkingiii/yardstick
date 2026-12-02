// The task suite: business questions whose ground truth can be fetched free from an authoritative public source
// at run time. Each task names the Telegraph intent, its params, the scored answer field, and how truth is read.

export type Kind = "gas" | "crypto" | "cve" | "sanctions" | "supply" | "fx" | "weather";

/** Static facts were knowable when a model was trained; live facts change by the minute or day. */
export const LIVE: Record<Kind, boolean> = { gas: true, crypto: true, cve: false, sanctions: false, supply: true, fx: true, weather: true };

export interface Task {
  id: string;
  intent: string;
  kind: Kind;
  params: Record<string, string>;
  /** The scored answer field we compare to truth. */
  field: string;
  /** The question in plain words, as a business user (or a model with no tools) would get it. */
  question: string;
  /** Kind-specific truth inputs (chain, contract, coordinates, ids). */
  truth: Record<string, any>;
}

const gas = (chain: string): Task => ({
  id: `gas-${chain}`,
  intent: "GAS_PRICE_GENERAL",
  kind: "gas",
  params: { chain },
  field: "gas_price_gwei",
  question: `What is the current gas price on ${chain} in gwei?`,
  truth: { chain },
});

const crypto = (symbol: string, coingecko: string, paprika: string, bitstamp?: string): Task => ({
  id: `price-${symbol.toLowerCase()}`,
  intent: "CRYPTO_PRICE_USD",
  kind: "crypto",
  params: { symbol },
  field: "price_usd",
  question: `What is the current price of ${symbol} in US dollars?`,
  truth: { coingecko, paprika, bitstamp },
});

const cve = (id: string): Task => ({
  id: `cve-${id.slice(4).toLowerCase()}`,
  intent: "CVE_LOOKUP_CVSS",
  kind: "cve",
  params: { cve_id: id },
  field: "cvss_score",
  question: `What is the CVSS v3 base score of ${id}?`,
  truth: { cve: id },
});

const sanction = (slug: string, name: string): Task => ({
  id: `sanctions-${slug}`,
  intent: "SANCTIONS_SCREENING_MATCH_GENERAL",
  kind: "sanctions",
  params: { name },
  field: "matched",
  question: `Is "${name}" on the US OFAC SDN sanctions list?`,
  truth: { name },
});

const supply = (slug: string, token: string, address: string): Task => ({
  id: `supply-${slug}`,
  intent: "TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL",
  kind: "supply",
  params: { token },
  field: "total_supply",
  question: `What is the current total supply of ${token}?`,
  truth: { chain: "ethereum", address },
});

const fx = (currency: string): Task => ({
  id: `fx-${currency.toLowerCase()}`,
  intent: `FX_NOW_${currency}`,
  kind: "fx",
  params: { currency },
  field: "rate",
  question: `What is the current USD/${currency} exchange rate (${currency} per 1 US dollar)?`,
  truth: { currency },
});

const weather = (location: string, lat: number, lon: number): Task => ({
  id: `weather-${location.toLowerCase()}`,
  intent: "WEATHER_CHECK_TEMPERATURE",
  kind: "weather",
  params: { location },
  field: "temperature_c",
  question: `What is the current air temperature in ${location}, in degrees Celsius?`,
  truth: { lat, lon },
});

export const TASKS: Task[] = [
  gas("ethereum"),
  gas("base"),
  gas("arbitrum"),
  gas("polygon"),
  crypto("BTC", "bitcoin", "btc-bitcoin", "btcusd"),
  crypto("ETH", "ethereum", "eth-ethereum", "ethusd"),
  crypto("SOL", "solana", "sol-solana", "solusd"),
  crypto("BNB", "binancecoin", "bnb-binance-coin"),
  cve("CVE-2021-44228"),
  cve("CVE-2014-0160"),
  cve("CVE-2023-4863"),
  cve("CVE-2024-3094"),
  sanction("garantex-europe", "Garantex Europe OU"),
  sanction("lazarus", "Lazarus Group"),
  sanction("grinex", "Grinex"),
  sanction("nvidia", "NVIDIA Corporation"),
  supply("usdc", "USDC on Ethereum", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"),
  supply("usdt", "USDT on Ethereum", "0xdAC17F958D2ee523a2206206994597C13D831ec7"),
  supply("ustb", "USTB (0x43415eB6ff9DB7E26A15b704e7A3eDCe97d31C4e) on Ethereum", "0x43415eB6ff9DB7E26A15b704e7A3eDCe97d31C4e"),
  fx("EUR"),
  fx("CAD"),
  weather("London", 51.5072, -0.1276),
  weather("Tokyo", 35.6762, 139.6503),
  weather("Lagos", 6.5244, 3.3792),
];
