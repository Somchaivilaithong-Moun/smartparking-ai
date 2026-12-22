"""Xuất báo cáo lịch sử ra vào ra file Excel (.xlsx) có định dạng chuyên nghiệp."""
import io, re
from datetime import datetime, timedelta
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.formatting.rule import FormulaRule
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

GREEN = '0B7A3B'
LIGHT = 'E9F9EF'
GREY = '5C6D64'
FONT = 'Arial'
MONEY = '#,##0 "đ";-#,##0 "đ";"0 đ"'
DT = 'dd/mm/yyyy hh:mm'
thin = Side(style='thin', color='D9E5DD')
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)


def plate_fmt(p):
    m = re.match(r'^(\d{2})([A-Z]{1,2}\d?)(\d{4,5})$', p or '')
    if not m:
        return p or ''
    a, b, n = m.groups()
    return f'{a}{b}-{n[:3]}.{n[3:]}' if len(n) == 5 else f'{a}{b}-{n}'


def _title(ws, last_col, title, lines):
    end = get_column_letter(last_col)
    ws.merge_cells(f'A1:{end}1')
    ws['A1'] = title
    ws['A1'].font = Font(name=FONT, size=16, bold=True, color='FFFFFF')
    ws['A1'].fill = PatternFill('solid', start_color=GREEN)
    ws['A1'].alignment = Alignment(horizontal='left', vertical='center', indent=1)
    ws.row_dimensions[1].height = 34
    for i, text in enumerate(lines, start=2):
        ws.merge_cells(f'A{i}:{end}{i}')
        ws[f'A{i}'] = text
        ws[f'A{i}'].font = Font(name=FONT, size=10, color=GREY, bold=(i == 2))
        ws[f'A{i}'].alignment = Alignment(indent=1)


def _header(ws, row, names, widths):
    for col, (name, w) in enumerate(zip(names, widths), start=1):
        c = ws.cell(row=row, column=col, value=name)
        c.font = Font(name=FONT, bold=True, color='FFFFFF', size=10)
        c.fill = PatternFill('solid', start_color='16A34A')
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        c.border = BOX
        ws.column_dimensions[get_column_letter(col)].width = w
    ws.row_dimensions[row].height = 30


