const PATHS = {
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" />
    </>
  ),
  flame: <path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-6 2 1 3 2 3 4 1-2 2-5 1-9z" />,
  car: (
    <>
      <path d="M3 16v-4l2-5h14l2 5v4z" />
      <path d="M3 12h18M6 16v3M18 16v3" />
      <path d="M7 14h1M16 14h1" />
    </>
  ),
  tree: <path d="M12 3L6 11h3l-4 6h14l-4-6h3zM12 17v4" />,
  cylinder: (
    <>
      <rect x="6" y="8" width="12" height="13" rx="4" />
      <path d="M9 8V5h6v3M10 3h4" />
    </>
  ),
  pipe: <path d="M3 8h8a4 4 0 0 1 4 4v9M3 14h4a2 2 0 0 1 2 2v5M3 6v10M7 21h10" />,
  log: (
    <>
      <path d="M7 8h11a3 4 0 0 1 0 8H7" />
      <ellipse cx="7" cy="12" rx="3" ry="4" />
    </>
  ),
  drop: <path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z" />,
  pencil: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
  calculator: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="3" />
      <path d="M8 7h8M8 12h1M12 12h1M16 12h0M8 16h1M12 16h1M16 16h0" />
    </>
  ),
  leaf: <path d="M5 19C4 9 11 4 20 4c0 10-6 16-15 15zM5 19c3-5 6-8 10-10" />,
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  home: <path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6" />,
};

export default function Icon({ name, size = 28, color = "#286B4B" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      {PATHS[name]}
    </svg>
  );
}
