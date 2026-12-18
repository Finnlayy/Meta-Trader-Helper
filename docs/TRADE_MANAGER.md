# F9 Trade Manager

Press F9 or search for Trade Manager with Ctrl+K. The opening values are an editable example. Choose a pair and interval and click **Load & reset levels** to use the candle endpoint. Check the source, timestamp, currency and size limits. The endpoint can return cached history. F9 disables benchmark fallback.

## Plan

Drag entry, stop and target, or use the numeric controls. Changing direction resets stop and target to 2% and 4% from entry. Fees are in basis points per side. Enter minimum quantity and step in base units. F9 assumes a linear instrument, a notional cap of one times equity including entry fees, no funding, no borrow costs and no conversion between currencies. Short is a hypothetical directional calculation.

Choose an amount in quote currency, a percentage of equity or quarter Kelly. Kelly uses historical win percentage and mean net win divided by absolute mean net loss. The risk cap still applies. The calculator rounds down to quantity steps and blocks a size below minimum. Planned risk excludes slippage and gaps.

## Replay

The last third of the loaded bars is held back. Step forward or scrub to recalculate a single trade. The first bar touching entry activates it. On that bar the stop has priority and only the close can confirm profit. After entry, opening gaps are processed before intrabar extremes. A stop gap uses the worse open. Favorable gaps fill targets at their original levels. An ambiguous intrabar path takes the stop first. Stop changes apply from the next candle. Break-even includes fees. R is the initial price distance to stop.

Optional staged exits split the target distance into thirds. Each target closes one quarter rounded down to the volume step. The runner receives the remainder. All four portions must meet minimum size. The runner needs trailing enabled. Trailing and break-even apply to the entire remaining size from entry. Realized results exclude open quantity. The TP3 comparison assumes one full exit. Changing the plan replays the same history, so this is exploratory analysis. Leaving F9 clears the plan.

## Native MT5 preview

Copy mt5/FablePlanner.mq5 into MQL5/Experts, compile in MetaEditor and attach to a dedicated chart. For the visual tester select visual mode and allow ticks to advance. Set ShortPlan for short direction. FixedRiskMoney overrides EquityRiskPct when positive. Set costs per lot for both sides combined in account currency. Drag the lines and check the tick-rounded prices in the chart comment. Check both directions against terminal contract specifications and confirm that a budget below the minimum lot loss is blocked.

The native preview uses OrderCalcProfit, current equity and symbol volume limits. It does not check free margin, existing exposure or execution constraints. It does not implement the browser replay, Kelly or staged exits. Neither preview sends orders. F4, F5, existing EAs and live connections are unchanged.
