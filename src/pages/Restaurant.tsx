import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Plus, Pencil, Trash2, UtensilsCrossed, Users, Receipt } from 'lucide-react';
import { format } from 'date-fns';
import { formatUGX } from '@/lib/currency';
import { logAudit } from '@/lib/audit';

interface RestaurantTable {
  id: string;
  name: string;
  capacity: number;
  is_active: boolean;
}

interface TodaySale {
  id: string;
  table_id: string | null;
  quantity: number;
  total_amount: number;
  sale_date: string;
  payment_method: string;
  products: { name: string } | null;
}

const Restaurant = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [todaySales, setTodaySales] = useState<TodaySale[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RestaurantTable | null>(null);
  const [form, setForm] = useState({ name: '', capacity: '4', is_active: true });
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    if (!user) return;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const [tablesRes, salesRes] = await Promise.all([
      supabase.from('restaurant_tables').select('*').eq('user_id', user.id).eq('business_type', 'restaurant').order('name'),
      supabase
        .from('sales')
        .select('id, table_id, quantity, total_amount, sale_date, payment_method, products(name)')
        .eq('user_id', user.id)
        .eq('business_type', 'restaurant')
        .gte('sale_date', todayStart.toISOString())
        .order('sale_date', { ascending: true }),
    ]);
    setTables((tablesRes.data as RestaurantTable[] | null) || []);
    setTodaySales((salesRes.data as unknown as TodaySale[] | null) || []);
  };

  useEffect(() => { fetchData(); }, [user]);

  const resetForm = () => {
    setForm({ name: '', capacity: '4', is_active: true });
    setEditing(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving) return;
    if (!navigator.onLine) {
      toast({ title: 'You are offline', description: 'Reconnect to manage tables.', variant: 'destructive' });
      return;
    }
    const capacity = parseInt(form.capacity, 10);
    if (!form.name.trim() || Number.isNaN(capacity) || capacity < 1) {
      toast({ title: 'Invalid table', description: 'Enter a name and a capacity of 1 or more.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const payload = {
      user_id: user.id,
      business_type: 'restaurant' as const,
      name: form.name.trim(),
      capacity,
      is_active: form.is_active,
    };
    const { error } = editing
      ? await supabase.from('restaurant_tables').update(payload).eq('id', editing.id)
      : await supabase.from('restaurant_tables').insert(payload);
    setSaving(false);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: editing ? 'Table updated!' : 'Table added!' });
    logAudit(editing ? 'update' : 'create', 'restaurant_table', editing?.id ?? null, { name: payload.name });
    resetForm();
    setOpen(false);
    fetchData();
  };

  const handleEdit = (table: RestaurantTable) => {
    setEditing(table);
    setForm({ name: table.name, capacity: String(table.capacity), is_active: table.is_active });
    setOpen(true);
  };

  const handleDelete = async (table: RestaurantTable) => {
    if (!navigator.onLine) {
      toast({ title: 'You are offline', description: 'Reconnect to delete tables.', variant: 'destructive' });
      return;
    }
    if (!confirm(`Delete table "${table.name}"? Today's orders stay in your sales history.`)) return;
    const { error } = await supabase.from('restaurant_tables').delete().eq('id', table.id);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Table deleted' });
    logAudit('delete', 'restaurant_table', table.id, { name: table.name });
    fetchData();
  };

  const salesByTable = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const sale of todaySales) {
      if (!sale.table_id) continue;
      const entry = map.get(sale.table_id) ?? { count: 0, total: 0 };
      entry.count += 1;
      entry.total += Number(sale.total_amount);
      map.set(sale.table_id, entry);
    }
    return map;
  }, [todaySales]);

  const tableName = (id: string | null) => tables.find(t => t.id === id)?.name ?? '—';
  const todayRevenue = todaySales.reduce((sum, s) => sum + Number(s.total_amount), 0);
  const tableOrdersToday = todaySales.filter(s => s.table_id).length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <UtensilsCrossed className="h-7 w-7 text-primary" /> Restaurant
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {tables.filter(t => t.is_active).length} active tables · {tableOrdersToday} orders today · {formatUGX(todayRevenue)} today
          </p>
        </div>
        <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) resetForm(); }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />Add Table</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-heading">{editing ? 'Edit Table' : 'Add Table'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Table Name *</Label>
                <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Table 1" required />
              </div>
              <div className="space-y-2">
                <Label>Capacity (seats)</Label>
                <Input type="number" min="1" step="1" value={form.capacity} onChange={e => setForm({ ...form, capacity: e.target.value })} required />
              </div>
              <div className="flex items-center justify-between">
                <Label>Active</Label>
                <Switch checked={form.is_active} onCheckedChange={v => setForm({ ...form, is_active: v })} />
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Update Table' : 'Add Table'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {tables.length === 0 ? (
          <Card className="glass-card sm:col-span-2 lg:col-span-3">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No tables yet. Add your first table, then pick it in POS when taking an order.
            </CardContent>
          </Card>
        ) : tables.map(table => {
          const today = salesByTable.get(table.id);
          return (
            <Card key={table.id} className="glass-card">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="font-heading flex items-center gap-2">
                    {table.name}
                    {!table.is_active && <Badge variant="secondary">Inactive</Badge>}
                  </CardTitle>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => handleEdit(table)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(table)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-muted-foreground">
                <p className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> {table.capacity} seats</p>
                <p className="flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5" />
                  {today ? `${today.count} order${today.count === 1 ? '' : 's'} today · ${formatUGX(today.total)}` : 'No orders today'}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="glass-card">
        <CardHeader><CardTitle className="font-heading">Today&apos;s Orders</CardTitle></CardHeader>
        <CardContent>
          {todaySales.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sales recorded today.</p>
          ) : (
            <div className="space-y-2">
              {todaySales.map(sale => (
                <div key={sale.id} className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm">
                  <span>
                    <span className="font-medium">{sale.products?.name ?? 'Product'}</span>
                    <span className="text-muted-foreground"> · {tableName(sale.table_id)} · ×{sale.quantity}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="hidden text-xs text-muted-foreground sm:inline">{format(new Date(sale.sale_date), 'h:mm a')}</span>
                    <span className="font-heading font-semibold">{formatUGX(Number(sale.total_amount))}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Restaurant;
