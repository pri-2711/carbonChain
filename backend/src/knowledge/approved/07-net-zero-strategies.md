# The three Net Zero recommendations
Sources: docs/reference/TECHNICAL.md section 8; docs/CALCULATION.md section 5.

## Overview of the three strategies
Carbon Chain gives exactly three Net Zero recommendations, and only when the result is a carbon debit. They are alternatives: each one on its own covers the whole debit. They are not steps to add together, and there is no fourth strategy. All three are estimates pending methodology approval.
1. Solar only (100% solar).
2. Trees only (100% established trees).
3. Solar + trees, 50:50.

## Which options the mobile app shows
The mobile app shows the two solar options only for a household that has solar panels or entered solar details (a number of panels, a panel rating or a capacity). For a household without solar it shows Trees only, with a note that the solar options are shown only for a household with solar panels; the same goes for home, the PDF report and the CSV, where the solar option columns stay empty. The calculation still works out all three. The results screen shows each option as a card: tap a card to see its details, and tap it again to close it. When solar panels and trees already offset all of the emissions, the three options are still shown, worked out for the emissions on their own.

## Strategy 1: Solar only
requiredKwp = E_Net ÷ 244.8 (shown rounded up to 2 decimals).
With the household's own panel rating (Wp above 0): panels = ceil(requiredKwp × 1000 ÷ panel Wp); actualKwp = panels × Wp ÷ 1000; offset = actualKwp × 244.8; surplus = offset − E_Net.
No panel wattage is ever assumed. If the panel rating is blank, zero or invalid, no panel count is given; offset = requiredKwp rounded up to 2 decimals × 244.8, and the user is told the panel count cannot be estimated without their panel rating.

## Strategy 2: Trees only
count = ceil(E_Net ÷ 5), using 5 kg CO2e per established tree per two months; sequestration = count × 5; debitCovered = min(sequestration, E_Net); surplus = sequestration − E_Net. These are established-tree equivalents, not a number of seedlings, and not a growth prediction.

## Strategy 3: Solar + trees (50:50)
share = E_Net ÷ 2. The solar part covers one half and the tree part covers the other half, using the solar-only and trees-only methods on each half. 50:50 means equal carbon offsets, not equal numbers of panels and trees. Each half is rounded up separately, so the surplus can be noticeably above zero. offset = solar offset + tree sequestration; surplus = offset − E_Net.
