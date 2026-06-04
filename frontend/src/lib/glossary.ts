/**
 * Plain-language glossary for total beginners. Each entry powers the inline
 * <Term> popovers and the Learn page. Tone: friendly, jargon-free, with an
 * everyday analogy and a "why it matters to you" line. Definitions are kept
 * short (~22 words) and avoid defining jargon with more jargon.
 */
export type GlossaryCategory =
  | "Profit & Loss"
  | "Account & Money"
  | "Positions"
  | "Risk & Allocation"
  | "Performance & Benchmarks"
  | "Recommendations"
  | "The Swarm & Sentiment"
  | "Predictions"
  | "Time Horizons"
  | "Technical Analysis"
  | "Fundamentals & Macro"
  | "Orders & Practice";

export interface GlossaryEntry {
  id: string;
  term: string;
  /** Plain one-liner, no jargon. */
  short: string;
  /** Everyday analogy. */
  analogy: string;
  /** Why a beginner should care. */
  why: string;
  category: GlossaryCategory;
}

export const CATEGORY_ORDER: GlossaryCategory[] = [
  "Profit & Loss",
  "Account & Money",
  "Positions",
  "Risk & Allocation",
  "Performance & Benchmarks",
  "Recommendations",
  "The Swarm & Sentiment",
  "Predictions",
  "Time Horizons",
  "Technical Analysis",
  "Fundamentals & Macro",
  "Orders & Practice",
];

