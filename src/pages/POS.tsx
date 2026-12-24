import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { ShoppingCart, Plus, Minus, Trash2, Receipt, Package, Share2, ScanBarcode, Lock } from 'lucide-react';
import { formatUGX } from '@/lib/currency';
import { escapeHtml } from '@/lib/utils';
import { format } from 'date-fns';
import { saveOfflineSale, queueUpsert, cacheRows, customerCacheKey, getCachedRows, getPendingUpserts, mergePendingById, productCacheKey } from '@/lib/offlineDb';
import BarcodeScanner from '@/components/BarcodeScanner';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import UpgradeModal from '@/components/UpgradeModal';
import { logAudit } from '@/lib/audit';
import { normalizeBusinessTypes } from '@/lib/businessTypes';
import { useBusiness } from '@/contexts/BusinessContext';

const PAYMENT_METHODS = ['Cash', 'MTN MoMo', 'Airtel Money', 'Bank'];

interface CartItem {
  product: any;
  quantity: number;
}

const POS = () => {
  const { user } = useAuth();
  const { currentBranch, allBranchesMode } = useBranch();
  const { toast } = useToast();
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [customerId, setCustomerId] = useState('');
  const [restaurantTables, setRestaurantTables] = useState<any[]>([]);
  const [isRestaurant, setIsRestaurant] = useState(false);
  const [tableId, setTableId] = useState('');
  const { businessTypes, activeBusinessType } = useBusiness();
  const stampType = activeBusinessType ?? businessTypes[0] ?? null;
  const [processing, setProcessing] = useState(false);
  const processingRef = useRef(false);
  const [search, setSearch] = useState('');
  const [lastSaleReceipt, setLastSaleReceipt] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [newProductOpen, setNewProductOpen] = useState(false);
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [newProductForm, setNewProductForm] = useState({ name: '', price: '', cost_price: '', stock_quantity: '' });
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const planLimits = usePlanLimits();
  const fetchData = async () => {
    if (!user) return;
    const scope = allBranchesMode || !currentBranch ? 'all' : currentBranch.id;
    const prodKey = productCacheKey(user.id, `${scope}:${activeBusinessType ?? 'all-biz'}`);
    const custKey = `${customerCacheKey(user.id)}:${activeBusinessType ?? 'all-biz'}`;
    let pQuery = supabase.from('products').select('*').eq('user_id', user.id).gt('stock_quantity', 0).order('name');
    if (!allBranchesMode && currentBranch) pQuery = pQuery.eq('branch_id', currentBranch.id);
    if (activeBusinessType) pQuery = pQuery.eq('business_type', activeBusinessType);
    let cQuery = supabase.from('customers').select('*').eq('user_id', user.id);
    if (activeBusinessType) cQuery = cQuery.eq('business_type', activeBusinessType);
    const [p, c, profileRes, tablesRes] = await Promise.all([
      pQuery,
      cQuery,
      supabase.from('profiles').select('business_types').eq('user_id', user.id).maybeSingle(),
      supabase.from('restaurant_tables').select('*').eq('user_id', user.id).eq('is_active', true).order('name'),
    ]);
    setIsRestaurant(normalizeBusinessTypes(profileRes.data?.business_types).includes('restaurant'));
    setRestaurantTables(tablesRes.data || []);

    let productRows = p.data ?? getCachedRows<NonNullable<typeof p.data>[number]>(prodKey);
    if (p.data && !p.error) cacheRows(prodKey, p.data);
    let customerRows = c.data ?? getCachedRows<NonNullable<typeof c.data>[number]>(custKey);
    if (c.data && !c.error) cacheRows(custKey, c.data);

    const pendingProducts = await getPendingUpserts('products').catch(() => [] as Record<string, unknown>[]);
    const scopedPending = (scope === 'all' ? pendingProducts : pendingProducts.filter(x => x.branch_id === scope))
      .filter(x => !activeBusinessType || x.business_type === activeBusinessType);
    productRows = mergePendingById(productRows, scopedPending)
      .filter(x => Number(x.stock_quantity) > 0)
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));

    const pendingCustomersAll = await getPendingUpserts('customers').catch(() => [] as Record<string, unknown>[]);
    const pendingCustomers = activeBusinessType ? pendingCustomersAll.filter(x => x.business_type === activeBusinessType) : pendingCustomersAll;
    customerRows = mergePendingById(customerRows, pendingCustomers)
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));

    setProducts(productRows);
    setCustomers(customerRows);
  };

  useEffect(() => { fetchData(); }, [user, currentBranch, allBranchesMode, activeBusinessType]);

  const addToCart = (product: any) => {
    setCart(prev => {
      const existing = prev.find(i => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_quantity) {
          toast({ title: 'Max stock reached', variant: 'destructive' });
          return prev;
        }
        return prev.map(i => i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart(prev => {
      const item = prev.find(i => i.product.id === productId);
      if (!item) return prev;
      const newQty = item.quantity + delta;
      // Reducing the last unit removes the line, like most tills.
      if (newQty <= 0) return prev.filter(i => i.product.id !== productId);
      if (newQty > item.product.stock_quantity) return prev;
      return prev.map(i => i.product.id === productId ? { ...i, quantity: newQty } : i);
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(i => i.product.id !== productId));
  };

  const cartTotal = cart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const normalizeBarcode = (value: string) => value.trim().toUpperCase();

  /** Match a scanned code against the loaded products, tolerating scanner variants (case, leading zeros). */
  const findProductByBarcode = (barcode: string) => {
    const target = normalizeBarcode(barcode);
    const targetStripped = target.replace(/^0+/, '');
    return products.find(p => {
      const stored = normalizeBarcode(p.barcode || '');
      if (!stored) return false;
      return stored === target || stored.replace(/^0+/, '') === targetStripped;
    });
  };

  const handleBarcodeDetected = async (barcode: string) => {
    const found = findProductByBarcode(barcode);
    if (found) {
      addToCart(found);
      toast({ title: `Added: ${found.name}` });
      return;
    }

    // Nothing in the current view: search the database (other branch, out of
    // stock, ...) and try common scanner variants of the code.
    const raw = barcode.trim();
    const variants = [...new Set([
      raw,
      raw.toUpperCase(),
      raw.replace(/^0+/, ''),
      `0${raw}`,
      `00${raw}`,
    ])].filter(Boolean);

    const { data } = await supabase
      .from('products')
      .select('*')
      .eq('user_id', user!.id)
      .in('barcode', variants)
      .limit(1);

    const match = data?.[0];
    if (match && match.stock_quantity > 0) {
      addToCart(match);
      toast({ title: `Added: ${match.name}` });
    } else if (match) {
      toast({ title: 'Product out of stock', description: match.name, variant: 'destructive' });
    } else {
      setScannedBarcode(barcode);
      setNewProductOpen(true);
      toast({ title: 'Barcode not found', description: 'Create a new product for this barcode.' });
    }
  };

  const handleCreateProduct = async () => {
    if (!user || !newProductForm.name) return;
    if (!planLimits.canAddProduct) {
      setUpgradeOpen(true);
      return;
    }
    const payload = {
      id: crypto.randomUUID(),
      name: newProductForm.name,
      price: parseFloat(newProductForm.price) || 0,
      cost_price: parseFloat(newProductForm.cost_price) || 0,
      stock_quantity: parseInt(newProductForm.stock_quantity) || 0,
      barcode: scannedBarcode,
      user_id: user.id,
      business_type: stampType,
      branch_id: (!allBranchesMode && currentBranch) ? currentBranch.id : null,
    } as any;

    if (payload.price < 0 || payload.cost_price < 0 || payload.stock_quantity < 0) {
      toast({ title: 'Invalid values', description: 'Price, cost and stock must be 0 or more.', variant: 'destructive' });
      return;
    }

    if (!navigator.onLine) {
      await queueUpsert('products', payload);
      toast({ title: 'Product saved offline', description: 'It will sync when you are back online.' });
      setNewProductOpen(false);
      setNewProductForm({ name: '', price: '', cost_price: '', stock_quantity: '' });
      setScannedBarcode('');
      fetchData();
      if ((payload as any).stock_quantity > 0) addToCart(payload);
      return;
    }

    const { data, error } = await supabase.from('products').insert(payload).select().single();
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Product created!' });
    setNewProductOpen(false);
    setNewProductForm({ name: '', price: '', cost_price: '', stock_quantity: '' });
    setScannedBarcode('');
    fetchData();
    if (data && (data as any).stock_quantity > 0) addToCart(data);
  };

  const checkout = async () => {
    if (!user || cart.length === 0 || processingRef.current) return;
    processingRef.current = true;
    setProcessing(true);
    try {
      await runCheckout();
    } finally {
      processingRef.current = false;
      setProcessing(false);
    }
  };

  const runCheckout = async () => {
    if (!user || cart.length === 0) return;
    if (!planLimits.canAddSale) {
      setUpgradeOpen(true);
      return;
    }
    const inserts = cart.map(i => {
      const profitPerItem = Number(i.product.price) - Number(i.product.cost_price || 0);
      return {
        id: crypto.randomUUID(),
        user_id: user.id,
        product_id: i.product.id,
        quantity: i.quantity,
        unit_price: i.product.price,
        total_amount: i.product.price * i.quantity,
        sale_profit: profitPerItem * i.quantity,
        payment_method: paymentMethod,
        customer_id: customerId && customerId !== 'walk-in' ? customerId : null,
        table_id: tableId && tableId !== 'none' ? tableId : null,
        business_type: tableId && tableId !== 'none' ? 'restaurant' : stampType,
        branch_id: (!allBranchesMode && currentBranch) ? currentBranch.id : null,
      };
    });

    if (!navigator.onLine) {
      for (const sale of inserts) await saveOfflineSale(sale);
      toast({ title: 'Sales saved offline', description: 'Will sync when back online.' });
    } else {
      // Re-check stock server-side before recording: the quantities in the
      // cart may be stale (another device sold the same item meanwhile).
      const { data: fresh, error: stockError } = await supabase
        .from('products')
        .select('id, name, stock_quantity')
        .in('id', cart.map(i => i.product.id));
      if (stockError) {
        setProcessing(false);
        toast({ title: 'Error', description: stockError.message, variant: 'destructive' });
        return;
      }
      const shortages = cart.filter(i => {
        const current = fresh?.find(p => p.id === i.product.id);
        return !current || current.stock_quantity < i.quantity;
      });
      if (shortages.length > 0) {
        setProcessing(false);
        toast({
          title: 'Not enough stock',
          description: shortages.map(i => {
            const current = fresh?.find(p => p.id === i.product.id);
            return `${i.product.name}: ${current ? current.stock_quantity : 0} left`;
          }).join(', '),
          variant: 'destructive',
        });
        fetchData();
        return;
      }

      const { error } = await supabase.from('sales').insert(inserts);
      if (error) {
        setProcessing(false);
        toast({ title: 'Error', description: error.message, variant: 'destructive' });
        return;
      }
      logAudit('create', 'sale', null, { items: inserts.length, total: cartTotal, payment: paymentMethod });
    }

    const itemsList = cart.map(i => `📦 ${i.product.name} x${i.quantity} — ${formatUGX(i.product.price * i.quantity)}`).join('\n');
    const receiptText = `🧾 *SmartBiz Receipt*\n📅 ${format(new Date(), 'PPp')}\n\n${itemsList}\n\n✅ *Total: ${formatUGX(cartTotal)}*\n💳 Payment: ${paymentMethod}\n\nThank you for your business! 🙏`;
    setLastSaleReceipt(receiptText);

    const w = window.open('', '_blank', 'width=400,height=600');
    if (w) {
      const itemsHtml = cart.map(i =>
        `<div class="row"><span>${escapeHtml(i.product.name)} x${i.quantity}</span><span>UGX ${(i.product.price * i.quantity).toLocaleString()}</span></div>`
      ).join('');
      w.document.write(`
        <html><head><title>Receipt</title>
        <style>body{font-family:monospace;padding:20px;max-width:350px;margin:0 auto}
        h2{text-align:center;margin-bottom:4px}hr{border:1px dashed #ccc}
        .row{display:flex;justify-content:space-between;margin:4px 0}
        .total{font-size:1.2em;font-weight:bold}</style></head>
        <body>
          <h2>SmartBiz Receipt</h2>
          <p style="text-align:center">${format(new Date(), 'PPp')}</p>
          <hr/>${itemsHtml}<hr/>
          <div class="row total"><span>Total:</span><span>UGX ${cartTotal.toLocaleString()}</span></div>
          <div class="row"><span>Payment:</span><span>${escapeHtml(paymentMethod)}</span></div>
          <hr/><p style="text-align:center;font-size:12px">Thank you for your business!</p>
        </body></html>
      `);
      w.document.close();
      w.print();
    }

    setProcessing(false);
    toast({ title: `Sale of ${formatUGX(cartTotal)} completed!` });
    setCart([]);
    setTableId('');
    fetchData();
  };

  const shareLastReceipt = () => {
    if (lastSaleReceipt) {
      window.open(`https://wa.me/?text=${encodeURIComponent(lastSaleReceipt)}`, '_blank');
    }
  };

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.category || '').toLowerCase().includes(search.toLowerCase()) ||
    ((p as any).barcode || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4 animate-fade-in">
      <UpgradeModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        feature="Free plan limits reached. Upgrade to Premium for unlimited sales and products."
        currentUsage={String(planLimits.salesCount)}
        limit={String(planLimits.maxSales)}
      />
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <ShoppingCart className="h-6 w-6" /> POS Mode
          </h1>
          {!planLimits.isPremium && (
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
              <Lock className="h-3 w-3" /> Sales: {planLimits.salesCount}/{planLimits.maxSales} · Products: {planLimits.productCount}/{planLimits.maxProducts}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setScannerOpen(true)}>
            <ScanBarcode className="h-4 w-4 mr-2" /> Scan Barcode
          </Button>
          {lastSaleReceipt && (
            <Button variant="outline" size="sm" onClick={shareLastReceipt}>
              <Share2 className="h-4 w-4 mr-2 text-green-600" /> Share Last Receipt
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-3">
          <input
            type="text"
            placeholder="Search products or barcodes..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {filtered.map(p => (
              <button
                key={p.id}
                onClick={() => addToCart(p)}
                className="glass-card rounded-xl p-3 text-left hover:border-primary/50 transition-all hover:shadow-md active:scale-95"
              >
                {p.image_url ? (
                  <img src={p.image_url} alt={p.name} className="h-16 w-full object-cover rounded-lg mb-2" />
                ) : (
                  <div className="h-16 w-full bg-muted rounded-lg mb-2 flex items-center justify-center">
                    <Package className="h-6 w-6 text-muted-foreground" />
                  </div>
                )}
                <p className="font-medium text-sm truncate">{p.name}</p>
                <p className="text-xs text-primary font-heading font-bold">{formatUGX(Number(p.price))}</p>
                <p className="text-xs text-muted-foreground">{p.stock_quantity} in stock</p>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="col-span-full text-center text-muted-foreground text-sm py-8">No products found</p>
            )}
          </div>
        </div>

        <Card className="glass-card h-fit sticky top-20">
          <CardContent className="p-4 space-y-3">
            <h2 className="font-heading font-bold text-lg flex items-center gap-2">
              <Receipt className="h-5 w-5" /> Cart ({cart.length})
            </h2>

            {cart.length === 0 ? (
              <p className="text-muted-foreground text-sm text-center py-6">Tap products to add</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {cart.map(i => (
                  <div key={i.product.id} className="flex items-center justify-between bg-muted/50 rounded-lg p-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{i.product.name}</p>
                      <p className="text-xs text-muted-foreground">{formatUGX(i.product.price * i.quantity)}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => updateQty(i.product.id, -1)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="text-sm font-bold w-6 text-center">{i.quantity}</span>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => updateQty(i.product.id, 1)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeFromCart(i.product.id)}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-border pt-3 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-xl font-heading font-bold">{formatUGX(cartTotal)}</span>
              </div>

              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>

              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Walk-in customer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="walk-in">Walk-in customer</SelectItem>
                  {customers.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>

              {isRestaurant && (!activeBusinessType || activeBusinessType === 'restaurant') && restaurantTables.length > 0 && (
                <Select value={tableId || 'none'} onValueChange={setTableId}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="No table" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No table</SelectItem>
                    {restaurantTables.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}

              <Button
                className="w-full text-base h-12"
                disabled={cart.length === 0 || processing}
                onClick={checkout}
              >
                {processing ? 'Processing...' : `Checkout ${formatUGX(cartTotal)}`}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
      />

      {/* New Product Dialog for unknown barcodes */}
      <Dialog open={newProductOpen} onOpenChange={setNewProductOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">New Product (Barcode: {scannedBarcode})</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Product Name *</Label>
              <Input value={newProductForm.name} onChange={e => setNewProductForm({ ...newProductForm, name: e.target.value })} placeholder="Product name" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Selling Price</Label>
                <Input type="number" value={newProductForm.price} onChange={e => setNewProductForm({ ...newProductForm, price: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Cost Price</Label>
                <Input type="number" value={newProductForm.cost_price} onChange={e => setNewProductForm({ ...newProductForm, cost_price: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Stock Quantity</Label>
              <Input type="number" value={newProductForm.stock_quantity} onChange={e => setNewProductForm({ ...newProductForm, stock_quantity: e.target.value })} />
            </div>
            <Button className="w-full" onClick={handleCreateProduct} disabled={!newProductForm.name}>
              Create Product & Add to Cart
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default POS;
