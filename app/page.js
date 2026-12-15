import { T } from "@/components/i18n/LanguageProvider";
import CtaLink from "@/components/CtaLink";
import Logo from "@/components/Logo";
import EarthScene from "@/components/art/EarthScene";

// The data-anim attributes mark the hooks for the animation to be added later.
export default function OnboardingPage() {
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      <div data-anim="background" className="absolute inset-x-0 bottom-0 h-[66%]">
        <EarthScene />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[36%] h-[32%] bg-linear-to-b from-background to-background/0" />
      <div data-anim="brand" className="fade relative flex flex-col items-center gap-5 px-6 pt-18 text-center">
        <Logo size={72} textClassName="text-3xl sm:text-[40px]" className="max-sm:flex-col" />
        <h1 className="font-heading text-[22px] font-semibold text-primary">
          <T k="A Carbon Footprint Transparency Platform" />
        </h1>
        <CtaLink href="/home" className="min-h-13 px-9 text-base font-semibold"><T k="Enter" /></CtaLink>
      </div>
      <div data-anim="sequence-slot" />
    </main>
  );
}
