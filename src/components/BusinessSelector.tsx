import { useBusiness } from '@/contexts/BusinessContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Store } from 'lucide-react';
import { BUSINESS_TYPES } from '@/lib/businessTypes';

const BusinessSelector = () => {
  const { activeBusinessType, setActiveBusinessType } = useBusiness();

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
          {BUSINESS_TYPES.map(type => (
            <SelectItem key={type.id} value={type.id}>{type.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

export default BusinessSelector;