def build(rows, orders, since, until, who, q=''):
    wb = Workbook()
    now = datetime.now()

    # ---------- Sheet 1: chi tiết lượt ra vào ----------
    ws = wb.active
    ws.title = 'Lịch sử ra vào'
    ws.sheet_view.showGridLines = False
    cols = ['STT', 'Mã lượt', 'Biển số', 'Ô', 'Loại vé', 'Ngày', 'Giờ vào', 'Giờ ra',
            'Thời gian (phút)', 'Phí phát sinh', 'Hình thức', 'Trạng thái']
    widths = [6, 9, 13, 6, 11, 12, 17, 17, 10, 14, 23, 15]
    period = f'Kỳ báo cáo: {since:%d/%m/%Y} – {until:%d/%m/%Y}' + (f' · Lọc: {q}' if q else '')
    _title(ws, len(cols), 'BÁO CÁO LỊCH SỬ XE RA VÀO',
           ['SmartParking AI · Bãi xe An Phú, Tầng B1 · TP. Thủ Đức, TP. Hồ Chí Minh',
            f'{period} · Xuất lúc {now:%H:%M %d/%m/%Y} · Người xuất: {who}'])

    first = 11  # dòng dữ liệu đầu tiên
    last = first + max(len(rows), 1) - 1
    rng = lambda col: f'${col}${first}:${col}${last}'

    # Khối chỉ số tổng hợp (công thức tham chiếu bảng bên dưới)
    kpis = [
        ('Tổng lượt vào', f'=COUNTA({rng("B")})', '0'),
        ('Đã ra bãi', f'=COUNTIF({rng("L")},"Đã ra")', '0'),
        ('Đang trong bãi', f'=COUNTIF({rng("L")},"Đang trong bãi")', '0'),
        ('Lượt vé tháng', f'=COUNTIF({rng("E")},"Vé tháng")', '0'),
        ('Doanh thu vé lượt', f'=SUM({rng("J")})', MONEY),
        ('Thời gian đỗ TB (phút)', f'=IFERROR(ROUND(AVERAGE({rng("I")}),0),0)', '0'),
    ]
    for i, (label, formula, fmt) in enumerate(kpis):
        col = 1 + i * 2
        ws.merge_cells(start_row=5, start_column=col, end_row=5, end_column=col + 1)
        ws.merge_cells(start_row=6, start_column=col, end_row=7, end_column=col + 1)
        a = ws.cell(row=5, column=col, value=label)
        a.font = Font(name=FONT, size=9, color=GREY, bold=True)
        b = ws.cell(row=6, column=col, value=formula)
        b.font = Font(name=FONT, size=16, bold=True, color=GREEN)
        b.number_format = fmt
        for r in (5, 6, 7):
            for cc in (col, col + 1):
                cell = ws.cell(row=r, column=cc)
                cell.fill = PatternFill('solid', start_color=LIGHT)
                cell.alignment = Alignment(horizontal='left', vertical='center', indent=1)
    ws.row_dimensions[6].height = 20

    ws.cell(row=9, column=1, value='Chi tiết lượt xe').font = Font(name=FONT, bold=True, size=12, color=GREEN)
    _header(ws, 10, cols, widths)

    method = {'cash': 'Tiền mặt', 'qr': 'Chuyển khoản QR'}
    for n, r in enumerate(rows, start=1):
        row = first + n - 1
        inside = not r.get('left_at')
        mins = None if inside else max(0, -(-int((r['left_at'] - r['entered']).total_seconds()) // 60))
        pas = r['kind'] == 'thang'
        vals = [n, r['id'], plate_fmt(r['plate']), r['slot'], 'Vé tháng' if pas else 'Vé lượt',
                r['entered'].date(), r['entered'], None if inside else r['left_at'], mins,
                None if inside else (r['fee'] or 0),
                'Bao gồm trong vé tháng' if pas and not inside else method.get(r.get('method') or '', '—' if inside else ''),
                'Đang trong bãi' if inside else 'Đã ra']
        for col, v in enumerate(vals, start=1):
            c = ws.cell(row=row, column=col, value=v)
            c.font = Font(name=FONT, size=10)
            c.border = BOX
            c.alignment = Alignment(vertical='center', horizontal='center' if col in (1, 2, 4, 5, 6, 9, 12) else 'left')
        ws.cell(row=row, column=3).font = Font(name='Consolas', size=10, bold=True)
        ws.cell(row=row, column=6).number_format = 'dd/mm/yyyy'
        ws.cell(row=row, column=7).number_format = DT
        ws.cell(row=row, column=8).number_format = DT
        ws.cell(row=row, column=10).number_format = MONEY
        ws.cell(row=row, column=10).alignment = Alignment(horizontal='right', vertical='center')
    if not rows:
        ws.cell(row=first, column=1, value='Không có lượt xe trong kỳ báo cáo.').font = Font(name=FONT, italic=True, color=GREY)

    if rows:
        tab = Table(displayName='LichSuRaVao', ref=f'A10:{get_column_letter(len(cols))}{last}')
        tab.tableStyleInfo = TableStyleInfo(name='TableStyleLight1', showRowStripes=True)
        ws.add_table(tab)
        # Tô màu trạng thái & loại vé
        ws.conditional_formatting.add(f'L{first}:L{last}', FormulaRule(formula=[f'$L{first}="Đang trong bãi"'],
                                      font=Font(color='B45309', bold=True), fill=PatternFill('solid', start_color='FFF4D6')))
        ws.conditional_formatting.add(f'L{first}:L{last}', FormulaRule(formula=[f'$L{first}="Đã ra"'],
                                      font=Font(color=GREEN, bold=True)))
        ws.conditional_formatting.add(f'E{first}:E{last}', FormulaRule(formula=[f'$E{first}="Vé tháng"'],
                                      font=Font(color='1D4ED8', bold=True)))
        tot = last + 1
        ws.cell(row=tot, column=1, value='TỔNG CỘNG')
        ws.merge_cells(start_row=tot, start_column=1, end_row=tot, end_column=8)
        ws.cell(row=tot, column=9, value=f'=SUM(I{first}:I{last})')
        ws.cell(row=tot, column=10, value=f'=SUM(J{first}:J{last})').number_format = MONEY
        for col in range(1, len(cols) + 1):
            c = ws.cell(row=tot, column=col)
            c.font = Font(name=FONT, bold=True, color=GREEN, size=11)
            c.fill = PatternFill('solid', start_color=LIGHT)
            c.border = Border(top=Side(style='medium', color=GREEN), bottom=thin)
            c.alignment = Alignment(horizontal='right' if col >= 9 else 'left', vertical='center', indent=1 if col == 1 else 0)
        ws.row_dimensions[tot].height = 24
        note = tot + 2
        ws.cell(row=note, column=1, value='Ghi chú: Xe có vé tháng còn hiệu lực không thu phí phát sinh; doanh thu vé tháng được ghi nhận khi mua/gia hạn vé (xem sheet "Doanh thu vé tháng").').font = Font(name=FONT, size=9, italic=True, color=GREY)

    ws.freeze_panes = 'D11'
    ws.print_title_rows = '10:10'
    ws.page_setup.orientation = 'landscape'
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.oddFooter.center.text = 'SmartParking AI · Trang &P / &N'

    # ---------- Sheet 2: tổng hợp theo ngày ----------
    ds = wb.create_sheet('Tổng hợp theo ngày')
    ds.sheet_view.showGridLines = False
    _title(ds, 6, 'TỔNG HỢP THEO NGÀY', ['SmartParking AI · Bãi xe An Phú, Tầng B1', period])
    _header(ds, 5, ['Ngày', 'Lượt vào', 'Lượt vé tháng', 'Lượt vé lượt', 'Doanh thu vé lượt', 'Doanh thu vé tháng'],
            [14, 12, 15, 14, 20, 20])
    src = "'Lịch sử ra vào'"
    days = (until - since).days + 1
    for i in range(days):
        d = since + timedelta(days=i)
        r = 6 + i
        vals = [d,
                f'=COUNTIFS({src}!$F${first}:$F${last},A{r})',
                f'=COUNTIFS({src}!$F${first}:$F${last},A{r},{src}!$E${first}:$E${last},"Vé tháng")',
                f'=B{r}-C{r}',
                f'=SUMIFS({src}!$J${first}:$J${last},{src}!$F${first}:$F${last},A{r})',
                f"=SUMIFS('Doanh thu vé tháng'!$H$6:$H$5000,'Doanh thu vé tháng'!$I$6:$I$5000,A{r})"]
        for col, v in enumerate(vals, start=1):
            c = ds.cell(row=r, column=col, value=v)
            c.font = Font(name=FONT, size=10)
            c.border = BOX
            c.alignment = Alignment(horizontal='center')
            if i % 2:
                c.fill = PatternFill('solid', start_color='F6FAF7')
        ds.cell(row=r, column=1).number_format = 'dd/mm/yyyy'
        ds.cell(row=r, column=5).number_format = MONEY
        ds.cell(row=r, column=6).number_format = MONEY
    end = 5 + days
    t = end + 1
    ds.cell(row=t, column=1, value='TỔNG')
    for col, L in ((2, 'B'), (3, 'C'), (4, 'D'), (5, 'E'), (6, 'F')):
        ds.cell(row=t, column=col, value=f'=SUM({L}6:{L}{end})')
    for col in range(1, 7):
        c = ds.cell(row=t, column=col)
        c.font = Font(name=FONT, bold=True, color=GREEN)
        c.fill = PatternFill('solid', start_color=LIGHT)
        c.border = Border(top=Side(style='medium', color=GREEN))
        c.alignment = Alignment(horizontal='center')
        if col >= 5:
            c.number_format = MONEY
    g = t + 2
    ds.merge_cells(start_row=g, start_column=2, end_row=g, end_column=4)
    lc = ds.cell(row=g, column=2, value='Tổng doanh thu kỳ (vé lượt + vé tháng)')
    lc.font = Font(name=FONT, bold=True, size=12)
    lc.alignment = Alignment(horizontal='right', vertical='center', indent=1)
    ds.row_dimensions[g].height = 24
    gc = ds.cell(row=g, column=5, value=f'=E{t}+F{t}')
    gc.font = Font(name=FONT, bold=True, size=13, color='FFFFFF')
    gc.fill = PatternFill('solid', start_color=GREEN)
    gc.number_format = MONEY
    gc.alignment = Alignment(horizontal='center')
    ds.freeze_panes = 'A6'

    # ---------- Sheet 3: doanh thu vé tháng ----------
    os_ = wb.create_sheet('Doanh thu vé tháng')
    os_.sheet_view.showGridLines = False
    _title(os_, 10, 'DOANH THU VÉ THÁNG', ['Ghi nhận một lần khi khách mua hoặc gia hạn vé', period])
    _header(os_, 5, ['STT', 'Mã đơn', 'Chủ xe', 'Biển số', 'Loại vé', 'Kỳ hạn', 'Hiệu lực đến', 'Số tiền', 'Ngày thu', 'Hình thức'],
            [6, 16, 22, 14, 18, 10, 14, 16, 13, 17])
    term = {30: '1 tháng', 90: '3 tháng', 180: '6 tháng', 365: '1 năm'}
    for n, o in enumerate(orders, start=1):
        r = 5 + n
        vals = [n, o['id'], o['name'], plate_fmt(o['plate']), 'Cố định · ô ' + o['fixed'] if o['fixed'] else 'Linh hoạt',
                term.get(o['days'], f"{o['days']} ngày"), o['end_date'], o['total'],
                o['confirmedAt'].date() if o['confirmedAt'] else None,
                'Chuyển khoản QR' if o['method'] == 'transfer' else 'Tiền mặt']
        for col, v in enumerate(vals, start=1):
            c = os_.cell(row=r, column=col, value=v)
            c.font = Font(name=FONT, size=10)
            c.border = BOX
            c.alignment = Alignment(horizontal='left' if col in (2, 3, 5) else 'center')
        os_.cell(row=r, column=4).font = Font(name='Consolas', size=10, bold=True)
        os_.cell(row=r, column=7).number_format = 'dd/mm/yyyy'
        os_.cell(row=r, column=8).number_format = MONEY
        os_.cell(row=r, column=8).alignment = Alignment(horizontal='right')
        os_.cell(row=r, column=9).number_format = 'dd/mm/yyyy'
    oend = 5 + max(len(orders), 1)
    if orders:
        tab = Table(displayName='DoanhThuVeThang', ref=f'A5:J{oend}')
        tab.tableStyleInfo = TableStyleInfo(name='TableStyleLight1', showRowStripes=True)
        os_.add_table(tab)
    else:
        os_.cell(row=6, column=1, value='Chưa có đơn vé tháng được thu trong kỳ.').font = Font(name=FONT, italic=True, color=GREY)
    t = oend + 1
    os_.cell(row=t, column=1, value='TỔNG CỘNG')
    os_.merge_cells(start_row=t, start_column=1, end_row=t, end_column=7)
    os_.cell(row=t, column=8, value=f'=SUM(H6:H{oend})').number_format = MONEY
    for col in range(1, 11):
        c = os_.cell(row=t, column=col)
        c.font = Font(name=FONT, bold=True, color=GREEN)
        c.fill = PatternFill('solid', start_color=LIGHT)
        c.border = Border(top=Side(style='medium', color=GREEN))
    os_.freeze_panes = 'A6'

    for sh in (ds, os_):
        sh.page_setup.orientation = 'landscape'
        sh.sheet_properties.pageSetUpPr.fitToPage = True
        sh.page_setup.fitToHeight = 0
    wb.properties.creator = 'SmartParking AI'
    wb.properties.title = 'Báo cáo lịch sử xe ra vào'
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
