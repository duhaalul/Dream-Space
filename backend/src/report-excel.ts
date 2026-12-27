import ExcelJS from 'exceljs';
import { fileURLToPath } from 'node:url';

export type ReportRow = Record<string, string | number | null>;
type Column = [key: string, title: string, width: number];
const sales: Column[] = [
  ['paid_at','Waktu (WIB)',23], ['transaction_no','No. transaksi',26], ['customer_name','Pelanggan',24],
  ['customer_type','Jenis',17], ['package_name','Paket',28], ['persons','Orang',12],
  ['method','Metode',16], ['status','Status',15], ['amount','Nominal',23],
];
const packages: Column[] = [
  ['package_id','ID paket',17], ['name','Nama paket',46], ['payments','Pembayaran masuk',34], ['sales','Penjualan bersih',36],
];
const rupiah = '"Rp"#,##0;[Red]-"Rp"#,##0;"Rp"0';
const green = '065F46';
const blue = '0369A1';
const header = 7;
const color = (hex: string) => ({ argb: 'FF' + hex });
const fill = (hex: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: color(hex) });
const gradient = (start: string, end: string): ExcelJS.Fill => ({
  type: 'gradient', gradient: 'angle', degree: 0,
  stops: [{ position: 0, color: color(start) }, { position: 1, color: color(end) }],
});
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' });
const logo = fileURLToPath(new URL(import.meta.url.endsWith('.ts')
  ? '../assets/logo-ds.png' : '../../assets/logo-ds.png', import.meta.url));

function style(cell: ExcelJS.Cell, background: ExcelJS.Fill, ink: string, size: number,
  align: 'left' | 'center' | 'right' = 'left', bold = true, indent = 1) {
  cell.fill = background;
  cell.font = { name: 'Poppins', size, bold, color: color(ink) };
  cell.alignment = { horizontal: align, vertical: 'middle', indent: align === 'center' ? 0 : indent, shrinkToFit: true };
}

function integer(value: ReportRow[string] | undefined, field: string) {
  if (value == null || value === '' || !Number.isSafeInteger(Number(value))) {
    throw new Error('Nilai laporan tidak valid pada kolom ' + field);
  }
  return Number(value);
}

