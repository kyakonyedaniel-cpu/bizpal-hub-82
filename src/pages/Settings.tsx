import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/components/ThemeProvider';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Settings as SettingsIcon, User, Building2, CreditCard, Moon, MessageCircle, Send, Gift, Copy, AlertTriangle, Trash2, ShieldCheck, History, Database, Download, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Link, useNavigate } from 'react-router-dom';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import type { Factor } from '@supabase/supabase-js';
import { logAudit } from '@/lib/audit';
import BusinessTypePicker from '@/components/BusinessTypePicker';
import { normalizeBusinessTypes } from '@/lib/businessTypes';
import {
  applyRestore,
  BACKUP_TABLES,
  backupFilename,
  buildSpreadsheetRows,
  createBackup,
  downloadTextFile,
  fetchExistingSnapshot,
  parseBackup,
  planRestore,
  type RestorePlan,
  type SmartBizBackup,
} from '@/lib/backup';
import { useRef } from 'react';
import type { Json } from '@/integrations/supabase/types';

type AuditEntry = { id: string; action: string; entity: string; created_at: string; details: Json | null };

const Settings = () => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [businessName, setBusinessName] = useState('');
  const [businessTypes, setBusinessTypes] = useState<string[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [whatsappReportsEnabled, setWhatsappReportsEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetSales, setResetSales] = useState(true);
  const [resetExpenses, setResetExpenses] = useState(true);
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetting, setResetting] = useState(false);
  const [mfaFactors, setMfaFactors] = useState<Factor[]>([]);
  const [mfaEnroll, setMfaEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [auditUnavailable, setAuditUnavailable] = useState(false);
  const [backupBusy, setBackupBusy] = useState<'json' | 'excel' | 'restore' | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ backup: SmartBizBackup; plan: RestorePlan; fileName: string } | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState('');
  const backupInputRef = useRef<HTMLInputElement>(null);
  // Guard against the profile fetch overwriting a selection the user already made.
  const businessTypesTouchedRef = useRef(false);
  const handleBusinessTypesChange = (next: string[]) => {
    businessTypesTouchedRef.current = true;
    setBusinessTypes(next);
  };

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      const { data } = await supabase.from('profiles').select('*').eq('user_id', user.id).single();
      if (data) {
        setProfile(data);
        setBusinessName(data.business_name || '');
        if (!businessTypesTouchedRef.current) {
          setBusinessTypes(normalizeBusinessTypes(data.business_types));
        }
        setWhatsappNumber((data as any).whatsapp_number || '');
        setWhatsappReportsEnabled((data as any).whatsapp_reports_enabled || false);
      }
    };
    fetch();
  }, [user]);

  const loadMfa = async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setMfaFactors((data?.totp || []).filter(f => f.status === 'verified'));
  };

  useEffect(() => {
    if (user) loadMfa();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('audit_logs')
      .select('id, action, entity, created_at, details')
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (error) { setAuditUnavailable(true); return; }
        setAuditLogs(data || []);
      });
  }, [user]);

  const startMfaEnroll = async () => {
    setMfaBusy(true);
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'SmartBiz' });
    setMfaBusy(false);
    if (error || !data) {
      toast({ title: 'Error', description: error?.message || 'Could not start 2FA setup.', variant: 'destructive' });
      return;
    }
    setMfaEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  };

  const verifyMfaEnroll = async () => {
    if (!mfaEnroll) return;
    setMfaBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfaEnroll.id, code: mfaCode });
    setMfaBusy(false);
    if (error) {
      toast({ title: 'Invalid code', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: '2FA enabled', description: 'You will be asked for a code at every sign-in.' });
    logAudit('security', '2fa_enabled');
    setMfaEnroll(null);
    setMfaCode('');
    loadMfa();
  };

  const cancelMfaEnroll = async () => {
    if (mfaEnroll) await supabase.auth.mfa.unenroll({ factorId: mfaEnroll.id });
    setMfaEnroll(null);
    setMfaCode('');
    loadMfa();
  };

  const disableMfa = async (factorId: string) => {
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: '2FA disabled' });
      logAudit('security', '2fa_disabled');
      loadMfa();
    }
  };

  const handleSave = async () => {
    if (!user || !profile) return;
    setSaving(true);
    const { error } = await supabase.from('profiles').update({
      business_name: businessName,
      business_types: normalizeBusinessTypes(businessTypes),
      whatsapp_number: whatsappNumber,
      whatsapp_reports_enabled: whatsappReportsEnabled,
    } as any).eq('id', profile.id);
    setSaving(false);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Settings saved!' });
    }
  };

  const handleResetData = async () => {
    if (!user || resetConfirm.trim().toUpperCase() !== 'RESET' || (!resetSales && !resetExpenses)) return;
    setResetting(true);
    try {
      if (resetSales) {
        const { error } = await supabase.from('sales').delete().eq('user_id', user.id);
        if (error) throw error;
        // The sale counter on the profile is only incremented by a trigger,
        // so reset it explicitly as well.
        await supabase.from('profiles').update({ sales_count: 0 }).eq('user_id', user.id);
      }
      if (resetExpenses) {
        const { error } = await supabase.from('expenses').delete().eq('user_id', user.id);
        if (error) throw error;
      }
      toast({ title: 'Dashboard data reset', description: 'Your dashboard totals will now start from zero.' });
      logAudit('reset', 'dashboard_data', null, { sales: resetSales, expenses: resetExpenses });
      setResetOpen(false);
      setResetConfirm('');
    } catch (err) {
      toast({
        title: 'Reset failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleExportBackup = async () => {
    if (!user) return;
    setBackupBusy('json');
    try {
      const backup = await createBackup(user.id);
      downloadTextFile(backupFilename(new Date(backup.exportedAt)), JSON.stringify(backup, null, 2));
      const total = Object.values(backup.data).reduce((sum, rows) => sum + rows.length, 0);
      toast({ title: 'Backup downloaded', description: `${total} records saved. Keep the file somewhere safe.` });
      logAudit('backup', 'backup_export', null, { records: total });
    } catch (err) {
      toast({ title: 'Backup failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleExportSpreadsheet = async () => {
    if (!user) return;
    setBackupBusy('excel');
    try {
      const backup = await createBackup(user.id);
      const sheets = buildSpreadsheetRows(backup);
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      for (const [name, rows] of Object.entries(sheets)) {
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, name);
      }
      const label = (businessName || 'SmartBiz').replace(/\s+/g, '_');
      XLSX.writeFile(wb, `${label}_Backup_${backup.exportedAt.slice(0, 10)}.xlsx`);
      toast({ title: 'Spreadsheet downloaded' });
      logAudit('backup', 'backup_export_excel');
    } catch (err) {
      toast({ title: 'Export failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleBackupFile = async (file: File) => {
    if (!user) return;
    setBackupBusy('restore');
    try {
      const text = await file.text();
      const backup = parseBackup(text);
      const existing = await fetchExistingSnapshot(user.id);
      const plan = planRestore(backup, existing, user.id, profile?.plan);
      setPendingRestore({ backup, plan, fileName: file.name });
      setRestoreConfirm('');
    } catch (err) {
      toast({ title: 'Invalid backup file', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRestore = async () => {
    if (!user || !pendingRestore || pendingRestore.plan.blockedReason) return;
    if (restoreConfirm.trim().toUpperCase() !== 'RESTORE') return;
    setBackupBusy('restore');
    try {
      const inserted = await applyRestore(pendingRestore.plan, user.id);
      const total = Object.values(inserted).reduce((sum, n) => sum + n, 0);
      toast({ title: 'Backup restored', description: `${total} missing records were added to your account.` });
      logAudit('backup', 'backup_restore', null, { inserted });
      if (pendingRestore.plan.profileSettings) {
        setBusinessName(pendingRestore.plan.profileSettings.business_name || '');
        setWhatsappNumber(pendingRestore.plan.profileSettings.whatsapp_number || '');
        setWhatsappReportsEnabled(pendingRestore.plan.profileSettings.whatsapp_reports_enabled);
        if (pendingRestore.plan.profileSettings.business_types !== null) {
          setBusinessTypes(pendingRestore.plan.profileSettings.business_types);
        }
      }
      setRestoreOpen(false);
      setPendingRestore(null);
      setRestoreConfirm('');
      if (backupInputRef.current) backupInputRef.current.value = '';
    } catch (err) {
      toast({ title: 'Restore failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleSignOutEverywhere = async () => {
    await logAudit('security', 'signout_all_devices');
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      navigate('/auth');
    }
  };

  const sendTestReport = async () => {
    if (!user) return;
    setSendingTest(true);
    try {
      const { data, error } = await supabase.functions.invoke('daily-report', {
        body: {},
      });
      if (error) throw error;
      
      const reports = data?.reports || [];
      if (reports.length > 0 && reports[0].message) {
        const phone = whatsappNumber?.replace(/[^0-9]/g, '') || '';
        const waUrl = phone
          ? `https://wa.me/${phone}?text=${encodeURIComponent(reports[0].message)}`
          : `https://wa.me/?text=${encodeURIComponent(reports[0].message)}`;
        window.open(waUrl, '_blank');
        toast({ title: 'Test report generated!', description: 'Opening WhatsApp...' });
      } else {
        toast({ title: 'Report generated', description: 'No data found for today.' });
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
    setSendingTest(false);
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
        <SettingsIcon className="h-6 w-6" /> Settings
      </h1>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" /> Business Profile
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Business Name</Label>
            <Input value={businessName} onChange={e => setBusinessName(e.target.value)} placeholder="Your Business Name" />
          </div>
          <div className="space-y-2">
            <Label>Currency</Label>
            <Input value="UGX — Ugandan Shillings" disabled className="bg-muted" />
          </div>
          <div className="space-y-2">
            <Label>Business Type</Label>
            <BusinessTypePicker value={businessTypes} onChange={handleBusinessTypesChange} />
            <p className="text-xs text-muted-foreground">Pick all that apply. This tailors your dashboard quick actions — you can change it anytime.</p>
          </div>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-green-600" /> WhatsApp Daily Reports
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Enable Daily Reports</p>
              <p className="text-xs text-muted-foreground">Get a business summary every day at 9 PM</p>
            </div>
            <Switch checked={whatsappReportsEnabled} onCheckedChange={setWhatsappReportsEnabled} />
          </div>
          <div className="space-y-2">
            <Label>WhatsApp Phone Number</Label>
            <Input
              value={whatsappNumber}
              onChange={e => setWhatsappNumber(e.target.value)}
              placeholder="e.g. 256700123456"
              type="tel"
            />
            <p className="text-xs text-muted-foreground">Include country code without + (e.g. 256 for Uganda)</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={handleSave} disabled={saving} className="flex-1">
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
            <Button variant="outline" onClick={sendTestReport} disabled={sendingTest}>
              <Send className="h-4 w-4 mr-2" />
              {sendingTest ? 'Generating...' : 'Send Test Report'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <User className="h-5 w-5 text-primary" /> Account
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Email</span>
            <span className="text-sm font-medium">{user?.email}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">User ID</span>
            <span className="text-xs font-mono text-muted-foreground">{user?.id?.slice(0, 8)}...</span>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <Moon className="h-5 w-5 text-primary" /> Appearance
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Dark Mode</p>
              <p className="text-xs text-muted-foreground">Switch between light and dark theme</p>
            </div>
            <Switch checked={theme === 'dark'} onCheckedChange={toggleTheme} />
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" /> Security
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Sign out of all devices</p>
              <p className="text-xs text-muted-foreground">If a phone or computer is lost or stolen, this ends every session - including this one.</p>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="shrink-0">Sign out everywhere</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Sign out of all devices?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Every signed-in device will be logged out, including this one. You will need your email and password to sign in again.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleSignOutEverywhere}>Sign out everywhere</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <div className="border-t border-border/60 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-sm font-medium">
                  Two-factor authentication
                  {mfaFactors.length > 0 && <Badge className="bg-primary/15 text-primary hover:bg-primary/15">Enabled</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">Ask for a 6-digit code from your authenticator app when signing in.</p>
              </div>
              {mfaFactors.length === 0 ? (
                <Button variant="outline" className="shrink-0" onClick={startMfaEnroll} disabled={mfaBusy || !!mfaEnroll}>
                  Enable 2FA
                </Button>
              ) : (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" className="shrink-0">Disable</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Disable two-factor authentication?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Your account will be protected by your password only.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => disableMfa(mfaFactors[0].id)}>Disable 2FA</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>

            {mfaEnroll && (
              <div className="space-y-3 rounded-lg border border-border/60 bg-muted/30 p-4">
                <p className="text-sm font-medium">1. Scan this QR code with your authenticator app</p>
                <div className="flex flex-wrap items-center gap-4">
                  <img src={mfaEnroll.qr} alt="2FA QR code" className="h-40 w-40 rounded-lg bg-white p-2" />
                  <div className="text-xs text-muted-foreground">
                    Can't scan? Enter this key manually:
                    <code className="mt-1 block break-all rounded bg-background px-2 py-1 font-mono text-sm">{mfaEnroll.secret}</code>
                  </div>
                </div>
                <p className="text-sm font-medium">2. Enter the 6-digit code shown in the app</p>
                <div className="flex max-w-xs gap-2">
                  <Input value={mfaCode} onChange={e => setMfaCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" maxLength={6} inputMode="numeric" />
                  <Button onClick={verifyMfaEnroll} disabled={mfaBusy || mfaCode.length < 6}>Verify</Button>
                </div>
                <Button variant="ghost" size="sm" onClick={cancelMfaEnroll}>Cancel</Button>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            You are also signed out automatically after 30 minutes without activity.
          </p>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <History className="h-5 w-5 text-primary" /> Activity Log
          </CardTitle>
        </CardHeader>
        <CardContent>
          {auditUnavailable ? (
            <p className="text-sm text-muted-foreground">
              The audit log isn't available yet - apply the audit_logs migration to your database to start recording activity.
            </p>
          ) : auditLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {auditLogs.map(entry => (
                <div key={entry.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <Badge variant="secondary" className="shrink-0 capitalize">{entry.action}</Badge>
                    <span className="truncate capitalize">{entry.entity.replace(/_/g, ' ')}</span>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <Gift className="h-5 w-5 text-primary" /> Invite & Earn
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Share your referral code or link. Both you and your friend earn 7 days of free Premium!</p>
          {profile?.referral_code && (
            <>
              <div className="flex items-center gap-2">
                <Input value={profile.referral_code} readOnly className="font-mono text-center bg-muted" />
                <Button variant="outline" size="icon" onClick={() => {
                  navigator.clipboard.writeText(profile.referral_code);
                  toast({ title: 'Copied!', description: 'Referral code copied to clipboard.' });
                }}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Input value={`${window.location.origin}/auth?ref=${profile.referral_code}`} readOnly className="text-xs bg-muted" />
                <Button variant="outline" size="icon" onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/auth?ref=${profile.referral_code}`);
                  toast({ title: 'Copied!', description: 'Invite link copied to clipboard.' });
                }}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" /> Subscription
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Current Plan</span>
            <Badge variant={profile?.plan === 'premium' ? 'default' : 'secondary'}>
              {profile?.plan === 'premium' ? 'Premium' : 'Free'}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Sales Recorded</span>
            <span className="text-sm font-heading font-bold">{profile?.sales_count || 0}{profile?.plan !== 'premium' ? ' / 50' : ''}</span>
          </div>
          <Link to="/subscription">
            <Button variant="outline" className="w-full mt-2">
              Manage Subscription
            </Button>
          </Link>
        </CardContent>
      </Card>
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" /> Backup &amp; Recovery
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Download a backup of your branches, products, customers, staff, sales and expenses.
            If a phone or computer is lost, your data still syncs from the cloud when you sign in on a new device -
            and this file lets you move your records to another account or recover them after an accident.
            The backup file contains your business data, so keep it somewhere safe. It does not include your password, 2FA or payment history.
          </p>

          <div className="flex flex-wrap gap-2">
            <Button onClick={handleExportBackup} disabled={backupBusy !== null}>
              <Download className="h-4 w-4 mr-2" />
              {backupBusy === 'json' ? 'Preparing...' : 'Download backup'}
            </Button>
            <Button variant="outline" onClick={handleExportSpreadsheet} disabled={backupBusy !== null}>
              <Download className="h-4 w-4 mr-2" />
              {backupBusy === 'excel' ? 'Preparing...' : 'Spreadsheet (Excel)'}
            </Button>
            <Button variant="outline" onClick={() => backupInputRef.current?.click()} disabled={backupBusy !== null}>
              <Upload className="h-4 w-4 mr-2" />
              {backupBusy === 'restore' && !pendingRestore ? 'Reading file...' : 'Restore from backup'}
            </Button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) handleBackupFile(file);
              }}
            />
          </div>

          {pendingRestore && (
            <div className="space-y-3 rounded-lg border border-border/60 bg-muted/30 p-4">
              <div>
                <p className="text-sm font-medium">Backup ready to restore</p>
                <p className="text-xs text-muted-foreground">
                  {pendingRestore.fileName}
                  {pendingRestore.backup.exportedAt && !Number.isNaN(Date.parse(pendingRestore.backup.exportedAt))
                    ? ` · made ${new Date(pendingRestore.backup.exportedAt).toLocaleString()}`
                    : ''}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
                {BACKUP_TABLES.map(table => (
                  <p key={table} className="capitalize">
                    {table.replace(/_/g, ' ')}: <span className="font-medium">{pendingRestore.plan.counts[table]}</span>
                    <span className="text-muted-foreground"> ({pendingRestore.plan.inserts[table].length} new)</span>
                  </p>
                ))}
              </div>

              {pendingRestore.plan.blockedReason ? (
                <p className="text-sm text-destructive">{pendingRestore.plan.blockedReason}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Records that already exist in your account will be skipped. Nothing is overwritten.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="destructive"
                  disabled={!!pendingRestore.plan.blockedReason}
                  onClick={() => setRestoreOpen(true)}
                >
                  Restore this backup
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setPendingRestore(null);
                    if (backupInputRef.current) backupInputRef.current.value = '';
                  }}
                >
                  Discard
                </Button>
              </div>
            </div>
          )}

          <AlertDialog open={restoreOpen} onOpenChange={(v) => { setRestoreOpen(v); if (!v) setRestoreConfirm(''); }}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Restore this backup?</AlertDialogTitle>
                <AlertDialogDescription>
                  Only records that are missing from your account will be added. Existing products, sales and other records will not be changed or removed.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {pendingRestore && (
                <div className="space-y-1.5 text-sm text-muted-foreground">
                  {BACKUP_TABLES.map(table => (
                    <p key={table} className="capitalize">
                      {table.replace(/_/g, ' ')}: {pendingRestore.plan.inserts[table].length} to add
                      {pendingRestore.plan.skipped[table] > 0 ? `, ${pendingRestore.plan.skipped[table]} skipped` : ''}
                    </p>
                  ))}
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">Type RESTORE to confirm</Label>
                <Input value={restoreConfirm} onChange={e => setRestoreConfirm(e.target.value)} placeholder="RESTORE" />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => { e.preventDefault(); handleRestore(); }}
                  disabled={backupBusy === 'restore' || restoreConfirm.trim().toUpperCase() !== 'RESTORE' || !!pendingRestore?.plan.blockedReason}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {backupBusy === 'restore' ? 'Restoring...' : 'Restore missing records'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>

      <Card className="glass-card border-destructive/30">
        <CardHeader>
          <CardTitle className="font-heading flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" /> Danger Zone
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="text-sm font-medium">Reset dashboard data</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Permanently deletes your sales and/or expense records so the dashboard figures
              (total sales, expenses, net profit, today's sales and profit, weekly profit and
              sales by payment method) start from zero. Products, customers and branches are kept,
              and stock is not restored. This cannot be undone.
            </p>
          </div>

          <AlertDialog open={resetOpen} onOpenChange={(v) => { setResetOpen(v); if (!v) setResetConfirm(''); }}>
            <AlertDialogTrigger asChild>
              <Button variant="destructive">
                <Trash2 className="h-4 w-4 mr-2" /> Reset Dashboard Data
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset dashboard data?</AlertDialogTitle>
                <AlertDialogDescription>
                  The selected records will be permanently deleted. Your dashboard totals will start from zero.
                  This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="space-y-3">
                <label className="flex items-start gap-2.5 text-sm">
                  <Checkbox checked={resetSales} onCheckedChange={(v) => setResetSales(v === true)} className="mt-0.5" />
                  <span>Sales records <span className="text-muted-foreground">(sales, profit, today's and weekly figures, payment methods)</span></span>
                </label>
                <label className="flex items-start gap-2.5 text-sm">
                  <Checkbox checked={resetExpenses} onCheckedChange={(v) => setResetExpenses(v === true)} className="mt-0.5" />
                  <span>Expense records <span className="text-muted-foreground">(total expenses and net profit)</span></span>
                </label>
                <div className="space-y-1.5">
                  <Label className="text-xs">Type RESET to confirm</Label>
                  <Input value={resetConfirm} onChange={e => setResetConfirm(e.target.value)} placeholder="RESET" />
                </div>
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => { e.preventDefault(); handleResetData(); }}
                  disabled={resetting || resetConfirm.trim().toUpperCase() !== 'RESET' || (!resetSales && !resetExpenses)}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {resetting ? 'Resetting...' : 'Delete selected data'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
};

export default Settings;
