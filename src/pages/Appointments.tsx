import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Plus, Pencil, Trash2, CalendarClock, Check, X, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { logAudit } from '@/lib/audit';

interface Appointment {
  id: string;
  customer_id: string | null;
  customer_name: string;
  service_name: string | null;
  staff_name: string | null;
  starts_at: string;
  duration_minutes: number;
  status: string;
  notes: string | null;
}

interface CustomerOption {
  id: string;
  name: string;
}

const STATUSES = ['booked', 'done', 'cancelled'] as const;

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const defaultStart = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() + 60);
  d.setSeconds(0, 0);
  return toLocalInput(d.toISOString());
};

const Appointments = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [form, setForm] = useState({
    customer_id: '', customer_name: '', service_name: '', staff_name: '',
    starts_at: defaultStart(), duration_minutes: '60', status: 'booked', notes: '',
  });
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    if (!user) return;
    const [apptRes, custRes] = await Promise.all([
      supabase.from('appointments').select('*').eq('user_id', user.id).eq('business_type', 'salon-beauty').order('starts_at', { ascending: true }),
      supabase.from('customers').select('id, name').eq('user_id', user.id).order('name'),
    ]);
    setAppointments((apptRes.data as Appointment[] | null) || []);
    setCustomers((custRes.data as CustomerOption[] | null) || []);
  };

  useEffect(() => { fetchData(); }, [user]);

  const resetForm = () => {
    setForm({
      customer_id: '', customer_name: '', service_name: '', staff_name: '',
      starts_at: defaultStart(), duration_minutes: '60', status: 'booked', notes: '',
    });
    setEditing(null);
  };

  const offlineGuard = () => {
    if (navigator.onLine) return false;
    toast({ title: 'You are offline', description: 'Reconnect to manage appointments.', variant: 'destructive' });
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || saving || offlineGuard()) return;
    const duration = parseInt(form.duration_minutes, 10);
    if (!form.customer_name.trim() || !form.starts_at || Number.isNaN(duration) || duration < 15) {
      toast({ title: 'Invalid appointment', description: 'Enter a client name, a date/time and a duration of at least 15 minutes.', variant: 'destructive' });
      return;
    }
    const startDate = new Date(form.starts_at);
    if (Number.isNaN(startDate.getTime())) {
      toast({ title: 'Invalid date', description: 'Choose a valid date and time.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    const payload = {
      user_id: user.id,
      business_type: 'salon-beauty' as const,
      customer_id: form.customer_id || null,
      customer_name: form.customer_name.trim(),
      service_name: form.service_name || null,
      staff_name: form.staff_name || null,
      starts_at: startDate.toISOString(),
      duration_minutes: duration,
      status: editing ? form.status : 'booked',
      notes: form.notes || null,
    };
    const { error } = editing
      ? await supabase.from('appointments').update(payload).eq('id', editing.id)
      : await supabase.from('appointments').insert(payload);
    setSaving(false);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: editing ? 'Appointment updated!' : 'Appointment booked!' });
    logAudit(editing ? 'update' : 'create', 'appointment', editing?.id ?? null, { customer: payload.customer_name });
    resetForm();
    setOpen(false);
    fetchData();
  };

  const handleEdit = (appt: Appointment) => {
    setEditing(appt);
    setForm({
      customer_id: appt.customer_id || '',
      customer_name: appt.customer_name,
      service_name: appt.service_name || '',
      staff_name: appt.staff_name || '',
      starts_at: toLocalInput(appt.starts_at),
      duration_minutes: String(appt.duration_minutes),
      status: appt.status,
      notes: appt.notes || '',
    });
    setOpen(true);
  };

  const setStatus = async (appt: Appointment, status: string) => {
    if (offlineGuard()) return;
    const { error } = await supabase.from('appointments').update({ status }).eq('id', appt.id);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: status === 'done' ? 'Marked as done' : 'Appointment cancelled' });
    fetchData();
  };

  const handleDelete = async (appt: Appointment) => {
    if (offlineGuard()) return;
    if (!confirm(`Delete the appointment for ${appt.customer_name}?`)) return;
    const { error } = await supabase.from('appointments').delete().eq('id', appt.id);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Appointment deleted' });
    logAudit('delete', 'appointment', appt.id, { customer: appt.customer_name });
    fetchData();
  };

  const { upcoming, history } = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const upcomingList: Appointment[] = [];
    const historyList: Appointment[] = [];
    for (const appt of appointments) {
      if (new Date(appt.starts_at) >= startOfToday && appt.status !== 'cancelled') upcomingList.push(appt);
      else historyList.push(appt);
    }
    historyList.sort((a, b) => +new Date(b.starts_at) - +new Date(a.starts_at));
    return { upcoming: upcomingList, history: historyList };
  }, [appointments]);

  const statusBadge = (status: string) => {
    if (status === 'done') return <Badge>Done</Badge>;
    if (status === 'cancelled') return <Badge variant="destructive">Cancelled</Badge>;
    return <Badge variant="secondary">Booked</Badge>;
  };

  const renderRow = (appt: Appointment) => (
    <div key={appt.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2.5 text-sm">
      <div className="min-w-0">
        <p className="font-medium">
          {appt.customer_name}
          {appt.service_name && <span className="text-muted-foreground"> · {appt.service_name}</span>}
        </p>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="h-3 w-3" />
          {format(new Date(appt.starts_at), 'EEE, MMM d, yyyy · h:mm a')} · {appt.duration_minutes} min
          {appt.staff_name ? ` · with ${appt.staff_name}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        {statusBadge(appt.status)}
        {appt.status === 'booked' && (
          <>
            <Button variant="ghost" size="sm" title="Mark done" onClick={() => setStatus(appt, 'done')}><Check className="h-4 w-4 text-primary" /></Button>
            <Button variant="ghost" size="sm" title="Cancel" onClick={() => setStatus(appt, 'cancelled')}><X className="h-4 w-4 text-destructive" /></Button>
          </>
        )}
        <Button variant="ghost" size="sm" onClick={() => handleEdit(appt)}><Pencil className="h-4 w-4" /></Button>
        <Button variant="ghost" size="sm" onClick={() => handleDelete(appt)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <CalendarClock className="h-7 w-7 text-primary" /> Appointments
          </h1>
          <p className="text-sm text-muted-foreground mt-1">{upcoming.length} upcoming</p>
        </div>
        <Dialog open={open} onOpenChange={v => { setOpen(v); if (!v) resetForm(); }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />Book Appointment</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-heading">{editing ? 'Edit Appointment' : 'Book Appointment'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Client Name *</Label>
                <Input value={form.customer_name} onChange={e => setForm({ ...form, customer_name: e.target.value })} placeholder="e.g. Amina" required />
              </div>
              <div className="space-y-2">
                <Label>Existing Customer (optional)</Label>
                <select
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  value={form.customer_id}
                  onChange={e => {
                    const id = e.target.value;
                    const customer = customers.find(c => c.id === id);
                    setForm({ ...form, customer_id: id, customer_name: customer?.name || form.customer_name });
                  }}
                >
                  <option value="">Not linked</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Service</Label>
                  <Input value={form.service_name} onChange={e => setForm({ ...form, service_name: e.target.value })} placeholder="e.g. Haircut" />
                </div>
                <div className="space-y-2">
                  <Label>Staff</Label>
                  <Input value={form.staff_name} onChange={e => setForm({ ...form, staff_name: e.target.value })} placeholder="e.g. Sarah" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Date &amp; Time *</Label>
                  <Input type="datetime-local" value={form.starts_at} onChange={e => setForm({ ...form, starts_at: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>Duration (minutes)</Label>
                  <Input type="number" min="15" step="15" value={form.duration_minutes} onChange={e => setForm({ ...form, duration_minutes: e.target.value })} required />
                </div>
              </div>
              {editing && (
                <div className="space-y-2">
                  <Label>Status</Label>
                  <select
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    value={form.status}
                    onChange={e => setForm({ ...form, status: e.target.value })}
                  >
                    {STATUSES.map(s => <option key={s} value={s} className="capitalize">{s}</option>)}
                  </select>
                </div>
              )}
              <div className="space-y-2">
                <Label>Notes (optional)</Label>
                <Input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Update Appointment' : 'Book Appointment'}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="glass-card">
        <CardHeader><CardTitle className="font-heading">Upcoming</CardTitle></CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No upcoming appointments.</p>
          ) : (
            <div className="space-y-2">{upcoming.map(renderRow)}</div>
          )}
        </CardContent>
      </Card>

      {history.length > 0 && (
        <Card className="glass-card">
          <CardHeader><CardTitle className="font-heading">Earlier</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">{history.map(renderRow)}</div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Appointments;
