"""Run: python3 tests/test_rbi.py"""
import json, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'build'))
from collect import rbi_rate_rows, rbi_rows, rbi_moved

def page(body): return '<html><script id="ng-state" type="application/json">' + json.dumps({'a': {'body': body}, 'b': 1}) + '</script></html>'
def rates(rows): return page({'sections': [{'widget': 'current_rates', 'data': {'tabs': [{'rows': rows}]}}]})

class Rbi(unittest.TestCase):
    def test_rates_keep_their_names_and_order(self):
        rows = [{'label': 'CRR', 'value': '3.00%'}, {'label': 'Standing Deposit Facility (SDF) Rate', 'value': '5.75%'}, {'label': 'Policy Repo Rate', 'value': '6.00%'}, {'label': 'INR / 1 USD', 'value': '90.1'}]
        self.assertEqual(rbi_rate_rows(rates(rows)), [['Policy Repo Rate', 6.0], ['Standing Deposit Facility Rate', 5.75], ['CRR', 3.0]])
    def test_missing_rates_are_an_error(self):
        for p in (rates([]), rates(None), page({}), '<html></html>'): self.assertRaises(ValueError, rbi_rate_rows, p)
    def test_items_from_a_list_and_from_the_home_page(self):
        item = {'title': 'A', 'slug': 'press-releases/a-1', 'date': '31 December 2026', 'date_iso': '2026-12-31T11:00:00'}
        self.assertEqual(rbi_rows(page({'items': [item]})), [('A', 'https://www.rbi.org.in/press-releases/a-1', None, '2026-12-31')])
        home = {'sections': [{'data': {'whatsNew': {'items': [{'title': 'B', 'url': '/notifications/b-2', 'date': '2026-12-30T11:00:00'}]}}}, {'data': None}]}
        self.assertEqual(rbi_rows(page(home)), [('B', 'https://www.rbi.org.in/notifications/b-2', None, '2026-12-30')])
    def test_old_items_take_the_new_address_once_each(self):
        old = [{'id': f'https://www.rbi.org.in/scripts/x.aspx?prid={n}', 'feed': 'rbi', 'title': 'Same – title', 'time': '2026-12-31T16:30:00+05:30', 'seen': '2026-12-31T18:00:00+05:30'} for n in (1, 2, 3)]
        got = [{'id': f'https://www.rbi.org.in/press-releases/s-{n}', 'feed': 'rbi', 'title': 'Same - title', 'time': d} for n, d in ((7, '2026-12-20'), (8, '2026-12-31'), (9, '2026-12-30'))]
        rbi_moved(old, got)
        self.assertEqual([x['id'][-3:] for x in old], ['s-8', 's-9', 'd=3'])

if __name__ == '__main__': unittest.main()
