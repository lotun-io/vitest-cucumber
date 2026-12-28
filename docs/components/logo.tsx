// The site's logo: a cucumber with a bolt (`app/icon.svg` is the same drawing, the favicon).
export function Logo({ name }: { name: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <g transform="rotate(-40 16 16)">
          <path d="M32.5 16 l2 -1.8 v3.6 z" fill="#2f7d3a" />
          <rect x="-1" y="6.75" width="34" height="18.5" rx="9.25" fill="#3f9e4d" />
          <rect x="2" y="9" width="27" height="5.5" rx="2.75" fill="#6cc46f" />
        </g>
        <path
          d="M18.5 4.5 L10.5 17.5 H15.5 L13 27.5 L22.5 13.5 H17.5 Z"
          fill="#fcc72b"
          stroke="#7a5a00"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
      <b>{name}</b>
    </span>
  );
}
