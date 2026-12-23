# StockPilot

Intelligent inventory and procurement manager for small businesses.
Built with Next.js 16, React 19, TypeScript, Tailwind CSS and Recharts.

## Run it

Needs Node.js 20.9 or newer.

    npm install
    npm run dev

Open http://localhost:3000. For a demo, `npm run build` then `npm start` is faster to click through.

## Problem statement to feature

| Requirement | Where |
|---|---|
| Track stock levels | Stock page |
| Monitor incoming and outgoing products | Record a sale, Receive stock, In and out page, Orders |
| Identify low stock | Today page, status tags |
| Estimate demand from sales history | Forecast page (`src/lib/forecast.ts`) |
| Recommend quantities within a fixed budget | Buying plan (`src/lib/planner.ts`) |
| Revise when the budget changes | Drag the budget handle; see Plan revisions |
| Revise when demand jumps unexpectedly | Automatic from recorded sales, or test with What if |

## How it decides

1. **Forecast.** Learns the weekly pattern, ignores days with an empty shelf, tests three methods on the last 14 known days, uses the most accurate.
2. **Surge check.** If recent sales are at least 1.4x normal and well outside normal variation, the forecast is raised by 60% of the jump.
3. **Need.** Expected sales until the next delivery + safety stock (95%) - stock in hand - stock on the way, rounded up to supplier packs.
4. **Budget.** Must-have items get a minimum first. Then urgent items are bought pack by pack, always choosing the pack that protects the most profit per rupee. Leftover money tops up healthy items.

## Import your own sales

Stock page, "Import sales". CSV with three columns: `date,code,quantity`, for example `2026-12-01,GR-101,12`.

## Good to know

- The sample shop and its 90 days of sales are generated, not real.
- Data is saved by the API route `src/app/api/shop/route.ts` in `data/shop.json`. Several windows stay in sync.
- There is no login. The server only accepts connections from this computer.
