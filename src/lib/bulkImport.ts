export interface ParsedProduct {
  name: string;
  barcode: string | null;
  category: string | null;
  description: string | null;
  price: number;
  cost_price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  expiry_date: string | null;
}

export interface BulkRowError {
  /** 1-based row number in the source sheet/text. */
  row: number;
  message: string;
}

export interface BulkParseResult {
  valid: ParsedProduct[];
  errors: BulkRowError[];
}

export interface ExistingBarcode {
  barcode: string;
  name: string;
}

const HEADER_ALIASES: Record<string, keyof ParsedProduct> = {
  name: 'name',
  product: 'name',
  productname: 'name',
  item: 'name',
  barcode: 'barcode',
  category: 'category',
  description: 'description',
  notes: 'description',
  price: 'price',
  sellingprice: 'price',
  saleprice: 'price',
  cost: 'cost_price',
  costprice: 'cost_price',
  stock: 'stock_quantity',
  stockquantity: 'stock_quantity',
  qty: 'stock_quantity',
  quantity: 'stock_quantity',
  lowstock: 'low_stock_threshold',
  lowstockalert: 'low_stock_threshold',
  lowstockthreshold: 'low_stock_threshold',
  threshold: 'low_stock_threshold',
  expiry: 'expiry_date',
  expirydate: 'expiry_date',
  expire: 'expiry_date',
  expiration: 'expiry_date',
  expirationdate: 'expiry_date',
};

const normalizeHeader = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

const normalizeBarcode = (value: string) => value.trim().toUpperCase().replace(/^0+(?=\d)/, '');

/** Spreadsheet cells arrive as strings, numbers or Date objects. */
export function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value);
}

/** Parse delimited text (tabs from Excel/Sheets copy-paste, or commas), honouring quoted fields. */
export function parseDelimitedText(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter(line => line.trim() !== '');
  if (lines.length === 0) return [];
  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  return lines.map(line => parseDelimitedLine(line, delimiter));
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map(c => c.trim());
}

const parseNonNegative = (value: string | undefined, field: string, row: number, errors: BulkRowError[]): number | null => {
  if (value === undefined || value === '') return 0;
  const num = Number(String(value).replace(/,/g, ''));
  if (Number.isNaN(num) || num < 0) {
    errors.push({ row, message: `${field} must be 0 or more.` });
    return null;
  }
  return num;
};

/**
 * Turn sheet rows into validated products. The first row is treated as
 * headers when it names known columns; otherwise the order
 * Name, Price, Cost, Stock, Barcode, Category, Low Stock, Expiry, Description is assumed.
 */
