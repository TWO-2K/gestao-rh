import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DateRangeFilter({
  label,
  defaultValueDe,
  defaultValueAte,
  onChangeDe,
  onChangeAte,
  inputClassName = "rounded-md shadow-sm",
}: {
  label?: string;
  defaultValueDe: string;
  defaultValueAte: string;
  onChangeDe: (value: string) => void;
  onChangeAte: (value: string) => void;
  inputClassName?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <Label className="text-xs text-muted-foreground">{label}</Label>}
      <div className="flex items-center gap-2">
        <Input
          type="date"
          className={inputClassName}
          defaultValue={defaultValueDe}
          onChange={(e) => onChangeDe(e.target.value)}
        />
        <span className="text-xs text-muted-foreground">até</span>
        <Input
          type="date"
          className={inputClassName}
          defaultValue={defaultValueAte}
          onChange={(e) => onChangeAte(e.target.value)}
        />
      </div>
    </div>
  );
}
