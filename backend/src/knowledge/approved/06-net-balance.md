# Net balance and result states
Sources: docs/reference/TECHNICAL.md sections 7.2 to 7.5; docs/CALCULATION.md section 4.

## Net balance formula
S_Total = S_Solar + S_Trees.
E_Net = E_Total − S_Total.
progress = min(S_Total ÷ E_Total, 1), or 1 if E_Total is 0 and S_Total is above 0.
Gross emissions are what the household emits before offsets; the net carbon balance is what remains after subtracting the solar and tree offsets. A positive net balance is a carbon debit; zero is Net Zero; negative is net-negative (offsets exceed emissions).

## Result states
The state depends on what was typed, not on blanks counted as zero.
- none: nothing entered (no usage entered).
- no-consumption: only panels, Wp, kWp or trees entered, none of the seven sources.
- zero-reported: a source was typed, and gross and sequestration are both 0. This is deliberately not presented as an achievement.
- net-zero: net balance about 0.
- net-negative: offsets exceed emissions.
- debit: carbon debit remaining (net above 0). Net Zero recommendations are shown only in this state.

## Rounding
Carbon amounts are shown to 2 decimals with thousands separators. Required solar kWp is rounded up to 2 decimals. Progress is shown as a whole percent, rounded down. Panel and tree counts are whole numbers.
