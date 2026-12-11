import { num } from "./format";

export default function Methodology({ result }) {
  const { solarPerKwp, solarYield, gridFactor, periodMonths, treeFactor } = result.method;
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-surface p-6 text-[13px] leading-relaxed shadow-soft">
      <h2 className="font-heading text-xl font-bold text-forest">Method and limitations</h2>
      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[140px_1fr]">
        {[
          ["Gross emissions", "Sum of quantity × emission factor for the seven sources"],
          ["Solar offset", `kWp × ${num(solarYield)} kWh per month × ${num(gridFactor)} × ${num(periodMonths)} months = kWp × ${num(solarPerKwp)}`],
          ["Trees", `Tree count × ${num(treeFactor)} kg CO₂e per 2 months, for every species and size`],
          ["Net balance", "E_Net = E_Total − S_Total"],
          ["Units", "kg CO₂e over a two-month period"],
        ].map(([term, text]) => (
          <div key={term} className="contents">
            <dt className="font-semibold text-forest">{term}</dt>
            <dd className="text-muted">{text}</dd>
          </div>
        ))}
      </dl>
      <ul className="list-disc pl-5 text-muted">
        <li><strong className="text-forest">Material usage is not included</strong>, because no material quantities or emission factors were supplied.</li>
        <li>Fields left blank are counted as 0.</li>
        <li>Tree height and DBH do not change the result.</li>
        <li>Based only on your own entries. This is not a verified or certified carbon footprint.</li>
      </ul>
    </section>
  );
}
