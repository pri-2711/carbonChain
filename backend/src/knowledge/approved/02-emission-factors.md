# Emission factors
Sources: docs/reference/TECHNICAL.md sections 4.2 and 7.1; constants/emissionFactors.js. Values from "KHJ238 Carbon Chain Data Collection by Stu, 04 Dec 2026".

## The seven emission factors Carbon Chain uses
| Source | Quantity unit | Factor (kg CO2e per unit) |
|---|---|---|
| Grid electricity | kWh | 1.02 |
| PNG (piped natural gas) | SCM | 1.88 |
| LPG (cooking gas) | kg | 2.98 |
| Firewood | kg | 1.75 |
| Petrol | litre | 2.3 |
| Diesel | litre | 2.7 |
| CNG | kg | 2.7 |

All seven always count. Material usage is not included, because no material quantities or emission factors were supplied. Carbon Chain uses these fixed factors; it does not use any other factor for these sources.

## Other constants
- solar_yield: 120 kWh per kWp per month.
- period_months: 2. Every amount covers two months.
- tree: 5 kg CO2e per established tree per two months (30 kg a year divided by 6), a generalised average for all genus.

## Where the factors come from
Grid electricity is EF_Grid, PNG is EF_PNG, LPG is EF_LPG and CNG is EF_CNG in the KHJ238 PDF; firewood, petrol and diesel use that document's firewood, petrol and diesel factors. The KHJ217 workbook agrees wherever it gives a value (grid 1.02, PNG 1.88, petrol 2.3, diesel 2.7, CNG 2.7, solar W × 120 × 1.02 × 2, and 5 kg per tree per two months). The workbook has no LPG or firewood columns; those two factors come from TECHNICAL.md only.
