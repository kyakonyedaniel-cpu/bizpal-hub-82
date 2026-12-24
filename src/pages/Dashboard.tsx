import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TrendingDown, TrendingUp, ShoppingCart, AlertTriangle, Package, Banknote, Building2, Gift, Copy, Share2 } from 'lucide-react';
import { formatUGX } from '@/lib/currency';
import { Link } from 'react-router-dom';
import { Users, BarChart3, Monitor, ArrowRight } from 'lucide-react';
import { useRole } from '@/hooks/useRole';
import { useBusiness } from '@/contexts/BusinessContext';
import { canAccess } from '@/lib/permissions';
import { businessTypeLabels, quickActionsFor } from '@/lib/businessTypes';
import { expiryStatus } from '@/lib/expiry';
import { format, startOfWeek } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { fetchAllPages } from '@/lib/fetchAllPages';
import type { Database } from '@/integrations/supabase/types';

type SubscriptionRow = Database['public']['Tables']['subscriptions']['Row'];

interface DashboardData {
  totalSales: number;
  totalExpenses: number;
  todaySales: number;
  todaySalesCount: number;
  todayProfit: number;
  weeklyProfit: number;
  lowStockProducts: { name: string; stock_quantity: number }[];
  expiredProducts: { name: string; expiry_date: string }[];
  expiringSoonProducts: { name: string; expiry_date: string }[];
  salesByMethod: { method: string; total: number }[];
  topProfitableProducts: { name: string; profit: number }[];
}

