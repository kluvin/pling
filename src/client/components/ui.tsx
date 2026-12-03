import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { m } from "../i18n";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-stone-700",
  secondary: "bg-white text-ink ring-1 ring-stone-300 hover:bg-stone-50",
  ghost: "text-stone-600 hover:bg-stone-200/60",
  danger: "bg-red-600 text-white hover:bg-red-500",
  success: "bg-emerald-600 text-white hover:bg-emerald-500",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-paper p-5 shadow-xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button aria-label={m.close()} className="rounded-full p-2 text-stone-500 hover:bg-stone-200" onClick={onClose}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const TEAM_STYLE = {
  red: { edge: "bg-red-800", front: "bg-gradient-to-b from-red-500 to-red-600" },
  blue: { edge: "bg-blue-800", front: "bg-gradient-to-b from-blue-500 to-blue-600" },
  off: { edge: "bg-slate-700", front: "bg-gradient-to-b from-slate-400 to-slate-500" },
} as const;

/** The big round 3D button. */
export function PushButton({
  color,
  size = "lg",
  disabled,
  onPress,
  label,
  children,
}: {
  color: "red" | "blue";
  size?: "lg" | "md" | "sm";
  disabled?: boolean;
  onPress: () => void;
  label: string;
  children: ReactNode;
}) {
  const style = TEAM_STYLE[disabled ? "off" : color];
  const dims = { lg: "h-64 w-64 text-6xl", md: "h-40 w-40 text-4xl", sm: "h-14 w-14 text-xl" }[size];
  return (
    <button
      className="pushable"
      aria-label={label}
      disabled={disabled}
      // Pointer down instead of click: buzzing should feel instant.
      onPointerDown={(e) => {
        if (disabled || e.button > 0) return;
        onPress();
      }}
      // Holding the button is still a press: no long-press menu.
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onPress();
        }
      }}
    >
      <span className="shadow" />
      <span className={`edge ${style.edge}`} />
      <span className={`front font-black drop-shadow-sm ${dims} ${style.front}`}>{children}</span>
    </button>
  );
}
