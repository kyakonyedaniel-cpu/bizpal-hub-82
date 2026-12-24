import { useEffect, useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useBranch } from '@/contexts/BranchContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, Pencil, Trash2, AlertTriangle, ImagePlus, Package, ScanBarcode, Lock, Upload, FileSpreadsheet } from 'lucide-react';
import { formatUGX } from '@/lib/currency';
import BarcodeScanner from '@/components/BarcodeScanner';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import UpgradeModal from '@/components/UpgradeModal';
import { logAudit } from '@/lib/audit';
import { cacheRows, getCachedRows, getPendingUpserts, inventoryCacheKey, mergePendingById, queueUpsert } from '@/lib/offlineDb';
import { expiryStatus } from '@/lib/expiry';
import { useBusiness } from '@/contexts/BusinessContext';
import {
  BULK_TEMPLATE_EXAMPLES, BULK_TEMPLATE_HEADERS, cellToString, parseDelimitedText, rowsToProducts,
  type BulkParseResult,
} from '@/lib/bulkImport';

const Inventory = () => {
  const { user } = useAuth();
  const { currentBranch, allBranchesMode, branches } = useBranch();
  const { toast } = useToast();
  const [products, setProducts] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: '', price: '', cost_price: '', stock_quantity: '', low_stock_threshold: '5', category: '', description: '', branch_id: '', barcode: '', expiry_date: '',
  });
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [duplicate, setDuplicate] = useState<{ id: string; name: string } | null>(null);
  const [pendingProductIds, setPendingProductIds] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPaste, setBulkPaste] = useState('');
  const [bulkResult, setBulkResult] = useState<BulkParseResult | null>(null);
  const [bulkBranchId, setBulkBranchId] = useState('');
  const [importing, setImporting] = useState(false);
  const bulkFileRef = useRef<HTMLInputElement>(null);
  const { businessTypes, activeBusinessType } = useBusiness();
  const stampType = activeBusinessType ?? businessTypes[0] ?? null;
  const planLimits = usePlanLimits();

  const fetchProducts = async () => {
    if (!user) return;
    const scope = allBranchesMode || !currentBranch ? 'all' : currentBranch.id;
    const cacheKey = inventoryCacheKey(user.id, `${scope}:${activeBusinessType ?? 'all-biz'}`);
    let query = supabase.from('products').select('*').eq('user_id', user.id).order('name');
    if (!allBranchesMode && currentBranch) query = query.eq('branch_id', currentBranch.id);
    if (activeBusinessType) query = query.eq('business_type', activeBusinessType);
    const { data, error } = await query;

    let rows = data ?? getCachedRows<NonNullable<typeof data>[number]>(cacheKey);
    if (data && !error) cacheRows(cacheKey, data);

    const pending = await getPendingUpserts('products').catch(() => [] as Record<string, unknown>[]);
    const scopedPending = (scope === 'all' ? pending : pending.filter(p => p.branch_id === scope))
      .filter(p => !activeBusinessType || p.business_type === activeBusinessType);
    setPendingProductIds(new Set(scopedPending.map(p => String(p.id))));
    rows = mergePendingById(rows, scopedPending).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    setProducts(rows);
  };

  useEffect(() => { fetchProducts(); }, [user, currentBranch, allBranchesMode, activeBusinessType]);

  const resetForm = () => {
    setForm({ name: '', price: '', cost_price: '', stock_quantity: '', low_stock_threshold: '5', category: '', description: '', branch_id: '', barcode: '', expiry_date: '' });
    setEditing(null);
    setImageFile(null);
    setDuplicate(null);
  };

  /** Warn when the barcode already belongs to one of this user's products (including ones still pending sync). */
  const checkBarcode = async (barcode: string) => {
    const code = barcode.trim();
    if (!user || !code) {
      setDuplicate(null);
      return;
    }
    const normalize = (value: string) => value.trim().toUpperCase().replace(/^0+/, '');
    const target = normalize(code);
    const local = products.find(p => p.id !== editing?.id && p.barcode && normalize(String(p.barcode)) === target);
    if (local) {
      setDuplicate({ id: local.id, name: local.name });
      return;
    }
    let query = supabase.from('products').select('id, name').eq('user_id', user.id).eq('barcode', code).limit(1);
    if (editing) query = query.neq('id', editing.id);
    const { data } = await query;
    setDuplicate(data && data.length > 0 ? { id: data[0].id, name: data[0].name } : null);
  };

  /** Open the product that already owns this barcode so stock can be topped up. */
  const openDuplicate = async () => {
    if (!duplicate) return;
    const { data } = await supabase.from('products').select('*').eq('id', duplicate.id).single();
    if (!data) return;
    setOpen(false);
    handleEdit(data);
  };

  const uploadImage = async (productId: string): Promise<string | null> => {
    if (!imageFile || !user) return null;
    const ext = imageFile.name.split('.').pop();
    const path = `${user.id}/${productId}.${ext}`;
    const { error } = await supabase.storage.from('product-images').upload(path, imageFile, { upsert: true });
    if (error) return null;
    const { data } = supabase.storage.from('product-images').getPublicUrl(path);
    return data.publicUrl;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (duplicate) {
      toast({ title: 'Barcode already in use', description: `It belongs to ${duplicate.name}. Open that product instead to add stock.`, variant: 'destructive' });
      return;
    }
    const priceValue = parseFloat(form.price);
    const costValue = form.cost_price === '' ? 0 : parseFloat(form.cost_price);
    const stockValue = parseInt(form.stock_quantity || '0', 10);
    const thresholdValue = parseInt(form.low_stock_threshold || '5', 10);
    if (
      Number.isNaN(priceValue) || priceValue < 0 ||
      Number.isNaN(costValue) || costValue < 0 ||
      Number.isNaN(stockValue) || stockValue < 0 ||
      Number.isNaN(thresholdValue) || thresholdValue < 0
    ) {
      toast({ title: 'Invalid values', description: 'Price, cost, stock and low-stock alert must be 0 or more.', variant: 'destructive' });
      return;
    }
    setUploading(true);

    const payload: any = {
      id: editing?.id ?? crypto.randomUUID(),
      name: form.name,
      price: priceValue,
      cost_price: costValue,
      stock_quantity: Math.trunc(stockValue),
      low_stock_threshold: Math.trunc(thresholdValue),
      category: form.category || null,
      description: form.description || null,
      barcode: form.barcode || null,
      expiry_date: form.expiry_date || null,
      user_id: user.id,
      branch_id: form.branch_id || ((!allBranchesMode && currentBranch) ? currentBranch.id : null),
      business_type: editing?.business_type ?? stampType,
    };

    if (!navigator.onLine) {
      await queueUpsert('products', payload);
      setUploading(false);
      toast({ title: editing ? 'Product saved on this device' : 'Product saved offline', description: 'It will sync when you are back online.' });
      resetForm(); setOpen(false); fetchProducts();
      return;
    }

    if (editing) {
      if (imageFile) {
        const url = await uploadImage(editing.id);
        if (url) payload.image_url = url;
      }
      const { error } = await supabase.from('products').update(payload).eq('id', editing.id);
      setUploading(false);
      if (error) {
        toast({ title: 'Error', description: error.message, variant: 'destructive' });
      } else {
        toast({ title: 'Product updated!' });
        logAudit('update', 'product', editing.id, { name: payload.name });
        resetForm(); setOpen(false); fetchProducts();
      }
    } else {
      const { data, error } = await supabase.from('products').insert(payload).select().single();
      if (error) {
        setUploading(false);
        toast({ title: 'Error', description: error.message, variant: 'destructive' });
        return;
      }
      if (imageFile && data) {
        const url = await uploadImage(data.id);
        if (url) await supabase.from('products').update({ image_url: url }).eq('id', data.id);
      }
      setUploading(false);
      toast({ title: 'Product added!' });
      logAudit('create', 'product', data?.id ?? null, { name: payload.name, price: payload.price });
      resetForm(); setOpen(false); fetchProducts();
    }
  };

  const handleEdit = (product: any) => {
    setEditing(product);
    setDuplicate(null);
    setForm({
      name: product.name,
      price: String(product.price),
      cost_price: String(product.cost_price || ''),
      stock_quantity: String(product.stock_quantity),
      low_stock_threshold: String(product.low_stock_threshold),
      category: product.category || '',
      description: product.description || '',
      branch_id: product.branch_id || '',
      barcode: product.barcode || '',
      expiry_date: product.expiry_date || '',
    });
    setImageFile(null);
    setOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!navigator.onLine) {
      toast({ title: 'You are offline', description: 'Reconnect to delete products.', variant: 'destructive' });
      return;
    }
    // Check if product has linked sales
    const { count } = await supabase.from('sales').select('id', { count: 'exact', head: true }).eq('product_id', id);
    
    const hasLinkedSales = count && count > 0;
    const message = hasLinkedSales
      ? `This product has ${count} sale(s) linked to it. Deleting will also remove those sales records. Continue?`
      : 'Are you sure you want to delete this product?';
    
    if (!confirm(message)) return;

    // Delete linked sales first if any
    if (hasLinkedSales) {
      const { error: salesError } = await supabase.from('sales').delete().eq('product_id', id);
      if (salesError) {
        toast({ title: 'Error removing linked sales', description: salesError.message, variant: 'destructive' });
        return;
      }
    }
    
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Product deleted', description: hasLinkedSales ? `Also removed ${count} linked sale(s).` : undefined });
      logAudit('delete', 'product', id, { removedSales: hasLinkedSales ? count : 0 });
      fetchProducts();
    }
  };

  const handleBarcodeScan = (barcode: string) => {
    setForm(prev => ({ ...prev, barcode }));
    toast({ title: 'Barcode added', description: `${barcode} - now complete the product details.` });
    checkBarcode(barcode);
    // Guide the user to the next required field after the dialog re-renders.
    setTimeout(() => {
      if (!form.name.trim()) document.getElementById('product-name')?.focus();
      else document.getElementById('product-price')?.focus();
    }, 200);
  };

  const processBulkRows = (rows: string[][]) => {
    const existing = products
      .filter(p => p.barcode)
      .map(p => ({ barcode: String(p.barcode), name: String(p.name) }));
    setBulkResult(rowsToProducts(rows, existing));
  };

  const handleBulkFile = async (file: File) => {
    try {
      // CSVs go through the text parser so values like expiry dates stay intact;
      // Excel files need the XLSX reader (date cells become Date objects there).
      if (file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv') {
        processBulkRows(parseDelimitedText(await file.text()));
        return;
      }
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(await file.arrayBuffer());
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][];
      processBulkRows(rows.map(row => row.map(cell => cellToString(cell))));
    } catch {
      toast({ title: 'Could not read that file', description: 'Use an Excel (.xlsx) or CSV file with the template columns.', variant: 'destructive' });
    }
  };

  const handleBulkPaste = () => {
    if (!bulkPaste.trim()) return;
    processBulkRows(parseDelimitedText(bulkPaste));
  };

  const downloadBulkTemplate = async () => {
    const XLSX = await import('xlsx');
    const sheet = XLSX.utils.aoa_to_sheet([BULK_TEMPLATE_HEADERS, ...BULK_TEMPLATE_EXAMPLES]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, 'Products');
    XLSX.writeFile(workbook, 'SmartBiz_Inventory_Template.xlsx');
  };

  const closeBulk = () => {
    setBulkOpen(false);
    setBulkResult(null);
    setBulkPaste('');
    if (bulkFileRef.current) bulkFileRef.current.value = '';
  };

  const handleBulkImport = async () => {
    if (!user || !bulkResult || bulkResult.valid.length === 0 || importing) return;
    if (!planLimits.isPremium && planLimits.productCount + bulkResult.valid.length > planLimits.maxProducts) {
      setUpgradeOpen(true);
      return;
    }
    setImporting(true);
    try {
      const branchId = bulkBranchId || ((!allBranchesMode && currentBranch) ? currentBranch.id : null);
      const payloads = bulkResult.valid.map(p => ({
        id: crypto.randomUUID(),
        user_id: user.id,
        branch_id: branchId,
        business_type: stampType,
        ...p,
      }));

      if (!navigator.onLine) {
        for (const payload of payloads) await queueUpsert('products', payload);
        toast({ title: 'Products saved offline', description: `${payloads.length} products will sync when you are back online.` });
        closeBulk();
        fetchProducts();
        return;
      }

      let imported = 0;
      for (let i = 0; i < payloads.length; i += 100) {
        const { error } = await supabase.from('products').insert(payloads.slice(i, i + 100));
        if (error) {
          toast({
            title: 'Import stopped',
            description: `${imported} products imported. Error: ${error.message}`,
            variant: 'destructive',
          });
          break;
        }
        imported = Math.min(i + 100, payloads.length);
      }
      if (imported === payloads.length) {
        toast({ title: 'Import complete', description: `${imported} products added.` });
        logAudit('create', 'product_bulk', null, { count: imported });
        closeBulk();
      }
      fetchProducts();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <UpgradeModal
        open={upgradeOpen}
        onOpenChange={setUpgradeOpen}
        feature="Free plan allows only 20 products. Upgrade to Premium for unlimited products."
        currentUsage={String(planLimits.productCount)}
        limit={String(planLimits.maxProducts)}
      />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Inventory</h1>
          {!planLimits.isPremium && (
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
              <Lock className="h-3 w-3" /> Products: {planLimits.productCount}/{planLimits.maxProducts}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => { setBulkBranchId((!allBranchesMode && currentBranch) ? currentBranch.id : ''); setBulkOpen(true); }}>
            <Upload className="h-4 w-4 mr-2" />Bulk Import
          </Button>
        <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
          <DialogTrigger asChild>
            <Button onClick={(e) => {
              if (!planLimits.canAddProduct && !editing) {
                e.preventDefault();
                setUpgradeOpen(true);
              }
            }}><Plus className="h-4 w-4 mr-2" />Add Product</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-heading">{editing ? 'Edit Product' : 'Add Product'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label>Name *</Label>
                <Input id="product-name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-2">
                <Label>Barcode</Label>
                <div className="flex gap-2">
                  <Input
                    value={form.barcode}
                    onChange={e => { setForm({ ...form, barcode: e.target.value }); if (duplicate) setDuplicate(null); }}
                    onBlur={() => checkBarcode(form.barcode)}
                    placeholder="Scan or enter barcode"
                    className="flex-1"
                  />
                  <Button type="button" variant="outline" size="icon" onClick={() => setScannerOpen(true)}>
                    <ScanBarcode className="h-4 w-4" />
                  </Button>
                </div>
                {duplicate && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2">
                    <p className="text-xs text-destructive">
                      Already used by <span className="font-semibold">{duplicate.name}</span>
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={openDuplicate}>
                      Edit it
                    </Button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label>Product Image</Label>
                <div
                  className="border-2 border-dashed border-border rounded-lg p-4 text-center cursor-pointer hover:border-primary/50 transition-colors"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {imageFile ? (
                    <div className="flex items-center justify-center gap-2">
                      <ImagePlus className="h-4 w-4 text-primary" />
                      <span className="text-sm">{imageFile.name}</span>
                    </div>
                  ) : editing?.image_url ? (
                    <img src={editing.image_url} alt="" className="h-16 w-16 object-cover rounded mx-auto" />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-muted-foreground">
                      <ImagePlus className="h-6 w-6" />
                      <span className="text-xs">Click to upload image</span>
                    </div>
                  )}
                </div>
                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={e => setImageFile(e.target.files?.[0] || null)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Selling Price *</Label>
                  <Input id="product-price" type="number" step="1" min="0" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} required />
                </div>
                <div className="space-y-2">
                  <Label>Cost Price</Label>
                  <Input type="number" step="1" min="0" value={form.cost_price} onChange={e => setForm({ ...form, cost_price: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Stock Quantity</Label>
                  <Input type="number" min="0" step="1" value={form.stock_quantity} onChange={e => setForm({ ...form, stock_quantity: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Low Stock Alert</Label>
                  <Input type="number" min="0" step="1" value={form.low_stock_threshold} onChange={e => setForm({ ...form, low_stock_threshold: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Expiry Date <span className="font-normal text-muted-foreground">(pharmacy / perishables)</span></Label>
                <Input type="date" value={form.expiry_date} onChange={e => setForm({ ...form, expiry_date: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <Input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} placeholder="e.g., Electronics" />
              </div>
              {branches.length > 0 && (
                <div className="space-y-2">
                  <Label>Branch</Label>
                  <select className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    value={form.branch_id} onChange={e => setForm({ ...form, branch_id: e.target.value })}>
                    <option value="">No branch</option>
                    {branches.map(b => <option key={b.id} value={b.id}>{b.branch_name}</option>)}
                  </select>
                </div>
              )}
              <Button type="submit" className="w-full" disabled={uploading}>
                {uploading ? 'Saving...' : editing ? 'Update' : 'Add'} Product
              </Button>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      <Card className="glass-card">
        <CardHeader><CardTitle className="font-heading">Products</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12"></TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Barcode</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Cost</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No products yet</TableCell></TableRow>
                ) : products.map(p => (
                  <TableRow key={p.id}>
                    <TableCell>
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.name} className="h-10 w-10 rounded-lg object-cover" />
                      ) : (
                        <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center">
                          <Package className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">
                      {p.name}
                      {pendingProductIds.has(p.id) && (
                        <span className="ml-2 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-medium text-warning">Pending sync</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground font-mono">{(p as any).barcode || '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.category || '—'}</TableCell>
                    <TableCell className="font-heading">{formatUGX(Number(p.price))}</TableCell>
                    <TableCell className="text-sm">{formatUGX(Number(p.cost_price || 0))}</TableCell>
                    <TableCell>
                      <span className={`flex items-center gap-1 font-medium ${p.stock_quantity <= p.low_stock_threshold ? 'text-destructive' : ''}`}>
                        {p.stock_quantity <= p.low_stock_threshold && <AlertTriangle className="h-3 w-3" />}
                        {p.stock_quantity}
                      </span>
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const status = expiryStatus(p.expiry_date);
                        if (!status) return <span className="text-sm text-muted-foreground">—</span>;
                        if (status === 'expired') return <span className="inline-flex items-center gap-1 text-sm font-medium text-destructive"><AlertTriangle className="h-3 w-3" />Expired {p.expiry_date}</span>;
                        if (status === 'soon') return <span className="inline-flex items-center gap-1 text-sm font-medium text-warning"><AlertTriangle className="h-3 w-3" />{p.expiry_date}</span>;
                        return <span className="text-sm text-muted-foreground">{p.expiry_date}</span>;
                      })()}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="sm" onClick={() => handleEdit(p)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={bulkOpen} onOpenChange={v => { if (!v) closeBulk(); else setBulkOpen(true); }}>
        <DialogContent className="sm:max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading">Bulk Import Products</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={downloadBulkTemplate}>
                <FileSpreadsheet className="h-4 w-4 mr-2" />Download template
              </Button>
              <Button variant="outline" onClick={() => bulkFileRef.current?.click()}>
                <Upload className="h-4 w-4 mr-2" />Choose Excel / CSV file
              </Button>
              <input
                ref={bulkFileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleBulkFile(file);
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Columns: Name, Barcode, Category, Selling Price, Cost Price, Stock Quantity, Low Stock Alert, Expiry Date, Description.
              The first row should be those headers. Bad rows are listed and skipped — valid rows still import.
            </p>

            <div className="space-y-2">
              <Label>Or paste rows from Excel / Google Sheets</Label>
              <textarea
                value={bulkPaste}
                onChange={e => setBulkPaste(e.target.value)}
                rows={5}
                placeholder={'Name\tSelling Price\tCost Price\tStock Quantity\nSugar 1kg\t5000\t4200\t24'}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <Button variant="secondary" size="sm" onClick={handleBulkPaste} disabled={!bulkPaste.trim()}>
                Preview pasted rows
              </Button>
            </div>

            {branches.length > 0 && (
              <div className="space-y-2">
                <Label>Branch for imported products</Label>
                <select
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  value={bulkBranchId}
                  onChange={e => setBulkBranchId(e.target.value)}
                >
                  <option value="">Current branch / none</option>
                  {branches.map(b => <option key={b.id} value={b.id}>{b.branch_name}</option>)}
                </select>
              </div>
            )}

            {bulkResult && (
              <div className="space-y-3 rounded-lg border border-border/60 bg-muted/30 p-3">
                <p className="text-sm font-medium">
                  {bulkResult.valid.length} valid product{bulkResult.valid.length === 1 ? '' : 's'}
                  {bulkResult.errors.length > 0 && (
                    <span className="text-destructive"> · {bulkResult.errors.length} row{bulkResult.errors.length === 1 ? '' : 's'} skipped</span>
                  )}
                </p>
                {bulkResult.valid.length > 0 && (
                  <div className="max-h-36 space-y-1 overflow-y-auto text-sm">
                    {bulkResult.valid.slice(0, 8).map((p, i) => (
                      <div key={i} className="flex items-center justify-between rounded bg-background/60 px-2 py-1">
                        <span className="font-medium">{p.name}</span>
                        <span className="text-muted-foreground">{formatUGX(p.price)} · {p.stock_quantity} in stock</span>
                      </div>
                    ))}
                    {bulkResult.valid.length > 8 && (
                      <p className="text-xs text-muted-foreground">…and {bulkResult.valid.length - 8} more</p>
                    )}
                  </div>
                )}
                {bulkResult.errors.length > 0 && (
                  <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-destructive">
                    {bulkResult.errors.slice(0, 8).map((err, i) => (
                      <li key={i}>Row {err.row}: {err.message}</li>
                    ))}
                    {bulkResult.errors.length > 8 && <li>…and {bulkResult.errors.length - 8} more</li>}
                  </ul>
                )}
                <Button className="w-full" onClick={handleBulkImport} disabled={importing || bulkResult.valid.length === 0}>
                  {importing ? 'Importing...' : `Import ${bulkResult.valid.length} product${bulkResult.valid.length === 1 ? '' : 's'}`}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeScan}
      />
    </div>
  );
};

export default Inventory;