const ENTRIES: GlossaryEntry[] = [
  // Profit & Loss
  {
    id: "pnl",
    term: "P&L (Profit & Loss)",
    short: "The money you've made or lost on your investments, in dollars or percent.",
    analogy: "A scoreboard for your money — green means ahead, red means behind.",
    why: "It's the fastest way to see whether your trading is working.",
    category: "Profit & Loss",
  },
  {
    id: "daily-pnl",
    term: "Daily P&L",
    short: "How much your investments gained or lost just today.",
    analogy: "Checking today's weather instead of the whole year's climate.",
    why: "Shows today's swing without overreacting — one red day isn't the whole story.",
    category: "Profit & Loss",
  },
  {
    id: "total-pnl",
    term: "Total P&L",
    short: "Your overall gain or loss since you started, across all trades combined.",
    analogy: "Your lifetime win-loss record, not just last night's game.",
    why: "Tells you if you're truly ahead over time, beyond day-to-day noise.",
    category: "Profit & Loss",
  },
  {
    id: "unrealized-pnl",
    term: "Unrealized P&L",
    short: "Profit or loss on paper because you still own the stock and haven't sold.",
    analogy: "A house that's 'worth more' now — but you only pocket it when you sell.",
    why: "This number can shrink or vanish before you sell, so it's not yours yet.",
    category: "Profit & Loss",
  },
  {
    id: "realized-pnl",
    term: "Realized P&L",
    short: "Profit or loss that became real cash because you actually sold.",
    analogy: "Money in your hand after the sale closes, not just a price tag.",
    why: "Only realized gains are truly yours — and they can affect your taxes.",
    category: "Profit & Loss",
  },

  // Account & Money
  {
    id: "portfolio-value",
    term: "Portfolio Value",
    short: "The total worth of everything you own right now — stocks plus cash.",
    analogy: "The total value of everything in your shopping cart this moment.",
    why: "It's your net size as an investor and moves as prices move.",
    category: "Account & Money",
  },
  {
    id: "cash-available",
    term: "Cash Available",
    short: "The settled money in your account that's ready to spend or withdraw.",
    analogy: "The actual cash in your wallet, not money a friend still owes you.",
    why: "Recently sold or deposited money may take days to 'settle' before it counts.",
    category: "Account & Money",
  },
  {
    id: "paper-trading",
    term: "Paper Trading",
    short: "Practicing buying and selling with fake money in real market conditions.",
    analogy: "A flight simulator — real cockpit feel, zero risk of crashing.",
    why: "Build skill and confidence before risking a single real dollar. (That's what this app does.)",
    category: "Account & Money",
  },

  // Positions
  {
    id: "position",
    term: "Position",
    short: "A stock you currently own (or have bet against) in your account.",
    analogy: "A player you've drafted onto your fantasy team.",
    why: "Each position is a live bet that can gain or lose money for you.",
    category: "Positions",
  },
  {
    id: "long",
    term: "Long (going long)",
    short: "Buying a stock hoping its price goes up so you can sell higher later.",
    analogy: "Buying concert tickets early, hoping to resell for more.",
    why: "This is the normal, beginner-friendly way most people invest.",
    category: "Positions",
  },
  {
    id: "short",
    term: "Short (going short)",
    short: "Betting a stock's price will fall, so you profit when it drops.",
    analogy: "Selling a borrowed bike now, planning to buy it back cheaper later.",
    why: "Advanced and risky — losses can grow large, so beginners should be cautious.",
    category: "Positions",
  },
  {
    id: "shares",
    term: "Shares / Quantity",
    short: "How many units of a stock you own.",
    analogy: "The number of slices you bought from a pizza.",
    why: "More shares means each price move affects your money more.",
    category: "Positions",
  },
  {
    id: "avg-entry",
    term: "Average Entry Price",
    short: "The average price you paid per share across all your buys of that stock.",
    analogy: "Your average price per coffee after buying at different prices all week.",
    why: "Compare it to today's price to instantly see if you're up or down.",
    category: "Positions",
  },
  {
    id: "market-value",
    term: "Market Value",
    short: "What your shares are worth right now at today's price.",
    analogy: "What your used car would sell for today, not what you paid.",
    why: "It's the current worth of a holding, changing every second the market's open.",
    category: "Positions",
  },

  // Risk & Allocation
  {
    id: "allocation",
    term: "Allocation",
    short: "How you split your money across different investments, shown as percentages.",
    analogy: "How you divide a pizza among friends — some get bigger slices.",
    why: "It controls how much of your money rides on any single bet.",
    category: "Risk & Allocation",
  },
  {
    id: "diversification",
    term: "Diversification",
    short: "Spreading money across many investments so one bad one doesn't sink you.",
    analogy: "Don't put all your eggs in one basket.",
    why: "The simplest way to lower risk without giving up on growth.",
    category: "Risk & Allocation",
  },
  {
    id: "risk",
    term: "Risk",
    short: "The chance that an investment loses money or doesn't go as you hoped.",
    analogy: "The odds that an outdoor party gets rained out.",
    why: "Higher potential reward usually comes with a higher chance of loss.",
    category: "Risk & Allocation",
  },
  {
    id: "drawdown",
    term: "Drawdown",
    short: "How far your account has dropped from its highest point before recovering.",
    analogy: "How deep a roller coaster dips below its highest peak.",
    why: "Shows the worst dip you'd have to stomach without panic-selling.",
    category: "Risk & Allocation",
  },
  {
    id: "daily-allowance",
    term: "Daily Allowance",
    short: "The money you've set aside to trade with, capped per day.",
    analogy: "A spending budget you give yourself before walking into a casino.",
    why: "A set limit protects the rest of your money from a bad streak.",
    category: "Risk & Allocation",
  },
  {
    id: "position-sizing",
    term: "Position Sizing",
    short: "Deciding how much money to put into a single trade.",
    analogy: "Choosing how big a bet to place on one hand of cards.",
    why: "Small, consistent sizes keep one bad trade from wrecking your account.",
    category: "Risk & Allocation",
  },

  // Performance & Benchmarks
  {
    id: "win-rate",
    term: "Win Rate",
    short: "The percentage of your trades that ended in a profit.",
    analogy: "Your free-throw percentage — how often you score out of all attempts.",
    why: "A high win rate isn't enough if your few losses are huge.",
    category: "Performance & Benchmarks",
  },
  {
    id: "benchmark",
    term: "Benchmark",
    short: "A standard yardstick you compare your results against, usually a market index.",
    analogy: "The 'par' score on a golf course you measure your round against.",
    why: "Without a yardstick, you can't tell good results from lucky ones.",
    category: "Performance & Benchmarks",
  },
  {
    id: "sp500",
    term: "S&P 500 / SPY",
    short: "A list tracking 500 large U.S. companies; SPY is a fund that mirrors it.",
    analogy: "A 'top 500 companies' leaderboard representing the overall U.S. market.",
    why: "It's the default scoreboard most investors try to match or beat.",
    category: "Performance & Benchmarks",
  },
  {
    id: "alpha",
    term: "Alpha",
    short: "How much better (or worse) you did than the overall market.",
    analogy: "Beating the course's par by a few strokes — that extra edge is alpha.",
    why: "Positive alpha means your picks added value beyond just 'the market.'",
    category: "Performance & Benchmarks",
  },
  {
    id: "beating-market",
    term: "Beating the Market",
    short: "Earning a higher return than a broad market index like the S&P 500.",
    analogy: "Finishing a race faster than the average runner in your group.",
    why: "The real test of whether active trading was worth your time and risk.",
    category: "Performance & Benchmarks",
  },

  // Recommendations
  {
    id: "buy",
    term: "Buy",
    short: "Open a new position by purchasing shares of a stock.",
    analogy: "Adding an item to your cart and checking out.",
    why: "It's how you start a bet that a stock will rise.",
    category: "Recommendations",
  },
  {
    id: "accumulate",
    term: "Accumulate",
    short: "Gradually buy more of a stock you already own, a bit at a time.",
    analogy: "Topping up a savings jar in small amounts instead of all at once.",
    why: "Buying in steps lowers the risk of putting everything in at a bad price.",
    category: "Recommendations",
  },
  {
    id: "hold",
    term: "Hold",
    short: "Keep what you own without buying more or selling.",
    analogy: "Staying in your seat and not changing your bet.",
    why: "Sometimes doing nothing is the smartest move.",
    category: "Recommendations",
  },
  {
    id: "reduce",
    term: "Reduce",
    short: "Sell part of a position while keeping some of it.",
    analogy: "Eating half your dessert and saving the rest.",
    why: "Lets you lock in some profit or lower risk without fully exiting.",
    category: "Recommendations",
  },
  {
    id: "sell",
    term: "Sell",
    short: "Close a position by selling your shares, turning the result into real cash.",
    analogy: "Cashing out your chips and leaving the table.",
    why: "Selling is when paper gains or losses actually become real.",
    category: "Recommendations",
  },

  // The Swarm & Sentiment
  {
    id: "swarm",
    term: "The Swarm",
    short: "A team of AI analysts that each study the market, then combine their views.",
    analogy: "A panel of judges scoring a performance, then agreeing on one final score.",
    why: "Many independent opinions are usually wiser than relying on just one.",
    category: "The Swarm & Sentiment",
  },
  {
    id: "conviction",
    term: "Conviction / Confidence",
    short: "How sure the analysts are about a recommendation, from low to high.",
    analogy: "The difference between 'I think so' and 'I'm absolutely certain.'",
    why: "Higher confidence is a stronger signal, but it's never a guarantee.",
    category: "The Swarm & Sentiment",
  },
  {
    id: "agreement",
    term: "Agent Agreement",
    short: "How much the analysts agree: unanimous, majority, split, or contested.",
    analogy: "A jury that's fully agreed, mostly agreed, evenly split, or arguing.",
    why: "Strong agreement is a stronger signal; disagreement is a caution flag.",
    category: "The Swarm & Sentiment",
  },
  {
    id: "bullish",
    term: "Bullish",
    short: "Expecting prices to go up.",
    analogy: "A bull attacks by thrusting its horns up — so 'up' feeling.",
    why: "Bullish signals lean toward buying, but optimism can be wrong.",
    category: "The Swarm & Sentiment",
  },
  {
    id: "bearish",
    term: "Bearish",
    short: "Expecting prices to go down.",
    analogy: "A bear swipes its paws down — so 'down' feeling.",
    why: "Bearish signals lean toward caution or selling.",
    category: "The Swarm & Sentiment",
  },
  {
    id: "market-sentiment",
    term: "Market Sentiment",
    short: "The overall mood of investors — optimistic, pessimistic, or unsure.",
    analogy: "The vibe of a crowd at a game — hopeful, nervous, or calm.",
    why: "It describes the mood, not a forecast — it can't reliably predict prices.",
    category: "The Swarm & Sentiment",
  },

  // Predictions
  {
    id: "prediction-accuracy",
    term: "Prediction Accuracy",
    short: "How often the app's forecasts turn out to be correct.",
    analogy: "A weather app's track record of getting the forecast right.",
    why: "A higher track record means you can trust the signals a bit more.",
    category: "Predictions",
  },
  {
    id: "predicted-vs-actual",
    term: "Predicted vs. Actual",
    short: "A comparison of what the app expected versus what really happened.",
    analogy: "Comparing your estimated travel time to how long the trip actually took.",
    why: "Seeing the gap helps you judge how realistic the forecasts are.",
    category: "Predictions",
  },
  {
    id: "calibration",
    term: "Calibration",
    short:
      "Whether stated confidence matches reality — '70% sure' should be right ~70% of the time.",
    analogy: "A weather app is calibrated if it rains on 7 of every 10 '70% rain' days.",
    why: "Good calibration means a confidence level actually means what it says.",
    category: "Predictions",
  },

  // Time Horizons
  {
    id: "intraday",
    term: "Intraday",
    short: "Buying and selling within the same day.",
    analogy: "A day trip — you leave and return before bedtime.",
    why: "Fast-paced and risky; beginners usually shouldn't start here.",
    category: "Time Horizons",
  },
  {
    id: "swing",
    term: "Swing",
    short: "Holding a trade for a few days to a few weeks.",
    analogy: "A short weekend getaway, not a same-day trip or a long vacation.",
    why: "Needs less constant watching than day trading.",
    category: "Time Horizons",
  },
  {
    id: "position-horizon",
    term: "Position (horizon)",
    short: "Holding a trade for several weeks to months.",
    analogy: "A season-long commitment, like a sports season.",
    why: "Rides bigger trends and ignores daily noise.",
    category: "Time Horizons",
  },
  {
    id: "long-term",
    term: "Long-Term",
    short: "Holding investments for years.",
    analogy: "Planting a tree and letting it grow for years.",
    why: "The lowest-stress, most beginner-friendly way to build wealth.",
    category: "Time Horizons",
  },

  // Technical Analysis
  {
    id: "trend",
    term: "Trend",
    short: "The general direction a price is heading — up, down, or sideways.",
    analogy: "Which way a river is flowing overall, ignoring small ripples.",
    why: "Trading with the trend is usually easier than fighting it.",
    category: "Technical Analysis",
  },
  {
    id: "moving-average",
    term: "Moving Average (MA)",
    short: "The average price over recent days, redrawn daily to smooth out bumps.",
    analogy: "Your average test score over the last few exams, not just today's.",
    why: "Reveals the underlying direction by filtering out daily noise.",
    category: "Technical Analysis",
  },
  {
    id: "rsi",
    term: "RSI",
    short: "A 0–100 gauge showing if a stock has risen or fallen too fast recently.",
    analogy: "A speedometer warning when a car goes too fast (>70) or too slow (<30).",
    why: "Hints when a stock may be overbought or oversold and due to turn.",
    category: "Technical Analysis",
  },
  {
    id: "macd",
    term: "MACD",
    short: "A tool comparing two price averages to show if momentum is building or fading.",
    analogy: "Comparing your recent pace to your longer pace to see if you're speeding up.",
    why: "Helps confirm whether a trend is gaining or losing strength.",
    category: "Technical Analysis",
  },
  {
    id: "support",
    term: "Support",
    short: "A price level where a falling stock has tended to stop and bounce up.",
    analogy: "A floor that keeps catching a bouncing ball.",
    why: "Prices often pause there — a spot buyers may step in.",
    category: "Technical Analysis",
  },
  {
    id: "resistance",
    term: "Resistance",
    short: "A price level where a rising stock has tended to stall and pull back.",
    analogy: "A ceiling that keeps blocking a balloon from rising further.",
    why: "Prices often struggle to break through — a spot to take profit.",
    category: "Technical Analysis",
  },
  {
    id: "momentum",
    term: "Momentum",
    short: "How strong and fast a price is moving in one direction.",
    analogy: "How hard a pushed swing keeps going before it slows.",
    why: "Strong momentum can continue, but it eventually fades.",
    category: "Technical Analysis",
  },
  {
    id: "volume",
    term: "Trading Volume",
    short: "How many shares were bought and sold in a given period.",
    analogy: "How crowded a store is — busy or empty.",
    why: "Big moves on high volume are more convincing than moves on low volume.",
    category: "Technical Analysis",
  },

  // Fundamentals & Macro
  {
    id: "valuation",
    term: "Valuation",
    short:
      "An estimate of what a company is really worth, to judge if its stock is cheap or pricey.",
    analogy: "Appraising a house to see if the asking price is fair.",
    why: "A great company can still be a bad buy if it's overpriced.",
    category: "Fundamentals & Macro",
  },
  {
    id: "catalyst",
    term: "Catalyst",
    short: "A specific event that can sharply move a stock's price.",
    analogy: "A spark that lights a fire that was already waiting.",
    why: "Knowing one's coming helps you understand why a stock may jump or drop.",
    category: "Fundamentals & Macro",
  },
  {
    id: "earnings",
    term: "Earnings",
    short: "A company's official quarterly report of how much money it made.",
    analogy: "A company's report card, issued four times a year.",
    why: "These reports often cause big, sudden price moves.",
    category: "Fundamentals & Macro",
  },
  {
    id: "macro",
    term: "Macro Indicators",
    short: "Big-picture economic numbers like jobs, inflation, and interest rates.",
    analogy: "The overall weather system affecting every flight, not just one plane.",
    why: "They can move the whole market at once, regardless of any single stock.",
    category: "Fundamentals & Macro",
  },

  // Orders & Practice
  {
    id: "market-order",
    term: "Market Order",
    short: "An instruction to buy or sell right now at the best available price.",
    analogy: "Grabbing an item and paying whatever the price tag says.",
    why: "Executes fast, but the exact price can shift slightly.",
    category: "Orders & Practice",
  },
  {
    id: "limit-order",
    term: "Limit Order",
    short: "An instruction to buy or sell only at a price you choose, or better.",
    analogy: "Telling a shopper 'buy it only if it's $100 or less.'",
    why: "You control the price, but the order might not fill if the price isn't met.",
    category: "Orders & Practice",
  },
  {
    id: "stop-loss",
    term: "Stop-Loss",
    short: "An automatic sell order that triggers if a stock drops to a price you set.",
    analogy: "A safety net that catches you if a stock falls too far.",
    why: "Limits losses automatically — though fast drops may sell lower than expected.",
    category: "Orders & Practice",
  },
];

export const glossary: Record<string, GlossaryEntry> = Object.fromEntries(
  ENTRIES.map((e) => [e.id, e]),
);

export function getTerm(id: string): GlossaryEntry | undefined {
  return glossary[id];
}

export const glossaryList = (): GlossaryEntry[] => ENTRIES;
