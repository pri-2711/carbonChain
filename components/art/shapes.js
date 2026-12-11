// Shared SVG pieces used by the illustrations.
const DARK = "#173D32";
const MID = "#286B4B";

export function Tree({ x, y, scale, dark = false }) {
  const fill = dark ? DARK : MID;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x="-3" y="-18" width="6" height="20" rx="2" fill="#7A5C43" />
      <circle cx="0" cy="-34" r="20" fill={fill} />
      <circle cx="-12" cy="-24" r="13" fill={fill} />
      <circle cx="12" cy="-25" r="13" fill={fill} />
      <circle cx="-6" cy="-40" r="8" fill="#8BBF63" opacity=".55" />
    </g>
  );
}

export function SolarPanel({ x, y, scale }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M14 -4V12M70 -4V12" stroke="#6B7F75" strokeWidth="3" />
      <path d="M12 -42H96L80 0H-4Z" fill="#1F4E63" stroke="#fff" strokeWidth="2.5" />
      <path d="M8 -28H90M3 -14H85M33 -42L17 0M54 -42L38 0M75 -42L59 0" stroke="#9CC3D3" strokeWidth="1" />
    </g>
  );
}

export function House({ x, y, scale }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x="0" y="-62" width="96" height="62" fill="#fff" />
      <path d="M-10 -60L48 -102L106 -60Z" fill={DARK} />
      <path d="M52 -94L94 -64H62L26 -88Z" fill="#1F4E63" stroke="#9CC3D3" />
      <rect x="40" y="-34" width="18" height="34" rx="2" fill={MID} />
      <rect x="10" y="-46" width="20" height="18" rx="3" fill="#CFE4EA" />
      <rect x="68" y="-46" width="18" height="18" rx="3" fill="#CFE4EA" />
    </g>
  );
}

export function Turbine({ x, y, scale }) {
  const blade = "M0 0C-5 -18 -3 -44 1 -62C6 -42 7 -18 0 0Z";
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-4 0L-1.5 -120H1.5L4 0Z" fill="#fff" stroke="#C5D6CB" />
      <g transform="translate(0 -120)" fill="#fff" stroke="#B4C9BC">
        <path d={blade} />
        <path d={blade} transform="rotate(120)" />
        <path d={blade} transform="rotate(240)" />
        <circle r="5" fill={MID} stroke="none" />
      </g>
    </g>
  );
}
