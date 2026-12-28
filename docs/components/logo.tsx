// The site's logo: a cucumber with a bolt (`app/icon.svg` is the same drawing, the favicon), and
// the icon Fumadocs has none of.
export function Logo({ name }: { name: string }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <g transform="rotate(-40 16 16)">
          <path d="M32.5 16 l2 -1.8 v3.6 z" fill="#2f7d3a" />
          <rect
            x="-1"
            y="6.75"
            width="34"
            height="18.5"
            rx="9.25"
            fill="#3f9e4d"
          />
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

/** Discord's mark, for the header's link. */
export function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.3 18.3 0 0 0-5.5 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.5 9-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2a13 13 0 0 1-2-1l.5-.3a14.2 14.2 0 0 0 12.2 0l.5.4a13 13 0 0 1-2 .9l1.3 2a19.8 19.8 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" />
    </svg>
  );
}
