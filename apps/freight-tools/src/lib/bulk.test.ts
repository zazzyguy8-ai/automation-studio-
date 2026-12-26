import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRows,
  detectColumns,
  missingColumns,
  parseCsv,
  summarise,
  toCsv,
} from './bulk.ts';

describe('CSV parsing', () => {
  test('parses a plain comma file', () => {
    assert.deepEqual(parseCsv('a,b,c\n1,2,3'), [
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  test('handles quoted fields containing commas', () => {
    assert.deepEqual(parseCsv('ref,len\n"Widget, large",48'), [
      ['ref', 'len'],
      ['Widget, large', '48'],
    ]);
  });

  test('handles doubled quotes as an escaped quote', () => {
    assert.deepEqual(parseCsv('ref\n"48"" pallet"'), [['ref'], ['48" pallet']]);
  });

  test('handles newlines inside quoted fields', () => {
    assert.deepEqual(parseCsv('ref,len\n"line one\nline two",48'), [
      ['ref', 'len'],
      ['line one\nline two', '48'],
    ]);
  });

  test('handles CRLF line endings', () => {
    assert.deepEqual(parseCsv('a,b\r\n1,2\r\n'), [
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('handles lone CR line endings', () => {
    assert.deepEqual(parseCsv('a,b\r1,2'), [
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('detects semicolon delimited files from European Excel', () => {
    assert.deepEqual(parseCsv('a;b;c\n1;2;3'), [
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  test('detects tab delimited text pasted from a spreadsheet', () => {
    assert.deepEqual(parseCsv('a\tb\n1\t2'), [
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('strips a UTF-8 byte order mark', () => {
    assert.equal(parseCsv('\uFEFFlength,width\n1,2')[0][0], 'length');
  });

  test('drops trailing blank lines', () => {
    assert.equal(parseCsv('a,b\n1,2\n\n\n').length, 2);
  });

  test('returns nothing for empty input', () => {
    assert.deepEqual(parseCsv(''), []);
    assert.deepEqual(parseCsv('   \n  '), []);
  });

  test('does not split on a delimiter inside quotes when detecting', () => {
    // The quoted field has three semicolons; the real delimiter is the comma.
    const rows = parseCsv('ref,len\n"a;b;c;d",48');
    assert.deepEqual(rows[1], ['a;b;c;d', '48']);
  });
});

describe('column detection', () => {
  test('matches a straightforward header', () => {
    const map = detectColumns(['Length', 'Width', 'Height', 'Weight']);
    assert.deepEqual(map, { length: 0, width: 1, height: 2, weight: 3, pieces: null, reference: null });
  });

  test('matches common abbreviations and units in the header', () => {
    const map = detectColumns(['L (in)', 'W (in)', 'H (in)', 'Wgt (lbs)', 'Qty']);
    assert.ok(map);
    assert.equal(map.length, 0);
    assert.equal(map.width, 1);
    assert.equal(map.height, 2);
    assert.equal(map.weight, 3);
    assert.equal(map.pieces, 4);
  });

  test('is case and separator insensitive', () => {
    const map = detectColumns(['TOTAL_WEIGHT', 'length', 'WIDTH', 'Height']);
    assert.ok(map);
    assert.equal(map.weight, 0);
    assert.equal(map.length, 1);
  });

  test('picks up a description column for the reference', () => {
    const map = detectColumns(['SKU', 'Length', 'Width', 'Height', 'Weight']);
    assert.ok(map);
    assert.equal(map.reference, 0);
  });

  test('does not let a generic reference synonym steal a dimension column', () => {
    // "Item Length" contains "item", a reference synonym. Length must win.
    const map = detectColumns(['Item Length', 'Item Width', 'Item Height', 'Item Weight']);
    assert.ok(map);
    assert.equal(map.length, 0);
    assert.equal(map.width, 1);
    assert.equal(map.height, 2);
    assert.equal(map.weight, 3);
  });

  test('never assigns one column to two fields', () => {
    const map = detectColumns(['Length', 'Width', 'Height', 'Weight', 'Qty', 'Description']);
    assert.ok(map);
    const used = [map.length, map.width, map.height, map.weight, map.pieces, map.reference].filter(
      (v) => v !== null,
    );
    assert.equal(new Set(used).size, used.length);
  });

  test('returns null when a required column is absent', () => {
    assert.equal(detectColumns(['Length', 'Width', 'Weight']), null);
  });

  test('names exactly which required columns are missing', () => {
    assert.deepEqual(missingColumns(['Length', 'Width']), ['height', 'weight']);
    assert.deepEqual(missingColumns(['Length', 'Width', 'Height', 'Weight']), []);
  });
});

describe('classifying rows', () => {
  const map = { length: 0, width: 1, height: 2, weight: 3, pieces: null, reference: null };

  test('classifies a standard pallet', () => {
    const [row] = classifyRows([['48', '40', '48', '500']], map);
    assert.equal(row.freightClass, 100);
    assert.ok(Math.abs(row.density! - 9.375) < 0.001);
    assert.ok(Math.abs(row.cubicFeet! - 53.33) < 0.01);
    assert.equal(row.error, null);
  });

  test('a bad row fails on its own without aborting the batch', () => {
    const rows = classifyRows(
      [
        ['48', '40', '48', '500'],
        ['48', '', '48', '500'],
        ['48', '40', '48', '1500'],
      ],
      map,
    );
    assert.equal(rows[0].freightClass, 100);
    assert.match(rows[1].error!, /width/);
    assert.equal(rows[1].freightClass, null);
    // 53.33 cf at 1500 lb is 28.1 pcf, the 22.5-30 band.
    assert.equal(rows[2].freightClass, 65);
  });

  test('reports the line number as it appears in the file', () => {
    const rows = classifyRows([['48', '40', '48', '500'], ['x', 'y', 'z', 'w']], map);
    assert.equal(rows[0].line, 2); // first data row sits under the header
    assert.equal(rows[1].line, 3);
  });

  test('lists every bad field, not just the first', () => {
    const [row] = classifyRows([['', '', '48', '500']], map);
    assert.match(row.error!, /length/);
    assert.match(row.error!, /width/);
  });

  test('rejects zero and negative values', () => {
    assert.ok(classifyRows([['48', '0', '48', '500']], map)[0].error);
    assert.ok(classifyRows([['48', '-40', '48', '500']], map)[0].error);
  });

  test('multiplies volume by the piece count', () => {
    const withPieces = { ...map, pieces: 4 };
    const [row] = classifyRows([['48', '40', '48', '1000', '2']], withPieces);
    assert.ok(Math.abs(row.cubicFeet! - 106.67) < 0.01);
    assert.equal(row.freightClass, 100);
    assert.equal(row.pieces, 2);
  });

  test('defaults to one piece when the count is blank or nonsense', () => {
    const withPieces = { ...map, pieces: 4 };
    assert.equal(classifyRows([['48', '40', '48', '500', '']], withPieces)[0].pieces, 1);
    assert.equal(classifyRows([['48', '40', '48', '500', 'abc']], withPieces)[0].pieces, 1);
    assert.equal(classifyRows([['48', '40', '48', '500', '0']], withPieces)[0].pieces, 1);
  });

  test('tolerates thousands separators in the weight', () => {
    // Were the comma not stripped this parses as 1 lb and classes at 400,
    // so landing in the 1500 lb band proves the separator was handled.
    const [row] = classifyRows([['48', '40', '48', '1,500']], map);
    assert.equal(row.freightClass, 65);
  });

  test('reads a comma decimal, as European exports write it', () => {
    const [row] = classifyRows([['48', '40', '48', '533,34']], map);
    assert.equal(row.freightClass, 92.5);
  });

  test('honours metric units', () => {
    const [row] = classifyRows([['121.92', '101.6', '121.92', '226.796']], map, {
      dimensionUnit: 'cm',
      weightUnit: 'kg',
    });
    assert.equal(row.freightClass, 100);
  });

  test('flags a row sitting on a band edge', () => {
    const [row] = classifyRows([['48', '40', '48', '533.34']], map);
    assert.equal(row.freightClass, 92.5);
    assert.equal(row.nearBandEdge, true);
  });

  test('carries the reference through', () => {
    const withRef = { ...map, reference: 4 };
    const [row] = classifyRows([['48', '40', '48', '500', ' Blue widget ']], withRef);
    assert.equal(row.reference, 'Blue widget');
  });
});

describe('summary and export', () => {
  const map = { length: 0, width: 1, height: 2, weight: 3, pieces: null, reference: null };
  const rows = classifyRows(
    [
      ['48', '40', '48', '500'],
      ['48', '40', '48', '533.34'],
      ['48', '40', '48', '1500'],
      ['48', '', '48', '500'],
    ],
    map,
  );

  test('counts totals, failures and at-risk rows', () => {
    const s = summarise(rows);
    assert.equal(s.total, 4);
    assert.equal(s.classified, 3);
    assert.equal(s.failed, 1);
    assert.equal(s.atRisk, 1);
  });

  test('distribution is ordered by class and sums to the classified count', () => {
    const s = summarise(rows);
    const sum = s.distribution.reduce((a, d) => a + d.count, 0);
    assert.equal(sum, s.classified);
    const classes = s.distribution.map((d) => d.freightClass);
    assert.deepEqual(classes, [...classes].sort((a, b) => a - b));
  });

  test('exports a CSV with one line per row plus a header', () => {
    const csv = toCsv(rows).split('\n');
    assert.equal(csv.length, rows.length + 1);
    assert.match(csv[0], /^line,reference,pieces,cubic_feet,density_pcf,freight_class/);
    assert.match(csv[1], /^2,,1,53\.33,9\.38,100,no,/);
  });

  test('escapes a reference containing a comma', () => {
    const withRef = { ...map, reference: 4 };
    const r = classifyRows([['48', '40', '48', '500', 'Widget, large']], withRef);
    assert.match(toCsv(r), /"Widget, large"/);
  });

  test('leaves class blank and keeps the error for a failed row', () => {
    const line = toCsv(rows).split('\n')[4];
    assert.match(line, /^5,,1,,,,,/);
    assert.match(line, /width/);
  });
});
