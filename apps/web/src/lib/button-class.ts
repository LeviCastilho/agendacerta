const BUTTON = {
  primary: "bg-bottle text-white hover:bg-bottle-deep",
  secondary: "border border-edge bg-white text-ink hover:border-ink",
  danger: "bg-mark text-white hover:bg-mark-deep",
} as const;

export type ButtonStyle = keyof typeof BUTTON;

export const buttonClass = (style: ButtonStyle = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${BUTTON[style]}`;
