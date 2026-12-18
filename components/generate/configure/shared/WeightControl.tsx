"use client";

import { AlertCircle, CheckCircle2, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

// One way to set a weight, used by every Configure screen: a slider for
// rough moves and a number box for exact ones, always side by side.
//
// Two kinds of list use it:
//   • Shares that must add up to 100% (persona mix, languages, device /
//     browser / OS, variable options). Pair the rows with <WeightTotal />.
//   • Relative weights that need no total (themes, countries). Pass
//     `share` so each row says what its weight works out to.

interface WeightControlProps {
  value: number;
  onChange: (value: number) => void;
  /** What is being weighted, for screen readers ("Promoters", "Spanish"). */
  label: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  /** Tints the slider (persona mix uses one colour per archetype). */
  color?: string;
  /** "%" for shares of 100. Leave out for relative weights. */
  unit?: string;
  /** Relative weights only: this row's share of the list, 0 to 100. */
  share?: number;
  /** Smaller, for rows inside a form or a dense grid. */
  compact?: boolean;
  className?: string;
}

export function WeightControl({
  value,
  onChange,
  label,
  min = 0,
  max = 100,
  disabled,
  color,
  unit,
  share,
  compact,
  className,
}: WeightControlProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <Slider
        value={[value]}
        onValueChange={(values) => {
          const v = values[0];
          if (typeof v === "number") onChange(clamp(v));
        }}
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        rangeColor={color}
        aria-label={`${label} weight`}
        className="min-w-[5rem] flex-1"
      />
      <div className="flex shrink-0 items-center gap-1">
        <Input
          type="number"
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            const parsed = parseInt(e.target.value, 10);
            onChange(Number.isFinite(parsed) ? clamp(parsed) : min);
          }}
          min={min}
          max={max}
          disabled={disabled}
          aria-label={`${label} weight, exact value`}
          className={cn(
            "px-2 text-right tabular-nums",
            compact ? "h-7 w-14 text-xs" : "h-8 w-16",
          )}
        />
        {unit ? <span className="w-3 text-xs text-muted-foreground">{unit}</span> : null}
      </div>
      {share !== undefined ? (
        <span
          className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground"
          title="This row's share of the whole list"
        >
          {share}%
        </span>
      ) : null}
    </div>
  );
}

interface WeightTotalProps {
  sum: number;
  total?: number;
  /** Splits the total evenly across the rows. Omit to hide the button. */
  onBalance?: () => void;
  balanceDisabled?: boolean;
  className?: string;
}

/** The line under a list of shares: whether it adds up, and one fix. */
export function WeightTotal({
  sum,
  total = 100,
  onBalance,
  balanceDisabled,
  className,
}: WeightTotalProps) {
  const ok = sum === total;
  const gap = Math.abs(total - sum);
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2", className)}>
      <span
        role="status"
        className={cn(
          "flex items-center gap-1.5 text-xs tabular-nums",
          ok ? "text-muted-foreground" : "font-medium text-warning",
        )}
      >
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />
        ) : (
          <AlertCircle className="h-3.5 w-3.5" aria-hidden />
        )}
        {ok
          ? `Adds up to ${total}%`
          : `Adds up to ${sum}%: ${gap}% ${sum < total ? "short of" : "over"} ${total}%`}
      </span>
      {onBalance ? (
        <Button
          type="button"
          variant={ok ? "ghost" : "outline"}
          size="sm"
          className="h-7 gap-1.5 px-2 text-xs"
          onClick={onBalance}
          disabled={balanceDisabled}
          title={`Split ${total}% evenly across the rows`}
        >
          <Scale className="h-3.5 w-3.5" />
          Split evenly
        </Button>
      ) : null}
    </div>
  );
}

/** Each weight as a whole-number share of the list's total. */
export function sharesOf(weights: number[]): number[] {
  const total = weights.reduce((s, w) => s + w, 0);
  return weights.map((w) => (total > 0 ? Math.round((w / total) * 100) : 0));
}
