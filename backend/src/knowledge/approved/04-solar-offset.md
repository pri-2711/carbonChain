# Solar offset
Sources: docs/reference/TECHNICAL.md section 7.2; docs/CALCULATION.md section 3; constants/fields.js.

## How Carbon Chain calculates the solar offset
solarPerKwp = solar_yield × grid factor × period_months = 120 × 1.02 × 2 = 244.8 kg CO2e per kWp per two months.
S_Solar = existing capacity (kWp) × 244.8.
Existing capacity is kwp if above 0, otherwise panels × Wp ÷ 1000, otherwise 0.
Solar panels offset emissions because each kWh they generate is a kWh not drawn from the grid, valued at the grid factor of 1.02 kg CO2e per kWh. Carbon Chain assumes 120 kWh per kWp per month.

Examples: 1 kWp gives 244.8 kg CO2e per two months; 3 kWp gives 3 × 244.8 = 734.4 kg CO2e per two months; 4.2 kWp gives 4.2 × 244.8 = 1028.16 kg CO2e.

## Solar inputs
- Number of solar panels (whole number): panels already installed at home.
- Rating of one panel (Wp): printed on the panel label, often between 300 and 400 Wp. Carbon Chain never assumes this value.
- Total solar capacity (kWp): if known, this is used instead of panels × rating.
Example: 12 panels of 350 Wp = 12 × 350 ÷ 1000 = 4.2 kWp.
