"""Turns the project's Excel workbooks into the JSON files the site loads.
Run: python3 -I build_data.py [project-files folder] [output folder]"""
import sys, re, json, collections
from pathlib import Path
import openpyxl

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files')
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'front-end/site/data')
OUT.mkdir(parents=True, exist_ok=True)
SRC = ROOT / 'indian-market-sources'
CO = ROOT / 'indian-companies'

def url(cell):
    """Link inside a =HYPERLINK("url","label") formula, or None. Web links only."""
    m = re.match(r'=HYPERLINK\("((?:[^"]|"")+)"', str(cell or ''))
    u = m and m[1].replace('""', '"')
    return u if u and re.match(r'https?://', u) else None

def rows(path, sheet, head):
    ws = openpyxl.load_workbook(path, read_only=True)[sheet]
    it = list(ws.iter_rows(values_only=True))
    return [dict(zip(it[head], r)) for r in it[head + 1:] if any(r)]

def write(name, data):
    (OUT / name).write_text('[\n' + ',\n'.join(json.dumps(d, ensure_ascii=False, separators=(',', ':')) for d in data) + '\n]\n')
    print(name, len(data), (OUT / name).stat().st_size // 1024, 'KB')

# --- sources: government, states, foreign bodies, news channels
directory = SRC / 'SANKALAN_India_Market_Source_Directory.xlsx'
out = []
def add(**k):
    if k['url']: out.append({a: b for a, b in k.items() if b})
for r in rows(directory, 'Government sources', 3):
    add(set='gov', area=r['Area'], body=r['Authority or portal'], kind=r['Type'], page=r['Publication'],
        url=url(r['Official source']), watch=r['What to watch'], hits=r['Potential market exposure'])
for r in rows(directory, 'States and UTs', 3):
    add(set='gov', area='States and UTs', body=r['State or Union Territory'], kind=r['Type'], page='Government portal', url=url(r['Government portal']))
fd = ROOT / 'foreign-diplomatics/Foreign Diplomatics.xlsx'
for s in openpyxl.load_workbook(fd, read_only=True).sheetnames:
    for r in rows(fd, s, 3):
        if s == 'News channels':
            add(set='media', area='Foreign', body=r['Channel'], kind=r['Type'], lang=r['Language'], page=r['Section'], url=url(r['News page']))
        else:
            add(set='world', area=s, country=r['Country or region'], body=r['Authority or body'], kind=r['Type'], page=r['Publication'],
                url=url(r['Official source']), watch=r['What to watch'], hits=r['Indian market exposure'])
for r in rows(SRC / 'SANKALAN_Indian_Market_News_Channels.xlsx', 'Market news links', 3):
    add(set='media', area='Indian', body=r['Source'], kind=r['Type'], lang=r['Language'], page=r['Destination'], url=url(r['Navigation link']))
write('sources.json', out)

# --- companies
sector = {}
for r in rows(CO / 'Indian-companies-by-market-cap.xlsx', 'All ranked companies', 0):
    sector[r['NSE symbol']] = (r['Sector'], r['Industry'])
latest, wb = {}, openpyxl.load_workbook(CO / 'Indian-companies-published-information.xlsx')
for s in ('Large cap', 'Mid cap', 'Small cap'):
    it = wb[s].iter_rows(); head = [c.value for c in next(it)]
    for r in it:
        c = dict(zip(head, r)); d = {}
        for key, col in (('results', 'Latest quarterly results (NSE)'), ('press', 'Latest press release'), ('order', 'Latest order or contract won')):
            x = c[col]
            if x.value and x.hyperlink and x.hyperlink.target:
                d[key] = [x.value.strftime('%Y-%m-%d') if hasattr(x.value, 'strftime') else str(x.value), x.hyperlink.target]
        if d: latest[c['NSE symbol'].value] = d
extra = collections.defaultdict(dict)
for r in rows(directory, 'Company websites', 3):
    e = extra[str(r['Symbol or code'])]
    e.update(follow=r['Government sources to follow'], ir=url(r['Investor relations']), pr=url(r['Press releases']), tn=url(r['Tenders']))
bank20 = []
for s in ('Nifty 50', 'Sensex 30', 'Bank Nifty'):
    for r in rows(SRC / 'SANKALAN_Nifty_Sensex_Bank_Nifty.xlsx', s, 3):
        e = extra[r['NSE symbol']]
        e['pr'] = e.get('pr') or url(r['Press releases']); e['tn'] = e.get('tn') or url(r['Tenders'])
        if s == 'Bank Nifty': bank20.append(r['NSE symbol'])
cos, miss = [], 0
for r in rows(directory, 'Listed equities', 3):
    sym, code = r['NSE symbol'], r['BSE code'] and str(r['BSE code'])
    key = re.sub(r'[^A-Za-z0-9]+', '-', sym or code or r['ISIN'])   # used in page addresses
    d = dict(id=key, isin=r['ISIN'], name=r['Company'], size=r['Size'], nse=sym, bse=code)
    b = url(r['BSE filings'])
    if b:
        m = re.match(r'https://www\.bseindia\.com/stock-share-price/(.+)/corp-announcements$', b)
        if m: d['bsePath'] = m[1]
        else: miss += 1
    if 'tabIndex=sme' in (url(r['NSE filings']) or ''): d['sme'] = 1
    sec = sector.get(sym, (r['Industry'], None)) if sym else (None, None)
    d['sector'], d['industry'] = sec
    d['index'] = r['Index'].split(', ') if r['Index'] else None
    if sym in bank20: d['bank'] = bank20.index(sym) + 1
    if sym: d.update(latest.get(sym, {}))
    d.update(extra.get(sym) or extra.get(code) or {})
    cos.append({a: b for a, b in d.items() if b})
# short list the live pages load: symbol, name, size, indices (N Nifty 50, S Sensex, B Bank Nifty), sector
write('members.json', [[c['nse'], c['name'], c.get('size', '')[:1] if c.get('size') in ('Large cap', 'Mid cap', 'Small cap') else '',
    ''.join(k for k, v in (('N', 'NIFTY 50'), ('S', 'SENSEX'), ('B', 'NIFTY Bank')) if v in c.get('index', [])), c.get('sector', '')] for c in cos if c.get('nse')])
print('odd BSE links', miss, 'dup ids', len(cos) - len({c.get('id') for c in cos}), 'sector', sum('sector' in c for c in cos))
