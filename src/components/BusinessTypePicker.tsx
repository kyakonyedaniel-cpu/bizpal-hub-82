import { BUSINESS_TYPES } from '@/lib/businessTypes';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BusinessTypePickerProps {
  value: string[];
  onChange: (next: string[]) => void;
}

/** Multi-select chips for the business types a shop operates as. */
const BusinessTypePicker = ({ value, onChange }: BusinessTypePickerProps) => {
  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id]);
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Business types">
      {BUSINESS_TYPES.map(type => {
        const selected = value.includes(type.id);
        return (
          <button
            key={type.id}
            type="button"
            aria-pressed={selected}
            onClick={() => toggle(type.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground'
            )}
          >
            {selected && <Check className="h-3 w-3" />}
            {type.label}
          </button>
        );
      })}
    </div>
  );
};

export default BusinessTypePicker;
