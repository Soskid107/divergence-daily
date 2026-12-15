// Sentiment poll: feeling vs breadth, local vote only, no fake crowd total.
// Run: node tests/poll.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');

// Pure logic, loaded the same way tests/consensus.js loads app.js.
let s = js.split('async function load')[0];
global.document = { getElementById: () => ({}), body: { classList: { add() {} } } };
global.window = {}; global.localStorage = { getItem: () => null, setItem() {} };
eval(s);
const OPTS = module.exports.POLL_OPTIONS;
const dayKey = module.exports.pollDayKey;
const parseVote = module.exports.parsePollVote;
const message = module.exports.pollMessage;

const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

// Exactly the four options the user asked for, in order.
assert(Object.keys(OPTS).join(',') === 'super-bullish,bullish,bearish,cooked',
  'poll options changed: ' + Object.keys(OPTS));
assert(OPTS.cooked.label === 'We are cooked!', 'cooked label');

// Vote is today-only: yesterday's vote does not carry over, junk is ignored.
const today = dayKey(new Date(2026, 11, 15));
assert(today === '2026-12-15', 'day key ' + today);
assert(parseVote(JSON.stringify({ vote: 'bullish', date: today }), today) === 'bullish', 'today vote kept');
assert(parseVote(JSON.stringify({ vote: 'bullish', date: '2026-12-14' }), today) === null, 'stale vote dropped');
assert(parseVote('not json', today) === null, 'junk vote dropped');
assert(parseVote(JSON.stringify({ vote: 'moon', date: today }), today) === null, 'unknown vote dropped');
assert(parseVote(null, today) === null, 'no vote');

// Divergence messages use the real breadth count and denominator.
const weak = { count: 17, n: 67, green: 25.4, median: -20.6 };
let m = message('super-bullish', weak);
assert(m.headline.includes('coins do not'), 'super bullish vs weak: ' + m.headline);
assert(m.body.includes('17 of 67') && m.body.includes('25 of 100') && m.body.includes('-20.6%'),
  'weak body carries count, denominator, median: ' + m.body);
m = message('cooked', weak);
assert(m.headline.includes('back you up'), 'cooked vs weak: ' + m.headline);
const healthy = { count: 40, n: 67, green: 59.7, median: 4.2 };
m = message('bullish', healthy);
assert(m.headline.includes('breadth agrees') && m.body.includes('40 of 67'), 'bullish vs healthy: ' + m.headline);
m = message('bearish', healthy);
assert(m.headline.includes('coins disagree'), 'bearish vs healthy: ' + m.headline);
const mixed = { count: 28, n: 67, green: 41.8, median: -3.1 };
assert(message('bullish', mixed).headline.includes('in between'), 'bullish vs mixed');
assert(message('bearish', mixed).headline.includes('in between'), 'bearish vs mixed');
// No data yet: honest loading message, no invented numbers.
m = message('bullish', null);
assert(m.body.includes('still loading') && !/\d+ of \d+/.test(m.body), 'loading message invents nothing');
assert(message('moon', weak) === null, 'unknown vote has no message');

// Placement: overview, after the market strip, before detailed overview.
const stripAt = html.indexOf('class="market-strip');
const pollAt = html.indexOf('class="sentiment-poll');
const overviewAt = html.indexOf('id="overview"');
assert(stripAt > -1 && pollAt > stripAt && overviewAt > pollAt,
  'poll must sit after market strip and before detailed overview');
assert(html.includes('data-view="overview" aria-labelledby="pollTitle"'), 'poll is an overview view');
assert(html.includes('How bullish are you about the market?'), 'poll question');
for (const label of ['Super bullish', 'Bullish', 'Bearish', 'We are cooked!'])
  assert(html.includes('<strong>' + label + '</strong>'), 'missing option ' + label);
assert((html.match(/class="poll-option /g) || []).length === 4, 'exactly four poll buttons');
assert((html.match(/aria-pressed="false"/g) || []).length >= 4, 'poll buttons start unpressed');
assert(html.includes('id="pollResult"') && html.includes('aria-live="polite"'), 'live result region');
assert(html.includes('id="pollClear"'), 'clear vote control');
// Honesty copy is on the page, not just in code.
assert(html.includes('saved on this device for today only'), 'device-only note');
assert(html.includes('no crowd total'), 'no crowd total note');
assert(!/crowd[^<]{0,40}\d+\s*%/.test(html), 'no invented crowd percentage in html');
assert(js.includes('divergence-sentiment-v1') && js.includes('renderPoll()'), 'poll wiring');
assert(js.includes('No crowd total is shown'), 'result repeats the honesty note');
// Mobile: two columns, then compact padding; embed hides the poll.
for (const needle of ['.sentiment-poll', 'grid-template-columns:repeat(4,minmax(0,1fr))',
  '@media(max-width:900px){.poll-options{grid-template-columns:repeat(2,minmax(0,1fr))}',
  'body.embed .sentiment-poll{display:none!important}', '.poll-option:focus-visible'])
  assert(css.includes(needle), 'missing poll css ' + needle);

assert(css.includes('body[data-route="overview"] .market-strip{display:grid}'),
  'market strip grid must outrank the route display:block rule');
console.log('PASS poll: 4 options, today-only local vote, divergence messages, no crowd total');