const Dashboard = () => {
  const { user } = useAuth();
  const { currentBranch, allBranchesMode } = useBranch();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData>({
    totalSales: 0, totalExpenses: 0, todaySales: 0, todaySalesCount: 0,
    todayProfit: 0, weeklyProfit: 0,
    lowStockProducts: [], salesByMethod: [], topProfitableProducts: [],
    expiredProducts: [], expiringSoonProducts: [],
  });
  const [loading, setLoading] = useState(true);
  const [referralCode, setReferralCode] = useState('');
  const [referralCount, setReferralCount] = useState(0);
  const [subscription, setSubscription] = useState<SubscriptionRow | null>(null);
  const [isPremium, setIsPremium] = useState(false);
  const [businessTypes, setBusinessTypes] = useState<string[]>([]);
  const { role } = useRole();
  const { activeBusinessType } = useBusiness();

  useEffect(() => {
    if (!user) return;
    const fetchData = async () => {
      setLoading(true);
      const today = format(new Date(), 'yyyy-MM-dd');
      const weekStart = format(startOfWeek(new Date()), 'yyyy-MM-dd');

      const branchId = !allBranchesMode && currentBranch ? currentBranch.id : null;

      const salesQuery = () => {
        let q = supabase.from('sales').select('total_amount, payment_method').eq('user_id', user.id);
        if (branchId) q = q.eq('branch_id', branchId);
        if (activeBusinessType) q = q.eq('business_type', activeBusinessType);
        return q;
      };
      const expensesQuery = () => {
        let q = supabase.from('expenses').select('amount').eq('user_id', user.id);
        if (branchId) q = q.eq('branch_id', branchId);
        if (activeBusinessType) q = q.eq('business_type', activeBusinessType);
        return q;
      };
      const todaySalesQuery = () => {
        let q = supabase.from('sales').select('total_amount, sale_profit').eq('user_id', user.id).gte('sale_date', today);
        if (branchId) q = q.eq('branch_id', branchId);
        if (activeBusinessType) q = q.eq('business_type', activeBusinessType);
        return q;
      };
      const weeklySalesQuery = () => {
        let q = supabase.from('sales').select('sale_profit').eq('user_id', user.id).gte('sale_date', weekStart);
        if (branchId) q = q.eq('branch_id', branchId);
        if (activeBusinessType) q = q.eq('business_type', activeBusinessType);
        return q;
      };
      const productsQuery = () => {
        let q = supabase.from('products').select('name, stock_quantity, low_stock_threshold, expiry_date').eq('user_id', user.id);
        if (branchId) q = q.eq('branch_id', branchId);
        if (activeBusinessType) q = q.eq('business_type', activeBusinessType);
        return q;
      };
      let profitQuery = supabase.from('sales').select('sale_profit, products(name)').eq('user_id', user.id).gt('sale_profit', 0).order('sale_profit', { ascending: false }).limit(5);
      if (branchId) profitQuery = profitQuery.eq('branch_id', branchId);
      if (activeBusinessType) profitQuery = profitQuery.eq('business_type', activeBusinessType);

      const [sales, expenses, todaySales, weeklySales, products, profitRes, profileRes, referralsRes, subRes] = await Promise.all([
        fetchAllPages((from, to) => salesQuery().order('id').range(from, to)),
        fetchAllPages((from, to) => expensesQuery().order('id').range(from, to)),
        fetchAllPages((from, to) => todaySalesQuery().order('id').range(from, to)),
        fetchAllPages((from, to) => weeklySalesQuery().order('id').range(from, to)),
        fetchAllPages((from, to) => productsQuery().order('id').range(from, to)),
        profitQuery,
        supabase.from('profiles').select('referral_code, plan, business_types').eq('user_id', user.id).single(),
        supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_user_id', user.id).eq('reward_status', 'rewarded'),
        supabase.from('subscriptions').select('*').eq('user_id', user.id).eq('status', 'active').eq('plan', 'premium').order('end_date', { ascending: false }).limit(1),
      ]);

      const profitProducts = profitRes.data || [];

      const totalSales = sales.reduce((sum, s) => sum + Number(s.total_amount), 0);
      const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
      const todaySalesTotal = todaySales.reduce((sum, s) => sum + Number(s.total_amount), 0);
      const todayProfit = todaySales.reduce((sum, s) => sum + Number(s.sale_profit || 0), 0);
      const weeklyProfit = weeklySales.reduce((sum, s) => sum + Number(s.sale_profit || 0), 0);

      const methodMap: Record<string, number> = {};
      sales.forEach(s => {
        methodMap[s.payment_method] = (methodMap[s.payment_method] || 0) + Number(s.total_amount);
      });
      const salesByMethod = Object.entries(methodMap).map(([method, total]) => ({ method, total }));
      const lowStockProducts = products.filter(p => p.stock_quantity <= p.low_stock_threshold);
      const expiredProducts = products
        .filter(p => expiryStatus(p.expiry_date) === 'expired')
        .map(p => ({ name: p.name, expiry_date: p.expiry_date as string }));
      const expiringSoonProducts = products
        .filter(p => expiryStatus(p.expiry_date) === 'soon')
        .map(p => ({ name: p.name, expiry_date: p.expiry_date as string }));

      // Aggregate profit by product name
      const profitMap: Record<string, number> = {};
      profitProducts.forEach((s) => {
        const name = s.products?.name || 'Unknown';
        profitMap[name] = (profitMap[name] || 0) + Number(s.sale_profit || 0);
      });
      const topProfitableProducts = Object.entries(profitMap)
        .map(([name, profit]) => ({ name, profit }))
        .sort((a, b) => b.profit - a.profit)
        .slice(0, 5);

      setReferralCode(profileRes.data?.referral_code || '');
      setReferralCount(referralsRes.count || 0);
      setIsPremium(profileRes.data?.plan === 'premium');
      setBusinessTypes(profileRes.data?.business_types || []);
      setSubscription(subRes.data?.[0] || null);

      setData({ totalSales, totalExpenses, todaySales: todaySalesTotal, todaySalesCount: todaySales.length, todayProfit, weeklyProfit, lowStockProducts, expiredProducts, expiringSoonProducts, salesByMethod, topProfitableProducts });
      setLoading(false);
    };
    fetchData();
  }, [user, currentBranch, allBranchesMode, activeBusinessType]);

  const profit = data.totalSales - data.totalExpenses;

  const copyReferralCode = () => {
    navigator.clipboard.writeText(referralCode);
    toast({ title: 'Referral code copied!' });
  };

  const shareReferralWhatsApp = () => {
    const text = `Join SmartBiz and get 7 FREE Premium days! Use my referral code: ${referralCode}\n\nSign up here: ${window.location.origin}/auth?ref=${referralCode}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const statCards = [
    { title: 'Total Sales', value: data.totalSales, icon: ShoppingCart, color: 'text-primary' },
    { title: 'Total Expenses', value: data.totalExpenses, icon: TrendingDown, color: 'text-destructive' },
    { title: 'Net Profit', value: profit, icon: profit >= 0 ? TrendingUp : TrendingDown, color: profit >= 0 ? 'text-success' : 'text-destructive' },
    { title: "Today's Sales", value: data.todaySales, icon: Banknote, color: 'text-info', subtitle: `${data.todaySalesCount} transactions` },
    { title: "Today's Profit", value: data.todayProfit, icon: TrendingUp, color: 'text-success' },
    { title: "Weekly Profit", value: data.weeklyProfit, icon: TrendingUp, color: 'text-primary' },
  ];

  const quickActionIcons: Record<string, typeof ShoppingCart> = {
    '/pos': Monitor,
    '/inventory': Package,
    '/sales': ShoppingCart,
    '/expenses': TrendingDown,
    '/customers': Users,
    '/reports': BarChart3,
  };
  const quickActions = quickActionsFor(
    activeBusinessType ? [activeBusinessType, ...businessTypes.filter(t => t !== activeBusinessType)] : businessTypes
  ).filter(a => canAccess(role, a.href));
  const typeLabels = businessTypeLabels(activeBusinessType ? [activeBusinessType] : businessTypes);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-muted rounded" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1,2,3,4,5,6].map(i => <div key={i} className="h-32 bg-muted rounded-lg" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <p className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.28em] text-primary/80">
          <span className="font-display italic text-primary/50">01</span>
          <span className="h-px w-8 bg-primary/30" />
          Overview
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Dashboard</h1>
        {typeLabels.length > 0 && (
          <p className="mt-1.5 text-sm font-medium text-primary">{typeLabels.join(' · ')}</p>
        )}
        {!allBranchesMode && currentBranch && (
          <span className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
            <Building2 className="h-3 w-3" /> {currentBranch.branch_name}
          </span>
        )}
      </div>

      {quickActions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">Quick actions</span>
          {quickActions.map(action => {
            const Icon = quickActionIcons[action.href] ?? ArrowRight;
            return (
              <Link key={action.label} to={action.href}>
                <Button variant="outline" size="sm" className="rounded-full gap-1.5">
                  <Icon className="h-3.5 w-3.5 text-primary" />
                  {action.label}
                </Button>
              </Link>
            );
          })}
        </div>
      )}

      {/* Premium Status Banner */}
      {isPremium && subscription?.end_date && (
        <Card className="glass-card border-accent/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-accent/10 flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5 text-accent" />
            </div>
            <div>
              <p className="font-heading font-semibold text-accent">Premium Plan Active</p>
              <p className="text-sm text-muted-foreground">Expires on: <span className="font-bold text-foreground">{new Date(subscription.end_date).toLocaleDateString()}</span></p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map(({ title, value, icon: Icon, color, subtitle }) => (
          <Card key={title} className="glass-card rounded-2xl transition-colors hover:border-primary/30">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{title}</CardTitle>
              <Icon className={`h-4 w-4 ${color}`} />
            </CardHeader>
            <CardContent>
              <div className="font-display text-2xl font-medium tracking-tight">{formatUGX(value)}</div>
              {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-lg font-heading">Sales by Payment Method</CardTitle>
          </CardHeader>
          <CardContent>
            {data.salesByMethod.length === 0 ? (
              <p className="text-muted-foreground text-sm">No sales recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {data.salesByMethod.map(({ method, total }) => (
                  <div key={method} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-primary" />
                      <span className="text-sm font-medium">{method}</span>
                    </div>
                    <span className="text-sm font-heading font-semibold">{formatUGX(total)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-lg font-heading flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Top Profitable Products
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.topProfitableProducts.length === 0 ? (
              <p className="text-muted-foreground text-sm">No profit data yet.</p>
            ) : (
              <div className="space-y-3">
                {data.topProfitableProducts.map((p, i) => (
                  <div key={p.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-muted-foreground w-4">{i + 1}.</span>
                      <span className="text-sm font-medium">{p.name}</span>
                    </div>
                    <span className="text-sm font-heading font-semibold text-primary">{formatUGX(p.profit)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-lg font-heading flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-warning" />
              Low Stock Alerts
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.lowStockProducts.length === 0 ? (
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Package className="h-4 w-4" />
                All products are well stocked.
              </div>
            ) : (
              <div className="space-y-3">
                {data.lowStockProducts.map((p) => (
                  <div key={p.name} className="flex items-center justify-between bg-destructive/5 rounded-lg p-3">
                    <span className="text-sm font-medium">{p.name}</span>
                    <span className="text-sm font-heading font-bold text-destructive">{p.stock_quantity} left</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="text-lg font-heading flex items-center gap-2">
              <AlertTriangle className={`h-4 w-4 ${data.expiredProducts.length > 0 ? 'text-destructive' : 'text-warning'}`} />
              Expiry Alerts
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.expiredProducts.length === 0 && data.expiringSoonProducts.length === 0 ? (
              <div className="flex items-center gap-2 text-muted-foreground text-sm">
                <Package className="h-4 w-4" />
                No products are expiring.
              </div>
            ) : (
              <div className="space-y-3">
                {data.expiredProducts.map(p => (
                  <div key={p.name} className="flex items-center justify-between bg-destructive/5 rounded-lg p-3">
                    <span className="text-sm font-medium">{p.name}</span>
                    <span className="text-sm font-heading font-bold text-destructive">Expired {p.expiry_date}</span>
                  </div>
                ))}
                {data.expiringSoonProducts.map(p => (
                  <div key={p.name} className="flex items-center justify-between bg-warning/10 rounded-lg p-3">
                    <span className="text-sm font-medium">{p.name}</span>
                    <span className="text-sm font-heading font-bold text-warning">Expires {p.expiry_date}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Referral Section */}
      {referralCode && (
        <Card className="glass-card border-accent/30">
          <CardHeader>
            <CardTitle className="text-lg font-heading flex items-center gap-2">
              <Gift className="h-5 w-5 text-accent" />
              Invite & Earn
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Share your referral code and earn <span className="font-bold text-foreground">7 free Premium days</span> when they subscribe!
            </p>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-muted rounded-lg px-4 py-3 font-mono font-bold text-lg tracking-wider text-center">
                {referralCode}
              </div>
              <Button variant="outline" size="icon" onClick={copyReferralCode}>
                <Copy className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" onClick={shareReferralWhatsApp}>
                <Share2 className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {referralCount} successful referral{referralCount !== 1 ? 's' : ''}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Dashboard;