export function rowsToProducts(
  rows: string[][],
  existingBarcodes: ExistingBarcode[] = [],
): BulkParseResult {
  const valid: ParsedProduct[] = [];
  const errors: BulkRowError[] = [];
  if (rows.length === 0) return { valid, errors };

  const headerMap = new Map<number, keyof ParsedProduct>();
  let dataStart = 0;
  const firstRow = rows[0].map(normalizeHeader);
  let headerHits = 0;
  firstRow.forEach((header, idx) => {
    const field = HEADER_ALIASES[header];
    if (field) {
      headerMap.set(idx, field);
      headerHits++;
    }
  });
  const hasHeaders = headerHits >= 2 && headerMap.has(
    [...headerMap.entries()].find(([, field]) => field === 'name')?.[0] ?? -1,
  );
  if (hasHeaders) dataStart = 1;

  const positional: (keyof ParsedProduct)[] = [
    'name', 'price', 'cost_price', 'stock_quantity', 'barcode', 'category', 'low_stock_threshold', 'expiry_date', 'description',
  ];
  const fieldAt = (row: string[], idx: number): string => {
    const field = hasHeaders ? headerMap.get(idx) : positional[idx];
    return field ? (row[idx] ?? '') : '';
  };

  const existingByBarcode = new Map(existingBarcodes.map(b => [normalizeBarcode(b.barcode), b.name]));
  const seenBarcodes = new Set<string>();

  for (let r = dataStart; r < rows.length; r++) {
    const rowNum = r + 1;
    const row = rows[r];
    if (row.every(cell => String(cell).trim() === '')) continue;

    const rowErrors: BulkRowError[] = [];
    const name = fieldAt(row, hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'name')?.[0] ?? 0 : 0).trim();
    if (!name) rowErrors.push({ row: rowNum, message: 'Name is required.' });

    const priceIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'price')?.[0] : 1;
    const costIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'cost_price')?.[0] : 2;
    const stockIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'stock_quantity')?.[0] : 3;
    const lowIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'low_stock_threshold')?.[0] : 6;

    const price = priceIdx !== undefined ? parseNonNegative(fieldAt(row, priceIdx), 'Selling price', rowNum, rowErrors) : null;
    if (price === null && rowErrors.length === 0) rowErrors.push({ row: rowNum, message: 'Selling price is required.' });
    if (priceIdx !== undefined && fieldAt(row, priceIdx) === '') rowErrors.push({ row: rowNum, message: 'Selling price is required.' });
    const cost = costIdx !== undefined ? parseNonNegative(fieldAt(row, costIdx), 'Cost price', rowNum, rowErrors) : 0;
    const stockRaw = stockIdx !== undefined ? parseNonNegative(fieldAt(row, stockIdx), 'Stock quantity', rowNum, rowErrors) : 0;
    const lowRaw = lowIdx !== undefined ? parseNonNegative(fieldAt(row, lowIdx), 'Low stock alert', rowNum, rowErrors) : 5;

    const barcodeIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'barcode')?.[0] : 4;
    const categoryIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'category')?.[0] : 5;
    const expiryIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'expiry_date')?.[0] : 7;
    const descIdx = hasHeaders ? [...headerMap.entries()].find(([, f]) => f === 'description')?.[0] : 8;

    const barcodeRaw = barcodeIdx !== undefined ? fieldAt(row, barcodeIdx).trim() : '';
    const barcode = barcodeRaw || null;
    if (barcode) {
      const key = normalizeBarcode(barcode);
      const existingName = existingByBarcode.get(key);
      if (existingName) {
        rowErrors.push({ row: rowNum, message: `Barcode already used by "${existingName}".` });
      } else if (seenBarcodes.has(key)) {
        rowErrors.push({ row: rowNum, message: 'Duplicate barcode in this file.' });
      } else {
        seenBarcodes.add(key);
      }
    }

    const expiryRaw = expiryIdx !== undefined ? fieldAt(row, expiryIdx).trim() : '';
    let expiryDate: string | null = null;
    if (expiryRaw) {
      const parsed = new Date(`${expiryRaw.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) {
        rowErrors.push({ row: rowNum, message: 'Expiry date must look like YYYY-MM-DD.' });
      } else {
        expiryDate = expiryRaw.slice(0, 10);
      }
    }

    if (rowErrors.length > 0 || price === null || cost === null || stockRaw === null) {
      errors.push(...rowErrors);
      continue;
    }

    valid.push({
      name,
      barcode,
      category: categoryIdx !== undefined ? (fieldAt(row, categoryIdx).trim() || null) : null,
      description: descIdx !== undefined ? (fieldAt(row, descIdx).trim() || null) : null,
      price,
      cost_price: cost,
      stock_quantity: Math.trunc(stockRaw),
      low_stock_threshold: lowIdx === undefined || fieldAt(row, lowIdx) === '' ? 5 : Math.trunc(lowRaw ?? 5),
      expiry_date: expiryDate,
    });
  }

  return { valid, errors };
}

export const BULK_TEMPLATE_HEADERS = [
  'Name', 'Barcode', 'Category', 'Selling Price', 'Cost Price',
  'Stock Quantity', 'Low Stock Alert', 'Expiry Date', 'Description',
];

export const BULK_TEMPLATE_EXAMPLES = [
  ['Sugar 1kg', '6001234567890', 'Food', 5000, 4200, 24, 5, '', 'Example row - delete or replace'],
  ['Paracetamol 500mg', '', 'Pharmacy', 2000, 1200, 100, 20, '2027-06-30', 'Example pharmacy row'],
];
