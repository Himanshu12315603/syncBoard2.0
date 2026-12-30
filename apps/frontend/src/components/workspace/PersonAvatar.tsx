const backgrounds = [
  "#c9e8b5",
  "#bfdbe2",
  "#e8cfb6",
  "#d7c9e9",
  "#f0d6cc",
  "#c5dfcf",
  "#d1dced",
  "#eadcae",
];
const shirts = ["#316b55", "#395b89", "#8a5764", "#66578b", "#a76443", "#347d79"];
const skins = ["#f1c8a4", "#dca47d", "#bc815f", "#8d5944", "#f0d5b9", "#ae7357"];
const hairColors = ["#2b302d", "#4e382e", "#6e4631", "#3f4740", "#855f43", "#333b55"];

function hashIdentity(identity: string) {
  let hash = 2166136261;
  for (const char of identity) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function PersonAvatar({
  identity,
  className = "",
}: {
  identity: string;
  className?: string;
}) {
  const seed = hashIdentity(identity || "guest");
  const background = backgrounds[seed % backgrounds.length];
  const shirt = shirts[(seed >>> 3) % shirts.length];
  const skin = skins[(seed >>> 7) % skins.length];
  const hair = hairColors[(seed >>> 11) % hairColors.length];
  const hairStyle = (seed >>> 15) % 3;
  const eyeOffset = (seed >>> 18) % 2;

  return (
    <span className={`person-avatar ${className}`} aria-hidden="true">
      <svg viewBox="0 0 48 48" focusable="false">
        <rect width="48" height="48" fill={background} />
        <circle cx="40" cy="8" r="10" fill="#ffffff" opacity=".24" />
        <path d="M4 48c1-10 8-16 20-16s19 6 20 16" fill={shirt} />
        <rect x="19" y="28" width="10" height="10" rx="4" fill={skin} />
        <circle cx="15.5" cy="23" r="2.5" fill={skin} />
        <circle cx="32.5" cy="23" r="2.5" fill={skin} />
        <ellipse cx="24" cy="22" rx="10.5" ry="12" fill={skin} />
        {hairStyle === 0 ? (
          <path d="M13 20c-1-10 5-15 12-15 8 0 12 5 10 16-3-7-7-9-12-7-4 2-6 3-10 6Z" fill={hair} />
        ) : hairStyle === 1 ? (
          <path d="M13 18c0-8 4-13 12-13 9 0 12 6 10 15-3-2-5-5-7-8-3 4-8 6-15 6Z" fill={hair} />
        ) : (
          <path d="M13 19c0-9 4-14 12-14 7 0 11 5 10 14-4-4-8-5-12-5s-7 2-10 5Z" fill={hair} />
        )}
        <circle cx={20 - eyeOffset * 0.5} cy="23" r="1" fill="#25312c" />
        <circle cx={28 + eyeOffset * 0.5} cy="23" r="1" fill="#25312c" />
        <path
          d="M21 28q3 2 6 0"
          fill="none"
          stroke="#825d4c"
          strokeLinecap="round"
          strokeWidth="1.2"
        />
      </svg>
    </span>
  );
}