export function reportWorkbook(code: 'sales' | 'packages', range: { from: string; to: string }, data: ReportRow[]) {
  const detail = code === 'sales';
  const columns = detail ? sales : packages;
  const width = columns.length;
  const book = new ExcelJS.Workbook();
  book.creator = 'Dream Space';
  book.calcProperties.fullCalcOnLoad = true;
  const sheet = book.addWorksheet(code, {
    views: [{ state: 'frozen', ySplit: header, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      horizontalCentered: true, printTitlesRow: '1:7', margins: { left: .25, right: .25, top: .35, bottom: .5, header: .15, footer: .2 } },
    headerFooter: { oddFooter: '&LDream Space&RHalaman &P / &N' },
  });
  sheet.columns = columns.map(([key,,width]) => ({ key, width }));
  function block(row: number, first: number, last: number, value: ExcelJS.CellValue) {
    if (last > first) sheet.mergeCells(row, first, row, last);
    const cell = sheet.getCell(row, first);
    cell.value = value;
    return cell;
  }

  const period = date.format(new Date(range.from)) + (range.from === range.to ? '' : ' – ' + date.format(new Date(range.to)));
  const split = detail ? 6 : 2;
  const band = gradient('00A4E4','06B6D4');
  const side = gradient('06B6D4','10B981');
  style(block(1,1,split,'DREAM SPACE'), band,'FFFFFF',11,'left',true,10);
  style(block(2,1,split,detail ? 'Laporan Penjualan' : 'Penjualan per Paket'),band,'FFFFFF',17,'left',true,10);
  style(block(1,split+1,width,period),side,'FFFFFF',12,'right');
  style(block(2,split+1,width,detail ? 'L-01   •   WIB' : 'L-02   •   WIB'),side,'FFFFFF',10,'right');
  sheet.addImage(book.addImage({ filename: logo, extension: 'png' }), {
    tl: { col: .65, row: .45 }, ext: { width: 54, height: 54 },
  });
  [27,34,10,23,30,12,29].forEach((height,i) => { sheet.getRow(i+1).height = height; });
  columns.forEach(([,label],i) => style(block(header,i+1,i+1,label),fill('0284C7'),'FFFFFF',10));

  const first = header + 1;
  const last = header + Math.max(1,data.length);
  const amounts = detail ? 'I' + first + ':I' + last : 'D' + first + ':D' + last;
  const criteria = (detail ? 'H' : 'C') + first + ':' + (detail ? 'H' : 'C') + last;
  let total = 0, payments = 0, active = 0, refunds = 0;
  const totals = { DP: 0, Lunas: 0, Refund: 0 };
  data.forEach((item,index) => {
    const amount = integer(item[detail ? 'amount' : 'sales'],'nominal');
    // Refund dari buku kas sudah negatif, termasuk saat hanya ada refund dalam periode ini.
    total += amount;
    const count = detail ? 0 : integer(item.payments,'payments');
    const status = item.status;
    if (detail) {
      if (status !== 'DP' && status !== 'Lunas' && status !== 'Refund') throw new Error('Status pembayaran tidak dikenal');
      totals[status] += amount;
      if (status === 'Refund') refunds++;
    } else {
      payments += count;
      if (count > 0) active++;
    }
    const row = sheet.getRow(first+index);
    row.height = 25;
    const stripe = fill(index % 2 ? 'F5FAFF' : 'FFFFFF');
    columns.forEach(([key],i) => {
      const cell = row.getCell(i+1);
      const money = i === width-1;
      const center = ['persons','status','payments'].includes(key);
      cell.value = money ? amount : key === 'payments' ? count : item[key] ?? '–';
      if (key === 'paid_at') {
        // Excel menyimpan jam lokal tanpa zona. Pertahankan jam WIB yang dikirim MySQL.
        cell.value = new Date(String(item.paid_at).replace(' ','T') + 'Z');
        cell.numFmt = 'dd mmm yyyy hh:mm:ss';
      }
      style(cell,stripe,'1E293B',10,money ? 'right' : center ? 'center' : 'left',money);
      if (money) cell.numFmt = rupiah;
      if (key === 'status') {
        const [bg,fg] = status === 'Refund' ? ['FFF1F2','BE123C'] : status === 'DP' ? ['E0F2FE',blue] : ['ECFDF5',green];
        style(cell,fill(bg),fg,10,'center');
      }
    });
  });
  if (data.length) sheet.autoFilter = { from: { row: header, column: 1 }, to: { row: last, column: width } };
  else {
    sheet.getRow(first).height = 28;
    style(block(first,1,width,'Tidak ada data pada periode ini.'),fill('F5FAFF'),'475569',10,'center',false);
  }

  const bottom = last + 1;
  sheet.getRow(bottom).height = 32;
  const bar = fill('D1FAE5');
  style(block(bottom,1,detail ? 8 : 2,'Total penjualan bersih'),bar,green,12);
  const net = block(bottom,width,width,{ formula: 'SUM(' + amounts + ')', result: total });
  style(net,bar,green,13,'right');
  net.numFmt = rupiah;

  function card(start: number, end: number, title: string, formula: string, result: number, format = rupiah) {
    const bg = fill(start === 1 ? 'ECFDF5' : 'F0F9FF');
    const label = block(4,start,end,title);
    style(label,bg,start === 1 ? green : blue,10);
    label.border = { top: { style: 'thick', color: color(start === 1 ? '10B981' : '00A4E4') } };
    const value = block(5,start,end,{ formula, result });
    style(value,bg,start === 1 ? green : '1E293B',15);
    value.numFmt = format;
  }
  card(1,2,'Total penjualan bersih',net.address,total);
  if (detail) {
    const byStatus = (status: string) => 'SUMIF(' + criteria + ',"' + status + '",' + amounts + ')';
    card(3,4,'Uang muka (DP)',byStatus('DP'),totals.DP);
    card(5,6,'Lunas',byStatus('Lunas'),totals.Lunas);
    card(7,9,'Refund',byStatus('Refund'),totals.Refund);
  } else {
    const count = block(bottom,3,3,{ formula: 'SUM(' + criteria + ')', result: payments });
    style(count,bar,green,12,'center');
    card(3,3,'Pembayaran masuk',count.address,payments,'#,##0" pembayaran"');
    card(4,4,'Jenis paket dengan pembayaran','COUNTIF(' + criteria + ',">0")',active,'#,##0" jenis"');
  }
  sheet.getRow(bottom+1).height = 26;
  style(block(bottom+1,1,width-1,detail
    ? 'Penjualan bersih = DP + pelunasan − refund.'
    : 'Jumlah pembayaran hanya menghitung uang masuk. Penjualan bersih sudah dikurangi refund.'),
    fill('FFFFFF'),'475569',9,'left',false);
  style(block(bottom+1,width,width,detail
    ? { formula: 'COUNT(' + amounts + ')-COUNTIF(' + criteria + ',"Refund")&" pembayaran · "&COUNTIF(' + criteria + ',"Refund")&" refund"',
        result: (data.length-refunds) + ' pembayaran · ' + refunds + ' refund' }
    : data.length + ' paket'),fill('FFFFFF'),blue,9,'right');
  return book;
}
