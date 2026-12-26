// Run: node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.self = globalThis;
await import('../site/tone.js');
const {read, words, match, asksTrade, answer} = globalThis.TONE;
const is = (label, ...l) => { for (const t of l) assert.equal(read(t).label, label, t + ' ' + JSON.stringify(read(t))); };

test('clear wording', () => {
  is('positive', 'Asian shares rise on US-China trade truce extension', 'Company bags order worth Rs 500 crore', 'BEL receives orders worth Rs 1,035 crore', 'Net profit jumps 40% to a record high', 'Received a Letter of Award from K. Raheja Corp', 'The order dropped all allegations raised in a show cause notice');
  is('negative', 'Hormuz ship attacks reach new weekly record', 'Company reports net loss', 'The Chief Executive resigned', 'Oil prices fall over 3%', 'Rating downgraded to BB', 'Trump threatens new tariffs on India');
  is('neutral', 'RBI Bulletin, December 2026', 'The board approved the grant of stock options', 'Loss of share certificates', 'Record date for the meeting');
});
test('a tax or court order is not a customer order', () => {
  assert.notEqual(read('', 'The company received an order from the Deputy Commissioner of State Tax. The order demands tax of Rs. 8,25,974 and a penalty.').label, 'positive');
  is('negative', 'The company received an order from the Commissioner with a penalty of Rs 4 lakh');
});
test('denied bad news is not negative', () => is('neutral', 'The bank stated there is no evidence of fraud', 'Company denies raids'));
test('words of a question', () => {
  assert.deepEqual(words('What is the overall sentiment, and why?'), []);
  assert.deepEqual(words('Compare the sentiment of the different sources or companies.'), []);
  assert.deepEqual(words('What about TCS and L&T?'), ['tcs', 'larsen']);
  assert.ok(match(['tcs'], 'Tata Consultancy Services Limited', 'TCS', '')[0] >= 3);
  assert.equal(match(['infosys'], 'HCL Infosystems Limited', 'HCL-INSYS', '')[0], 0);
  assert.equal(match(['oil'], 'Oil India Limited', 'OIL', '')[0], 1);
  assert.equal(match(['itc'], 'Mint', '', 'The switch was made')[0], 0);
});
test('no predictions or trades', () => {
  for (const q of ['Should I buy Reliance?', 'Will Nifty go up tomorrow?', 'Which stocks are good to buy?']) assert.ok(asksTrade(q), q);
  assert.ok(!asksTrade('What is the sentiment on Reliance?')); assert.ok(!asksTrade('Why the sell-off?'));
  assert.match(answer('Should I buy?', [{name: 'Mint', title: 'Shares rally'}]), /cannot predict prices or suggest trades/);
});
test('counts and item numbers', () => {
  const l = ['Shares rally', 'Profit jumps', 'War fears rise', 'RBI Bulletin'].map(title => ({name: 'Mint', title}));
  const a = answer('What is the overall sentiment?', l);
  assert.match(a, /2 positive, 1 negative and 1 neutral, from 4 items/); assert.match(a, /\[3\]/);
  assert.match(answer('Which items are the most negative?', l), /War fears rise \[3\]/);
  assert.match(answer('Compare the sources', l), /\*\*Mint:\*\*.*2 positive, 1 negative, 1 neutral/);
});
