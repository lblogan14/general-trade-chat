import type { Sector } from "@gtas/shared";

/**
 * Curated sector → representative tickers map. This is the deterministic,
 * offline fallback for the discovery step (and what stub mode always uses), so
 * the feature works with no API key or network. Liquid, US-listed names chosen
 * to be representative — not an endorsement. Keep ordered best-first.
 */
export const CURATED_SECTOR_TICKERS: Record<Sector, string[]> = {
  technology: ["MSFT", "AAPL", "ORCL", "CRM", "ADBE", "NOW", "ACN", "IBM"],
  semiconductors: ["NVDA", "AVGO", "AMD", "TSM", "QCOM", "MU", "INTC", "ASML"],
  communication_services: ["GOOGL", "META", "NFLX", "DIS", "TMUS", "T", "VZ"],
  healthcare: ["LLY", "UNH", "JNJ", "MRK", "ABBV", "TMO", "PFE"],
  financials: ["JPM", "V", "MA", "BAC", "WFC", "GS", "MS", "BLK"],
  consumer_discretionary: ["AMZN", "TSLA", "HD", "MCD", "NKE", "LOW", "SBUX"],
  consumer_staples: ["COST", "WMT", "PG", "KO", "PEP", "MDLZ", "CL"],
  industrials: ["CAT", "GE", "HON", "RTX", "BA", "UPS", "DE"],
  energy: ["XOM", "CVX", "COP", "SLB", "EOG", "PSX", "MPC"],
  utilities: ["NEE", "DUK", "SO", "D", "AEP", "EXC"],
  materials: ["LIN", "SHW", "FCX", "NEM", "APD", "DOW"],
  real_estate: ["PLD", "AMT", "EQIX", "SPG", "O", "PSA"],
};
