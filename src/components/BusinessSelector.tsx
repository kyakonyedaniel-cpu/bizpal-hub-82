import { useBusiness } from '@/contexts/BusinessContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Store } from 'lucide-react';
import { BUSINESS_TYPES } from '@/lib/businessTypes';

const BusinessSelector = () => {
  const { businessTypes, activeBusinessType, setActiveBusinessType } = useBusiness();

  if (businessTypes.length === 0) return null;

  const labelById = new Map(BUSINESS_TYPES.map(t => [t.id, t.label]));

  return (
    <div className="flex items-center gap-2">
      <Store className="h-4 w-4 text-muted-foreground" />
      <Select
        value={activeBusinessType || 'all'}
        onValueChange={value => setActiveBusinessType(value === 'all' ? null : value)}
      >
        <SelectTrigger className="w-[170px] h-9 text-sm">
          <SelectValue placeholder="All businesses" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All businesses</SelectItem>
          {businessTypes.map(id => (
            <SelectItem key={id} value={id}>{labelById.get(id) ?? id}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

export default BusinessSelector;
