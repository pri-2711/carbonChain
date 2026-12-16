import { T } from "@/components/i18n/LanguageProvider";
import CtaLink from "@/components/CtaLink";
import Icon from "@/components/Icon";
import Logo from "@/components/Logo";
import EarthScene from "@/components/art/EarthScene";
import GroveScene from "@/components/art/GroveScene";
import SolarScene from "@/components/art/SolarScene";
import HomeCard from "@/components/plant/HomeCard";

export const metadata = { title: "Carbon Chain: calculate your carbon footprint" };

const STEPS = [
  ["pencil", "Enter your household consumption"],
  ["calculator", "Calculate your carbon footprint"],
  ["leaf", "Explore your Net Zero solutions"],
];

const REASONS = [
  ["eye", "Transparent carbon accounting", "See what was counted, what was offset and what is left."],
  ["home", "Household-level analysis", "Electricity, cooking fuel, vehicles and trees in one place."],
  ["leaf", "Practical recommendations", "Solar and tree options you can act on at home."],
];

const APPROACHES = [
  [SolarScene, "Solar energy", "Generate clean power and avoid grid emissions."],
  [GroveScene, "Tree plantation", "Grow tree cover that stores carbon over time."],
];

const SECTION = "mx-auto flex w-full max-w-[1160px] flex-col gap-10";
const H2 = "text-center font-heading text-4xl font-extrabold tracking-[-0.02em] text-forest";
const CARD = "rounded-3xl bg-surface shadow-soft";

function CalculateButton() {
  return (
    <CtaLink href="/assess" className="min-h-15 px-4 text-[15px] font-bold max-sm:gap-2 sm:px-9 sm:text-lg">
      <T k="Calculate Your Carbon Footprint" /> <span aria-hidden="true">→</span>
    </CtaLink>
  );
}

export default function LandingPage() {
  return (
    <main className="fade flex flex-col gap-24 px-6 pt-16 pb-10">
      <section className="mx-auto w-full max-w-[1160px] overflow-hidden rounded-[36px] bg-surface shadow-soft">
        <div className="flex flex-col items-center gap-[22px] px-6 pt-9 pb-10 text-center sm:px-8">
          <Logo />
          <h1 className="mt-4 max-w-[900px] font-heading text-[clamp(38px,5.6vw,68px)] leading-[1.08] font-extrabold tracking-[-0.035em] text-forest">
            <T k="Every Footprint Matters." /> <span className="text-primary"><T k="Every Action Counts." /></span>
          </h1>
          <p className="max-w-[600px] text-lg leading-relaxed text-muted">
            <T k="Discover your carbon footprint, understand your environmental impact and explore practical ways to achieve Net Zero." />
          </p>
          <CalculateButton />
        </div>
        <div className="h-56 sm:h-[500px]">
          <EarthScene />
        </div>
      </section>

      <section className={SECTION}>
        <h2 className={H2}><T k="How it works" /></h2>
        <ol className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-5">
          {STEPS.map(([icon, title], i) => (
            <li key={title} className={`${CARD} flex flex-col gap-4 p-7`}>
              <div className="flex items-center justify-between">
                <span className="flex size-14 items-center justify-center rounded-[18px] bg-[#EAF3E3]">
                  <Icon name={icon} />
                </span>
                <span className="font-heading text-[44px] font-extrabold text-[#D3E6C5]" aria-hidden="true">0{i + 1}</span>
              </div>
              <h3 className="font-heading text-xl font-bold text-forest"><T k={title} /></h3>
            </li>
          ))}
        </ol>
      </section>

      <section className={SECTION}>
        <h2 className={H2}><T k="Why Carbon Chain?" /></h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-5">
          {REASONS.map(([icon, title, text]) => (
            <div key={title} className="flex flex-col items-center gap-3.5 p-3 text-center">
              <span className="flex size-14 items-center justify-center rounded-[18px] bg-surface">
                <Icon name={icon} />
              </span>
              <h3 className="font-heading text-[19px] font-bold text-forest"><T k={title} /></h3>
              <p className="max-w-[280px] text-[15px] leading-relaxed text-muted"><T k={text} /></p>
            </div>
          ))}
        </div>
      </section>

      <section className={SECTION}>
        <div className="flex flex-col gap-2.5 text-center">
          <h2 className={H2}><T k="Our Net Zero approach" /></h2>
          <p className="text-muted"><T k="Two ways to close the gap between what you emit and what you offset." /></p>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(340px,100%),1fr))] gap-5">
          {APPROACHES.map(([Scene, title, text]) => (
            <article key={title} className={`${CARD} overflow-hidden`}>
              <Scene className="aspect-[13/6] h-auto sm:aspect-auto sm:h-60" />
              <div className="flex flex-col gap-2 px-7 py-6">
                <h3 className="font-heading text-[22px] font-bold text-forest"><T k={title} /></h3>
                <p className="leading-relaxed text-muted"><T k={text} /></p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <HomeCard />

      <section className="mx-auto flex w-full max-w-[1160px] flex-col items-center gap-7 rounded-[32px] bg-[#E4F0DA] px-6 py-16 text-center">
        <h2 className="max-w-[640px] font-heading text-[34px] leading-tight font-extrabold text-forest">
          <T k="Ready to Understand Your Carbon Footprint?" />
        </h2>
        <CalculateButton />
      </section>
    </main>
  );
}
