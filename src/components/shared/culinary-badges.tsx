import { Flame } from "lucide-react";
import type { DietaryType, SpiceLevel } from "@/types/domain";
import { cn } from "@/lib/utils";

const DIETARY_STYLES: Record<
  DietaryType,
  { border: string; dot: string; label: string }
> = {
  veg: {
    border: "border-emerald-700",
    dot: "bg-emerald-700",
    label: "Veg",
  },
  vegan: {
    border: "border-teal-700",
    dot: "bg-teal-700",
    label: "Vegan",
  },
  egg: {
    border: "border-amber-600",
    dot: "bg-amber-600",
    label: "Contains Egg",
  },
  non_veg: {
    border: "border-red-700",
    dot: "bg-red-700",
    label: "Non-Veg",
  },
};

export function DietaryBadge({
  type,
  showLabel = true,
  className,
}: {
  type: DietaryType;
  showLabel?: boolean;
  className?: string;
}) {
  const style = DIETARY_STYLES[type];
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)}
      title={style.label}
    >
      <span
        className={cn(
          "inline-flex h-4 w-4 items-center justify-center rounded-[3px] border-[1.5px] bg-white",
          style.border
        )}
      >
        <span className={cn("h-2 w-2 rounded-full", style.dot)} />
      </span>
      {showLabel ? <span className="text-stone-700">{style.label}</span> : null}
    </span>
  );
}

const SPICE_MAP: Record<SpiceLevel, { count: number; label: string; color: string }> = {
  none: { count: 0, label: "Not Spicy", color: "text-stone-400" },
  mild: { count: 1, label: "Mild", color: "text-amber-500" },
  medium: { count: 2, label: "Medium", color: "text-orange-500" },
  spicy: { count: 3, label: "Spicy", color: "text-red-500" },
  extra_spicy: { count: 4, label: "Extra Spicy", color: "text-red-700" },
};

export function SpiceMeter({
  level,
  showLabel = false,
  className,
}: {
  level: SpiceLevel;
  showLabel?: boolean;
  className?: string;
}) {
  const cfg = SPICE_MAP[level];
  if (cfg.count === 0 && !showLabel) return null;

  return (
    <span
      className={cn("inline-flex items-center gap-1 text-xs", cfg.color, className)}
      title={cfg.label}
    >
      <span className="inline-flex items-center">
        {Array.from({ length: cfg.count }).map((_, i) => (
          <Flame key={i} className="h-3.5 w-3.5 fill-current" />
        ))}
      </span>
      {showLabel ? <span className="font-medium">{cfg.label}</span> : null}
    </span>
  );
}
