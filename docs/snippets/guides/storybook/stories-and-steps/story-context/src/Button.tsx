export const Button = ({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) => (
  <button type="button" onClick={onClick}>
    {label}
  </button>
);
