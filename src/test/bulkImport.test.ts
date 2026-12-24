import { describe, expect, it } from 'vitest';
import { cellToString, parseDelimitedText, rowsToProducts } from '@/lib/bulkImport';

describe('parseDelimitedText', () => {
  it('parses tab-separated rows from a spreadsheet paste', () => {
    const rows = parseDelimitedText('Sugar\t5000\t4200\nBread\t3000\t2000');
    expect(rows).toEqual([['Sugar', '5000', '4200'], ['Bread', '3000', '2000']]);
  });

  it('parses comma rows and quoted fields containing commas', () => {
    const rows = parseDelimitedText('Name,Price\n"Rice, brown 5kg",9000');
    expect(rows[1]).toEqual(['Rice, brown 5kg', '9000']);
  });

  it('skips blank lines', () => {
    expect(parseDelimitedText('\nA,1\n\nB,2\n')).toEqual([['A', '1'], ['B', '2']]);
  });
});

describe('cellToString', () => {
  it('formats spreadsheet date cells as YYYY-MM-DD', () => {
    expect(cellToString(new Date(2027, 0, 15))).toBe('2027-01-15');
    expect(cellToString(2500)).toBe('2500');
    expect(cellToString(null)).toBe('');
  });
});

describe('rowsToProducts', () => {
  it('maps headered rows by column name regardless of order', () => {
    const { valid, errors } = rowsToProducts([
      ['Cost Price', 'Name', 'Stock Quantity', 'Selling Price', 'Barcode'],
      ['4200', 'Sugar 1kg', '24', '5000', '600123'],
    ]);
    expect(errors).toEqual([]);
    expect(valid[0]).toMatchObject({ name: 'Sugar 1kg', price: 5000, cost_price: 4200, stock_quantity: 24, barcode: '600123' });
  });

  it('assumes Name, Price, Cost, Stock, Barcode order without headers', () => {
    const { valid, errors } = rowsToProducts([['Bread', '3000', '2000', '15', '111', 'Food']]);
    expect(errors).toEqual([]);
    expect(valid[0]).toMatchObject({ name: 'Bread', price: 3000, cost_price: 2000, stock_quantity: 15, barcode: '111', category: 'Food', low_stock_threshold: 5 });
  });

  it('reports missing name, missing/negative price and bad expiry per row', () => {
    const { valid, errors } = rowsToProducts([
      ['Name', 'Selling Price', 'Expiry Date'],
      ['', '1000', ''],
      ['NoPrice', '', ''],
      ['Negative', '-50', ''],
      ['BadDate', '100', '31-12-2026'],
    ]);
    expect(valid).toHaveLength(0);
    expect(errors.map(e => e.row)).toEqual([2, 3, 4, 5]);
    expect(errors[0].message).toMatch(/Name is required/);
    expect(errors[1].message).toMatch(/Selling price is required/);
    expect(errors[2].message).toMatch(/Selling price must be 0 or more/);
    expect(errors[3].message).toMatch(/Expiry date/);
  });

  it('flags barcodes already in use and duplicates within the file', () => {
    const { valid, errors } = rowsToProducts(
      [
        ['Name', 'Selling Price', 'Barcode'],
        ['Copy', '100', 'ABC123'],
        ['Dup', '100', 'XYZ9'],
        ['Dup Again', '100', 'xyz9'],
      ],
      [{ barcode: 'abc123', name: 'Existing Item' }],
    );
    expect(valid.map(p => p.name)).toEqual(['Dup']);
    expect(errors.map(e => e.message)).toEqual([
      'Barcode already used by "Existing Item".',
      'Duplicate barcode in this file.',
    ]);
  });

  it('accepts expiry dates and truncates stock to whole units', () => {
    const { valid } = rowsToProducts([
      ['Name', 'Selling Price', 'Stock Quantity', 'Expiry Date'],
      ['Milk', '2500', '7.9', '2027-01-15'],
    ]);
    expect(valid[0].stock_quantity).toBe(7);
    expect(valid[0].expiry_date).toBe('2027-01-15');
  });
});
