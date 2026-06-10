/**
 * Plain-language "what is this & how does it help me" copy for each dashboard
 * section's "?" popover. Friendly, ≤40 words, zero assumed knowledge.
 */
export const sectionHelp: Record<string, string> = {
  today:
    "Your AI analysts combine their views into one clear call per stock — buy, hold, or sell — plus how strongly they believe it. Expand “How we got here” to see each analyst's reasoning and the sources behind it.",
  watchlist:
    "Tell the swarm what to focus on. Pin specific tickers, or pick whole sectors and let Discover suggest names — approve the ones you like. Each run analyzes this curated set instead of the usual megacaps.",
  market:
    "Daily price trends for the symbols on your watchlist. Pick a time window to see how each has moved — the shape of the trend, not buy/sell advice.",
  agents:
    "Each AI agent is a specialist: one reads price charts, one reads the mood across news and social media, one researches the bigger picture. This shows each one's current view and how accurate it has been.",
  performance:
    "How your simulated money would have grown over time, compared with simply buying the whole market (the benchmark, dashed line). Staying above that line means you're “beating the market.”",
  predictions:
    "We score every past call against what the market actually did — so you can see how often the swarm is right, and which agents to trust most.",
  analysis:
    "A snapshot of where your money is spread (allocation) and the overall mood — bullish, bearish, or neutral — across recent news and social posts.",
  journal:
    "A dated diary of what the swarm decided and why. It's your audit trail, so nothing is a black box.",
  decisions:
    "Your own choices — follow, watch, or dismiss — on each recommendation. Logging these (with an optional note) helps the system learn your style over time.",
  news: "The actual articles and posts the analysis was based on. Open any source to read it yourself and verify the story — never take a call on trust alone.",
};
