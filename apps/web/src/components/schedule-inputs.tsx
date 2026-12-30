import { type ComponentProps, useId } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Field } from "@/lib/fields";
import { LAST_DAY, nameOfMonthDay, nameOfWeekday, weekdays } from "@/lib/schedule";
import { cn } from "@/lib/utils";

interface ScheduleInputProps
  extends Pick<ComponentProps<"button">, "id" | "className" | "aria-invalid" | "aria-label"> {
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  onFocus?: (() => void) | undefined;
  onBlur?: (() => void) | undefined;
}

/** The days of a week next to each other. Each one is pressed or not. */
export function WeekdaysInput({
  id,
  value,
  onChange,
  onFocus,
  onBlur,
  ...rest
}: ScheduleInputProps) {
  const chosen = value.split(",").filter(Boolean).map(Number);
  const toggle = (day: number) => {
    const next = chosen.includes(day) ? chosen.filter((each) => each !== day) : [...chosen, day];
    onChange({ target: { value: next.toSorted((a, b) => a - b).join() } });
  };
  const own = useId();
  return (
    <fieldset
      id={id ?? own}
      aria-label={rest["aria-label"]}
      onFocus={onFocus}
      onBlur={onBlur}
      className="grid w-full max-w-72 grid-cols-7 gap-0.5 py-0.5"
    >
      {weekdays.map((day) => {
        const isOn = chosen.includes(day);
        return (
          <Button
            key={day}
            type="button"
            size="sm"
            variant={isOn ? "outline" : "ghost"}
            aria-pressed={isOn}
            aria-label={nameOfWeekday(day, "long")}
            className={cn("min-w-0 px-0", !isOn && "text-muted-foreground")}
            onClick={() => toggle(day)}
          >
            {nameOfWeekday(day)}
          </Button>
        );
      })}
    </fieldset>
  );
}

const days = Array.from({ length: LAST_DAY }, (_, index) => index + 1);

/** Every week, or on one day of each month. */
export function MonthDayInput(props: ScheduleInputProps & { field: Field }) {
  const { field, value, onChange, onFocus, onBlur, className, ...rest } = props;
  const every = <span className="truncate">{field.none}</span>;
  return (
    <Select
      value={value || null}
      onValueChange={(next) => onChange({ target: { value: String(next ?? "") } })}
      onOpenChange={(open) => (open ? onFocus?.() : onBlur?.())}
    >
      <SelectTrigger className={cn("w-full", className)} {...rest}>
        <SelectValue>{() => (value ? nameOfMonthDay(Number(value)) : every)}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        <SelectGroup>
          <SelectItem value={null}>{every}</SelectItem>
          {days.map((day) => (
            <SelectItem key={day} value={String(day)}>
              {nameOfMonthDay(day)}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
