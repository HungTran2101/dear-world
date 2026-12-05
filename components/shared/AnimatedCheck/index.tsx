import { Check } from "lucide-react";

export function AnimatedCheck() {
  return (
    <span className="animatedCheck" aria-hidden="true">
      <svg className="animatedCheck-ring" viewBox="0 0 60 60" fill="none">
        <circle cx="30" cy="30" r="28.5" pathLength="1" transform="rotate(-90 30 30)" />
      </svg>
      <Check className="animatedCheck-mark" />
    </span>
  );
}
