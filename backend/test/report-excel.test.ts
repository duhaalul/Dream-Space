import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { reportWorkbook, type ReportRow } from '../src/report-excel.js';

async function exported(code: 'sales' | 'packages', data: ReportRow[]) {
  const book = reportWorkbook(code,{ from: '2026-11-23', to: '2026-11-23' },data);
  const saved = new ExcelJS.Workbook();
  await saved.xlsx.read(Readable.from([await book.xlsx.writeBuffer()]));
  const sheet = saved.getWorksheet(code);
  assert.ok(sheet);
  assert.equal(sheet.getImages().length,1);
  assert.equal(sheet.pageSetup.fitToWidth,1);
  return sheet;
}

const payment = { paid_at: '2026-11-23 09:30:00.000', customer_name: '=1+1' };
test('L-01 mempertahankan jam WIB, DP, pelunasan dan refund bertanda negatif',async () => {
  const sheet = await exported('sales',[
    { ...payment,status:'DP',amount:'50000' },
    { ...payment,status:'Lunas',amount:60000 },
    { ...payment,status:'Refund',amount:-20000 },
  ]);
  assert.equal(sheet.getCell('C8').value,'=1+1');
  assert.deepEqual(sheet.getCell('A8').value,new Date('2026-11-23T09:30:00Z'));
  assert.equal(sheet.getCell('I8').value,50000);
  assert.equal(sheet.getCell('I11').formula,'SUM(I8:I10)');
  assert.deepEqual(['A5','C5','E5','G5'].map(a=>sheet.getCell(a).result),[90000,50000,60000,-20000]);
  assert.equal(sheet.autoFilter,'A7:I10');
});

test('L-02 menghitung paket dengan pembayaran dan tetap memasukkan refund tanpa pembayaran',async () => {
  const sheet = await exported('packages',[
    { name:'Reguler',payments:'2',sales:'110000' },
    { name:'Personal',payments:0,sales:-20000 },
    { name:'Studio',payments:0,sales:0 },
  ]);
  assert.equal(sheet.getCell('D11').formula,'SUM(D8:D10)');
  assert.deepEqual(['A5','C5','D5'].map(a=>sheet.getCell(a).result),[90000,2,1]);
});

test('periode kosong dan periode khusus refund',async () => {
  for (const code of ['sales','packages'] as const) {
    const empty = await exported(code,[]);
    assert.equal(empty.getCell('A5').result,0);
    assert.equal(empty.getCell('A8').value,'Tidak ada data pada periode ini.');
  }
  const sheet = await exported('sales',[{ ...payment,status:'Refund',amount:-20000 }]);
  assert.equal(sheet.getCell('A5').result,-20000);
});
