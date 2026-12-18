# Tree species
Sources: docs/reference/TECHNICAL.md section 16; constants/treeSpecies.json (the mobile app's species data, with the study or source behind each rate).

## Tree species and how much CO2 they absorb
Carbon Chain lists seven tree species with a sequestration rate, in kg CO2e absorbed per established tree per two months, local species first. Rates for one species vary a lot with tree size, age and site, so these are representative values for grown trees, not measurements of a particular tree.
| Species | Scientific name | kg CO2e per tree per two months | Gujarati and Hindi names | Basis |
|---|---|---|---|---|
| Neem | Azadirachta indica | 11.49 | લીમડો, नीम | checked against Indian studies |
| Banyan | Ficus benghalensis | 11.67 | વડ (Vad), बरगद | checked against Indian studies |
| Peepal | Ficus religiosa | 8.36 | પીપળો, पीपल | a Gujarat study |
| False Ashoka (Mast Tree) | Monoon longifolium | 4.04 | આસોપાલવ (Ashopalav), अशोक | the client's figure, no study found |
| Mango | Mangifera indica | 9.51 | આંબો, आम | checked against Indian studies |
| Indian Almond (Badam) | Terminalia catappa | 4.75 | દેશી બદામ, देसी बादाम | the client's figure, no study found |
| Date Palm | Phoenix dactylifera | 11.19 | ખજૂરી, खजूर | the client's figure, no study found |
Of these, Banyan has the highest rate and False Ashoka the lowest. For a yearly figure, multiply by 6: Neem, for example, absorbs 11.49 × 6 = 68.94 kg CO2e per tree per year. The household's existing trees and the standard Trees only and 50:50 recommendations still use one figure for every tree: 5 kg CO2e per established tree per two months.
False Ashoka is the tree called Ashopalav in Gujarat. False Ashoka, Indian Almond and Date Palm carry the client's figures: no published study was found that supports them, and the app says so next to each of them. For False Ashoka the only species-specific study found gives a rate about nine times lower.
Copperpod (Yellow Flame Tree), Rain Tree and Vilayati Babul are not offered, and tulsi and wheat are listed as good to grow but not counted: Carbon Chain gives no rate for them, or for any species not in this table.

## Plants to grow that are not counted
Tulsi (holy basil, Ocimum tenuiflorum; તુલસી, तुलसी) and wheat (Triticum aestivum; ઘઉં, गेहूं) are listed in the app as good to grow, but they are not counted as an offset and cannot be selected in a plan. No published figure was found for the CO2 one tulsi plant absorbs in a year. Wheat is a crop harvested every season: the carbon in its grain and straw goes back to the air within months as they are eaten, fed or burnt. Carbon Chain gives no rate for them.

## Species planting plan in the mobile app
When a carbon debit remains, the mobile app's results screen shows the ways to reach Net Zero as a choice: tap one to see its details. A Choose Tree Species panel is in Trees only (target: the whole debit) and in the tree share of Solar + trees 50:50 (target: half the debit). The two panels have separate selections. The target is shared equally between the chosen species in carbon terms, not in numbers of plants. For each species: plants = ceil(target share ÷ rate), rounded up to a whole plant; sequestration = plants × rate. Surplus = combined sequestration − target. The plant counts are established-tree equivalents, not a forecast for newly planted trees. The web app does not have this panel.

## Worked species plan for a 586.136 kg debit
For the worked example household (debit 586.136 kg CO2e per two months):
- Trees only, Neem alone: 52 plants, 597.48 kg CO2e, surplus 11.34 kg.
- Trees only, Banyan and Neem together: 26 + 26 = 52 plants, 602.16 kg CO2e, surplus 16.02 kg.
- Solar + trees, tree half (293.07 kg), Peepal alone: 36 plants, 300.96 kg CO2e.
- Solar + trees, tree half, Banyan, Mango and Neem together: 9 + 11 + 9 = 29 plants, 313.05 kg CO2e.

## Species that are not offered
Copperpod (Yellow Flame Tree), Rain Tree and Vilayati Babul are not offered: they were removed from the app at the owner's request on 15 December 2026. Carbon Chain gives no rate for them, or for any other species not listed above (for example teak).

## Where the species rates come from
- Banyan, Neem and Mango: values from the Carbon Chain project's species table, checked against Indian studies: Vandariya and others (2025, Cities and the Environment, Porbandar, Gujarat), Selvavinayagam and Ramesh Kumar (2025, Journal of Ornamental Horticulture, Tamil Nadu) and Ganeshamurthy and others (2019, Current Science, mango orchards across India).
- Peepal: Vandariya and others (2025, Cities and the Environment, Porbandar, Gujarat): the CO2 stored per tree divided by the trees' average age, the study's own method, then divided by 6 for two months.
- False Ashoka, Indian Almond and Date Palm: the client's figures from the Carbon Chain project's species table. No study supporting them was found.
- Yearly rates were divided by 6 to give two-month rates. They cover CO2 sequestration only; Carbon Chain has no oxygen figures.
