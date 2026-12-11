import Icon from "@/components/Icon";
import { derivedKwp, has, showNumber, STEPS } from "@/lib/entries";
import NumberField from "./NumberField";
import { BillGuide, RooftopArt, TreeGuide } from "./StepArt";

const FUEL_ICONS = { lpg: "cylinder", png: "pipe", wood: "log", petrol: "drop", diesel: "car", cng: "cylinder" };

function SolarNote({ values }) {
  const derived = derivedKwp(values);
  if (!derived) return null;
  const sum = `${values.panels} panels × ${values.wp} Wp = ${showNumber(derived)} kWp`;
  let note = `${sum}. This total will be used.`;
  if (has(values, "kwp") && Number(values.kwp) > 0) {
    note = showNumber(Number(values.kwp)) === showNumber(derived) ? `${sum}, which matches your total.`
      : `${sum}, but you entered ${values.kwp} kWp. Your entered total will be used.`;
  }
  return <p role="status" className="rounded-xl bg-[#EAF3E3] px-3.5 py-2.5 text-[13px] leading-normal text-forest">{note}</p>;
}

export default function StepFields({ step, values, onChange, onTouch }) {
  const { title, icon, intro, fields } = STEPS[step - 1];
  const field = (name, large) => <NumberField key={name} name={name} value={values[name] ?? ""} onChange={onChange} onTouch={onTouch} large={large} />;
  const fuel = step === 3 || step === 4;

  return (
    <div className="fade flex flex-col gap-6">
      <div className="flex items-center gap-4.5">
        <span className="flex size-16 flex-none items-center justify-center rounded-[20px] bg-[#EAF3E3]">
          <Icon name={icon} size={32} />
        </span>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold text-primary">Step {step} of 5</span>
          <h1 className="font-heading text-[28px] leading-tight font-extrabold text-forest">{title}</h1>
          <p className="text-sm leading-normal text-muted">{intro}</p>
        </div>
      </div>

      {step === 2 && <RooftopArt />}
      {step === 5 && <TreeGuide />}

      {step === 1 && (
        <>
          {field("kwh", true)}
          <BillGuide />
        </>
      )}

      {fuel && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-5">
          {fields.map((name) => (
            <div key={name} className="flex flex-col gap-3.5 rounded-[20px] border-[1.5px] border-[#E1EAE3] bg-[#FBFCFA] p-4.5">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#EAF3E3]">
                <Icon name={FUEL_ICONS[name]} size={26} />
              </span>
              {field(name)}
            </div>
          ))}
        </div>
      )}

      {(step === 2 || step === 5) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] items-start gap-5">
          {fields.map((name) => field(name))}
        </div>
      )}

      {step === 2 && <SolarNote values={values} />}
      {step === 5 && (
        <p className="text-[13px] leading-normal text-muted">
          Height and DBH are recorded, but the current method uses the same average for every tree, so they do not change the result.
        </p>
      )}
    </div>
  );
}
