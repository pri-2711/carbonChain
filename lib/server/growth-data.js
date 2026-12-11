// The single place where verified tree growth data enters the forecast.
// None has been supplied, so this returns null. Do not put estimates or samples here.
//
// A growth profile has this shape:
// {
//   survivalRate: number,          // share of seedlings that survive, 0 to 1
//   sequestrationByAge: number[],  // kg CO2e per surviving tree per YEAR; index 0 is the first year
//   reference: string              // citation for both
// }
export async function loadGrowthProfile() {
  return null;
}
