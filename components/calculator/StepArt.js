import { SolarPanel, Tree } from "@/components/art/shapes";

export function BillGuide() {
  return (
    <div className="flex flex-wrap items-center gap-4.5 rounded-[18px] bg-background p-4.5">
      <svg width="120" height="104" viewBox="0 0 120 104" role="img" aria-label="Electricity bill with the units consumed line highlighted">
        <rect x="14" y="4" width="92" height="96" rx="8" fill="#fff" stroke="#C5D6CB" />
        <path d="M26 20h46M26 30h68M26 40h56" stroke="#C5D6CB" strokeWidth="4" strokeLinecap="round" />
        <rect x="22" y="50" width="76" height="22" rx="6" fill="#DCEDCE" stroke="#286B4B" />
        <text x="29" y="65" fontSize="10" fontWeight="700" fill="#173D32">Units (kWh)</text>
        <path d="M26 84h68M26 93h40" stroke="#C5D6CB" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <p className="flex-[1_1_220px] text-sm leading-relaxed">
        On your electricity bill, look for <strong>Units Consumed</strong>. One unit equals 1 kWh. Enter the total for two
        months: if you are billed monthly, add your last two bills.
      </p>
    </div>
  );
}

export function RooftopArt() {
  return (
    <div className="overflow-hidden rounded-[18px]">
      <svg viewBox="0 0 600 120" width="100%" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Rooftop solar panels in the sun" className="block h-30">
        <rect width="600" height="120" fill="#E3F0F2" />
        <circle cx="520" cy="34" r="20" fill="#F2D675" />
        <path d="M0 96C150 70 400 112 600 82V120H0Z" fill="#B7D79C" />
        <SolarPanel x={150} y={102} scale={1.1} />
        <SolarPanel x={262} y={102} scale={1.1} />
        <SolarPanel x={374} y={102} scale={1.1} />
        <Tree x={70} y={104} scale={1.1} />
      </svg>
    </div>
  );
}

export function TreeGuide() {
  return (
    <div className="flex justify-center rounded-[18px] bg-background p-3">
      <svg viewBox="0 0 260 130" width="260" role="img" aria-label="Tree showing height and trunk diameter at breast height" className="max-w-full">
        <rect x="122" y="52" width="18" height="70" rx="4" fill="#7A5C43" />
        <circle cx="131" cy="42" r="34" fill="#286B4B" />
        <circle cx="108" cy="56" r="20" fill="#286B4B" />
        <circle cx="156" cy="55" r="20" fill="#286B4B" />
        <path d="M50 122h170" stroke="#8BBF63" strokeWidth="3" />
        <path d="M64 10v110M58 10h12M58 120h12" stroke="#173D32" strokeWidth="1.5" />
        <text x="12" y="70" fontSize="12" fill="#173D32">Height</text>
        <path d="M118 92h26" stroke="#F2D675" strokeWidth="4" />
        <path d="M146 92h30" stroke="#173D32" strokeDasharray="3 3" />
        <text x="180" y="96" fontSize="12" fill="#173D32">DBH 130 cm</text>
      </svg>
    </div>
  );
}
