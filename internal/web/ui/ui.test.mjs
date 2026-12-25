// Dependency-free unit tests for the dashboard's pure helper functions.
// The functions are EXTRACTED from the live index.html <script> (no copy/drift)
// and evaluated with minimal stubs, so these tests fail if the real source
// changes behavior.  Run:  node --test internal/web/ui/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
// Read a repo file with its line endings normalised to LF. Git checks these out
// with CRLF on Windows (no .gitattributes did that until one was added beside
// this file), and dozens of assertions here match multi-line source with a bare
// "\n" - so on a Windows runner they silently found nothing and reported the
// code had moved. That is how CI failed on windows-latest at a6f5778 while every
// other platform passed. These tests are about what the source SAYS, never about
// how its lines end, so normalising at the door is the fix rather than teaching
// each pattern to spell "\r?\n".
function readSource(...parts) {
	return readFileSync(join(...parts), 'utf8').replace(/\r\n/g, '\n');
}
// The whole page, for the few assertions that are about markup or CSS rather than
// about the script; `script` is what everything else works from.
const html = readSource(here, 'index.html');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

// Extract a `function NAME` / `const NAME =` definition with balanced braces,
// skipping strings, template literals and line comments so their contents can't
// throw off the brace count.
function extract(startStr) {
  const i = script.indexOf(startStr);
  if (i < 0) throw new Error('definition not found: ' + startStr);
  let k = script.indexOf('{', i), depth = 0;
  const n = script.length;
  const skipQuote = (p, q) => { p++; while (p < n) { if (script[p] === '\\') { p += 2; continue; } if (script[p] === q) return p + 1; p++; } return p; };
  while (k < n) {
    const c = script[k];
    if (c === "'" || c === '"' || c === '`') { k = skipQuote(k, c); continue; }
    if (c === '/' && script[k + 1] === '/') { const e = script.indexOf('\n', k); k = e < 0 ? n : e; continue; }
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) { k++; break; }
    k++;
  }
  if (script[k] === ';') k++;
  return script.slice(i, k);
}

// btnBusy hands the keyboard back to the button it disabled, so it reads
// document.activeElement. The harnesses below that are about something else say
// "nothing is focused" with this, which is what keeps the restore out of their way.
const FOCUSLESS_DOC = (() => { const body = { tag: 'BODY' }; return { body, activeElement: body }; })();

// Build a sandbox: stub the one browser API toHex needs (a canvas 2d context
// whose fillStyle echoes what's assigned - faithful for the hex/rgb inputs toHex
// actually receives), plus a mutable TC object for hmShade.
const DEFS = {
  withAlpha: 'function withAlpha', _rgb: 'function _rgb', relLum: 'function relLum',
  toHex: 'function toHex', onAccent: 'function onAccent', parseDur: 'function parseDur',
  fmtWin: 'function fmtWin', minToTime: 'function minToTime', timeToMin: 'function timeToMin',
  niceStep: 'function niceStep', hmShade: 'function hmShade',
  fmtDur: 'const fmtDur', bytesStr: 'const bytesStr',
  covGrid: 'function covGrid', covStats: 'function covStats',
  parseRange: 'function parseRange', fmtRangeEcho: 'function fmtRangeEcho',
  rangeLoad: 'function rangeLoad', speedTileMbps: 'function speedTileMbps',
  mbpsText: 'function mbpsText', pingText: 'function pingText',
  spMeasured: 'function spMeasured', pingMeasured: 'function pingMeasured',
  spdAverages: 'function spdAverages',
  speedtestBusy: 'function speedtestBusy',
  speedtestAbortable: 'function speedtestAbortable',
  speedtestPicksServer: 'function speedtestPicksServer',
  autoOptionText: 'const autoOptionText',
  serverOptionText: 'const serverOptionText',
  spdExportAvgSegments: 'function spdExportAvgSegments',
  bloatBins: 'function bloatBins', bloatCeiling: 'function bloatCeiling',
  threshLine: 'function threshLine',
  bloatDataMax: 'function bloatDataMax', cursorSpan: 'const cursorSpan',
  drawCursor: 'function drawCursor',
  logPostAction: 'function logPostAction', spdAvgNote: 'function spdAvgNote',
  pingAvgText: 'function pingAvgText',
  setSpdAvg: 'function setSpdAvg', upCovNote: 'function upCovNote',
  upCovFoot: 'function upCovFoot', logTruncNote: 'function logTruncNote',
  outageDeletable: 'function outageDeletable',
  isReconcile503: 'function isReconcile503', retryAfterMs: 'function retryAfterMs',
  pkcs1FlagUsable: 'function pkcs1FlagUsable', pkcs1BoxState: 'function pkcs1BoxState',
  qsUseNote: 'function qsUseNote',
  iperfPwOrphan: 'function iperfPwOrphan',
  famLabel: 'function famLabel', famTitle: 'function famTitle',
  udpDirLabel: 'function udpDirLabel',
  udpDirTitle: 'function udpDirTitle',
  congestionContainerHint: 'function congestionContainerHint',
  netOpenNoAuth: 'function netOpenNoAuth',
  netNoAuthWarnText: 'function netNoAuthWarnText',
  qsNoAuthText: 'function qsNoAuthText',
  loopbackHost: 'function loopbackHost',
  latSpanMins: 'function latSpanMins', latPollForMins: 'function latPollForMins',
  latPollDelay: 'function latPollDelay',
  speedPollForMins: 'function speedPollForMins', speedPollDelay: 'function speedPollDelay',
};
const NAMES = Object.keys(DEFS);
const defs = NAMES.map(n => extract(DEFS[n])).join('\n');
// DAYN is a plain array const (no braces), which extract() can't lift - pass it in.
// isNum is the same shape (a one-line arrow const) and spMeasured/spdAverages call
// it, so it is injected the same way rather than copied as a literal here.
// `$` is injected so setSpdAvg can be driven against a fake element: the pill's
// visible text and its accessible name are set on different lines, and whether the
// second one is reached is exactly what is under test.
const factory = new Function('document', 'TC', 'DAYN', 'isNum', '$', 'esc', 'AX_PAD', 'iperfServers',
  'LAT_MAX_WIN_SEC', 'LAT_POLL_RUNGS', 'SPD_POLL_RUNGS', defs + '\nreturn {' + NAMES.join(',') + '};');
const TC = { hm0: '#000000', down: '#ffffff' };
const fakeCtx = { _v: '#000000', set fillStyle(x) { this._v = x; }, get fillStyle() { return this._v; } };
const fakeDoc = { createElement: () => ({ getContext: () => fakeCtx }) };
let fakePill = null;
// The pill holds a static SVG icon and the number in separate elements, so the
// only thing setSpdAvg writes is the number - the icon is markup, not text.
// `textContent` therefore reports the value alone.
const fakeEl = () => ({
  val: { textContent: '' },
  attrs: {},
  classList: { toggle() {} },
  querySelector() { return this.val; },
  get textContent() { return this.val.textContent; },
  setAttribute(k, v) { this.attrs[k] = v; },
  getAttribute(k) { return this.attrs[k]; },
});
// AX_PAD is a brace-less const built from another one, so it is evaluated out of
// the page rather than copied here - a literal would silently drift.
const AX_PAD_VAL = new Function(script.match(/const AX_GAP = [^;]*;/)[0] + '\n'
  + script.match(/const AX_PAD = [^;]*;/)[0] + '\nreturn AX_PAD;')();
let fakeIperfServers = [];
// The poll-cadence constants are brace-less consts the extractor cannot lift, and
// they are the numbers under test (the 366-day bound the server applies, and the
// rungs each ladder may return) - so they are evaluated out of the page rather
// than restated here, where they could drift from what ships. MAX_WIN_MINS comes
// along because LAT_MAX_WIN_SEC is now derived from it.
const LAT_CONSTS = new Function(script.match(/const MAX_WIN_MINS = [^;]*;/)[0] + '\n'
  + script.match(/const LAT_MAX_WIN_SEC = [^;]*;/)[0] + '\n'
  + script.match(/const LAT_POLL_RUNGS = [^;]*;/)[0] + '\n'
  + script.match(/const SPD_POLL_RUNGS = [^;]*;/)[0]
  + '\nreturn { MAX_WIN_MINS, LAT_MAX_WIN_SEC, LAT_POLL_RUNGS, SPD_POLL_RUNGS };')();
// esc is a one-line arrow in the page, so it is injected rather than extracted;
// the panel strings below interpolate daemon-supplied place names and addresses
// through it.
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const F = factory(fakeDoc, TC, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], v => typeof v === 'number',
  () => fakePill, esc,
  AX_PAD_VAL, fakeIperfServers, LAT_CONSTS.LAT_MAX_WIN_SEC, LAT_CONSTS.LAT_POLL_RUNGS,
  LAT_CONSTS.SPD_POLL_RUNGS);

// Everything below picks single definitions out of the script and compiles those,
// so a syntax error anywhere in the other ~6800 lines passes every test here AND
// the Go build (index.html is embedded, never parsed) - and then blanks the whole
// dashboard, because one bad token stops the browser loading the entire file.
// So compile the WHOLE script once, without running it: no DOM or window stubs are
// needed since nothing executes. vm.Script rather than new Function because it
// compiles with the browser's parse goal - a classic top-level script - and so
// rejects things a function body would happily accept (a stray top-level return).
test('the whole inline script parses', () => {
  new vm.Script(script, { filename: 'index.html <script>' });
});

test('withAlpha: hex -> rgba at the given alpha', () => {
  assert.equal(F.withAlpha('#5b9dff', 0.16), 'rgba(91,157,255,0.16)');
  assert.equal(F.withAlpha('#000', 0.5), 'rgba(0,0,0,0.5)'); // 3-char expands
  assert.equal(F.withAlpha('ffffff', 1), 'rgba(255,255,255,1)'); // tolerates no '#'
});

test('_rgb: parses hex (3 & 6 char), bad -> 0,0,0', () => {
  assert.deepEqual(F._rgb('#ff8800'), [255, 136, 0]);
  assert.deepEqual(F._rgb('f80'), [255, 136, 0]);
  assert.deepEqual(F._rgb(''), [0, 0, 0]);
  assert.deepEqual(F._rgb(null), [0, 0, 0]);
});

test('toHex: passes hex through, converts rgb/rgba (drops alpha)', () => {
  assert.equal(F.toHex('#abcdef'), '#abcdef');
  assert.equal(F.toHex('rgba(255, 0, 0, 0.5)'), '#ff0000');
  assert.equal(F.toHex('rgb(0, 128, 255)'), '#0080ff');
});

test('relLum: black 0, white 1, monotonic', () => {
  assert.equal(F.relLum(0, 0, 0).toFixed(4), '0.0000');
  assert.equal(F.relLum(255, 255, 255).toFixed(4), '1.0000');
  assert.ok(F.relLum(200, 200, 200) > F.relLum(50, 50, 50));
});

test('onAccent: picks the higher-contrast text for every accent', () => {
  // saturated mid-tones must NOT flip to the unreadable choice
  assert.equal(F.onAccent('#00ff00'), '#06101f'); // green -> dark
  assert.equal(F.onAccent('#ff0000'), '#06101f'); // red -> dark
  assert.equal(F.onAccent('#5b9dff'), '#06101f'); // default blue -> dark
  assert.equal(F.onAccent('#000000'), '#f4f4f5'); // black -> light
  assert.equal(F.onAccent('#0a1450'), '#f4f4f5'); // navy -> light
  assert.equal(F.onAccent('#ffffff'), '#06101f'); // white -> dark
});

test('parseDur: unit math + rejects garbage', () => {
  assert.equal(F.parseDur('45m'), 45);
  assert.equal(F.parseDur('12h'), 720);
  assert.equal(F.parseDur('3d'), 4320);
  assert.equal(F.parseDur('1w'), 10080);
  assert.equal(F.parseDur('2mo'), 86400);
  assert.equal(F.parseDur('1.5h'), 90);
  assert.equal(F.parseDur('garbage'), 0);
  assert.equal(F.parseDur(''), 0);
  assert.equal(F.parseDur('5x'), 0); // unknown unit
});

test('fmtWin: names a window in words parseDur can read straight back', () => {
  // The window label is not just prose: the data and uptime popovers prefill
  // their custom box with it and re-read it on Enter, so a lossy label quietly
  // moves the window. "1.0h" for 61 minutes did exactly that, and the 1y preset
  // was described on its own hover text as "Last 365d".
  const cases = [[45, '45m'], [60, '1h'], [61, '61m'], [62, '62m'], [90, '1.5h'],
                 [120, '2h'], [1439, '1439m'], [1440, '1d'], [1441, '1441m'],
                 [1500, '25h'], [10080, '7d'], [43200, '30d'],
                 [525600, '1y'], [527040, '366d']];
  for (const [m, want] of cases) {
    assert.equal(F.fmtWin(m), want, String(m));
    assert.equal(F.parseDur(want), m, 'round trip ' + want);
  }
});

test('minToTime / timeToMin: round-trip + wrap', () => {
  assert.equal(F.minToTime(0), '00:00');
  assert.equal(F.minToTime(90), '01:30');
  assert.equal(F.minToTime(1440), '00:00'); // wraps a full day
  assert.equal(F.minToTime(-30), '23:30');  // negative wraps
  assert.equal(F.timeToMin('01:30'), 90);
  assert.equal(F.timeToMin(''), 0);
  assert.equal(F.timeToMin('00:00'), 0);
  for (const m of [0, 75, 615, 1439]) assert.equal(F.timeToMin(F.minToTime(m)), m);
});

test('niceStep: rounds up to a 1/2/5 * 10^n step', () => {
  assert.equal(F.niceStep(0), 1);
  assert.equal(F.niceStep(0.8), 1);
  assert.equal(F.niceStep(3), 5);
  assert.equal(F.niceStep(7), 10);
  assert.equal(F.niceStep(45), 50);
  assert.equal(F.niceStep(150), 200);
});

test('hmShade: interpolates hm0 -> down by weight', () => {
  assert.equal(F.hmShade(0), TC.hm0);           // no downtime = base
  assert.equal(F.hmShade(-1), TC.hm0);          // clamp
  assert.equal(F.hmShade(1), 'rgb(255,255,255)'); // full downtime = down
  assert.equal(F.hmShade(0.5), 'rgb(128,128,128)'); // midpoint
  // honors a custom Downtime colour (the new picker mutates TC.down)
  TC.down = '#ff0000';
  assert.equal(F.hmShade(1), 'rgb(255,0,0)');
  TC.down = '#ffffff';
});

test('fmtDur: two largest units, cascading up to years', () => {
  assert.equal(F.fmtDur(0), '0s');
  assert.equal(F.fmtDur(45), '45s');
  assert.equal(F.fmtDur(65), '1m 5s');
  assert.equal(F.fmtDur(3661), '1h 1m');
  assert.equal(F.fmtDur(-5), '0s'); // clamps negative
  assert.equal(F.fmtDur(40 * 3600 + 10 * 60), '1d 16h'); // 40h10m rolls up to days
  assert.equal(F.fmtDur(20 * 86400 + 10 * 3600), '20d 10h');
  assert.equal(F.fmtDur(2 * 2592000 + 5 * 86400), '2mo 5d'); // months are ~30d
  assert.equal(F.fmtDur(31536000 + 3 * 2592000), '1y 3mo'); // years are ~365d
});

// The month/year boundary, where twelve 30-day months fit inside a 365-day year
// with five days to spare: the runtime pill printed "1y 12mo" for the five days
// before every second birthday, and "12mo 4d" for the five days before the first
// one. Those days hold at eleven months rather than claiming the year early.
test('fmtDur: a twelfth month holds at eleven instead of claiming the year', () => {
  const D = 86400;
  const cases = [
    [359 * D, '11mo 29d'],
    [360 * D - 1, '11mo 29d'],
    [360 * D, '11mo 29d'],  // a twelfth whole month, held below the year
    [364 * D, '11mo 29d'],
    [31535999, '11mo 29d'], // one second under 365d - used to be "12mo 4d"
    [365 * D, '1y 0mo'],
    [366 * D, '1y 0mo'],
    [390 * D, '1y 0mo'],    // a year and 25 days: not a whole month more yet
    [396 * D, '1y 1mo'],
    [719 * D, '1y 11mo'],
    [720 * D, '1y 11mo'],
    [725 * D, '1y 11mo'],   // used to be "1y 12mo"
    [729 * D, '1y 11mo'],
    [730 * D, '2y 0mo'],
    [1090 * D, '2y 11mo'],  // used to be "2y 12mo"
    [1095 * D, '3y 0mo'],
  ];
  for (const [s, want] of cases) assert.equal(F.fmtDur(s), want, `fmtDur(${s})`);
  // The general rule the constants have to keep: the smaller of the two units
  // may never have reached the one above it - no 12mo, no 30d, no 24h, no 60m.
  const carry = { mo: 12, d: 30, h: 24, m: 60, s: 60 };
  const lastUnit = s => {
    const parts = [...F.fmtDur(s).matchAll(/(\d+)\s*(mo|[dhms])/g)];
    return parts[parts.length - 1];
  };
  for (let day = 0; day <= 4000; day++) {
    const [, n, u] = lastUnit(day * D);
    assert.ok(+n < carry[u], `fmtDur(${day}d) = ${F.fmtDur(day * D)}`);
  }
  for (let s = 0; s <= 3 * D; s += 997) {
    const [, n, u] = lastUnit(s);
    assert.ok(+n < carry[u], `fmtDur(${s}) = ${F.fmtDur(s)}`);
  }
});

// Shortening the year to twelve 30-day months also removes "1y 12mo", but it
// hands out anniversaries five days early and the error compounds: 720 days
// would read "2y 0mo" ten days before the second year is up, and 1440 days
// "4y 0mo" twenty days before the fourth. Every number this function prints is
// a floor, so the safe direction is behind the calendar, never ahead of it.
test('fmtDur: a duration never reads as further along than it is', () => {
  const D = 86400, UNIT = { y: 365 * D, mo: 30 * D, d: D, h: 3600, m: 60, s: 1 };
  const asSeconds = str => [...str.matchAll(/(\d+)\s*(y|mo|[dhms])/g)]
    .reduce((n, [, v, u]) => n + +v * UNIT[u], 0);
  for (let day = 0; day <= 4000; day++) {
    const s = day * D, out = F.fmtDur(s);
    assert.ok(asSeconds(out) <= s, `fmtDur(${day}d) = "${out}", longer than the duration itself`);
  }
  // the mid-year bands a shorter year would have moved, none of which were ever
  // the "12mo" defect
  assert.equal(F.fmtDur(390 * D), '1y 0mo');    // a year and 25 days
  assert.equal(F.fmtDur(720 * D), '1y 11mo');   // ten days short of two years
  assert.equal(F.fmtDur(1440 * D), '3y 11mo');  // twenty days short of four
});

test('bytesStr: SI units, rounds B/KB, 1dp from MB, rejects non-finite', () => {
  assert.equal(F.bytesStr(0), '0 B');
  assert.equal(F.bytesStr(500), '500 B');
  assert.equal(F.bytesStr(1500), '2 KB');         // KB rounds
  assert.equal(F.bytesStr(1500000), '1.5 MB');    // MB+ gets 1dp
  assert.equal(F.bytesStr(2500000000), '2.5 GB');
  assert.equal(F.bytesStr(999999999), '1.0 GB');  // rolls over instead of "1000.0 MB"
  assert.equal(F.bytesStr(999950), '1.0 MB');     // "1000 KB" boundary rolls over too
  assert.equal(F.bytesStr(999449), '999 KB');     // below the round-up threshold stays put
  assert.equal(F.bytesStr(Infinity), '-');
  assert.equal(F.bytesStr(NaN), '-');
  assert.equal(F.bytesStr('x'), '-');
});

// --- engOf: backend normalizer (used by the runs table + chart series) ---
// engOf is a one-line arrow (no braces), so grab it by regex.
const engFactory = new Function(script.match(/const engOf = [^;]*;/)[0] + '\nreturn { engOf };');
const E = engFactory();

test('engOf: legacy/empty engine reads as ookla', () => {
  assert.equal(E.engOf({}), 'ookla');
  assert.equal(E.engOf({ engine: '' }), 'ookla');
  assert.equal(E.engOf({ engine: 'ookla' }), 'ookla');
  assert.equal(E.engOf({ engine: 'iperf3' }), 'iperf3');
});

// --- iperf3 saved-server picker helpers ---
const IP = new Function('esc', extract('function iperfAddrValid') + '\n' + extract('function hostPortSplit') + '\n'
  + extract('function ipLiteral') + '\n' + extract('function ip4Literal') + '\n' + extract('function iperfRowName') +
  '\nreturn { iperfAddrValid, iperfRowName };')(s => String(s)); // esc stubbed to identity

test('iperfAddrValid: accepts host[:port], rejects empty/flag/whitespace', () => {
  assert.equal(IP.iperfAddrValid('10.0.0.5'), true);
  assert.equal(IP.iperfAddrValid('nas.local:5201'), true);
  assert.equal(IP.iperfAddrValid('  10.0.0.5  '), true); // trimmed before check
  assert.equal(IP.iperfAddrValid(''), false);
  assert.equal(IP.iperfAddrValid('   '), false);
  assert.equal(IP.iperfAddrValid('-R'), false);                // flag-shaped
  assert.equal(IP.iperfAddrValid('host --logfile x'), false);  // whitespace
  assert.equal(IP.iperfAddrValid(null), false);
});

// Nothing between this page and the run refuses an address: the settings store
// leaves it alone on purpose ("the tester's parseIperfServer does that at run
// time"), and /api/iperf/check flattens a parse error and a refused connection
// into the same {reachable:false}, so a typo showed up as a server that would
// not answer while every test failed with "invalid iperf3 server". These are
// parseIperfServer's own verdicts, taken from it directly.
test('iperfAddrValid answers what the tester answers - ports, colons and brackets included', () => {
  for (const a of ['127.0.0.1:5201', '127.0.0.1:65535', 'nas.local', 'host:', 'host:05201', '1.2.3.4.5',
    '2001:db8::1', '[2001:db8::1]', '[2001:db8::1]:5201', 'fe80::1%eth0', '[fe80::1%eth0]:5201',
    '::', '::1', '1:2:3:4:5:6:7:8', '1:2:3:4:5:6:7::', '::ffff:1.2.3.4', '010.1.1.1',
    // Brackets round a dotted quad: odd to type, but netip reads what is inside
    // them and the tester unwraps it to 1.2.3.4, so refusing it here would lock a
    // user out of an address that works. It is the one place a no-colon string
    // reaches ipLiteral at all, and the only thing standing between it and the
    // IPv6 walker - which would score it two groups and condemn it - is that
    // walker's dotted-quad shortcut.
    '[1.2.3.4]'])
    assert.equal(IP.iperfAddrValid(a), true, a + ': the tester takes it, so the editor must');
  for (const a of ['host:abc', '127.0.0.1:99999', '127.0.0.1:0', '127.0.0.1:65536', 'host:-1', 'host: 5201',
    '1.2.3.4:5201:9', ':5201', '[2001:db8::1', '[2001:db8::1]x:5201', '[010.1.1.1]', 'a]b', 'a[b',
    '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7:8::',
    // A host with a colon in it is judged as an IP literal, so every rule that
    // makes one a literal has to hold: a group is hex and at most four digits of
    // it, and an embedded IPv4 tail is a real dotted quad. Drop either rule and
    // the page starts saving addresses netip.ParseAddr refuses.
    'gggg::1', '12345::1', '::1.2.3.999', '[::ffff:256.1.1.1]:5201',
    // '::' may appear once. Twice, the eight groups still add up, so counting
    // them is not enough on its own - netip.ParseAddr refuses a second '::'
    // outright, and without the same refusal here these save from the editor
    // without a murmur and then fail every run with "invalid iperf3 server".
    '1:2:3:4::5:6::7:8', '[1:2:3:4::5:6::7:8]', '[1:2:3:4::5:6::7:8]:5201', '1:2:3:4::5:6::7:8%eth0'])
    assert.equal(IP.iperfAddrValid(a), false, a + ': the tester refuses it, so saving it only buys a failed run');
});

// A zone belongs to IPv6 and to nothing else - netip.ParseAddr says so, and the
// tester asks netip. The check looked for the colon that makes an address IPv6
// anywhere in the WHOLE string, so a colon sitting inside the zone answered for
// one: '1.2.3.4%eth0:5201:9' had its zone cut away unexamined and passed on the
// quad in front of it, saved without a murmur and refused on every run after.
test('iperfAddrValid puts a zone where the tester puts one, and nowhere else', () => {
  for (const a of ['fe80::1%eth0', 'fe80::1%eth0:5201', '[fe80::1%eth0]:5201', 'fe80::1%25eth0'])
    assert.equal(IP.iperfAddrValid(a), true, a + ': a LAN box on a link-local address is a real setup');
  for (const a of ['1.2.3.4%eth0:5201:9', '192.168.1.5%en0:5201:5201', '[1.2.3.4%a:b]', '0.0.0.0%::'])
    assert.equal(IP.iperfAddrValid(a), false, a + ': a zone on an IPv4 address is not an address netip will parse');
  // With no colon left in the host the tester never asks netip at all - this is
  // a host name, odd-looking but its own to resolve - so refusing it here would
  // refuse something the daemon takes.
  assert.equal(IP.iperfAddrValid('10.0.0.5%eth0:5201'), true);
});

// The two sides were drawing "whitespace" from different tables. Go's
// unicode.IsSpace counts U+0085 (NEL) where JavaScript's \s does not, so an
// address carrying one was saved without a murmur and then failed every run
// with "invalid iperf3 server" - the one failure this check exists to prevent.
// JavaScript's \s counts U+FEFF (a byte-order mark, which is what a line
// pasted out of a file often begins with) where Go's did not. Both sides read
// the same table now, and it is the wider of the two.
test('iperfAddrValid counts the invisible characters the tester counts', () => {
  assert.equal(IP.iperfAddrValid('a\u0085b:5201'), false, 'a NEL is whitespace to the tester, so the editor cannot save one');
  assert.equal(IP.iperfAddrValid('a\ufeffb:5201'), false, 'and a byte-order mark is junk inside a host name on both sides');
  assert.equal(IP.iperfAddrValid('nas.local:5201\u0085'), true, 'trailing, it is trimmed by the tester - refusing it would refuse a working address');
  assert.equal(IP.iperfAddrValid('\u0085nas.local:5201'), true);
  assert.equal(IP.iperfAddrValid('\ufeffnas.local:5201'), true);
});

test('iperfRowName: "label · addr", bare addr, or a new-server placeholder, plus the bind source when set', () => {
  assert.equal(IP.iperfRowName({ label: 'Home NAS', addr: '10.0.0.5' }), 'Home NAS<span class="fp-sub"> · 10.0.0.5</span>');
  assert.equal(IP.iperfRowName({ label: '', addr: '10.0.0.5' }), '10.0.0.5');
  assert.match(IP.iperfRowName({ label: '', addr: '' }), /New server/);
  assert.equal(IP.iperfRowName({ label: '', addr: '10.0.0.5', bind: 'eth1' }), '10.0.0.5<span class="fp-sub"> · bind eth1</span>');
});

// --- per-server profile mapping ---
const PS = new Function(extract('function newIperfServer') + '\n' + extract('function mapIperfServer') +
  '\nreturn { newIperfServer, mapIperfServer };')();

test('newIperfServer: fresh server defaults to auto IP, default route, auth off', () => {
  assert.deepEqual(PS.newIperfServer('NAS', '10.0.0.5'),
    { label: 'NAS', addr: '10.0.0.5', orig_addr: '', bind: '', ipver: 'auto', auth: false, username: '', rsa_key: '', pkcs1: false, has_password: false, orig_has_password: false, password: '' });
});

// --- chart line gaps ---
const GS = new Function(extract('function seriesGapSec') + '\nreturn { seriesGapSec };')();

test('seriesGapSec: 3x the median point spacing; Infinity when unknowable', () => {
  const pts = ts => ts.map(t => ({ t }));
  assert.equal(GS.seriesGapSec(pts([0, 5, 10, 15, 20])), 15); // even 5s cadence -> 15s
  assert.equal(GS.seriesGapSec(pts([0, 5, 10, 36010, 36015, 36020])), 15); // one 10h hole doesn't stretch it
  assert.equal(GS.seriesGapSec(pts([7])), Infinity); // a single point has no spacing
  assert.equal(GS.seriesGapSec(pts([])), Infinity);
});

// --- settings form field mapping ---
// Stub $ with a per-id object store so set/getField run without a DOM. A box
// comes with a style, because a 'day' box is sized to its figure as it is filled
// (syncDayBox), and the line under it is one more object in the same store.
const els = {};
const SF = new Function('$', extract('const secOrig') + '\n' + extract('const fieldOrig') + '\n' +
  extract('function setField') + '\n' + extract('function daysShown') + '\n' +
  extract('function fmtExact') + '\n' + extract('function syncDayBox') + '\n' +
  extract('function numOf') + '\n' + extract('function intOf') + '\n' + extract('function getField') +
  '\nreturn { setField, getField, fieldOrig, daysShown, fmtExact, syncDayBox };')(id => els[id] || (els[id] = { style: {} }));

test('set/getField: an unedited min/day field round-trips its exact seconds', () => {
  SF.setField('ret', 'day', 21600);               // CLI-set 6h shows as a quarter day, not 0
  assert.equal(els.ret.value, 0.25);
  assert.equal(SF.getField('ret', 'day'), 21600); // unedited -> exact value back, not 0 = forever
  els.ret.value = '2';                            // edited -> whole days as typed
  assert.equal(SF.getField('ret', 'day'), 2 * 86400);
  SF.setField('spd', 'min', 90);                  // 90s renders as 2 min
  assert.equal(SF.getField('spd', 'min', 60), 90);
  els.spd.value = '5';
  assert.equal(SF.getField('spd', 'min', 60), 300);
});

// Blanking an int field falls back to the SHIPPING DEFAULT, not the minimum:
// the FIELDS fallbacks must equal config.go's defaults. iperf_streams (default
// 8, moved from 1 in 0.60.0) and iperf_omit (default 1) drifted - clearing them
// used to save 1 and 0, the worst measurement and no warm-up. Pins the two that
// moved so they cannot silently drift from the Go defaults again.
// Auth-gated downloads must go through the MARKED fetch (downloadVia), not a
// native <a href> GET - a native GET can't send X-Pingularity-UI, so an expired
// session would get the browser's Basic prompt instead of the SPA login.
test('downloads route through the marked fetch, not native href GETs', () => {
  assert.match(script, /async function downloadVia\(/, 'the marked-fetch download helper exists');
  assert.doesNotMatch(html, /id="logDownload"[^>]*href="api\/logs/, 'log download is not a native href GET');
  assert.doesNotMatch(html, /href="api\/speed\/runs\.csv"/, 'CSV download is not a native href GET');
  assert.match(script, /downloadVia\('api\/export/, 'export uses downloadVia');
  assert.match(script, /downloadVia\('api\/logs/, 'logs use downloadVia');
  assert.match(script, /downloadVia\('api\/speed\/runs\.csv/, 'CSV uses downloadVia');
  // The log download MUST carry the mask state, or "Redact PII" is a lie: a
  // masked view downloads raw PII. Pin the masked param on the click handler.
  assert.match(script, /downloadVia\('api\/logs\?download=1&masked='\+\(logMasked\?1:0\)/,
    'log download honors logMasked (else redaction is bypassed on download)');
});

// downloadVia buffers the body (it must, to route through the marked fetch), so
// it caps the buffer and reports 'toobig' instead of letting a giant backup
// exhaust the browser; the export button surfaces the streaming workaround.
// The download path must not hold the body in the JS heap. It used to
// accumulate chunks into an array behind a 100 MiB cap, which fired during
// NORMAL use: a default install at its own 30-day retention (the shipped 3
// probe targets at 5s, DNS on) exports ~150 MiB, measured through the real
// export handler. The backup an operator takes right before doing something
// risky was the thing that broke, so the ceiling is now a declared-size sanity
// check only, and the browser owns the bytes.
test('downloads let the browser own the bytes, and do not cap the happy path', () => {
  assert.match(script, /const downloadCapBytes = /, 'a declared-size ceiling still exists');
  assert.doesNotMatch(script, /chunks\.push\(value\)/,
    'the body must NOT be accumulated in the JS heap - that is what made a routine export fail');
  assert.match(script, /const b=await r\.blob\(\)/,
    'the response goes straight to a Blob, which the browser can spill to disk');
  const cap = /const downloadCapBytes = ([^;]+);/.exec(script);
  assert.ok(cap, 'the ceiling is a literal we can evaluate');
  const bytes = Function('"use strict";return (' + cap[1] + ')')();
  assert.ok(bytes >= 1024 * 1024 * 1024,
    `the ceiling is ${bytes} bytes; a default install exports ~150 MiB, so anything near that refuses ordinary backups`);
  // Still reported (and still explained) when a server DECLARES something absurd.
  assert.match(script, /return 'toobig'/, 'a declared oversize is still refused');
  assert.match(script, /res==='toobig'/, 'the export handler checks for the oversized signal');
  assert.match(script, /too large to download in the browser/, 'and points to the streaming workaround');
});

test('login overlay sits ABOVE Quick Setup (a 401 mid-setup must not paint behind the dim)', () => {
  const login = html.match(/\.login-overlay\{[^}]*z-index:(\d+)/);
  const qsDlg = html.match(/\.qs\{[^}]*z-index:(\d+)/);
  const qsDim = html.match(/\.qs-dim\{[^}]*z-index:(\d+)/);
  assert.ok(login && qsDlg && qsDim, 'all three modal layers declare a z-index');
  const [lz, dz, mz] = [login, qsDlg, qsDim].map(m => Number(m[1]));
  assert.ok(lz > dz && lz > mz, `login z-index ${lz} must exceed Quick Setup ${dz}/${mz} or the login is unreachable behind it`);
});

test('Quick Setup segment pills are keyboard-operable radios', () => {
  // Both groups are radiogroups whose pills carry role=radio + aria-checked + tabindex.
  assert.match(html, /id="qsSched"[^>]*role="radiogroup"/, 'qsSched is a radiogroup');
  assert.match(html, /id="qsAcc"[^>]*role="radiogroup"/, 'qsAcc is a radiogroup');
  assert.match(html, /<b class="on" role="radio" aria-checked="true" tabindex="0">/, 'checked pill is tabbable + announced');
  assert.match(html, /<b role="radio" aria-checked="false" tabindex="-1">/, 'unchecked pills are roving (tabindex -1)');
  // The keyboard handler moves selection with arrows/Home/End and selects on Space/Enter.
  assert.match(script, /function wireSeg\(/, 'the radiogroup wiring helper exists');
  assert.match(script, /ArrowRight'\|\|e\.key==='ArrowDown'/, 'arrow keys move selection');
  assert.match(script, /e\.key===' '\|\|e\.key==='Enter'/, 'Space/Enter select');
  assert.match(script, /setAttribute\('aria-checked'/, 'aria-checked is kept in sync');
});

test('Quick Setup traps focus and inerts the page behind it', () => {
  assert.match(script, /\$\('qsDlg'\)\.addEventListener\('keydown'[\s\S]*?e\.key!=='Tab'/, 'a Tab focus-trap is bound to the dialog');
  assert.match(script, /_qsInerted=\[\.\.\.document\.body\.children\]\.filter/, 'opening inerts the rest of the page');
  assert.match(script, /_qsInerted\.forEach\(el=>el\.inert=false\)/, 'closing restores exactly what it inerted');
  // Esc must not reach the dialog behind an open (required) login.
  assert.match(script, /if\(!loginOverlay\.hidden\) return;.*login is a required blocker/, 'Esc is suppressed while login is up');
});

test('a 401 during Quick Setup shows an INTERACTIVE login, not a dead one', () => {
  // Structural pins for the two-sided fix of the visible-but-inert deadlock.
  assert.match(script, /loginOverlay\.inert=false;/, 'showLogin must clear its own inert when presenting');
  assert.match(script,
    /_qsInerted=\[\.\.\.document\.body\.children\]\.filter\(el=>el!==\$\('qsDlg'\) && el!==\$\('qsDim'\) && el!==\$\('loginOverlay'\)/,
    'showQuickSetup must exclude the login overlay from what it inerts');

  // Behavioral: replay the exact filter/forEach both functions use over a mock
  // body-child list, in the order that broke before (Quick Setup, THEN a 401).
  // The login overlay must end interactive; the dashboard behind must stay inert.
  const el = (id) => ({ id, inert: false, hidden: ['loginOverlay', 'qsDlg', 'qsDim'].includes(id) });
  const wrap = el('wrap'), login = el('loginOverlay'), qsDim = el('qsDim'), qsDlg = el('qsDlg');
  const body = [wrap, login, qsDim, qsDlg];
  // showQuickSetup(): inert everything except qsDlg/qsDim/loginOverlay.
  body.filter(e => e !== qsDlg && e !== qsDim && e !== login && !e.inert).forEach(e => (e.inert = true));
  // ...a 401 fires -> showLogin(): clear own inert, reveal, inert the rest.
  login.inert = false; login.hidden = false;
  body.filter(e => e !== login && !e.inert).forEach(e => (e.inert = true));
  assert.equal(login.inert, false, 'login must be interactive when raised over Quick Setup');
  assert.equal(wrap.inert, true, 'the dashboard behind must stay inert');
});

// The overlay is the only thing on screen and its Tab cycle was written out by
// hand as the three form controls - which stepped straight over the "Locked
// out?" bubble sitting above the username field. That bubble is the only route
// to recovery a locked-out operator can reach (the same advice on the Access tab
// is behind this overlay), and it was the one thing in the dialog a keyboard
// could not get to. The trap is driven here, not read.
function driveLoginTrap(nodes, activeElement) {
  let handler = null;
  const overlay = { contains: el => nodes.includes(el),
    querySelectorAll: () => nodes,
    addEventListener: (_ev, fn) => { handler = fn; } };
  new Function('loginOverlay', 'document',
    extract("loginOverlay.addEventListener('keydown'") + ');')(overlay, { activeElement });
  const landed = [];
  nodes.forEach(n => { n.focus = () => landed.push(n.name); });
  return { press: (key, shiftKey) => { let defaulted = false;
    handler({ key, shiftKey, preventDefault: () => { defaulted = true; } });
    return { landed: landed.pop(), defaulted }; } };
}
const trapNode = name => ({ name, tabIndex: 0, disabled: false, offsetParent: { tag: 'DIV' } });

test('the login overlay cycles through the locked-out hint, not around it', () => {
  const info = trapNode('loginResetInfo'), user = trapNode('loginUser'),
    pass = trapNode('loginPass'), submit = trapNode('submit');
  const nodes = [info, user, pass, submit];   // DOM order inside the overlay

  assert.equal(driveLoginTrap(nodes, submit).press('Tab', false).landed, 'loginResetInfo',
    'Tab off Sign in wrapped to the username box, so the reset-auth hint was skipped every time round');
  assert.equal(driveLoginTrap(nodes, info).press('Tab', true).landed, 'submit',
    'and Shift+Tab off the hint has to reach Sign in, or the cycle only works one way');
  // In between, the trap keeps out of the way: the browser's own Tab order is
  // right for every step that is not a wrap.
  assert.equal(driveLoginTrap(nodes, user).press('Tab', false).defaulted, false,
    'the trap must only intercept the ends of the cycle');
  // A control that is not there - the overlay hides nothing today, but the
  // filter is what keeps a hidden or disabled one out of the cycle.
  const gone = trapNode('hidden'); gone.offsetParent = null;
  const off = trapNode('disabled'); off.disabled = true;
  assert.equal(driveLoginTrap([info, user, pass, submit, gone, off], submit).press('Tab', false).landed,
    'loginResetInfo', 'an unfocusable control must not become the end of the cycle');
  // Focus can be outside the overlay entirely - the 401 that raised it landed
  // while the keyboard was somewhere on the page behind - and the first Tab has
  // to pull it in rather than walk the inert page.
  assert.equal(driveLoginTrap(nodes, { name: 'somewhere else' }).press('Tab', false).landed, 'loginResetInfo',
    'a Tab pressed from outside the overlay has to come into it');
  assert.equal(driveLoginTrap(nodes, { name: 'somewhere else' }).press('Tab', true).landed, 'submit',
    'and so does a Shift+Tab');
  // Nothing focusable at all is not a crash: the handler runs on every Tab, and
  // a throw here would take the keystroke - and the trap - down with it.
  assert.doesNotThrow(() => driveLoginTrap([], { name: 'nowhere' }).press('Tab', false),
    'an overlay with nothing to focus must let the Tab through, not throw on every press');
  // Reached only because it is IN the overlay and carries a tabindex - the
  // markup is half the fix.
  const box = html.slice(html.indexOf('<div class="login-overlay"'));
  const iInfo = box.indexOf('id="loginResetInfo"'), iUser = box.indexOf('id="loginUser"');
  assert.ok(iInfo >= 0 && iUser >= 0, 'test set-up: both controls are inside the overlay');
  assert.ok(iInfo < iUser, 'the hint comes before the username field, which is why the cycle has to wrap onto it');
  assert.match(box.slice(iInfo - 60, iInfo), /tabindex="0"/, 'and it is only reachable at all because it is tabbable');
});

// Hiding the overlay blurs the form inside it and the keyboard lands on <body>.
// A 401 arrives wherever the session happens to expire - a field in the open
// drawer included - so signing back in dumped the reader at the top of the
// document, out of the drawer they were editing.
function driveLoginFocus(previously, found) {
  const pageBody = { tag: 'BODY', children: [] };
  const doc = { body: pageBody, activeElement: previously || pageBody,
    querySelector: sel => found[sel] || null };
  const overlay = { hidden: true, inert: false };
  const api = new Function('document', 'loginOverlay', 'focusMark', '$', 'setTimeout',
    'let _loginInerted=[];\n'
    + extract('function showLogin') + '\n' + extract('function hideLogin') + '\n'
    + 'return { showLogin, hideLogin };')(
      doc, overlay,
      // the page's own locator, so what is stashed is what refocus would look up
      new Function('document', 'window', extract('function focusMark') + '\nreturn focusMark;')(doc, {}),
      () => ({ focus() {} }), () => {});
  return { doc, overlay, ...api };
}

test('signing in puts the keyboard back where the overlay found it', () => {
  const field = { tagName: 'INPUT', id: 'setWebhook', focus() { seen.doc.activeElement = field; } };
  const seen = driveLoginFocus(field, { '#setWebhook': field });
  seen.showLogin();
  seen.doc.activeElement = seen.doc.body;   // the form inside the overlay held it, and the overlay is going away
  seen.hideLogin();
  assert.equal(seen.doc.activeElement, field,
    'the session expired over an open drawer and signing back in threw the reader to the top of the page');

  // A page that came up asking for a password has nothing to go back to, and the
  // fresh-page tab order is the right one - it must not invent a destination.
  const cold = driveLoginFocus(null, {});
  cold.showLogin();
  cold.hideLogin();
  assert.equal(cold.doc.activeElement, cold.doc.body, 'nothing had focus, so nothing is restored');

  // The control can be gone by the time the sign-in lands (the reload behind the
  // overlay redraws the form); missing it must not throw on the way out.
  const stale = driveLoginFocus({ tagName: 'INPUT', id: 'setWebhook' }, {});
  stale.showLogin();
  stale.hideLogin();
  assert.equal(stale.overlay.hidden, true, 'a mark that no longer resolves still leaves the overlay down');
});

test('log and CSV downloads surface an oversized result instead of failing silently (#5)', () => {
  assert.match(script, /function flashStatus\(/, 'a status-toast helper exists');
  assert.match(script, /function flashStatus\(msg\)\{[\s\S]{0,140}undoToast/, 'flashStatus writes the role=status toast');
  assert.match(script, /This CSV is too large to download/, 'CSV handler messages on toobig (was silent)');
  assert.match(script, /These logs are too large to download/, 'log handler messages on toobig (was silent)');
  // the no-stream fallback also refuses an over-cap declared size instead of buffering blindly
  assert.match(script, /Content-Length[\s\S]{0,80}downloadCapBytes[\s\S]{0,40}return 'toobig'/, 'blob fallback caps via Content-Length');
});

// role="button" on an <a> announces a button but only gets Enter for free -
// Space activation is native <button> behavior that ARIA does not add, and the
// click handlers listen for clicks only. Native buttons give Space AND Enter
// through the browser's own click synthesis, and with no href there is no
// native navigation left to regress the marked-fetch download paths.
test('download controls are native buttons: Space activates, Enter still works', () => {
  assert.match(html, /<button[^>]*id="logDownload"[^>]*type="button"/, 'log download is a native button');
  assert.match(html, /<button[^>]*id="csvDownload"[^>]*type="button"/, 'CSV download is a native button');
  assert.doesNotMatch(html, /<a[^>]*id="logDownload"/, 'no anchor faking a button for the log download');
  assert.doesNotMatch(html, /<a[^>]*id="csvDownload"/, 'no anchor faking a button for the CSV download');
  assert.doesNotMatch(html, /id="logDownload"[^>]*href=/, 'no href on the log control - nothing to navigate');
  assert.doesNotMatch(html, /id="csvDownload"[^>]*href=/, 'no href on the CSV control - nothing to navigate');
  // The same click handlers still drive the marked fetch, so keyboard
  // activation (both keys) reaches downloadVia exactly like a pointer click.
  assert.match(script, /\$\('logDownload'\)\.addEventListener\('click'/, 'log click handler intact');
  assert.match(script, /\$\('csvDownload'\)\.addEventListener\('click'/, 'CSV click handler intact');
});

test('log download never carries a navigable api/logs href - no Basic-prompt bypass (#6)', () => {
  assert.doesNotMatch(html, /id="logDownload"[^>]*href="api\/logs/, 'initial markup has no native api/logs href');
  assert.doesNotMatch(script, /setAttribute\('href'\s*,\s*'api\/logs/, 'no runtime code sets a native api/logs href');
  assert.doesNotMatch(script, /updateLogDownload/, 'the href-setting helper is gone (middle-click/save-as cannot bypass the marked fetch)');
});

test('Quick Setup update checkbox is named and errors are announced (#8)', () => {
  assert.match(html, /id="qsUpd"[^>]*aria-label="Check for updates"/, 'update checkbox has an accessible name');
  assert.match(html, /id="qsErr"[^>]*role="alert"/, 'the async error element is a live region');
});

test('int-field fallbacks match the shipping defaults (streams=8, omit=1)', () => {
  const streams = html.match(/\['setIperfStreams','iperf_streams','int',(\d+)\]/);
  const omit = html.match(/\['setIperfOmit','iperf_omit','int',(\d+)\]/);
  assert.ok(streams, 'iperf_streams FIELDS entry present');
  assert.equal(streams[1], '8', 'blank Parallel streams must fall back to 8 (config.go IperfStreams), not the minimum 1');
  assert.ok(omit, 'iperf_omit FIELDS entry present');
  assert.equal(omit[1], '1', 'blank warm-up (omit) must fall back to 1 (config.go IperfOmit), not 0');
});

test('iperf3 window and MSS fields tell the truth about the host', () => {
  // The input still offers what iperf3 accepts (settings.MaxIperfWindow, 64 MB) -
  // a tuned kernel can use it - but the kernel grants far less untuned, and iperf3
  // refuses the run rather than shrinking, so the tip names the sysctl that decides.
  assert.match(html, /<input type="number" id="setIperfWindow" min="0" max="65536" step="1">/, 'window input offers the full -w range');
  const winTip = html.match(/Window size\s*<span class="info"[^>]*data-tip="([^"]*)"/);
  assert.ok(winTip, 'window tip present');
  assert.match(winTip[1], /kern\.ipc\.maxsockbuf/, 'window tip names the macOS sysctl that caps it');
  assert.match(winTip[1], /net\.core\.rmem_max and wmem_max/, 'window tip names the Linux sysctls');
  // MSS cannot be set on macOS or Windows (the daemon drops a saved value there and
  // says so once), and the tip must not offer it as if it worked everywhere.
  const mssTip = html.match(/Max segment size\s*<span class="info"[^>]*data-tip="([^"]*)"/);
  assert.ok(mssTip, 'MSS tip present');
  assert.match(mssTip[1], /macOS and Windows cannot set it/, 'MSS tip says where the knob does nothing');
});

test('getField int: a typed 0 is a value, not the fallback', () => {
  els.retries = { value: '0' };
  assert.equal(SF.getField('retries', 'int', 1), 0);
  els.retries.value = '';
  assert.equal(SF.getField('retries', 'int', 1), 1); // only an unparsable input falls back
});

test('mapIperfServer: carries path+auth, never echoes a password, fills has_password', () => {
  const got = PS.mapIperfServer({ label: 'VPS', addr: 'vps:5201', bind: '10.0.0.1', ipver: '6',
    auth: true, username: 'bob', rsa_key: 'KEY', pkcs1: true, has_password: true });
  assert.equal(got.password, '');        // GET never returns the secret
  assert.equal(got.has_password, true);  // only the flag
  assert.equal(got.pkcs1, true);         // legacy-padding flag carried through
  assert.equal(got.orig_addr, 'vps:5201'); // stored key, so a rename can warn about the orphaned password
  assert.equal(got.ipver, '6');
  assert.equal(got.bind, '10.0.0.1');
  assert.equal(got.auth, true);
  // A server with no IP version pinned defaults to auto.
  assert.equal(PS.mapIperfServer({ addr: 'h' }).ipver, 'auto');
});

// --- schedule coverage grid: must mirror settings.windowActive exactly ---

const gridOn = g => g.reduce((n, d) => { for (let m = 0; m < 1440; m++) n += d[m]; return n; }, 0);

test('covGrid: [start,end) day range, exclusive end', () => {
  const g = F.covGrid([{ days: '0100000', start: 480, end: 1080 }]); // Mon 08:00-18:00
  assert.equal(g[1][479], 0);
  assert.equal(g[1][480], 1);
  assert.equal(g[1][1079], 1);
  assert.equal(g[1][1080], 0);
  assert.equal(g[0][480], 0); // other days untouched
  assert.equal(gridOn(g), 600);
});

test('covGrid: equal times cover the whole selected day', () => {
  const g = F.covGrid([{ days: '0000001', start: 300, end: 300 }]); // Sat all day
  assert.equal(gridOn(g), 1440);
  assert.equal(g[6][0], 1);
  assert.equal(g[6][1439], 1);
});

test('covGrid: start>end wraps into the NEXT morning, even an unticked day', () => {
  const g = F.covGrid([{ days: '0000010', start: 1320, end: 360 }]); // Fri 22:00-06:00
  assert.equal(g[5][1319], 0);
  assert.equal(g[5][1320], 1); // Fri tail
  assert.equal(g[5][1439], 1);
  assert.equal(g[6][0], 1);    // Sat morning owned by Friday's window
  assert.equal(g[6][359], 1);
  assert.equal(g[6][360], 0);
  assert.equal(gridOn(g), 480);
});

test('covGrid: Sat wrap lands on Sun (week is circular)', () => {
  const g = F.covGrid([{ days: '0000001', start: 1380, end: 60 }]); // Sat 23:00-01:00
  assert.equal(g[6][1380], 1);
  assert.equal(g[0][59], 1);
  assert.equal(g[0][60], 0);
});

test('covStats: multi-window 24/7 is exact coverage (the old single-row check missed this)', () => {
  const st = F.covStats(F.covGrid([
    { days: '0111110', start: 0, end: 0 },   // weekdays all day
    { days: '1000001', start: 0, end: 0 },   // weekend all day
  ]));
  assert.equal(st.pct, 100);
  assert.equal(st.gap, null);
});

test('covStats: longest gap is measured across the Sat->Sun week boundary', () => {
  const st = F.covStats(F.covGrid([{ days: '0111110', start: 480, end: 1080 }])); // Mon-Fri 08-18
  assert.equal(st.gap.from, 'Fri 18:00');
  assert.equal(st.gap.to, 'Mon 08:00');
  assert.equal(st.gap.mins, 62 * 60); // Fri 18:00 -> Mon 08:00
  assert.equal(st.pct, Math.round(5 * 600 / 10080 * 100));
});

test('covStats: no windows means 0% with a week-long gap', () => {
  const st = F.covStats(F.covGrid([]));
  assert.equal(st.pct, 0);
  assert.equal(st.gap.mins, 10080);
});

test('covStats: exact minute count rides along (rounded pct lies at the edges)', () => {
  // 30 ON minutes/week rounds to 0% - the exact count is what "never on" must key off
  const tiny = F.covStats(F.covGrid([{ days: '0100000', start: 480, end: 510 }]));
  assert.equal(tiny.on, 30);
  assert.equal(tiny.pct, 0);
  assert.notEqual(tiny.gap, null);
  // a 50-min real gap rounds to 100% - the warning gate must key off gap, not pct
  const near = F.covStats(F.covGrid([
    { days: '1111110', start: 0, end: 0 },
    { days: '0000001', start: 50, end: 0 }, // Sat 00:50 -> wraps to Sun 00:00
  ]));
  assert.equal(near.on, 10030);
  assert.equal(near.pct, 100);       // the lie
  assert.equal(near.gap.mins, 50);   // the truth
  assert.equal(near.gap.from, 'Sat 00:00');
  assert.equal(near.gap.to, 'Sat 00:50');
});

// --- log viewer cursor merge rule ---
const LG = new Function(extract('function logMerge') + '\nreturn { logMerge };')();

test('logMerge: a delta appends, an empty delta skips, anything else replaces', () => {
  const E = 'r1';
  // The steady state: cursor sent, nothing new since. No repaint at all.
  assert.equal(LG.logMerge({ epoch: E, lines: [] }, true, E, true), 'skip');
  assert.equal(LG.logMerge({ epoch: E, lines: [], dropped: 0 }, true, E, true), 'skip');
  // New lines, or an eviction to mark, append onto what is already rendered.
  assert.equal(LG.logMerge({ epoch: E, lines: [{ raw: 'a' }] }, true, E, true), 'append');
  assert.equal(LG.logMerge({ epoch: E, lines: [], dropped: 12 }, true, E, true), 'append');
  // No cursor was sent (first load, or a POST): full window.
  assert.equal(LG.logMerge({ epoch: E, lines: [{ raw: 'a' }] }, false, E, true), 'replace');
  // Nothing has been painted yet (first load, or a view emptied by Clear that is
  // showing the placeholder): there is nothing to append to.
  assert.equal(LG.logMerge({ epoch: E, lines: [{ raw: 'a' }] }, true, E, false), 'replace');
  assert.equal(LG.logMerge({ epoch: E, lines: [], dropped: 3 }, true, E, false), 'replace');
  // The daemon restarted: sequences restart at 0, so this response is a tail from
  // a different ring and must NOT be spliced onto the lines already on screen.
  assert.equal(LG.logMerge({ epoch: 'r2', lines: [{ raw: 'a' }] }, true, E, true), 'replace');
  assert.equal(LG.logMerge({ epoch: 'r2', lines: [] }, true, E, true), 'replace');
  // A server with no ring wired up reports no epoch; never append to that either.
  assert.equal(LG.logMerge({ lines: [{ raw: 'a' }] }, true, E, true), 'replace');
});

// --- downtime heatmap: the grid must not outrun the data it fetched ----------
// refreshHeatmap asks for days=366 - the cap web.go enforces - so the oldest
// answerable local date is today-366. The grid starts at the Sunday on or
// before today-365 to keep the week columns aligned, which reaches up to 5
// days further back: cells no response can ever describe. With no row, a cell
// drew as the identical clean fully-observed square - the exact false-clean
// disclosure failure the observation tooltip exists to prevent. This drives
// the REAL drawHeatmap with a frozen clock and stub DOM.
// `tip` stands in for #hmTip, which drawHeatmap now touches; pass one in to read
// back what the rebuild did to it (see the rebuild test below).
function driveHeatmap(rows, todayMs, tip = { hidden: true }) {
  const defs = extract('function _rgb') + '\n' + extract('function hmShade') + '\n'
    + extract('const fmtDur') + '\n'
    + script.match(/const fmtLocalDate = [^;]*;/)[0] + '\n'
    + script.match(/const hmLevel = [^;]*;/)[0] + '\n'
    + script.match(/const HM_W=[^;]*;/)[0] + '\n'
    + extract('function drawHeatmap')
    + '\nfunction focusMark(){ return null; } function refocus(){}';
  const cells = [];
  const grid = { innerHTML: '', style: {}, appendChild: c => cells.push(c), contains: () => false };
  const doc = { activeElement: null,
    createElement: () => ({ className: '', style: {}, dataset: {}, attrs: {},
    classList: { add() {} }, setAttribute(k, v) { this.attrs[k] = v; } }) };
  class FrozenDate extends Date { constructor(...a) { a.length ? super(...a) : super(todayMs); } }
  new Function('ROWS', '$', 'document', 'Date', 'TC',
    'let hmData = ROWS, outageSelDay = null;\n' + defs + '\ndrawHeatmap();')(
    rows, id => (id === 'hmTip' ? tip : grid), doc, FrozenDate, { hm0: '#000000', down: '#ffffff' });
  return cells;
}

test('heatmap: cells older than the API window are padding, not clean days', () => {
  // 2 Aug 2026 is a Sunday: today-365 lands on a Saturday, so the Sunday
  // alignment reaches 5 days - the worst case - past the oldest fetchable day.
  const cells = driveHeatmap(
    [{ date: '2026-07-15', outages: 1, downtime_s: 60, window_s: 86400, observed_s: 86400 }],
    new Date(2026, 7, 2, 12, 0).getTime());
  assert.equal(cells.length, 372); // Sun 27 Jul 2025 .. Sun 2 Aug 2026
  for (let i = 0; i < 5; i++) {
    assert.equal(cells[i].style.visibility, 'hidden',
      `cell ${i} predates the fetched window: with no row it draws as a clean fully-observed day`);
  }
  // The oldest day the API can answer for, and everything after it, draws.
  assert.notEqual(cells[5].style.visibility, 'hidden');
  // Sanity for the harness itself: a real day still renders its disclosure.
  assert.ok(cells.some(c => /2026-07-15: 1 outage/.test(c.dataset.tip || '')),
    'the outage day lost its tooltip - the drive is not rendering real cells');
});

test('heatmap: a Sunday-aligned year needs no padding at all', () => {
  // 27 Jul 2026 is a Monday: today-365 is a Sunday, the grid starts exactly
  // there, and every cell is inside the fetched window.
  const cells = driveHeatmap([], new Date(2026, 6, 27, 12, 0).getTime());
  assert.equal(cells.length, 366);
  assert.ok(cells.every(c => c.style.visibility !== 'hidden'));
});

// The grid rebuilds itself out from under whatever the tooltip is showing: the
// 60s poll repaints it (refreshHeatmap -> drawHeatmap) and clicking an outage
// cell calls drawHeatmap straight from the click handler. The rebuild is an
// innerHTML='' over #heatmap, which deletes the cell the tooltip describes, and
// on the keyboard path the cell that holds focus with it. Nothing else can be counted on
// to take the tooltip down afterwards: mouseleave waits for the pointer to leave
// the grid, focusout waits for focus to leave a cell that is being deleted rather
// than blurred, and the Escape branch fires only while activeElement is still
// inside #heatmap. Left up, it states the old day over a grid that has moved on.
// So the rebuild takes it down itself, which costs nothing when nothing is up.
test('heatmap: a rebuild takes the tooltip down with the cells it describes', () => {
  const tip = { hidden: false }; // as a hover- or focus-raised tooltip leaves it
  driveHeatmap([{ date: '2026-07-15', outages: 1, downtime_s: 60, window_s: 86400, observed_s: 86400 }],
    new Date(2026, 6, 27, 12, 0).getTime(), tip);
  assert.equal(tip.hidden, true,
    'the tooltip outlived the cell it was describing: the next repaint leaves the previous day\'s text over a new grid');
});

// A date the response omits is not a date the response vouches for.
// Store.Clear("downtime") (internal/store/store.go) drops the events and pauses
// tables outright while first_seen_ts survives in `settings` (monitoringSince
// reads it back), and outage retention prunes old events the same way - so after
// "Delete downtime" or a retention roll-off, DowntimeByDay emits nothing for
// those days, which is exactly what it emits for a genuinely clean one. The UI
// cannot tell the two apart from a missing row, so the label may only describe
// the RECORD it was handed, never the day.
test('heatmap: a day with no row claims no more than the response recorded', () => {
  const cells = driveHeatmap(
    [{ date: '2026-07-15', outages: 1, downtime_s: 60, window_s: 86400, observed_s: 86400 }],
    new Date(2026, 6, 27, 12, 0).getTime()); // Monday: no padding, every cell is real
  const tips = cells.map(c => c.dataset.tip).filter(Boolean);
  assert.equal(tips.length, 366, 'every in-window cell is labelled');
  const unbacked = tips.filter(t => !/^2026-07-15:/.test(t));
  assert.equal(unbacked.length, 365, 'one row in, 365 dates the response says nothing about');
  assert.ok(unbacked.every(t => / no outages recorded$/.test(t)),
    'a date with no row is described by what was recorded for it: ' + unbacked.find(t => !/ no outages recorded$/.test(t)));
  assert.ok(!tips.some(t => /: no outages$/.test(t)),
    '"no outages" is a claim about the day, which a missing row cannot support');
  // "no recorded outages" reads as a claim about the outages (the ones nobody
  // wrote down) rather than about the records, so it is not the softer wording.
  assert.ok(!tips.some(t => /no recorded outages/.test(t)),
    'the hedge belongs on the record, not on the outages');
  // The accessible name is built from the same string, so a screen reader hears
  // the same hedge the tooltip shows.
  const ax = cells.map(c => c.attrs['aria-label']).filter(Boolean);
  assert.equal(ax.length, 366);
  assert.ok(ax.some(a => / no outages recorded$/.test(a)) && !ax.some(a => /: no outages$/.test(a)),
    'the accessible name still makes the bare claim');
});

// withTimeZone runs fn with the process's local time in `zone`, then puts the zone back.
// It puts it back by name rather than by deleting TZ: on Windows, Node keeps using the
// last zone it was given after TZ is deleted, and every later test that reads the local
// clock ran four hours off in Havana time.
function withTimeZone(zone, fn) {
  const tz = process.env.TZ, before = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    process.env.TZ = zone;
    return fn();
  } finally {
    process.env.TZ = before;
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
    assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, before, `the local time zone was not put back after ${zone}`);
  }
}

// TODAY'S SQUARE IS DRAWN WHERE THE CLOCKS GO FORWARD AT MIDNIGHT. Santiago puts its clocks
// forward at local midnight in September and Havana in March, so that day starts at 01:00.
// The grid stepped a date on from midnight one day at a time: the step onto that day landed
// on 01:00, every date after it kept the hour, and the last one compared later than today's
// midnight - so today's square was left off, for months after each change.
test('heatmap: today’s square is drawn in zones whose clocks go forward at midnight', () => {
  for (const [zone, shift, key] of [['America/Santiago', [2025, 8, 7], '2025-09-07'], ['America/Havana', [2026, 2, 8], '2026-03-08']]) {
    withTimeZone(zone, () => {
      assert.equal(new Date(...shift, 0, 0).getHours(), 1, `${zone} no longer shifts at local midnight - pick a zone that does`);
      // Sunday 2 Aug 2026: the grid runs from Sunday 27 Jul 2025 and crosses the shift.
      const cells = driveHeatmap([], new Date(2026, 7, 2, 12, 0).getTime());
      assert.equal(cells.length, 372, `${zone}: Sun 27 Jul 2025 .. Sun 2 Aug 2026 is 372 squares`);
      const days = cells.map(c => (c.dataset.tip || '').split(':')[0]).filter(Boolean);
      assert.equal(days[days.length - 1], '2026-08-02', `${zone}: the last square is not today`);
      assert.equal(days.filter(d => d === key).length, 1, `${zone}: the day the clocks go forward is not drawn exactly once`);
      assert.equal(new Set(days).size, days.length, `${zone}: a day is drawn twice`);
    });
  }
});

// --- heatmap: the days a multi-day outage spans but did not start on ----------
// The backend prorates an outage's downtime onto every local day it covered but
// counts the outage itself only on the day it BEGAN (store.go DowntimeByDay). So
// the middle of a Mon 23:00 -> Wed 01:00 outage is a shaded, clickable day whose
// outages count is 0 and which holds no event of its own: the locator, which
// matched event dates against the day, found nothing and the click silently did
// nothing. Continuation days now resolve to the outage ENCLOSING them rather than
// being made inert - the alternative cannot be expressed from the heatmap payload
// anyway, since the RECOVERY day is also outages=0 and its click has always worked.
const HM = new Function(extract('function hmDayRange') + '\n' + extract('function hmScanDay')
  + '\nreturn { hmDayRange, hmScanDay };')();
const jul = (d, h, mi = 0) => Math.floor(new Date(2026, 6, d, h, mi).getTime() / 1000);
const scan = (evs, day, off = 0, st = { up: null, upTs: 0 }) => {
  const [from, to] = HM.hmDayRange(day);
  return HM.hmScanDay(evs, off, from, to, st);
};

test('hmDayRange: local midnight to local midnight, taken from the date parts', () => {
  assert.deepEqual(HM.hmDayRange('2026-07-14'), [jul(14, 0), jul(15, 0)]);
  // Month end: day+1 rolls the month over rather than adding 86400 seconds, which
  // is also what keeps a 23h/25h DST day exactly one local day wide.
  assert.deepEqual(HM.hmDayRange('2026-07-31'),
    [jul(31, 0), Math.floor(new Date(2026, 7, 1).getTime() / 1000)]);
  // From the parts, never from the string: "2026-07-14" parses as UTC, which would
  // slide the window off the local days the backend bucketed by (heatmap?tz=...).
  // A UTC test runner cannot tell the two apart, so the construction is pinned.
  assert.match(extract('function hmDayRange'), /new Date\(p\[0\],p\[1\]-1,p\[2\]\)/);
});

test('heatmap locator: a day inside a multi-day outage resolves to that outage', () => {
  // Newest-first, exactly as /api/events returns them.
  const evs = [{ ts: jul(15, 1), type: 'up', has_duration: true, duration_s: 7200 },
    { ts: jul(13, 23), type: 'down' }];
  // Tuesday: prorated downtime, no event of its own -> the recovery that closed it.
  assert.deepEqual(scan(evs, '2026-07-14'), { idx: 0, ts: jul(15, 1), done: true });
  // The days that DO hold an event are untouched - each still pins to its own row.
  assert.deepEqual(scan(evs, '2026-07-13'), { idx: 1, ts: jul(13, 23), done: true });
  assert.deepEqual(scan(evs, '2026-07-15'), { idx: 0, ts: jul(15, 1), done: true });
  // A day AFTER the outage closed encloses nothing - it must not borrow a row.
  assert.deepEqual(scan(evs, '2026-07-16'), { idx: -1, ts: 0, done: true });

  // Still running: no recovery row exists yet, so the day pins to the 'down'.
  assert.deepEqual(scan([{ ts: jul(13, 23), type: 'down' }], '2026-07-14'),
    { idx: 0, ts: jul(13, 23), done: true });

  // A monitor restart re-detects an outage, leaving an extra 'down' inside it, and
  // later outages sit above it. Walking newest-first, the recovery that pairs with
  // a 'down' is the last 'up' SEEN - which is what survives both.
  const messy = [{ ts: jul(20, 8), type: 'up' }, { ts: jul(20, 7), type: 'down' },
    { ts: jul(16, 12), type: 'up' }, { ts: jul(15, 9), type: 'down' },
    { ts: jul(13, 23), type: 'down' }];
  assert.deepEqual(scan(messy, '2026-07-14'), { idx: 2, ts: jul(16, 12), done: true });
});

test('heatmap locator: the walk survives the 1000-event page boundary', () => {
  // The recovery is on one page and the 'down' that opened the outage on the next,
  // so pairing them at all depends on the carried state.
  const st = { up: null, upTs: 0 };
  const first = scan([{ ts: jul(15, 1), type: 'up' }], '2026-07-14', 0, st);
  assert.deepEqual(first, { idx: -1, ts: 0, done: false }, 'a page that settles nothing must keep paging');
  const second = scan([{ ts: jul(13, 23), type: 'down' }], '2026-07-14', 1000, st);
  assert.deepEqual(second, { idx: 0, ts: jul(15, 1), done: true }, 'the recovery index is global, not page-local');
});

// The locator is only worth anything wired up: this drives the REAL click handler
// out of index.html and checks it pages to the row AND that the row highlights.
function driveHeatmapClick(day, events) {
  let handler = null;
  const fetched = [];
  const els = { heatmap: { addEventListener: (_ev, fn) => { handler = fn; } },
    events: { querySelector: () => null } };
  const fget = async url => { fetched.push(url);
    const off = +/offset=(\d+)/.exec(url)[1];
    return { json: async () => ({ events: off ? [] : events }) }; };
  const api = new Function('$', 'fget', 'drawHeatmap', 'setOutagesOpen', 'loadOutages',
    'let outageSelDay=null, outageSelTs=0, outagesPage=1, outagesPerPage=10;\n'
    + script.match(/const fmtLocalDate = [^;]*;/)[0] + '\n'
    + extract('function hmDayRange') + '\n'
    + extract('function hmScanDay') + '\n'
    + extract('function evHighlighted') + '\n'
    // The grid is redrawn under the activated cell, so the handler puts the
    // keyboard back afterwards; the restoring itself is driven in the browser.
    + 'function focusMark(){ return null; } function refocus(){}\n'
    + extract("$('heatmap').addEventListener('click'") + ');\n'
    + 'return { evHighlighted, state: () => ({ outageSelDay, outageSelTs, outagesPage }) };')(
    id => els[id], fget, () => {}, () => {}, async () => {});
  const cell = { dataset: { day } };
  return { api, fetched, click: () => handler({ target: { closest: () => cell } }) };
}

test('heatmap click: a continuation day pages to its outage and highlights the row', async () => {
  // 24 newer events sit above the outage, so its recovery is the 25th row - page 3
  // at 10 per page. Nothing here is a same-day match, so only the enclosing-outage
  // path can find it.
  const events = [];
  for (let i = 0; i < 12; i++) {
    events.push({ ts: jul(20, 12) - i * 200, type: 'up', has_duration: true, duration_s: 60 });
    events.push({ ts: jul(20, 12) - i * 200 - 100, type: 'down' });
  }
  const up = { ts: jul(15, 1), type: 'up', has_duration: true, duration_s: 7200 };
  const down = { ts: jul(13, 23), type: 'down' };
  events.push(up, down);

  const { api, fetched, click } = driveHeatmapClick('2026-07-14', events);
  await click();
  const st = api.state();
  assert.equal(st.outageSelDay, '2026-07-14', 'the day is still pinned');
  assert.equal(st.outagesPage, 3,
    'the table stayed on page 1: the click promised events and produced none');
  assert.equal(st.outageSelTs, up.ts, 'the day resolved to no row at all');
  assert.equal(api.evHighlighted(up), true, 'the enclosing outage must be the highlighted row');
  assert.equal(api.evHighlighted(events[0]), false, 'an unrelated outage must not light up');
  assert.equal(api.evHighlighted(down), false,
    "the outage's opening 'down' is dated outside the day and is not its identity row");
  assert.equal(fetched.length, 1, 'one page of events is enough to locate this');

  // Re-clicking the same cell unpins it - and takes the mapped row with it,
  // otherwise the highlight outlives the pin.
  await click();
  assert.equal(api.state().outageSelDay, null);
  assert.equal(api.state().outageSelTs, 0);
  assert.equal(api.evHighlighted(up), false);
});

test('heatmap: a day that only continues an earlier outage says so, and stays clickable', () => {
  const cells = driveHeatmap(
    [{ date: '2026-07-14', outages: 0, downtime_s: 86400, window_s: 86400, observed_s: 86400 }],
    new Date(2026, 7, 2, 12, 0).getTime());
  const c = cells.find(x => (x.dataset.tip || '').startsWith('2026-07-14'));
  assert.ok(c, 'the continuation day drew no cell at all');
  assert.ok(!/outage\(s\)/.test(c.dataset.tip),
    'a day that was offline end to end reads "0 outage(s)": ' + c.dataset.tip);
  assert.match(c.dataset.tip, /down, from an outage that began earlier/);
  // Still interactive: its click now resolves to the outage that encloses it.
  assert.equal(c.dataset.day, '2026-07-14');
  assert.equal(c.attrs.role, 'button');
  assert.match(c.attrs['aria-label'], /Activate to view events\./);
});

// --- heatmap tooltip: the keyboard has to be able to read it too ---------------
// drawHeatmap makes the outage days focusable (tabIndex + role=button) and they
// answer Enter/Space, but the tooltip delegation listened for mouse and touch
// only, so tabbing onto one of those cells showed nothing at all. The observation
// gap ("not monitored", "monitored X of Y") is stated in the label and nowhere
// else - the fill deliberately does not encode it - and drawHeatmap builds the
// cell's aria-label out of that same string, so a screen reader had it on focus
// already. What had no route to it was the SIGHTED keyboard user, left with the
// fill.
//
// The block is an IIFE over $('heatmap')/$('hmTip'), so it is run here against
// stub elements that record their listeners: this drives the REAL handlers rather
// than pattern-matching the source.
function heatmapTip() {
  const start = script.indexOf("(function(){\n  const hm=$('heatmap'), tip=$('hmTip');");
  assert.ok(start > 0, 'the heatmap tooltip delegation block moved');
  const src = script.slice(start, script.indexOf('})();', start) + 5);
  const mk = () => ({ on: {}, hidden: true, textContent: '', style: {},
    addEventListener(t, fn) { (this.on[t] = this.on[t] || []).push(fn); },
    getBoundingClientRect: () => ({ width: 160, height: 22, left: 0, top: 0, right: 160, bottom: 22 }) });
  const hm = mk(), tip = mk();
  // The block also listens for page SCROLL, to keep a focus-raised tip on the cell
  // that raised it, so the window it listens on and the document it reads focus
  // from are stubbed here too.
  const win = { innerWidth: 1200, on: {}, addEventListener(t, fn) { (this.on[t] = this.on[t] || []).push(fn); } };
  const doc = { activeElement: null };
  new Function('$', 'window', 'document', 'addEventListener', src)(
    id => (id === 'heatmap' ? hm : tip), win, doc, win.addEventListener.bind(win));
  const fire = (type, ev) => (hm.on[type] || []).forEach(fn => fn(ev));
  const scroll = () => (win.on.scroll || []).forEach(fn => fn());
  return { hm, tip, fire, doc, scroll };
}
// A cell as the delegate sees it: dataset.tip plus a rect, reachable via closest.
const hmCell = (tipText, rect) => {
  const c = { dataset: tipText == null ? {} : { tip: tipText },
    getBoundingClientRect: () => rect, closest: s => (s === '.cell' ? c : null) };
  return c;
};

test('heatmap tooltip: focusing a cell shows its label, anchored to the cell', () => {
  const { hm, tip, fire } = heatmapTip();
  // focus does not bubble, so a delegate on the container never hears it. Only
  // focusin reaches a listener registered on the grid.
  assert.ok(hm.on.focusin, 'no focusin listener: a focused cell shows nothing');
  assert.ok(!hm.on.focus, 'focus does not bubble to a delegate - it would never fire');
  assert.ok(hm.on.focusout, 'nothing hides the tooltip when focus leaves the grid');

  // The valuable label: a day that was offline AND only partly watched. The
  // observation half is stated nowhere else on screen.
  const cell = hmCell('2026-07-14: 1 outage(s), 10m down · monitored 3h of 24h',
    { left: 40, top: 60, right: 52, bottom: 72, width: 12, height: 12 });
  fire('focusin', { target: cell });
  assert.equal(tip.hidden, false, 'the tooltip stayed hidden on focus');
  assert.match(tip.textContent, /monitored 3h of 24h/,
    'the observation disclosure never reached the keyboard user');

  // Anchored to the CELL, not to a cursor keyboard navigation never moves: the
  // position has to track the cell's own rect. A second cell elsewhere on the
  // grid must land somewhere else.
  const first = { left: tip.style.left, top: tip.style.top };
  fire('focusin', { target: hmCell('2026-07-20: not monitored',
    { left: 400, top: 300, right: 412, bottom: 312, width: 12, height: 12 }) });
  assert.notEqual(tip.style.left, first.left, 'the tooltip is pinned, not anchored to the focused cell');
  assert.notEqual(tip.style.top, first.top, 'the tooltip is pinned, not anchored to the focused cell');
  assert.ok(parseFloat(first.left) >= 40 && parseFloat(first.left) < 100,
    `the first cell's tooltip landed at ${first.left}, nowhere near its rect`);
  assert.ok(parseFloat(first.top) >= 72 && parseFloat(first.top) < 130,
    `the first cell's tooltip landed at ${first.top}, nowhere near its rect`);

  // Tabbing off hides it.
  fire('focusout', {});
  assert.equal(tip.hidden, true, 'the tooltip outlives the focus that raised it');

  // The guard is two conditions and each gets its own case: a test that only ever
  // fires at a target outside any cell exercises the first half, and the second
  // can then be deleted in one token with the suite still green. Both start from a
  // shown tooltip, so a fall-through shows up as the PREVIOUS day's text left
  // standing under the new focus - the failure that actually reaches a reader.
  const shown = () => fire('focusin', { target: hmCell('2026-07-21: no outages recorded',
    { left: 1, top: 1, right: 13, bottom: 13 }) });
  // No cell at all: focus landed on the grid container itself rather than on one
  // of its children.
  shown();
  assert.equal(tip.hidden, false, 'the setup for the guard cases never showed a tooltip');
  fire('focusin', { target: { closest: () => null } });
  assert.equal(tip.hidden, true, 'focus on no cell at all leaves the previous day\'s text showing');
  // A real cell carrying no label. drawHeatmap mints exactly this for the days
  // older than the fetched window: className 'cell', visibility hidden, empty
  // dataset. Nothing gives those a tabindex today, so this half of the guard is
  // holding a line no other test would notice it dropping.
  shown();
  fire('focusin', { target: hmCell(null, { left: 5, top: 5, right: 17, bottom: 17 }) });
  assert.equal(tip.hidden, true, 'a cell with no label shows the previous day\'s text');
});

// Escape is the standard dismiss, and a focus-raised tooltip has no pointer to
// move away from it - short of tabbing off the cell or the grid repainting under
// it, nothing a keyboard user does takes it down. Three things are pinned here: it
// dismisses WITHOUT moving focus; it leaves alone the Escape the settings drawer
// is waiting for when focus is somewhere else entirely; and it costs the drawer
// exactly ONE press. That last one is the deliberate trade. Focusing a cell raises
// its tooltip, and the drawer is reachable from the grid - it inerts
// nothing behind it and traps no Tab, unlike Quick Setup - so an open drawer does
// lose the first press. The tooltip is the innermost thing showing and focus never
// moves, so the second press reaches the drawer exactly as the first would have;
// the alternative leaves a keyboard user no way to dismiss the tooltip at all
// while the drawer is open.
test('Escape dismisses a focused heatmap tooltip, and only that one', () => {
  const src = extract("document.addEventListener('keydown', e=>{");
  const els = { qsDlg: { hidden: true }, dataPop: { hidden: true }, uptimePop: { hidden: true },
    hmTip: { hidden: false }, families: { querySelector: () => null } };
  let closed = 0;
  const cell = { closest: s => (s === '#heatmap' ? cell : null) };
  const doc = { activeElement: cell, addEventListener(_t, fn) { this.fn = fn; } };
  new Function('document', '$', 'loginOverlay', 'qsDecline', 'hideDataPop', 'hideUptimePop',
    '_drawer', 'requestCloseDrawer', 'dataPopOpening', 'winPickers', src + ');')(
    doc, id => els[id], { hidden: true }, () => {}, () => {}, () => {},
    { classList: { contains: () => true } }, () => { closed++; }, false, []);

  doc.fn({ key: 'Escape' });
  assert.equal(els.hmTip.hidden, true, 'Escape left the tooltip sitting over the grid');
  assert.equal(closed, 0, 'one Escape also closed the drawer - two actions for one keypress');

  // The drawer is one more press away and no further: focus has not moved, and the
  // thing that won the first press is down.
  doc.fn({ key: 'Escape' });
  assert.equal(closed, 1, 'with its tooltip already down the grid went on eating the drawer\'s Escape');

  // Focus outside the grid: this is a pointer-raised tooltip, which has a pointer
  // to move away from it, so Escape belongs to the drawer on the FIRST press.
  els.hmTip.hidden = false;
  doc.activeElement = { closest: () => null };
  doc.fn({ key: 'Escape' });
  assert.equal(closed, 2, 'the heatmap tooltip ate the drawer\'s Escape');
  assert.equal(els.hmTip.hidden, false, 'a tooltip nobody focused is not the keyboard\'s to dismiss');
});

// --- single-run graph: spanOne duplicates a lone point so it draws a flat line ---
const SO = new Function(extract('function spanOne') + '\nreturn { spanOne };')();

test('spanOne: a lone point is duplicated 1s earlier; multi passes through', () => {
  const one = SO.spanOne([{ ts: 100, down_mbps: 5 }]);
  assert.equal(one.length, 2);
  assert.equal(one[0].ts, 99);            // the earlier duplicate
  assert.equal(one[1].ts, 100);           // the real reading stays at the right edge
  assert.equal(one[0].down_mbps, 5);      // spread carries every field
  const many = [{ ts: 1 }, { ts: 2 }];
  assert.equal(SO.spanOne(many), many);   // 2+ points untouched (same ref)
  assert.deepEqual(SO.spanOne([]), []);   // empty stays empty
});

test('speedTileMbps: "-" when the direction was not measured, else rounded Mbps', () => {
  assert.equal(F.speedTileMbps(123.6, 5000), '124 Mbps'); // measured: bytes present, rounds
  assert.equal(F.speedTileMbps(0, 0), '0 Mbps');          // 0 bytes is still a measurement of a very slow run
  assert.equal(F.speedTileMbps(0, null), '-');            // no upload phase ran -> absent, not "0 Mbps"
  assert.equal(F.speedTileMbps(0, undefined), '-');       // omitempty drops the field entirely
});

// --- a real throughput with no byte count is still a measurement --------------
// Byte presence is the right signal for the case it was written for: a partial or
// direction-only run leaves the untested direction's bytes absent AND its figure at
// exactly 0. It is the wrong signal on its own, because the byte columns are also
// missing from rows that measured perfectly well - a database carried over from
// before those columns existed, a restored backup whose speed rows had none, and
// rows the at-rest integer repair strips when it cannot read one. Those runs were
// blanked in the cards, the table and the range average, and left out of the line -
// while the chart's ceiling went on scaling to the value it was hiding.
test('a run with a real speed and no byte counts is drawn, not erased', () => {
  const legacy = { down_mbps: 322.62, up_mbps: 25.04 }; // omitempty dropped both byte fields
  assert.equal(F.spMeasured(legacy, 'down_mbps'), true);
  assert.equal(F.spMeasured(legacy, 'up_mbps'), true);
  assert.equal(F.speedTileMbps(legacy.down_mbps, legacy.download_bytes), '323 Mbps');
  assert.equal(F.speedTileMbps(legacy.up_mbps, legacy.upload_bytes), '25 Mbps');

  // The direction-only run the rule exists for is untouched: its untested side
  // reports 0, which is not evidence of anything and must still read as "-".
  const partial = { down_mbps: 940.2, download_bytes: 5.9e8, up_mbps: 0 };
  assert.equal(F.spMeasured(partial, 'down_mbps'), true);
  assert.equal(F.spMeasured(partial, 'up_mbps'), false, 'a 0 with no bytes is "not tested", not "0 Mbps"');
  assert.equal(F.speedTileMbps(partial.up_mbps, partial.upload_bytes), '-');
  // And an absent figure is still absent, whatever the bytes say.
  assert.equal(F.spMeasured({ download_bytes: 1 }, 'down_mbps'), false);

  // The pill labelled "average download across the range" has to cover the range.
  const rows = [legacy, { down_mbps: 300, up_mbps: 25, download_bytes: 1, upload_bytes: 1 }];
  assert.equal(F.spdAverages(rows).down.toFixed(2), '311.31',
    'a run the chart draws must be in the average the chart is labelled with');
});

// --- Range averages: the three readout pills on the speed panel's runs bar ------
// They describe spdData, i.e. exactly the rows the charts beside them are drawing.
// A row as /api/speed sends it. The byte counts are the "this direction actually
// ran" evidence spMeasured gates on, so dropping one is how a run says it measured
// only the other direction; ping_ms 0 is the "not probed" sentinel.
const run = (o = {}) => ({ ts: 1, down_mbps: 0, up_mbps: 0, ping_ms: 0,
  download_bytes: null, upload_bytes: null, ...o });

test('spdAverages: ping_ms 0 is "not probed" - excluded from the mean, not averaged in as zero', () => {
  const rows = [run({ ping_ms: 10 }), run({ ping_ms: 0 }), run({ ping_ms: 30 })];
  // The mean of the two runs that actually probed. Counting the sentinel as a
  // sample gives 13.3 ms and advertises a link far faster than it is.
  assert.equal(F.spdAverages(rows).ping, 20);
  assert.equal(F.pingText(F.spdAverages(rows).ping), '20.0 ms');
  // Nothing probed at all -> no sample, which is a dash and never "0.0 ms".
  assert.equal(F.spdAverages([run(), run()]).ping, null);
  assert.equal(F.pingText(F.spdAverages([run(), run()]).ping), '-');
});

test('spdAverages: a row missing one direction is skipped per metric, not dropped whole', () => {
  const rows = [
    run({ down_mbps: 100, download_bytes: 5000 }),                                  // download only
    run({ up_mbps: 20, upload_bytes: 4000 }),                                       // upload only
    run({ down_mbps: 200, download_bytes: 5000, up_mbps: 40, upload_bytes: 4000 }), // both
  ];
  const a = F.spdAverages(rows);
  // Dropping any row that lacks a direction would leave only the third run (200/40);
  // averaging its absent direction in as 0 Mbps would give 100/20. Both are wrong.
  assert.equal(a.down, 150);
  assert.equal(a.up, 30);
  assert.equal(F.mbpsText(a.down), '150 Mbps'); // same units/decimals as the tile above
});

test('spdAverages: an empty range yields no mean at all, which renders as the house dash', () => {
  const a = F.spdAverages([]);
  assert.deepEqual(a, { down: null, up: null, ping: null });
  // The concrete failure guarded here: a sum/count of 0/0 is NaN, and a pill reading
  // "NaN Mbps" beside an empty chart.
  assert.equal(F.mbpsText(a.down), '-');
  assert.equal(F.mbpsText(a.up), '-');
  assert.equal(F.pingText(a.ping), '-');
  assert.deepEqual(F.spdAverages(undefined), { down: null, up: null, ping: null });
});

test('spdAverages: every plotted point counts once - /api/speed decimates, it does not aggregate', () => {
  // A wide window is thinned with `ts IN (SELECT MAX(ts) FROM speed .. GROUP BY ts/bucket)`,
  // which keeps the newest REAL run per bucket and re-reads that row whole. So every
  // row here is one genuine speedtest and none carries a sample count: the mean is
  // unweighted, and must stay unweighted even if a row shows up wearing a
  // count-shaped field, because weighting by one would claim an accuracy the payload
  // does not actually carry.
  const rows = [run({ down_mbps: 100, download_bytes: 1 }), run({ down_mbps: 200, download_bytes: 1 })];
  rows[0].count = 500; rows[0].n = 500; rows[0].samples = 500;
  assert.equal(F.spdAverages(rows).down, 150);
});

// --- bufferbloat helpers: latency added under load ---
const BL = new Function(extract('function bloatDelta') + '\n' + extract('function bloatDirText') +
  '\n' + extract('function bloatCell') + '\nreturn { bloatDelta, bloatDirText, bloatCell };')();

test('bloatDelta: worse directional increase, clamps negatives, nulls propagate', () => {
  assert.deepEqual(BL.bloatDelta(null, 5, 6), { max: null, dd: null, ud: null }); // no idle baseline
  assert.deepEqual(BL.bloatDelta(10, 15, 8), { max: 5, dd: 5, ud: 0 });   // loaded below idle clamps to 0
  assert.deepEqual(BL.bloatDelta(10, null, 70), { max: 60, dd: null, ud: 60 }); // unmeasured direction stays null
  assert.deepEqual(BL.bloatDelta(10, null, null), { max: null, dd: null, ud: null });
});

test('bloatDirText: whole-ms added latency for one tile, "-" when unmeasured', () => {
  assert.equal(BL.bloatDirText(10, 68.4), '58 ms');
  assert.equal(BL.bloatDirText(10, 8), '0 ms'); // negative clamps to zero
  assert.equal(BL.bloatDirText(null, 68), '-');
  assert.equal(BL.bloatDirText(10, null), '-');
});

test('bloatCell: directional arrows, muted dash when nothing measured', () => {
  assert.equal(BL.bloatCell(10, 19, 68), '↓9 ↑58');
  assert.equal(BL.bloatCell(10, null, 68), '↑58');
  assert.equal(BL.bloatCell(10, 19, null), '↓9');
  assert.equal(BL.bloatCell(null, 19, 68), '<span class="muted">-</span>');
});

// --- status-poll window selection (uptime pill + data bubble) ---
// Both read module-level picker state; recreate it in the factory preamble and
// expose setters, the same way the stateful setField/getField pair stubs $.
const winState = 'let dataWindow = "all", dataCustomBytes = 0, uptimeWindow = "7d", lastUptimeCustom = null;\n';
const WV = new Function(winState + extract('function dataBarValue') + '\n' + extract('function uptimeValue') +
  '\nreturn { dataBarValue, uptimeValue, setDataWindow: w => { dataWindow = w; },' +
  ' setUptimeWindow: w => { uptimeWindow = w; }, setLastUptimeCustom: v => { lastUptimeCustom = v; } };')();

test('uptimeValue: window lookup, flat-field fallback, custom carry-over, null when absent', () => {
  WV.setUptimeWindow('7d');
  assert.equal(WV.uptimeValue({ uptime: { '7d': 0.99 } }), 0.99); // present-window lookup
  assert.equal(WV.uptimeValue({ uptime_7d: 0.98 }), 0.98);        // old flat payload shape
  WV.setUptimeWindow('24h');
  assert.equal(WV.uptimeValue({ uptime_24h: 0.97 }), 0.97);
  WV.setUptimeWindow('all');
  assert.equal(WV.uptimeValue({}), null);                         // nothing available
  WV.setUptimeWindow('custom');
  assert.equal(WV.uptimeValue({ uptime_custom: 0.5 }), 0.5);      // fresh custom reading
  WV.setLastUptimeCustom(0.75);
  assert.equal(WV.uptimeValue({}), 0.75);                         // carried-over custom value
});

test('dataBarValue: window lookup, flat fallback, custom carries the last reading', () => {
  WV.setDataWindow('all');
  assert.equal(WV.dataBarValue({ data_usage: { all: 123 } }), 123); // present-window lookup
  assert.equal(WV.dataBarValue({ data_used_bytes: 55 }), 55);       // old flat payload shape
  assert.equal(WV.dataBarValue({}), 0);                             // nothing recorded yet
  WV.setDataWindow('24h');
  assert.equal(WV.dataBarValue({ data_usage: { '24h': 7 } }), 7);
  assert.equal(WV.dataBarValue({ data_usage: {} }), 0);             // absent sub-window reads 0
  WV.setDataWindow('custom');
  assert.equal(WV.dataBarValue({ data_used_custom: 512 }), 512);    // fresh reading is cached
  assert.equal(WV.dataBarValue({}), 512);                           // poll without it keeps the cache
});

// --- uptime popover: the keyboard selects the row, not the pill ---
// Enter or Space on a focused window row is the keyboard's click. The handler
// handed focus back to the pill first and only THEN asked document.activeElement
// which row had been chosen - by which point the active element was the pill,
// which carries no data-win. So chooseUptime(undefined) ran: the window became
// undefined, localStorage kept the literal string "undefined", and the next
// status poll painted the no-value pill - a bare "-" with no role and no
// tabindex - which a keyboard user cannot reach again until a reload puts the
// window back to 7d. The data popover reads the row before it moves focus; this
// holds the uptime one to the same order, with Space beside Enter since both
// go through the one branch. The handler is wired with a fake pill and rows
// whose focus() moves activeElement the way a browser's would.
test('uptime popover: Enter and Space choose the focused row, then hand focus to the pill', () => {
  const src = extract("$('uptimePop').addEventListener('keydown'");
  const doc = { activeElement: null };
  const pill = { dataset: {}, matches: () => false, focus() { doc.activeElement = pill; } };
  const row = w => ({ dataset: { win: w }, matches: s => s === '.row[data-win]', focus() { doc.activeElement = this; } });
  const rows = [row('24h'), row('7d'), row('all')];
  const input = { dataset: {}, matches: () => false, focus() { doc.activeElement = input; } };
  const els = {
    families: { querySelector: s => (s === '.stat-up' ? pill : null) },
    uptimePop: { addEventListener(_t, fn) { this.fn = fn; }, querySelectorAll: () => [...rows, input] },
  };
  const chosen = [];
  let hidden = 0;
  new Function('document', '$', 'chooseUptime', 'hideUptimePop', src + ');')(
    doc, id => els[id], w => chosen.push(w), () => { hidden++; });
  const key = k => els.uptimePop.fn({ key: k, preventDefault() {}, stopPropagation() {} });

  doc.activeElement = rows[0];
  key('Enter');
  assert.deepEqual(chosen, ['24h'], 'Enter chose something other than the focused row');
  assert.equal(doc.activeElement, pill, 'focus did not go back to the pill after Enter');

  doc.activeElement = rows[2];
  key(' ');
  assert.deepEqual(chosen, ['24h', 'all'], 'Space chose something other than the focused row');
  assert.equal(doc.activeElement, pill, 'focus did not go back to the pill after Space');

  // Enter on the custom input is that input's own affair (it parses the typed
  // window itself), never a row selection.
  doc.activeElement = input;
  key('Enter');
  assert.deepEqual(chosen, ['24h', 'all'], 'Enter on the custom input was taken as a row selection');

  // The arrows rove the rows and the custom input as one ring, entered from
  // the pill at either end; Escape closes and hands focus back to the pill.
  doc.activeElement = pill;
  key('ArrowDown'); assert.equal(doc.activeElement, rows[0], 'ArrowDown from outside the ring should land on the first row');
  key('ArrowUp');   assert.equal(doc.activeElement, input, 'ArrowUp from the first row should wrap to the custom input');
  key('ArrowDown'); assert.equal(doc.activeElement, rows[0], 'ArrowDown from the custom input should wrap to the first row');
  doc.activeElement = pill;
  key('ArrowUp');   assert.equal(doc.activeElement, input, 'ArrowUp from outside the ring should land on the custom input');
  doc.activeElement = rows[1];
  key('Escape');
  assert.equal(hidden, 1, 'Escape did not close the popover');
  assert.equal(doc.activeElement, pill, 'Escape did not hand focus back to the pill');
  assert.deepEqual(chosen, ['24h', 'all'], 'moving around the popover chose a window');
});

// lossStr/msStr are brace-less one-line arrows - regex-grab them like engOf.
const fmtFactory = new Function(
  script.match(/const lossStr = [^;]*;/)[0] + '\n' + script.match(/const msStr = [^;]*;/)[0] + '\nreturn { lossStr, msStr };');
const FM = fmtFactory();

test('msStr / lossStr: tiny real values read "<0.1", never a fake zero', () => {
  assert.equal(FM.msStr(0.0094), '<0.1 ms');   // real iperf3 jitter
  assert.equal(FM.msStr(0), '0.0 ms');         // true zero stays zero
  assert.equal(FM.msStr(0.1), '0.1 ms');       // boundary renders normally
  assert.equal(FM.msStr(12.34), '12.3 ms');
  assert.equal(FM.msStr(null), '-');
  assert.equal(FM.lossStr(0.011), '<0.1%');
  assert.equal(FM.lossStr(0), '0.0%');
  assert.equal(FM.lossStr(2.5), '2.5%');
  assert.equal(FM.lossStr(undefined), '-');
});

// ---- parseRange: window text -> rolling window or absolute span -------------
// Spans are half-open [from, to): a bare end date resolves to the START of the
// next day, so "1 jul to 8 jul" includes all of 8 July. `now` is always passed
// in, so none of these can flake at midnight, a month end, or a DST edge.
const NOW = new Date(2026, 6, 18, 14, 30).getTime();          // Sat 18 Jul 2026, 14:30 local
const sec = (...a) => Math.floor(new Date(...a).getTime() / 1000);
const PR = (s, now = NOW, dayFirst = true) => F.parseRange(s, now, dayFirst);
const span = (s, now = NOW, dayFirst = true) => {
  const r = PR(s, now, dayFirst);
  return r && r.kind === 'range' ? [r.from, r.to] : r;
};

test('parseRange: every input parseDur accepts stays a rolling window, unchanged', () => {
  for (const s of ['45m', '12h', '3d', '1w', '2mo', '1.5h', '90']) {
    assert.deepEqual(PR(s), { kind: 'win', mins: F.parseDur(s) }, s);
  }
  // and the things parseDur rejects are still rejected here
  for (const s of ['garbage', '', '5x']) assert.equal(PR(s), null, s);
});

test('parseRange: spelled-out units and last-N aliases stay rolling', () => {
  assert.deepEqual(PR('3 days'), { kind: 'win', mins: 4320 });
  assert.deepEqual(PR('12 hours'), { kind: 'win', mins: 720 });
  assert.deepEqual(PR('last week'), { kind: 'win', mins: 10080 });
  assert.deepEqual(PR('past month'), { kind: 'win', mins: 43200 });
  assert.deepEqual(PR('last 2 weeks'), { kind: 'win', mins: 20160 });
});

test('parseRange: bare end date includes that whole day (half-open)', () => {
  assert.deepEqual(span('jul 1 to jul 8'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  assert.deepEqual(span('2026-07-01 to 2026-07-08'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  assert.deepEqual(span('1 jul to 8 jul'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  assert.deepEqual(span('july 1, 2026 to july 8, 2026'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  // same day both ends = that one whole day
  assert.deepEqual(span('jul 1 to jul 1'), [sec(2026, 6, 1), sec(2026, 6, 2)]);
});

test('parseRange: a single whole unit is that unit', () => {
  assert.deepEqual(span('today'), [sec(2026, 6, 18), sec(2026, 6, 19)]);
  assert.deepEqual(span('yesterday'), [sec(2026, 6, 17), sec(2026, 6, 18)]);
  assert.deepEqual(span('2026-07-01'), [sec(2026, 6, 1), sec(2026, 6, 2)]);
  assert.deepEqual(span('july'), [sec(2026, 6, 1), sec(2026, 7, 1)]);
  assert.deepEqual(span('june to july'), [sec(2026, 5, 1), sec(2026, 7, 1)]);
  assert.deepEqual(span('2024 to 2025'), [sec(2024, 0, 1), sec(2026, 0, 1)]);
});

test('parseRange: a bare four-digit year is the year, other bare numbers are hours', () => {
  // parseDur reads any bare number as hours and still does everywhere else, but
  // 2026 plainly means the year - it already did on both sides of a span.
  assert.deepEqual(span('2026'), [sec(2026, 0, 1), sec(2027, 0, 1)]);
  assert.deepEqual(span('2025'), [sec(2025, 0, 1), sec(2026, 0, 1)]);
  assert.deepEqual(span('2025 to 2026'), [sec(2025, 0, 1), sec(2027, 0, 1)]);
  // outside the year range, and for shorter numbers, hours are unchanged
  assert.deepEqual(PR('90'), { kind: 'win', mins: 90 * 60 });
  assert.deepEqual(PR('500'), { kind: 'win', mins: 500 * 60 });
  assert.deepEqual(PR('1200'), { kind: 'win', mins: 1200 * 60 });
  assert.deepEqual(PR('2500'), { kind: 'win', mins: 2500 * 60 });
});

test('parseRange: open-ended forms leave the other bound at 0', () => {
  const a = PR('since jul 1');
  assert.deepEqual([a.from, a.to, a.openEnd], [sec(2026, 6, 1), 0, true]);
  assert.deepEqual([PR('from jul 1').from, PR('from jul 1').to], [sec(2026, 6, 1), 0]);
  const b = PR('until yesterday');
  assert.deepEqual([b.from, b.to, b.openStart], [0, sec(2026, 6, 18), true]);
});

test('parseRange: up to is the same open-ended form as until', () => {
  // The two-sided separator used to eat the " to " inside it, leaving "up" as a
  // start date nothing can read, so the whole line came back as a rejection.
  for (const s of ['up to jul 8', 'until jul 8', 'till jul 8', 'to jul 8']) {
    assert.deepEqual(span(s), [0, sec(2026, 6, 9)], s);
    assert.equal(PR(s).openStart, true, s);
  }
  assert.equal(F.fmtRangeEcho(PR('up to jul 8')), 'Up to 8 Jul 2026');
  assert.deepEqual(span('up to yesterday'), [0, sec(2026, 6, 18)]);
});

test('parseRange: before and after exclude the day named, until and since include it', () => {
  assert.equal(PR('until jul 5').to, sec(2026, 6, 6));   // through the end of the 5th
  assert.equal(PR('before jul 5').to, sec(2026, 6, 5));  // stops where the 5th starts
  assert.equal(PR('since jul 5').from, sec(2026, 6, 5)); // the 5th is in
  assert.equal(PR('after jul 5').from, sec(2026, 6, 6)); // the 5th is out
});

test('parseRange: separator family', () => {
  const want = [sec(2026, 6, 1), sec(2026, 6, 9)];
  for (const s of ['jul 1 to jul 8', 'jul 1 until jul 8', 'jul 1 through jul 8',
                   'jul 1 - jul 8', 'jul 1 .. jul 8', 'jul 1 -> jul 8',
                   'between jul 1 and jul 8']) {
    assert.deepEqual(span(s), want, s);
  }
});

test('parseRange: an unspaced hyphen never splits an ISO date', () => {
  // would otherwise read as the year 2026 and the month-day 07-01
  assert.deepEqual(span('2026-07-01'), [sec(2026, 6, 1), sec(2026, 6, 2)]);
  // the one unspaced form allowed: a pair of slash dates
  assert.deepEqual(span('1/7-8/7'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
});

test('parseRange: slash order follows the locale, unless a field settles it', () => {
  assert.deepEqual(span('1/7 to 8/7', NOW, true), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  assert.deepEqual(span('7/1 to 7/8', NOW, false), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  // 13 cannot be a month, so day-first regardless of what the locale said
  assert.deepEqual(span('13/07/2026', NOW, false), [sec(2026, 6, 13), sec(2026, 6, 14)]);
  assert.equal(PR('1/7 to 8/7', NOW, true).guessed, true);      // locale decided: flag it
  assert.equal(PR('13/07/2026', NOW, false).guessed, false);    // arithmetic decided: no flag
});

test('parseRange: clock times make exact instants, and mix with whole days', () => {
  assert.deepEqual(span('jul 1 09:00 to jul 1 18:30'),
    [sec(2026, 6, 1, 9, 0), sec(2026, 6, 1, 18, 30)]);
  assert.deepEqual(span('jul 1 9am to jul 1 5pm'),
    [sec(2026, 6, 1, 9, 0), sec(2026, 6, 1, 17, 0)]);
  // a timed start with a bare end day still runs to the end of that day
  assert.deepEqual(span('jul 1 09:00 to jul 8'), [sec(2026, 6, 1, 9, 0), sec(2026, 6, 9)]);
  assert.deepEqual(span('jul 1 12am to jul 1 12pm'),
    [sec(2026, 6, 1, 0, 0), sec(2026, 6, 1, 12, 0)]);
});

test('parseRange: bare times mean today, rolling back a day if that is ahead of now', () => {
  assert.deepEqual(span('9am to 5pm'), [sec(2026, 6, 18, 9, 0), sec(2026, 6, 18, 17, 0)]);
  const early = new Date(2026, 6, 18, 8, 0).getTime();  // before 9am: must mean yesterday
  assert.deepEqual(span('9am to 5pm', early), [sec(2026, 6, 17, 9, 0), sec(2026, 6, 17, 17, 0)]);
});

test('parseRange: a bare time beside a dated one takes that date, not today', () => {
  // Pinned to today, "yesterday 9am to 5pm" spanned thirty-two hours and
  // "9am to 5pm yesterday" came back reversed and flagged as swapped dates.
  const cases = [
    ['jul 1 9am to 5pm',      sec(2026, 6, 1, 9, 0),  sec(2026, 6, 1, 17, 0)],
    ['jul 1 9:00 to 18:30',   sec(2026, 6, 1, 9, 0),  sec(2026, 6, 1, 18, 30)],
    ['yesterday 9am to 5pm',  sec(2026, 6, 17, 9, 0), sec(2026, 6, 17, 17, 0)],
    ['9am to 5pm yesterday',  sec(2026, 6, 17, 9, 0), sec(2026, 6, 17, 17, 0)],
    // a whole day on one side still starts (or ends) where that day does
    ['jul 1 to 5pm',          sec(2026, 6, 1),        sec(2026, 6, 1, 17, 0)],
    ['5pm to jul 2',          sec(2026, 6, 2, 17, 0), sec(2026, 6, 3)],
    // the night rule applies here too, in both directions
    ['jul 1 10pm to 2am',     sec(2026, 6, 1, 22, 0), sec(2026, 6, 2, 2, 0)],
    ['10pm to jul 2 2am',     sec(2026, 6, 1, 22, 0), sec(2026, 6, 2, 2, 0)],
    // now and N ago carry an instant and no calendar fields, so the day comes
    // off the instant itself
    ['now to 5pm',            sec(2026, 6, 18, 14, 30), sec(2026, 6, 18, 17, 0)],
    ['3 days ago to 5pm',     sec(2026, 6, 15, 14, 30), sec(2026, 6, 15, 17, 0)],
    ['5pm to now',            sec(2026, 6, 17, 17, 0),  sec(2026, 6, 18, 14, 30)],
  ];
  for (const [s, from, to] of cases) {
    const r = PR(s);
    assert.deepEqual([r.from, r.to, r.swapped], [from, to, false], s);
  }
  // a bare time with no date anywhere on the line still means today, and a lone
  // one still rolls back a day when today at that time has not happened yet
  assert.deepEqual(span('9am to 5pm'), [sec(2026, 6, 18, 9, 0), sec(2026, 6, 18, 17, 0)]);
  assert.deepEqual(span('until 5pm'), [0, sec(2026, 6, 17, 17, 0)]);
  // the dated side is still the most recent one it can be. A clock time says
  // nothing about a year, so it cannot be the far end of a span running into the
  // future - and read that way "dec 20 9am to 5pm" typed in January asked for
  // eight hours NEXT December, where no sample can ever exist.
  const jan = new Date(2027, 0, 10, 12, 0).getTime();
  assert.deepEqual(span('dec 20 9am to 5pm', jan), [sec(2026, 11, 20, 9, 0), sec(2026, 11, 20, 17, 0)]);
  assert.deepEqual(span('jul 1 9am to 5pm', jan), [sec(2026, 6, 1, 9, 0), sec(2026, 6, 1, 17, 0)]);
  assert.deepEqual(span('5pm to jul 1', jan), [sec(2026, 6, 1, 17, 0), sec(2026, 6, 2)]);
  assert.deepEqual(span('oct 1 to 5pm'), [sec(2025, 9, 1), sec(2025, 9, 1, 17, 0)]);
});

test('parseRange: the night rule stops at the night after today', () => {
  // The night rule reads "10pm to 2am" as the night between them, but a start on
  // TODAY makes that night end tomorrow, which nobody has lived through, and the
  // chart had nothing to draw. Refused, the pair is simply out of order and
  // reads as two ends typed the wrong way round - the same backward reading
  // every other dateless bound here takes.
  for (const [s, from, to] of [
    ['now to 9am',         sec(2026, 6, 18, 9, 0), sec(2026, 6, 18, 14, 30)],
    ['now to 2am',         sec(2026, 6, 18, 2, 0), sec(2026, 6, 18, 14, 30)],
    ['2h ago to 9am',      sec(2026, 6, 18, 9, 0), sec(2026, 6, 18, 12, 30)],
    ['today 13:00 to 9am', sec(2026, 6, 18, 9, 0), sec(2026, 6, 18, 13, 0)],
  ]) {
    const r = PR(s);
    assert.deepEqual([r.from, r.to, r.swapped], [from, to, true], s);
  }
  // an evening window typed before the evening has happened is the same shape
  const evening = new Date(2026, 6, 18, 19, 8).getTime();
  assert.deepEqual(span('today 22:00 to 2am', evening),
    [sec(2026, 6, 18, 2, 0), sec(2026, 6, 18, 22, 0)]);
  // It is the start's DAY that decides, never how far past now the end lands. A
  // night that began yesterday runs into today and holds real history, so it
  // still rolls: asked at half past midnight what happened last night, judging
  // the end instead answered with twenty hours of the previous afternoon, and
  // "yesterday 22:00 to 22:00" was turned down altogether.
  const small = new Date(2026, 6, 18, 0, 30).getTime();
  assert.deepEqual(span('yesterday 10pm to 2am', small),
    [sec(2026, 6, 17, 22, 0), sec(2026, 6, 18, 2, 0)]);
  assert.deepEqual(span('yesterday 22:00 to 9am', small),
    [sec(2026, 6, 17, 22, 0), sec(2026, 6, 18, 9, 0)]);
  assert.deepEqual(span('yesterday 22:00 to 21:00'),
    [sec(2026, 6, 17, 22, 0), sec(2026, 6, 18, 21, 0)]);
  // the two ends naming the same clock time is the day between them, not a
  // window collapsed onto one instant and rejected
  assert.deepEqual(span('yesterday 22:00 to 22:00', small),
    [sec(2026, 6, 17, 22, 0), sec(2026, 6, 18, 22, 0)]);
  assert.deepEqual(span('jul 17 9am to 9am'), [sec(2026, 6, 17, 9, 0), sec(2026, 6, 18, 9, 0)]);
  // a night someone dated into the future is still the night they typed: there
  // is nothing to draw either way, and reading it backwards invented a
  // twenty-hour daytime slice and called the dates swapped
  assert.deepEqual(span('dec 20 2026 10pm to 2am'),
    [sec(2026, 11, 20, 22, 0), sec(2026, 11, 21, 2, 0)]);
  // where the calendar has already put the pair in the past, the night is still
  // the night; and a pair with no date at all was already reading backwards -
  // "10pm to 2am" at eight in the evening is last night, not tonight
  assert.deepEqual(span('jul 1 10pm to 2am'), [sec(2026, 6, 1, 22, 0), sec(2026, 6, 2, 2, 0)]);
  assert.deepEqual(span('10pm to 2am', evening), [sec(2026, 6, 17, 22, 0), sec(2026, 6, 18, 2, 0)]);
});

test('parseRange: the same clock time on both ends is the day between them', () => {
  // With a day on one side only, refusing the night roll dropped the end back
  // onto the start, the swap had nothing left to repair, and the line was turned
  // down: the box fell back to its placeholder hint and Enter did nothing, for
  // text that had always selected the obvious twenty-four hours.
  const small = new Date(2026, 6, 18, 0, 30).getTime();   // before either clock
  for (const [s, from, to] of [
    ['yesterday 22:00 to 22:00', sec(2026, 6, 17, 22, 0),  sec(2026, 6, 18, 22, 0)],
    ['yesterday 9am to 9am',     sec(2026, 6, 17, 9, 0),   sec(2026, 6, 18, 9, 0)],
    ['jul 17 23:59 to 23:59',    sec(2026, 6, 17, 23, 59), sec(2026, 6, 18, 23, 59)],
  ]) assert.deepEqual(span(s, small), [from, to], s);
  // A start on today has no day to roll into, so those two ends really are one
  // instant and reach the rejection every other empty span gets.
  assert.equal(PR('today 9am to 9am'), null);
});

test('parseRange: a year-less date resolves to the most recent one', () => {
  const jan = new Date(2027, 0, 10, 12, 0).getTime();
  // dec 25 typed in January is last December, not eleven months out
  assert.deepEqual(span('dec 25', jan), [sec(2026, 11, 25), sec(2026, 11, 26)]);
  // and each endpoint rolls independently, so a span across new year works
  assert.deepEqual(span('dec 20 to jan 5', jan), [sec(2026, 11, 20), sec(2027, 0, 6)]);
});

test('parseRange: reversed dates swap, and the whole-unit rule is reapplied', () => {
  const r = PR('jul 8 to jul 1');
  assert.deepEqual([r.from, r.to], [sec(2026, 6, 1), sec(2026, 6, 9)]);
  assert.equal(r.swapped, true);
});

test('parseRange: relative endpoints', () => {
  assert.deepEqual(span('3d ago to now'), [Math.floor(NOW / 1000) - 3 * 86400, Math.floor(NOW / 1000)]);
  assert.deepEqual(span('yesterday to today'), [sec(2026, 6, 17), sec(2026, 6, 19)]);
  assert.equal(PR('2 hours ago to now').from, Math.floor(NOW / 1000) - 7200);
});

test('parseRange: rejects what it cannot read honestly', () => {
  for (const s of [
    'feb 30',                       // impossible date, must not roll to Mar 2
    'jul 32 to jul 40',
    'now',                          // zero width
    '9am',                          // a lone time is never a window
    'jul 1 09:00 utc',              // a typed timezone is refused, not ignored
    'jul 1 09:00+02:00',
    'next tuesday',                 // no data can exist ahead of now
    'sometime last summer',
    'jul 1 to',
    'x'.repeat(65),                 // over the input maxlength
    '25:00 to 26:00',               // impossible clock
  ]) assert.equal(PR(s), null, s);
});

test('parseRange: month-name spellings and punctuation', () => {
  const want = [sec(2026, 6, 1), sec(2026, 6, 2)];
  for (const s of ['jul 1', 'july 1', 'jul. 1', '1 jul', '1 july', 'jul 1 2026', 'jul 1, 2026']) {
    assert.deepEqual(span(s), want, s);
  }
});

test('fmtRangeEcho: says how the text was read, with an inclusive end', () => {
  assert.equal(F.fmtRangeEcho({ kind: 'win', mins: 10080 }), 'Last 7d');
  // whole days print as days, and the end reads as the last day INSIDE the span
  assert.equal(F.fmtRangeEcho(PR('jul 1 to jul 8')), '1 Jul 2026 to 8 Jul 2026');
  assert.equal(F.fmtRangeEcho(PR('jul 1 09:00 to jul 1 18:30')),
    '1 Jul 2026, 09:00 to 1 Jul 2026, 18:30');
  assert.equal(F.fmtRangeEcho(PR('since jul 1')), 'From 1 Jul 2026 onwards');
  assert.equal(F.fmtRangeEcho(PR('until yesterday')), 'Up to 17 Jul 2026');
  assert.match(F.fmtRangeEcho(PR('jul 8 to jul 1')), /dates swapped/);
  assert.match(F.fmtRangeEcho(PR('1/7 to 8/7', NOW, true)), /day\/month order/);
  assert.equal(F.fmtRangeEcho(null), '');
});

test('fmtRangeEcho: each end is read back the way it was typed', () => {
  // The inclusive end used to need BOTH ends on a day boundary, so a clock time
  // on the start printed the end's half-open bound instead - "9 Jul 2026, 00:00"
  // for a span the button beside it labelled "1 Jul - 8 Jul".
  const cases = [
    ['jul 1 9am to jul 8',      '1 Jul 2026, 09:00 to 8 Jul 2026'],
    ['3 days ago to yesterday', '15 Jul 2026, 14:30 to 17 Jul 2026'],
    ['jul 1 9am to aug',        '1 Jul 2026, 09:00 to 31 Aug 2026'],
    ['jul 1 to jul 8 5pm',      '1 Jul 2026 to 8 Jul 2026, 17:00'],
    ['jul 1 to jul 8',          '1 Jul 2026 to 8 Jul 2026'],
    ['jul 1 09:00 to jul 1 18:30', '1 Jul 2026, 09:00 to 1 Jul 2026, 18:30'],
    // and one day is named once, as the button label already does
    ['yesterday',               '17 Jul 2026'],
    ['jul 18',                  '18 Jul 2026'],
    ['jul 1 to jul 1',          '1 Jul 2026'],
    ['july',                    '1 Jul 2026 to 31 Jul 2026'],
  ];
  for (const [s, want] of cases) assert.equal(F.fmtRangeEcho(PR(s)), want, s);
});

test('fmtRangeEcho: a span that fits inside one day still reads forwards', () => {
  // The end of such a span sits on the next day's boundary, so read on its own
  // it prints as the last day inside the span - which is the START's day. With
  // a clock time on the start and none on the end the line came out as
  // "1 Jul 2026, 09:00 to 1 Jul 2026", an end apparently before its own start,
  // and the collapse below could not catch it because the two ends were spelled
  // differently. The button beside it says "1 Jul", and so does this.
  const cases = [
    ['jul 1 9am to jul 1', '1 Jul 2026, 09:00 to 1 Jul 2026, 23:59'],
    ['5pm to jul 2',       '2 Jul 2026, 17:00 to 2 Jul 2026, 23:59'],
    ['9am to jul 2',       '2 Jul 2026, 09:00 to 2 Jul 2026, 23:59'],
    // a start ON the day boundary says nothing a date does not, so it stays bare
    ['jul 1 to 5pm',       '1 Jul 2026 to 1 Jul 2026, 17:00'],
    // and the moment the span reaches a second day, the end is a day again
    ['jul 1 9am to jul 2', '1 Jul 2026, 09:00 to 2 Jul 2026'],
    ['jul 1 to jul 1',     '1 Jul 2026'],
    // Giving that end its clock back can land it in the start's own minute,
    // where the span is a real sixty seconds and naming the stamp once would
    // call it a moment. Only a whole day named twice collapses.
    ['jul 1 23:58 to jul 1', '1 Jul 2026, 23:58 to 1 Jul 2026, 23:59'],
    ['jul 1 23:59 to jul 1', '1 Jul 2026, 23:59 to 1 Jul 2026, 23:59'],
    ['23:59 to jul 1',       '1 Jul 2026, 23:59 to 1 Jul 2026, 23:59'],
  ];
  for (const [s, want] of cases) assert.equal(F.fmtRangeEcho(PR(s)), want, s);
  // and the span behind that echo really is a minute, not an instant
  assert.deepEqual(span('jul 1 23:59 to jul 1'),
    [sec(2026, 6, 1, 23, 59), sec(2026, 6, 2)]);
});

test('fmtRangeEcho: a whole day is still a whole day where midnight does not exist', () => {
  // Santiago puts its clocks forward at local midnight every September, so the
  // first instant of that day is 01:00. Deciding "whole day" by asking for hours
  // 0 and minutes 0 called it a timed span and printed a bound nobody typed:
  // "6 Sep 2025, 00:00 to 7 Sep 2025, 01:00".
  withTimeZone('America/Santiago', () => {
    assert.equal(new Date(2025, 8, 7, 0, 0).getHours(), 1,
      'this zone no longer shifts at local midnight - pick one that does');
    const sep = new Date(2025, 8, 20, 12, 0).getTime();
    const e = s => F.fmtRangeEcho(F.parseRange(s, sep, false));
    assert.equal(e('sep 6'), '6 Sep 2025');            // the day before the shift
    assert.equal(e('sep 7'), '7 Sep 2025');            // the shifting day itself
    assert.equal(e('sep 5 to sep 6'), '5 Sep 2025 to 6 Sep 2025');
    assert.equal(e('apr 5'), '5 Apr 2025');            // an ordinary midnight
  });
});

test('rangeLoad: rolling stays a bare int, spans are JSON, junk resets', () => {
  const MAX = 366 * 24 * 60;
  // what the current build has always written
  assert.deepEqual(F.rangeLoad('10080', 1440, MAX), { kind: 'win', mins: 10080 });
  assert.deepEqual(F.rangeLoad(null, 1440, MAX), { kind: 'win', mins: 1440 });
  assert.deepEqual(F.rangeLoad('', 1440, MAX), { kind: 'win', mins: 1440 });
  assert.equal(F.rangeLoad('999999999', 1440, MAX).mins, MAX);   // clamped
  const r = F.rangeLoad(JSON.stringify({ kind: 'range', from: 100, to: 200 }), 1440, MAX);
  assert.deepEqual([r.kind, r.from, r.to], ['range', 100, 200]);
  // reversed, zero-width, malformed and non-JSON all fall back to the default
  for (const s of ['{"kind":"range","from":200,"to":100}', '{"kind":"range","from":0,"to":0}',
                   '{"kind":"nope"}', 'not json', '-5', '0']) {
    assert.deepEqual(F.rangeLoad(s, 1440, MAX), { kind: 'win', mins: 1440 }, s);
  }
});

test('rangeLoad: an older build reading a span falls back, not to a nonsense window', () => {
  // the reason spans are stored as JSON: the shipped reader is parseInt()>0
  assert.ok(Number.isNaN(parseInt(JSON.stringify({ kind: 'range', from: 1e9, to: 2e9 }), 10)));
});

// ---- regressions found by reviewing the first cut of parseRange ------------
// All three produced a confident WRONG span rather than a rejection, which is
// the worst failure mode for this control: the echo confirmed the bad reading.

test('parseRange: a span running into the future is not year-rolled into an inverted one', () => {
  // jul 1 to aug 31 typed in July: the end simply has not happened yet. Rolling
  // each endpoint independently used to send the end back a year and then
  // "swap" it, yielding 31 Aug 2025 to 1 Jul 2026.
  assert.deepEqual(span('jul 1 to aug 31'), [sec(2026, 6, 1), sec(2026, 8, 1)]);
  assert.deepEqual(span('jan 1 to dec 31'), [sec(2026, 0, 1), sec(2027, 0, 1)]);
  assert.deepEqual(span('july to august'), [sec(2026, 6, 1), sec(2026, 8, 1)]);
  assert.equal(PR('jul 1 to aug 31').swapped, false);
  // both ends ahead of now still means last year, and the cross-new-year and
  // reversed readings both survive
  const jan = new Date(2027, 0, 10, 12, 0).getTime();
  assert.deepEqual(span('dec 1 to dec 20', jan), [sec(2026, 11, 1), sec(2026, 11, 21)]);
  assert.deepEqual(span('dec 20 to jan 5', jan), [sec(2026, 11, 20), sec(2027, 0, 6)]);
  assert.deepEqual(span('jul 8 to jul 1'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
});

test('parseRange: a year given on one side applies to the other', () => {
  assert.deepEqual(span('1 jan to 31 dec 2025'), [sec(2025, 0, 1), sec(2026, 0, 1)]);
  assert.deepEqual(span('jul 1 to jul 8 2025'), [sec(2025, 6, 1), sec(2025, 6, 9)]);
  assert.deepEqual(span('jul 1 2025 to jul 8'), [sec(2025, 6, 1), sec(2025, 6, 9)]);
  // an explicit year on both sides is untouched
  assert.deepEqual(span('1 jan 2025 to 31 dec 2025'), [sec(2025, 0, 1), sec(2026, 0, 1)]);
});

test('parseRange: a carried year does not turn a new-year span inside out', () => {
  // Copying the stated year onto the other side put both ends in one year and
  // inverted the pair, and the repair then answered "dec 20 2026 to jan 5" with
  // the eleven months from 5 Jan back to 20 Dec, marked "dates swapped".
  const cases = [
    ['dec 20 2026 to jan 5',      sec(2026, 11, 20), sec(2027, 0, 6)],
    ['dec 20 to jan 5 2027',      sec(2026, 11, 20), sec(2027, 0, 6)],
    ['20 dec 2025 to 5 jan',      sec(2025, 11, 20), sec(2026, 0, 6)],
    ['dec 20 2026 to jan 5 2027', sec(2026, 11, 20), sec(2027, 0, 6)],
    // a year-less pair already crossed new year on its own, and still does
    ['dec 20 to jan 5',           sec(2025, 11, 20), sec(2026, 0, 6)],
  ];
  for (const [s, from, to] of cases) {
    const r = PR(s);
    assert.deepEqual([r.from, r.to, r.swapped], [from, to, false], s);
  }
  // reversed inside one year is still a swap: that reading is the shorter one
  const back = PR('dec 20 2026 to dec 5');
  assert.deepEqual([back.from, back.to, back.swapped], [sec(2026, 11, 5), sec(2026, 11, 21), true]);
  // nothing carries from today or yesterday, which wear this year because that
  // is when they are rather than because the line says so: offered the year
  // after on their word, "yesterday to jan 5" read as the six months AHEAD of
  // now instead of the six behind
  const fwd = PR('yesterday to jan 5');
  assert.deepEqual([fwd.from, fwd.to, fwd.swapped], [sec(2026, 0, 5), sec(2026, 6, 18), true]);
  // an ISO date does say its year, so that one still carries across new year
  assert.deepEqual(span('2026-07-08 to jan 5'), [sec(2026, 6, 8), sec(2027, 0, 6)]);
});

test('parseRange: only whole month names count, never a three-letter prefix', () => {
  // junk read as June, octopus as October, decade as December
  for (const s of ['junk', 'octopus', 'decade', 'maybe', 'augment', 'marching', 'jul 1 to junk'])
    assert.equal(PR(s), null, s);
  // real spellings still work, including the sept alias
  assert.deepEqual(span('sep'), [sec(2025, 8, 1), sec(2025, 9, 1)]);
  assert.deepEqual(span('sept'), [sec(2025, 8, 1), sec(2025, 9, 1)]);
  assert.deepEqual(span('september'), [sec(2025, 8, 1), sec(2025, 9, 1)]);
  assert.deepEqual(span('mar'), [sec(2026, 2, 1), sec(2026, 3, 1)]);
});

test('parseRange: two identical instants are a rejection, not a year', () => {
  // A zero-width pair reached the out-of-order repair, where rolling the start
  // back a year was the only candidate that came out longer than nothing - so a
  // mistyped moment committed, persisted and fetched the 365 days before it.
  for (const s of ['jul 1 9am to jul 1 9am', 'jul 1 9:00 to jul 1 9:00',
                   'jul 1 2026 9am to jul 1 2026 9am',
                   '2026-07-01 09:00 to 2026-07-01 09:00', 'now to now'])
    assert.equal(PR(s), null, s);
  // a lone moment with no second side is the same shape and the same answer
  assert.equal(PR('jul 1 9am'), null);
  // spans that only look zero-width are unaffected: a day named twice is that
  // whole day, and a bare time named twice is the night between the two
  assert.deepEqual(span('jul 1 to jul 1'), [sec(2026, 6, 1), sec(2026, 6, 2)]);
  assert.deepEqual(span('9am to 9am'), [sec(2026, 6, 18, 9, 0), sec(2026, 6, 19, 9, 0)]);
  // two whole units running, typed the wrong way round, are still a swap: their
  // bounds MEET rather than cross, because the end of the 1st is where the 2nd
  // begins, and that is not the same as naming one moment twice
  for (const [s, from, to] of [
    ['jul 2 to jul 1',           sec(2026, 6, 1),  sec(2026, 6, 3)],
    ['today to yesterday',       sec(2026, 6, 17), sec(2026, 6, 19)],
    ['2026-07-02 to 2026-07-01', sec(2026, 6, 1),  sec(2026, 6, 3)],
    ['jul 1 to jun 30',          sec(2026, 5, 30), sec(2026, 6, 2)],
    ['aug to jul',               sec(2026, 6, 1),  sec(2026, 8, 1)],
    ['2026 to 2025',             sec(2025, 0, 1),  sec(2027, 0, 1)],
  ]) {
    const r = PR(s);
    assert.deepEqual([r.from, r.to, r.swapped], [from, to, true], s);
  }
});

test('parseRange: an overnight span is the night, not the daytime complement', () => {
  // swapping 10pm/2am would answer with 2am to 10pm, a span nobody asked for; the
  // night between them is 10pm to 2am THE NEXT MORNING - a 4-hour span, not the
  // 28-hour two-night span the end-from-now reconstruction used to produce.
  assert.deepEqual(span('10pm to 2am'),
    [sec(2026, 6, 17, 22, 0), sec(2026, 6, 18, 2, 0)]);
  assert.deepEqual(span('22:00 to 02:00'),
    [sec(2026, 6, 17, 22, 0), sec(2026, 6, 18, 2, 0)]);
  // and a lone time is still a rejection, not 24 hours
  assert.equal(PR('9am'), null);
});

test('parseRange: from X to Y is a span, since X stays open-ended', () => {
  assert.deepEqual(span('from jul 1 to jul 8'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  assert.deepEqual(span('since jul 1 to jul 8'), [sec(2026, 6, 1), sec(2026, 6, 9)]);
  assert.equal(PR('since jul 1').to, 0);
});

test('parseRange: nothing predates the epoch, since rangeLoad would drop it on reload', () => {
  for (const s of ['until 1920', 'before 1950-01-01', '1 jan 1900 to 1 jan 1901'])
    assert.equal(PR(s), null, s);
});

test('parseRange: one unambiguous slash date settles the order for the whole line', () => {
  // Judged side by side, "7/1 to 7/15" came back with its two halves read in
  // different orders - the 15 forces month-first on the end while the start fell
  // back to a day-first locale, answering a two-week question with 7 Jan to 15 Jul.
  const cases = [
    // text,                 dayFirst, from,             to,                guessed
    ['7/1 to 7/15',          true,     sec(2026, 6, 1),  sec(2026, 6, 16),  false],
    ['7/1 to 13/1',          false,    sec(2026, 0, 7),  sec(2026, 0, 14),  false],
    ['7/1/2026 to 15/7/2026', true,    sec(2026, 0, 7),  sec(2026, 6, 16),  false],
    // nothing settles these, so the locale decides and the echo says it did
    ['1/7 to 8/7',           true,     sec(2026, 6, 1),  sec(2026, 6, 9),   true],
    ['1/7-8/7',              true,     sec(2026, 6, 1),  sec(2026, 6, 9),   true],
    // one side says day-first and the other month-first: the line proves nothing,
    // so each date keeps the order its own arithmetic gives it
    ['13/1 to 7/15',         false,    sec(2026, 0, 13), sec(2026, 6, 16),  false],
  ];
  for (const [s, df, from, to, guessed] of cases) {
    const r = PR(s, NOW, df);
    assert.deepEqual([r.from, r.to, r.guessed], [from, to, guessed], s);
  }
});

// ---------------------------------------------------------------------------
// Chart x-axis + speed-panel poll guard.
//
// drawXAxis only needs a 2D context that can measure and place text, so it runs
// here against a stub that RECORDS every fillText instead of painting it. The
// recorded x is the tick position (the end labels are edge-aligned, the interior
// ones centred, and in both cases fillText is passed the tick x), so a test can
// ask the one question that matters: does the label at this x name the time that
// the chart actually plotted at this x?
// ---------------------------------------------------------------------------
const CHART_DEFS = {
  drawXAxis: 'function drawXAxis', axFmtLadder: 'function axFmtLadder',
  AXF: 'const AXF',
  spdSyncPlan: 'function spdSyncPlan', xMap: 'function xMap',
};
const CNAMES = Object.keys(CHART_DEFS);
const cdefs = CNAMES.map(n => extract(CHART_DEFS[n])).join('\n');
// AXMON and AX_GAP are brace-less consts that extract() can't lift - pass them in,
// same as DAYN above.
const chartFactory = new Function('TC', 'AXMON', 'AX_GAP',
  cdefs + '\nreturn {' + CNAMES.join(',') + '};');
const AXMON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const C = chartFactory({ xLab: true, axis: '#888' }, AXMON, 10);

// 11px ui-monospace: every glyph the same width, which is what the real cull
// measures against. 6.6px is close enough that label widths - and therefore which
// labels the cull drops - match a browser within a pixel or two.
const CHW = 6.6;
function recCtx() {
  const calls = [];
  return {
    calls, font: '', fillStyle: '', textBaseline: '', textAlign: 'left',
    save() {}, restore() {},
    measureText(s) { return { width: s.length * CHW }; },
    fillText(t, x) { calls.push({ text: t, x, align: this.textAlign }); },
  };
}

// A desktop-width latency chart: floor(846/105) = 8, so the tick count is capped
// by the 6 ceiling and 7 labels are asked for - the shape all three defects showed up in.
const CW = 900, PADL = 44, PADR = 10, PLOT = CW - PADL - PADR;
const at = (y, mo, d, h, mi, s = 0) => Math.floor(new Date(y, mo, d, h, mi, s).getTime() / 1000);

// labelToTs reads an axis label back into the instant it names, resolving the
// day from the time the label sits next to (a bare clock label can belong to
// either side of a midnight). Throws on anything it can't parse, so a format
// change can't quietly weaken these tests into passing.
function labelToTs(label, nearTs) {
  const m = label.match(/^(?:(\d{1,2}) ([A-Za-z]{3}) )?(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) throw new Error('unparsable axis label: ' + JSON.stringify(label));
  const [, dd, mon, hh, mi, ss] = m;
  const near = new Date(nearTs * 1000);
  let best = null;
  for (let off = -1; off <= 1; off++) {
    const d = new Date(near.getFullYear(), near.getMonth(), near.getDate() + off,
      +hh, +mi, ss ? +ss : 0);
    if (dd) { d.setMonth(AXMON.indexOf(mon)); d.setDate(+dd); }
    const ts = Math.round(d.getTime() / 1000);
    if (best === null || Math.abs(ts - nearTs) < Math.abs(best - nearTs)) best = ts;
  }
  return best;
}

// The shape that broke the latency axis: a 1 day window whose middle 18 hours
// have no samples at all (the monitor was off), sampled once a minute either side.
function gappedSeries() {
  const pts = [];
  const push = t => pts.push({ t, ts: t, lat: 20, online: true });
  for (let i = 0; i < 118; i++) push(at(2026, 6, 25, 8, 36) + i * 60);   // 08:36 -> 10:33
  for (let i = 0; i < 242; i++) push(at(2026, 6, 26, 4, 34) + i * 60);   // 04:34 -> 08:35
  return pts;
}

test('drawXAxis: over a hole, every label names the time actually plotted at its x', () => {
  const pts = gappedSeries();
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  // Exactly the mapping drawChart plots with: x linear in TIME.
  const X = t => PADL + (t - t0) / (t1 - t0) * PLOT;
  const x = recCtx();
  C.drawXAxis(x, pts, 't', X, CW, 300, PADL, PADR, 'time');

  assert.ok(x.calls.length >= 5, 'expected a full axis, got ' + x.calls.length + ' labels');
  for (const c of x.calls) {
    // The time this chart really draws at this x, inverted from the same X().
    const want = t0 + (c.x - PADL) / PLOT * (t1 - t0);
    const got = labelToTs(c.text, want);
    // Tolerance is 60s: the label is truncated to the minute, so that is the
    // finest it can be right to. The defect was 8.2 HOURS.
    assert.ok(Math.abs(got - want) <= 60,
      `label ${JSON.stringify(c.text)} at x=${c.x.toFixed(1)} names ` +
      `${new Date(got * 1000).toLocaleString()} but that x plots ` +
      `${new Date(want * 1000).toLocaleString()} - off by ` +
      `${((got - want) / 3600).toFixed(2)}h`);
  }
  const seen = x.calls.map(c => c.text);
  assert.equal(new Set(seen).size, seen.length, 'duplicate labels on the axis: ' + seen.join(' | '));

  // Control: the SAME gapped array through the index-based mapping the speed
  // charts use. There every label must be the time of a real sample, and that
  // sample must plot within half a sample step of the tick.
  const xi = recCtx();
  const XI = C.xMap(pts, PADL, PADR, CW);
  C.drawXAxis(xi, pts, 'ts', XI, CW, 300, PADL, PADR);
  for (const c of xi.calls) {
    // Invert the INDEX mapping (not the time one): the sample that sits at this x.
    const want = pts[Math.round((c.x - PADL) / PLOT * (pts.length - 1))];
    const got = labelToTs(c.text, want.ts);
    assert.ok(Math.abs(got - want.ts) <= 60,
      `index-mode label ${JSON.stringify(c.text)} at x=${c.x.toFixed(1)} names ` +
      `${new Date(got * 1000).toLocaleString()}, but the sample at that x is ` +
      `${new Date(want.ts * 1000).toLocaleString()}`);
  }

  // And the latency chart must actually ask for time mode - the fix is only live
  // if the call site passes it.
  const call = script.match(/drawXAxis\(x, points, 't',[^\n]*/);
  assert.ok(call && /'time'/.test(call[0]),
    'drawChart must pass tMode=time to drawXAxis, got: ' + (call && call[0]));
});

test('drawXAxis: never draws more ticks than the series has distinct times', () => {
  // Four runs, the sparse series the 1y preset produced - it asked for 7 ticks
  // and several resolved to the same sample, so the axis read 21:21 three times.
  const base = at(2026, 6, 25, 21, 21);
  const pts = [0, 7 * 3600, 14 * 3600, 22 * 3600].map(o => ({ ts: base + o }));
  const x = recCtx();
  C.drawXAxis(x, pts, 'ts', C.xMap(pts, PADL, PADR, CW), CW, 300, PADL, PADR);
  const seen = x.calls.map(c => c.text);
  assert.ok(seen.length <= pts.length,
    `4 samples but ${seen.length} ticks: ` + seen.join(' | '));
  assert.equal(new Set(seen).size, seen.length, 'duplicate labels: ' + seen.join(' | '));

  // Two samples is two ticks, not seven.
  const two = [{ ts: base }, { ts: base + 3600 }];
  const x2 = recCtx();
  C.drawXAxis(x2, two, 'ts', C.xMap(two, PADL, PADR, CW), CW, 300, PADL, PADR);
  assert.equal(x2.calls.length, 2, 'two samples: ' + x2.calls.map(c => c.text).join(' | '));

  // A series with one instant repeated has no range to describe and draws nothing.
  const same = [{ ts: base }, { ts: base }, { ts: base }];
  const x3 = recCtx();
  C.drawXAxis(x3, same, 'ts', C.xMap(same, PADL, PADR, CW), CW, 300, PADL, PADR);
  assert.equal(x3.calls.length, 0);
});

test('drawXAxis: the label format is fine enough that neighbouring ticks differ', () => {
  // A 3 day window is past the 36h clock-time cutoff, so labels went date-only -
  // but 7 ticks across 3 days sit 12 hours apart, so the same date printed twice
  // in a row. Dense samples, so the tick cap is not what saves this.
  const start = at(2026, 6, 25, 0, 0);
  const pts = [];
  for (let i = 0; i <= 3 * 24 * 6; i++) pts.push({ ts: start + i * 600 });
  const x = recCtx();
  C.drawXAxis(x, pts, 'ts', C.xMap(pts, PADL, PADR, CW), CW, 300, PADL, PADR);
  const seen = x.calls.map(c => c.text);
  assert.ok(seen.length >= 5, 'expected a full axis, got ' + seen.join(' | '));
  for (let i = 1; i < seen.length; i++)
    assert.notEqual(seen[i], seen[i - 1],
      'neighbouring ticks read the same: ' + seen.join(' | '));

  // The ladder is what makes that possible: each span offers a finer fallback,
  // and every rung is strictly more detailed than the one above it.
  for (const span of [3 * 86400, 400 * 86400]) {
    const ladder = C.axFmtLadder(span);
    assert.ok(ladder.length > 1, 'span ' + span + ' has no finer format to fall back on');
    const d = new Date(2026, 6, 25, 9, 30, 15);
    const rendered = ladder.map(f => f(d));
    assert.equal(new Set(rendered).size, rendered.length, 'ladder rungs are not distinct');
  }
  // The top of each ladder is still what the span picked before - unchanged.
  const d = new Date(2026, 6, 25, 9, 30, 15);
  assert.equal(C.axFmtLadder(10 * 60)[0](d), '09:30:15');
  assert.equal(C.axFmtLadder(6 * 3600)[0](d), '09:30');
  assert.equal(C.axFmtLadder(10 * 86400)[0](d), '25 Jul');
  assert.equal(C.axFmtLadder(400 * 86400)[0](d), 'Jul 26');
});

test('spdSyncPlan: a status poll cannot repaint a span selected after it left', () => {
  // The race: the poll leaves under range A, the user picks range B (which bumps
  // speedSeq and leaves speedLoadedFor still on A), then the poll lands.
  const seqAtSend = 4;
  assert.equal(C.spdSyncPlan(seqAtSend, 5, 'from=1&to=2', 'from=3&to=4'), 'skip');

  // Nothing moved: the poll owns the panel and spdData really is this range.
  assert.equal(C.spdSyncPlan(4, 4, 'from=3&to=4', 'from=3&to=4'), 'sync');

  // The sequence settled but the fetch for B FAILED, so spdData is still A. A
  // sequence check alone would call this fresh and paint A over B.
  assert.equal(C.spdSyncPlan(4, 4, 'from=1&to=2', 'from=3&to=4'), 'stale');

  // An empty loadedFor is the third way in, and it has to read as stale too:
  // refreshSpeedChart empties the marker as a FORCED load begins, so this is a
  // status poll landing between "the user deleted these runs" and the refetch
  // returning. spdData is pre-delete, and 'loading range…' is the honest caption.
  assert.equal(C.spdSyncPlan(4, 4, '', 'from=3&to=4'), 'stale');

  // The call site must translate that into syncSpeedPanel(fresh) correctly:
  // skip paints nothing, stale paints the loading state, sync paints the data.
  const painted = [];
  const callSite = (seq, curSeq, loadedFor, wantQ) => {
    const plan = C.spdSyncPlan(seq, curSeq, loadedFor, wantQ);
    if (plan !== 'skip') painted.push(plan === 'sync');
  };
  callSite(4, 5, 'from=1&to=2', 'from=3&to=4');
  assert.deepEqual(painted, [], 'a superseded poll must not paint the panel at all');
  callSite(4, 4, 'from=1&to=2', 'from=3&to=4');
  assert.deepEqual(painted, [false], 'stale data must never be painted as fresh');
  callSite(4, 4, 'from=3&to=4', 'from=3&to=4');
  assert.deepEqual(painted, [false, true]);

  // And refreshStatus must actually route through it. The guard is only worth
  // anything at the call site, so assert the poll no longer re-asserts the old
  // window unconditionally and that it compares the sequence it LEFT under.
  assert.equal(script.match(/if\(speedFrozen\(\)\)\s*syncSpeedPanel\(true\);/), null,
    'refreshStatus still calls syncSpeedPanel(true) unconditionally when frozen');
  assert.ok(/const mySpeed=speedSeq;/.test(script),
    'refreshStatus must capture speedSeq before it awaits');
  assert.ok(/spdSyncPlan\(mySpeed, speedSeq, speedLoadedFor, speedWindowQuery\(\)\.q\)/.test(script),
    'refreshStatus must consult spdSyncPlan before painting the pinned panel');
});

// The RUN button offers "click to stop" for ANY running speedtest - the poll
// drives that from the backend's speedtest_running, so a scheduled run, a
// reconnect-triggered run, or one started in another tab all show it. The abort
// path must therefore cover the same set. It used to test only speedtestPending,
// a flag this tab sets when IT posts a run, so clicking the stop button on
// anything else started a second test, got the backend's already-running
// rejection, and left the original running.
test('speedtestAbortable: the stop path covers every run the button offers to stop', () => {
  // This tab's own run, once the poll has delivered its id: abortable.
  assert.equal(F.speedtestAbortable(true, false, 7), true);
  // A backend-originated run - the case that was broken.
  assert.equal(F.speedtestAbortable(false, true, 7), true);
  // Both, mid-handover between the POST and the poll.
  assert.equal(F.speedtestAbortable(true, true, 7), true);
  // Nothing running: a click means START, not stop.
  assert.equal(F.speedtestAbortable(false, false, 0), false);
  // A run whose id is not known yet - the optimistic paint before the poll
  // catches up - must NOT offer a stop: with no id the abort could only be the
  // id-less kind, which stops "whatever is running now" and can kill the NEXT
  // run if the one the operator meant ends while the confirm dialog is open.
  assert.equal(F.speedtestAbortable(true, false, 0), false);
  assert.equal(F.speedtestAbortable(false, true, 0), false);
  assert.equal(F.speedtestAbortable(true, true, 0), false);
});

test('speedtestBusy: any in-flight run is busy, id known or not', () => {
  assert.equal(F.speedtestBusy(true, false), true);
  assert.equal(F.speedtestBusy(false, true), true);
  assert.equal(F.speedtestBusy(false, false), false);
});

// The affordance and the abort read the same predicate, so the sub-poll window
// in which the id is unknown must LOOK different too: a button that says
// "click to stop" while a click can stop nothing (or worse, the wrong run) is
// the same lie the predicate was built to prevent. This drives the REAL
// setSpeedtestRunning against a fake button.
test('the RUN button does not offer to stop a run whose id it does not know', () => {
  const btn = { title: '', attrs: {}, classList: { toggle() {} },
    setAttribute(k, v) { this.attrs[k] = v; } };
  const when = { innerHTML: '', classList: { remove() {} } };
  const els = { runSpeed: btn, speedWhen: when };
  const defs = extract('function speedtestRunText') + '\n'
    + (script.includes('function speedtestBusy') ? extract('function speedtestBusy') + '\n' : '')
    + extract('function speedtestAbortable') + '\n'
    + extract('function setSpeedtestRunning');
  const set = new Function('$', 'esc', 'speedtestPending',
    'let speedtestRunningNow=false, speedtestRunId=0;\n' + defs + '\nreturn setSpeedtestRunning;')(
    id => els[id], s => String(s), false);
  set(true, '', false, 0);          // the optimistic paint: running, id unknown
  assert.ok(!/click to stop/.test(btn.title),
    'the button offers a stop it cannot deliver: with no id the click would send an id-less abort');
  assert.match(btn.title, /starting/i, 'the id-less window should read as a starting state');
  set(true, 'srv', false, 42);      // the poll delivered the id
  assert.match(btn.title, /click to stop/);
  set(false, '', false, 0);
  assert.match(btn.title, /Run a speedtest now/);
});

// --- and the caption when there is no run to describe at all -----------------
// setSpeedtestRunning writes "Running speedtest on ..." and only the status poll
// takes it down again - but the poll repainted the caption only when the daemon
// HAD a completed run, and painted the cards only then too. So with no run on
// record the panel got stuck: on a fresh install a first run aborted before it
// stored anything left "Running speedtest on ..." over an idle RUN button until a
// reload, and deleting the speed history left the seven cards and the "<server> -
// last <time>" line describing a run that no longer existed, beside a chart that
// had already repainted to "No speedtests in the last 1d".
test('a panel with no run left to describe blanks its cards and its caption', () => {
  const cards = ['dl', 'ul', 'sp_ping', 'sp_jitter', 'sp_loss', 'sp_bloat_dn', 'sp_bloat_up'];
  const els = {};
  for (const id of cards) els[id] = { textContent: '293 Mbps', title: 'Probed on the download path' };
  els.speedWhen = { textContent: 'Running speedtest on Mock Server, Nowhere…',
    classList: { removed: [], remove(c) { this.removed.push(c); } } };
  // The caption goes through setSpeedWhen (which compares before it writes, so a
  // live region is not re-announced every poll), so it comes along for the ride.
  const clear = new Function('$', extract('function setSpeedWhen') + '\n' + extract('function clearSpeedPanel') + '\nreturn clearSpeedPanel;')(id => els[id]);
  clear();
  for (const id of cards) assert.equal(els[id].textContent, '-', `${id} kept a deleted run's number`);
  assert.equal(els.sp_jitter.title, '', 'a tooltip describing how a vanished run was measured');
  assert.equal(els.sp_loss.title, '');
  assert.equal(els.speedWhen.textContent, '', 'the caption still claimed a run');
  assert.ok(els.speedWhen.classList.removed.includes('run-err'),
    'an error caption must not leave the empty state painted red');

  // And the status poll reaches it. This is the arm the caption branch never had:
  // "the daemon reports no completed run", which is what both a fresh install and
  // a just-deleted history look like.
  assert.ok(script.includes('} else if (s.speed_known && !s.speed && !speedFrozen()) {'),
    'refreshStatus no longer blanks the panel when the daemon reports no run');
  // The pinned-span path blanks the same seven cards for a range holding no runs,
  // and writes its own caption straight after - one list of card ids, not two.
  assert.ok(script.includes('if(last) setSpeedTiles(last);\n    else clearSpeedPanel();'),
    'an empty pinned span no longer blanks the cards, so it shows the last window\'s numbers');
});

// --- but only when the daemon really looked ----------------------------------
// The daemon sends `speed: null` for two different reasons: no test has ever
// finished, and this poll could not read the store - handleStatus logs that at
// debug level and answers 200 with the same null anyway, which is why it sends
// speed_known beside it. Only the first is "there is no run to describe".
// Blanking on the second empties the seven cards and the caption over a history
// that is all still there, and nothing else on the page contradicts it: the
// request succeeded, so the stale bar stays down, and the numbers reappear on
// the next good poll as if the panel had blinked for no reason.
test('the panel is blanked only by a poll that actually read the speed history', () => {
  const arm = script.match(/\} else if \(([^\n]*?)\) \{\n(?:\s*\/\/[^\n]*\n)+\s*clearSpeedPanel\(\);/);
  assert.ok(arm, 'the empty-panel arm in refreshStatus has moved - find it and re-pin this test');
  const blanks = new Function('s', 'speedFrozen', `return !!(${arm[1]});`);
  const live = () => false, pinned = () => true;
  assert.equal(blanks({ speed: null, speed_known: true }, live), true,
    'a poll that read the history and found no run must blank the panel');
  assert.equal(blanks({ speed: null, speed_known: false }, live), false,
    'a poll whose store read failed sends the same null - it is no evidence the runs are gone');
  assert.equal(blanks({}, live), false,
    'a payload that never mentioned the speed history says nothing about it either way');
  assert.equal(blanks({ speed: { ts: 1 }, speed_known: true }, live), false,
    'a poll carrying a run must not blank the panel that just described it');
  assert.equal(blanks({ speed: null, speed_known: true }, pinned), false,
    'a pinned span owns these cards - syncSpeedPanel blanks them there, not the status poll');
});

// The affordance and the action must be driven by the same state, not by two
// variables that happen to agree today.
test('the RUN click handler consults speedtestAbortable, not the local flag alone', () => {
  assert.ok(/if\(speedtestAbortable\(speedtestPending, speedtestRunningNow, speedtestRunId\)\)/.test(script),
    'the click handler must branch on speedtestAbortable(pending, running, runId)');
  assert.equal(/if\(speedtestPending\)\{\s*\n\s*if\(!confirm\('Stop the running speedtest/.test(script), false,
    'the old pending-only abort guard is still there');
  // setSpeedtestRunning is the single place that learns the backend state, so it
  // must be what records it.
  assert.ok(/function setSpeedtestRunning\(running,[^)]*\)\{\s*\n\s*speedtestRunningNow=!!running;/.test(script),
    'setSpeedtestRunning must record the backend running state it was handed');
  // The stop request must name the run the operator decided about, captured
  // BEFORE confirm() blocks the tab - by the time they answer, that run may have
  // finished and another started. Matching on the parameter list rather than this
  // invariant is what made the assertion above break when runId was added.
  assert.ok(/const target=speedtestRunId;\s*\n\s*if\(!confirm\('Stop the running speedtest/.test(script),
    'the run id must be captured before the confirm dialog, not after it');
  // The abort always names its run. The id-less form asked the daemon to stop
  // "whatever is running now" - Abort(0) - which bypasses the identity check the
  // id exists for, so the fallback must be gone, not merely rarely taken.
  assert.ok(/const q='\?run='\+encodeURIComponent\(target\);/.test(script),
    'the abort request must always carry the run id');
  assert.equal(/target\?\('\?run='/.test(script), false,
    'the id-less abort fallback is still there');
  // A busy click with no id yet must do NOTHING: not abort (no id to name), and
  // not fall through to the start path, where the POST would only collect the
  // daemon’s already-running rejection.
  assert.ok(/if\(speedtestBusy\(speedtestPending, speedtestRunningNow\)\) return;/.test(script),
    'a busy-but-id-less click must be swallowed, not turned into a second run');
});

// A POST to /api/logs answers with a fresh 500-line WINDOW, never a delta. The
// pane meanwhile accumulates well past that from the 2.5s delta polls, up to the
// ring's 4000 lines. Repainting from every POST therefore discarded the operator's
// scrollback - and the worst trigger was the Redact-PII switch, a pure display
// flip that had already been applied locally with no round-trip.
test('logPostAction: only a clear repaints the pane, and a clear is what rotates the epoch', () => {
  // Same epoch = the ring is unchanged; a level or redact flip must not repaint.
  assert.equal(F.logPostAction('ep-1', 'ep-1'), 'settings');
  // A clear rotates the epoch, so the pane must be replaced.
  assert.equal(F.logPostAction('ep-2', 'ep-1'), 'replace');
  // First load, nothing held yet.
  assert.equal(F.logPostAction('ep-1', null), 'replace');
});

test('postLogs consults logPostAction instead of repainting on every POST', () => {
  assert.ok(/if\(logPostAction\(d\.epoch, logEpoch\)==='replace'\)/.test(script),
    'postLogs must branch on logPostAction');
  assert.equal(/if\(my===logsSeq\)\{ setLogStall\(false\); renderLogs\(d, false\); \}/.test(script), false,
    'the unconditional repaint is still there, so a Redact flip still wipes scrollback');
});

// The server discloses thinning in X-Sampled / X-Total-Count. The dashboard threw
// those away, so the chart, the stat tiles and the three average pills all
// described a ~1500-run sample while the pills were labelled averages "across the
// range". A mean over a positional stride is not the range's mean - the stride
// keeps every Nth run, so periodic data aliases.
test('spdAvgNote: the pills admit when they describe a sample', () => {
  assert.equal(F.spdAvgNote(false, 900, 900), '', 'a complete window needs no caveat');
  const note = F.spdAvgNote(true, 40000, 1500);
  assert.match(note, /1500/, 'must say how many runs were actually averaged');
  assert.match(note, /40000/, 'must say how many are in the range');
});

test('the speed chart reads the thinning headers it is sent', () => {
  assert.ok(/r\.headers\.get\('X-Sampled'\)/.test(script),
    'refreshSpeedChart must read X-Sampled');
  assert.ok(/r\.headers\.get\('X-Total-Count'\)/.test(script),
    'refreshSpeedChart must read X-Total-Count');
  assert.ok(/spdAvgNote\(spdSampled, spdTotalRuns\|\|spdTotal, spdRunCount\(spdData\)\)/.test(script),
    'paintSpdAvgs must pass the sampling state into the pill labels, over the run count the mean itself used');
});

// The average pill rounds to whole milliseconds. A mean over a window of runs does
// not have tenth-of-a-millisecond resolution, so printing one implies precision
// the figure does not have. pingText - which renders a SINGLE run in the tile
// beside it - deliberately keeps its decimal.
test('pingAvgText: the average pill shows whole milliseconds', () => {
  assert.equal(F.pingAvgText(22.1), '22 ms');
  assert.equal(F.pingAvgText(22.5), '23 ms', 'rounds, not truncates');
  assert.equal(F.pingAvgText(22.4), '22 ms');
  assert.equal(F.pingAvgText(9.6), '10 ms');
  // 0 means "not probed", the same rule pingText follows and /metrics gates on.
  assert.equal(F.pingAvgText(0), '-');
  assert.equal(F.pingAvgText(null), '-');
  assert.equal(F.pingAvgText(undefined), '-');
});

test('the single-run ping tile keeps its decimal', () => {
  assert.equal(F.pingText(22.1), '22.1 ms', 'one measurement does resolve to a tenth');
  assert.ok(/\$\('sp_ping'\)\.textContent = pingText\(/.test(script),
    'the tile must still use pingText');
  // Pinned by which formatter each consumer calls, not by the whole argument list -
  // an argument-shape regex breaks on unrelated refactors and teaches people to
  // "fix" the test rather than read it.
  assert.ok(/setSpdAvg\('spdAvgPing'[^)]*pingAvgText\(/.test(script),
    'the average pill must use pingAvgText');
});

// The sampling caveat rides in the pill's ACCESSIBLE NAME, but setSpdAvg returns
// early when the VISIBLE text is unchanged - and the visible text is a rounded
// number. So when a window becomes sampled without the rounded average moving, the
// caveat is never written at all: the pill silently keeps describing a ~1500-run
// sample as the average across the whole range.
//
// The in-code comment on that early return says the accessible name "is derived
// from the same txt as the content, so it can never be left behind by this guard".
// That stopped being true the moment the name gained a note the text does not
// carry.
test('setSpdAvg: the sampling caveat lands even when the rounded value does not move', () => {
  fakePill = fakeEl();
  // Complete window first.
  F.setSpdAvg('spdAvgDn', 'average download', '50 Mbps');
  assert.equal(fakePill.textContent, '50 Mbps');
  assert.equal(fakePill.getAttribute('aria-label'), 'average download 50 Mbps');

  // Now the same rounded figure, but the window is a SAMPLE - the caveat is in the
  // name only, so the visible text is byte-identical.
  const note = F.spdAvgNote(true, 40000, 1500);
  F.setSpdAvg('spdAvgDn', 'average download', '50 Mbps', true, note);
  assert.match(fakePill.getAttribute('aria-label'), /1500/,
    'the caveat never reached the pill: the early return is gated on the rounded ' +
    'visible text, which did not change');
  assert.match(fakePill.getAttribute('aria-label'), /40000/);
});

// ...and leaving the sampled state must clear it again.
test('setSpdAvg: the caveat is removed when the window is complete again', () => {
  fakePill = fakeEl();
  F.setSpdAvg('spdAvgDn', 'average download', '50 Mbps', true, F.spdAvgNote(true, 40000, 1500));
  F.setSpdAvg('spdAvgDn', 'average download', '50 Mbps', false, '');
  assert.equal(fakePill.getAttribute('aria-label'), 'average download 50 Mbps',
    'a stale caveat survived the window becoming complete');
});

// The guard still has to do its job: paintSpdAvgs runs once per animation frame
// while the pointer is over a chart, so an unchanged pill must not be rewritten.
test('setSpdAvg: an entirely unchanged pill is still not rewritten', () => {
  // Count writes rather than mutating the node: overwriting textContent would make
  // it genuinely differ, so the guard would be right to write again and the test
  // would be measuring its own tampering.
  let textWrites = 0, attrWrites = 0;
  const counted = () => { let t = ''; return { get textContent() { return t; }, set textContent(v) { textWrites++; t = v; } }; };
  fakePill = {
    val: counted(), attrs: {}, classList: { toggle() {} },
    querySelector() { return this.val; },
    setAttribute(k, v) { attrWrites++; this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; },
  };
  F.setSpdAvg('spdAvgDn', 'average download', '50 Mbps');
  const t0 = textWrites, a0 = attrWrites;
  F.setSpdAvg('spdAvgDn', 'average download', '50 Mbps');
  assert.equal(textWrites, t0, 'rewrote identical visible text');
  assert.equal(attrWrites, a0, 'rewrote an identical accessible name');
});

// The coverage note is shown when a window was not watched end to end. It treats
// anything under 99.9% as partial but printed the percentage with no decimals, so
// coverage between 99.5% and 99.9% rounded up to "100%" and the sentence
// contradicted itself: "monitored 100% of this window; the rest was not
// monitored". The reader is left unable to tell whether they are looking at a
// rounding artefact or a real gap.
test('upCovNote: a partial window never claims to be complete', () => {
  for (const cv of [0.995, 0.996, 0.998, 0.9989]) {
    const s = F.upCovNote(cv);
    assert.notEqual(s, '', `coverage ${cv} is partial and must say something`);
    assert.ok(!/monitored 100% of this window/.test(s),
      `coverage ${cv} rendered as "${s}" - it says 100% and then says the rest was not monitored`);
  }
});

test('upCovNote: the ordinary cases are unchanged', () => {
  assert.equal(F.upCovNote(null), '');
  assert.equal(F.upCovNote(1), '', 'full coverage says nothing');
  assert.equal(F.upCovNote(0.9995), '', 'above the threshold says nothing');
  assert.match(F.upCovNote(0), /nothing was monitored/);
  assert.match(F.upCovNote(0.5), /monitored 50% of this window/, 'a clear figure keeps its round form');
  assert.match(F.upCovNote(0.62), /monitored 62% of this window/);
  // Flooring must not turn "a little was watched" into "none was", which is the
  // same error the other way round; real zero has its own sentence.
  assert.match(F.upCovNote(0.004), /monitored <1% of this window/);
  assert.match(F.upCovNote(0), /nothing was monitored/);
});

// The whole-percent arm used toFixed(0), which rounds to NEAREST: every x.5-x.9
// coverage displayed one percent higher than measured (98.5% read "monitored
// 99%"), violating the floor guarantee the comment above the code promises. The
// cases above all sit where round==floor, so they never caught it.
test('upCovNote: a half-way figure floors, it never rounds coverage up', () => {
  assert.match(F.upCovNote(0.985), /monitored 98% of this window/);
  assert.match(F.upCovNote(0.989), /monitored 98% of this window/);
  assert.match(F.upCovNote(0.645), /monitored 64% of this window/);
  assert.match(F.upCovNote(0.115), /monitored 11% of this window/);
  assert.match(F.upCovNote(0.015), /monitored 1% of this window/);
  // The bands either side are untouched: >=99 keeps its floored decimal, and
  // below 1% the "<1" wording still owns it.
  assert.match(F.upCovNote(0.9905), /monitored 99\.0% of this window/);
  assert.match(F.upCovNote(0.009), /monitored <1% of this window/);
});

// Until now the coverage caveat reached the eye through a title attribute only.
// Phones do not show those at all and keyboard focus does not reliably surface one
// either, so a window that was half monitored but flawless while watched rendered
// as a bare 100.000% with nothing to say otherwise. (A screen reader did get it,
// out of the pill's accessible name.) The popover is the one place already reachable
// by tap and by keyboard, so the note goes there in visible text.
test('upCovFoot: the popover says out loud that a window is only partly covered', () => {
  const foot = F.upCovFoot(0.5, '7d');
  // The wording is upCovNote's alone - the footer must not paraphrase it, or the pill,
  // its accessible name and the popover start telling slightly different stories.
  assert.ok(foot.includes(F.upCovNote(0.5)), 'the note is not carried verbatim: ' + foot);
  // It names the window, because the popover lists several and the note itself says
  // only "this window".
  assert.ok(foot.includes('7d'), foot);
  assert.match(F.upCovFoot(0, '1d'), /nothing was monitored/);
  // Nothing to disclose, nothing rendered - no empty box at the foot of the popover.
  assert.equal(F.upCovFoot(1, '7d'), '', 'a fully covered window has no caveat');
  assert.equal(F.upCovFoot(null, '7d'), '', 'nor has one the server said nothing about');
  assert.equal(F.upCovFoot(undefined, '7d'), '');
  // And the popover actually renders it - a function nothing calls discloses nothing.
  assert.match(extract('function showUptimePop'), /upCovFoot\(/,
    'the popover does not put the note on screen');
});

// ...but the PILL is deliberately not outlined for it. The dashed marker the
// sampled speed averages carry says "this figure does not describe the whole of
// what it names", which is true of a partly-covered uptime too - except that
// coverage drops below 99.9% on any restart, pause or power-button toggle, so the
// marker would be lit more often than not and would stop reading as a caveat.
// The note itself is not dropped: it still reaches the title, the accessible name
// and the popover, where it can be stated in words instead of hinted at.
//
// Pinned at the source because the pill is a markup string built deep inside
// refreshStatus, which cannot be driven from here.
test('the uptime pill carries its coverage note without being outlined', () => {
  // The interactive pill, not the `upv==null` dash fallback beside it.
  const pill = script.match(/`<span class="pill stat-up"[^`]*role="button"[^`]*`/);
  assert.ok(pill, 'could not find the interactive uptime pill markup');
  assert.ok(!/sampled/.test(pill[0]),
    'the uptime pill is marked sampled again; that outline is on more often than off');
  assert.ok(!/\.stat-up\.sampled/.test(html),
    'the stylesheet still gives the uptime pill a dashed outline');
  // The caveat must survive losing its visual marker, in all three places.
  assert.match(pill[0], /title="\$\{upTitle\}"/, 'the note no longer reaches the title');
  assert.match(script, /upTitle = upNote \|\|/, 'upTitle no longer carries the note');
  assert.match(script, /upAria[\s\S]{0,200}upNote/, 'the accessible name no longer carries the note');
  assert.match(extract('function showUptimePop'), /upCovFoot\(/,
    'the popover no longer states the note');
  // The speed averages keep theirs - they are a different case, sampled only when
  // the range genuinely exceeds what the chart drew.
  assert.match(html, /\.chart-stat\.sampled\{border-style:dashed/,
    'the speed averages lost their marker too');
});

// The server caps a bare log read at 500 lines while retaining up to 4000, and
// reports both in the response. The viewer discarded them, so the pane - and the
// Copy button, which serialises what the pane holds - presented the newest slice as
// though it were the whole retained log.
test('logTruncNote: says so when the pane holds only part of the retained log', () => {
  assert.match(F.logTruncNote(500, 4000), /newest 500 of 4000/);
  assert.match(F.logTruncNote(500, 4000), /Download/, 'must point at the way to get all of it');
  // Nothing to say when the pane already has everything.
  assert.equal(F.logTruncNote(4000, 4000), '');
  assert.equal(F.logTruncNote(120, 120), '');
  // A pane that has grown past the initial tail via delta polls is complete too.
  assert.equal(F.logTruncNote(4000, 3999), '');
});

// logShownCount is the "shown" figure the truncation note discloses: what the
// pane holds once this response is applied. Only an append adds this response's
// lines to what is rendered; a skip leaves the pane exactly as it is, and using
// the response's (empty) line count there is what wrote "the newest 0 of N".
test('logShownCount: skip keeps the rendered count, replace takes the response, append adds', () => {
  const LS = new Function(extract('function logShownCount') + '\nreturn logShownCount;')();
  assert.equal(LS('skip', 500, 0), 500);
  assert.equal(LS('replace', 500, 120), 120);
  assert.equal(LS('append', 500, 2), 502);
});

// The note block's own comment says it is "driven off the entries actually
// rendered rather than off this response" - but the shown count was taken from
// the response's lines for every non-append mode. An idle delta poll (mode
// 'skip', the pane's steady state at the 2.5s cadence) carries zero lines, so
// 2.5s after the About tab opened a correct "newest 500 of 4000" was rewritten
// to "newest 0 of 4000" - and a COMPLETE 300-of-300 pane gained a fabricated
// truncation banner. This drives the REAL renderLogs with stub DOM, so it pins
// the wiring and not just the helper above.
function driveLogPane() {
  const parts = ['function logMerge', 'function logTruncNote'];
  if (script.includes('function logShownCount')) parts.push('function logShownCount');
  parts.push('function renderLogs');
  const defs = parts.map(extract).join('\n');
  const els = {
    logWindow: { contains: () => false },
    logTrunc: { textContent: '', hidden: true },
  };
  const state = 'let logMaskInit = true, logMasked = false, logEpoch = null, logCursor = null;\n'
    + 'let logPainted = false, logEntries = [];\nconst LOG_VIEW_MAX = 4000;\n'
    + 'const paintLogs = () => { logPainted = true; };\n'
    + 'const appendLogs = () => {};\nconst updateLogDownload = () => {};\n';
  const render = new Function('$', 'window', state + defs + '\nreturn renderLogs;')(
    id => els[id], { getSelection: () => null });
  return { render, note: () => ({ text: els.logTrunc.textContent, hidden: els.logTrunc.hidden }) };
}
const logLines = n => Array.from({ length: n }, (_, i) => ({ raw: 'l' + i, masked: 'l' + i }));

test('log truncation note: an idle delta poll does not rewrite the shown count', () => {
  const { render, note } = driveLogPane();
  // First load: the newest 500 of a 4000-line ring.
  render({ epoch: 'r1', lines: logLines(500), next_seq: 4000, dropped: 0, buffered: 4000 }, false);
  assert.match(note().text, /newest 500 of 4000/);
  // The steady state: a quiet 2.5s delta ('skip'). The pane still shows 500 lines.
  render({ epoch: 'r1', lines: [], next_seq: 4000, dropped: 0, buffered: 4000 }, true);
  assert.match(note().text, /newest 500 of 4000/,
    'an empty delta rewrote the note from the response instead of the rendered pane');
  assert.equal(note().hidden, false);
  // New lines still advance the count - the append arm was always right.
  render({ epoch: 'r1', lines: logLines(2), next_seq: 4002, dropped: 0, buffered: 4000 }, true);
  assert.match(note().text, /newest 502 of 4000/);
});

test('log truncation note: a complete pane stays unbannered across idle polls', () => {
  const { render, note } = driveLogPane();
  render({ epoch: 'r1', lines: logLines(300), next_seq: 300, dropped: 0, buffered: 300 }, false);
  assert.equal(note().hidden, true, 'the whole ring is on screen; there is nothing to disclose');
  render({ epoch: 'r1', lines: [], next_seq: 300, dropped: 0, buffered: 300 }, true);
  assert.equal(note().hidden, true, 'an idle poll fabricated a truncation banner for a complete pane');
  assert.equal(note().text, '');
});

// The 2.5s poll must not be gated on the log-level switch. That switch decides
// whether the daemon produces lines; a tab with logging off still has to notice a
// Clear performed in another tab, which is signalled by the epoch changing.
test('the log poll is not gated on the logging switch', () => {
  assert.equal(/setInterval\(\(\)=>\{ if\(!document\.hidden && \$\('setLogOn'\) && \$\('setLogOn'\)\.checked/.test(script), false,
    'the poll still requires logging to be on, so a tab with it off never sees a clear');
  assert.ok(/setInterval\(\(\)=>\{ if\(!document\.hidden[^\n]*\n\s*&& \$\('drawer'\)\.classList\.contains\('open'\)/.test(script),
    'the poll should run whenever the About tab is open and visible');
});

// --- the Connection panel when no lookup is coming -------------------------
//
// Automatic connection lookups are gated on BOTH the connection-info setting and
// the monitoring power button (main.go: EnabledFn = Monitoring() && NetinfoEnabled()).
// With no cached snapshot and neither of those on, nothing will ever fetch one, so
// the panel must say so and stop asking. Saying "gathering…" and re-polling every
// 3s forever promises work that is not happening.
//
// This drives the REAL refreshNetinfo out of index.html with stubs, so it fails if
// the shipped early-return logic changes.
// TILE_GATE is the real .section-hidden check out of the page, injected into
// every driver below so they answer with the shipped gate rather than a stub.
const TILE_GATE = extract('function sectionHidden') + '\n' + extract('function tileIdle');
// A document whose only .panel is `section`, hidden or not, for that gate.
const gateDoc = (section, hidden) => ({
  querySelector: sel => sel === '.panel[data-section="' + section + '"]'
    ? { classList: { contains: c => c === 'section-hidden' && hidden } } : null,
});
function driveNetinfo({ netinfoOff = false, monitoring = true, snapshot = {}, hidden = false, force = false, bridgedContainer = false } = {}) {
  const body = extract('async function refreshNetinfo');
  const panel = { innerHTML: '' };
  const warn = { innerHTML: '', classList: { add() {}, remove() {} } };
  const refreshBtn = { classList: { contains: () => false } };
  const els = { netinfo: panel, netinfoWarn: warn, netinfoRefresh: refreshBtn };
  const scheduled = [], fetched = [];
  const $ = id => els[id] || { innerHTML: '', classList: { add() {}, remove() {}, contains: () => false },
    setAttribute() {}, getAttribute() {}, hidden: false };
  // netinfoIdleReason is pulled from the same source, not restated here: the
  // whole point of the fix is that one answer drives both call sites.
  const idle = script.includes('function netinfoIdleReason') ? extract('function netinfoIdleReason') : '';
  // netinfoEmpty comes out of the page for the same reason: whether a snapshot is
  // worth drawing is the thing under test, so a stub here would test nothing.
  const empty = script.includes('function netinfoEmpty') ? extract('function netinfoEmpty') : '';
  const make = new Function(
    '$', 'fget', 'syncNetinfoOffMark', 'netinfoOff', 'monitoring', 'setTimeout', 'clearTimeout',
    'labelInfoBubbles', 'esc', 'document', 'bridgedContainer',
    TILE_GATE + '\n' + idle + '\n' + empty + '\nlet netinfoSeq = 0, netinfoRetry = null;\n' + body
    + '\nreturn Object.assign(refreshNetinfo, { seq: () => netinfoSeq });');
  const fn = make(
    $,
    async (url, _ms, opt) => { fetched.push((opt && opt.method) || 'GET'); return { json: async () => snapshot }; },
    () => {},
    netinfoOff, monitoring,
    (f, ms) => { scheduled.push(ms); return 1; },
    () => {},
    () => {},
    s => String(s),
    gateDoc('connection', hidden),
    bridgedContainer,
  );
  return fn(force).then(() => ({ html: panel.innerHTML, polls: scheduled.length, fetched, seq: fn.seq() }));
}

test('connection panel: nothing cached and monitoring paused -> says so, stops polling', async () => {
  const { html, polls } = await driveNetinfo({ monitoring: false, snapshot: {} });
  assert.ok(!/gathering/.test(html),
    'the panel says "gathering…" while the monitor is paused, so no lookup is coming and none ' +
    'will: automatic lookups need the power button on. It is describing work that is not ' +
    'happening. Got: ' + html);
  assert.equal(polls, 0,
    'it also re-polls every 3s forever waiting for a snapshot nothing will ever fetch');
});

test('connection panel: nothing cached and connection info off -> unchanged behaviour', async () => {
  const { html, polls } = await driveNetinfo({ netinfoOff: true, snapshot: {} });
  assert.match(html, /not looked up yet/);
  assert.equal(polls, 0);
});

test('connection panel: nothing cached but monitoring on -> still gathers and polls', async () => {
  const { html, polls } = await driveNetinfo({ monitoring: true, snapshot: {} });
  assert.match(html, /gathering/, 'a healthy first run must still show progress');
  assert.equal(polls, 1, 'and keep polling until the first snapshot lands');
});

// Stopping the poll when nothing is coming (above) means something has to start it
// again. Turning monitoring back on is that something: the panel is sitting on
// "not looked up yet" with no timer pending, so unless the resume triggers a
// render the panel stays stuck on a message that is no longer true.
//
// setPowerUI runs on EVERY status poll, so it must fire only on the transition -
// a refresh per poll would hammer the endpoint the panel just stopped calling.
function drivePower(sequence) {
  const body = extract('function setPowerUI');
  const btn = { classList: { toggle() {} }, setAttribute() {}, title: '' };
  const calls = [];
  const make = new Function('$', 'syncNetinfoOffMark', 'refreshNetinfo', 'monitoring',
    body + '\nreturn { setPowerUI, state: () => monitoring };');
  const api = make(() => btn, () => {}, () => calls.push(1), sequence.shift());
  for (const on of sequence) api.setPowerUI(on);
  return calls.length;
}

// An IPv6-only host is a complete answer, not a missing one: the daemon leaves the
// v4 address blank on purpose there and fills in the v6 address, ISP, city and PoP,
// and its DNS egress row only appears once the resolver echo has answered. The
// panel's empty test asked for a v4 address, an error or that DNS egress, so the
// whole snapshot went unrendered behind "gathering..." while the 3s catch-up poll
// re-asked for it forever.
test('connection panel: an IPv6-only snapshot is drawn, not mistaken for nothing', async () => {
  const v6only = {
    public_ip: '', public_ipv6: '2001:db8:0:1::10', hostname: 'host6.example.net',
    isp: 'AS64500 Example Fibre', city: 'Toronto', country: 'CA', cf_colo: 'YYZ',
    exit_unavailable: 'needs IPv4 (this host is IPv6-only)', updated_at: 1788290000,
  };
  const { html, polls } = await driveNetinfo({ snapshot: v6only });
  assert.doesNotMatch(html, /gathering/,
    'a snapshot carrying an address, an ISP, a city and a PoP is not "nothing yet". Got: ' + html);
  assert.match(html, /2001:db8:0:1::10/, 'the IPv6 address is what this host has');
  assert.match(html, /AS64500 Example Fibre/);
  assert.match(html, /Toronto, CA/);
  assert.match(html, /YYZ/, 'and the Cloudflare PoP it reaches');
  assert.equal(polls, 0,
    'and nothing is being waited for, so the 3s catch-up poll must not be armed - it fired ' +
    'about 1200 times an hour for as long as the host stayed IPv6-only');

  // The catch-up poll still has to exist for the state it was written for.
  const first = await driveNetinfo({ snapshot: {} });
  assert.match(first.html, /gathering/, 'a genuinely empty snapshot still says so');
  assert.equal(first.polls, 1, 'and still polls fast until the first one lands');

  // The predicate is the union of what the rows are built from; any one of these
  // alone is something to show, and a snapshot with none of them is not.
  const isEmpty = new Function(extract('function netinfoEmpty') + '\nreturn netinfoEmpty;')();
  assert.equal(isEmpty(null), true);
  assert.equal(isEmpty({}), true);
  assert.equal(isEmpty({ updated_at: 1788290000, exit_unavailable: 'needs IPv4' }), true,
    'a stamp and a reason the Exit row is hidden draw no rows between them');
  for (const [what, n] of [
    ['public_ip', { public_ip: '203.0.113.9' }],
    ['public_ipv6', { public_ipv6: '2001:db8::1' }],
    ['error', { error: 'ip lookup failed' }],
    ['dns_upstream', { dns_upstream: { ip: '1.1.1.1', provider: 'Cloudflare' } }],
    ['dns_configured', { dns_configured: ['192.168.1.1'] }],
    ['isp', { isp: 'AS64500 Example Fibre' }],
    ['city', { city: 'Toronto' }],
    ['country', { country: 'CA' }],
    ['cf_colo', { cf_colo: 'YYZ' }],
    ['exit router', { exit: { ip: '198.51.100.1' } }],
    ['exit city', { exit: { loc: 'Ottawa' } }],
    ['handoff', { exit: { next_name: 'ix1' } }],
  ]) assert.equal(isEmpty(n), false, what + ' alone draws a row, so the panel is not empty');
  assert.equal(isEmpty({ dns_configured: [] }), true, 'an empty list is not a configured resolver');
});

test('turning monitoring back on releases the connection panel, once', () => {
  assert.equal(drivePower([false, true]), 1,
    'resuming must re-render the Connection panel: the poll stopped while paused, so nothing ' +
    'else will clear "not looked up yet"');
  assert.equal(drivePower([true, true, true]), 0,
    'an unchanged power state must not refresh - setPowerUI runs on every status poll');
  assert.equal(drivePower([true, false]), 0,
    'pausing must not trigger a lookup that the pause exists to stop');
});

// --- the Import button's upload ---------------------------------------------
//
// The server streams an import in and imposes no ceiling on the body, and a
// default export of a year's monitoring runs to hundreds of megabytes. Reading
// the file with f.text() first defeats all of that in the browser: the whole
// backup becomes a JS string, and fetch then makes a second copy of it as UTF-8
// bytes. Handing fetch the File instead lets the browser stream it off disk.
//
// This drives the REAL click handler out of index.html against stubs, so it fails
// if the shipped upload changes shape.
function driveImport({ ok = true, resp = {}, fetchFails = false } = {}) {
  let handler = null;
  const file = { name: 'backup.json', size: 290 * 1024 * 1024, reads: 0,
    async text() { this.reads++; return '{}'; } };
  // A real classList, so the shipped btnBusy runs unmodified and the spinner swap
  // is observed rather than stubbed away.
  const classes = new Set();
  const btn = { disabled: false, addEventListener: (_ev, fn) => { handler = fn; },
    classList: { toggle: (c, on) => { on ? classes.add(c) : classes.delete(c); },
      add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
    setAttribute: (k, v) => { btn._attrs = Object.assign(btn._attrs || {}, { [k]: v }); },
    removeAttribute: k => { if (btn._attrs) delete btn._attrs[k]; },
    _attrs: {}, classes };
  const msg = { textContent: '' };
  const els = { importBtn: btn, importFile: { files: [file] }, importMsg: msg,
    outagesSection: { style: { display: 'none' } } };
  const sent = { body: undefined, headers: null, disabledMidUpload: null };
  const fetchStub = async (_url, opt) => {
    sent.body = opt.body; sent.headers = opt.headers;
    sent.disabledMidUpload = btn.disabled; // a second click here would upload twice
    sent.busyMidUpload = classes.has('busy'); // and the label is a spinner while it runs
    if (fetchFails) throw new Error('network went away');
    return { ok, status: ok ? 200 : 500, json: async () => resp,
      text: async () => JSON.stringify(resp) };
  };
  const noop = async () => {};
  const register = new Function('$', 'getCats', 'fetch', 'confirm', 'loadSettings',
    'loadAccess', 'formSnapshot', 'refreshStatus', 'refreshChart', 'refreshSpeedChart',
    'refreshHeatmap', 'loadOutages', 'document',
    'let savedBody = null;\n' + extract('function btnBusy(') + '\n' +
    extract("$('importBtn').addEventListener('click'") + ');');
  register(id => els[id], () => ['pings'], fetchStub, () => true, noop, noop,
    () => '', () => {}, () => {}, () => {}, () => {}, noop, FOCUSLESS_DOC);
  sent.busyMidUpload = null;
  const origFetch = fetchStub;
  return handler().then(() => ({ file, btn, msg, sent, classes }));
}

// A button the page disables is BLURRED by the browser, and focus falls to
// <body>: Enter on Auto, Find, Export or Import threw the reader to the top of
// the document for however long the work took and left them there. btnBusy is
// the one place all four go through, so it is the one place the keyboard is
// handed back. The stub button below blurs itself the way a real one does, or
// there would be nothing here to put right.
function driveBtnBusy() {
  const body = { tag: 'BODY' };
  const doc = { body, activeElement: body };
  const btn = { _disabled: false, _attrs: {},
    classList: { toggle() {} },
    setAttribute(k, v) { this._attrs[k] = v; }, removeAttribute(k) { delete this._attrs[k]; },
    get disabled() { return this._disabled; },
    // What the browser does, and the whole reason for the fix: disabling the
    // focused control blurs it and the keyboard ends up on <body>.
    set disabled(v) { this._disabled = v; if (v && doc.activeElement === this) doc.activeElement = doc.body; },
    focus() { doc.activeElement = this; } };
  const btnBusy = new Function('document', extract('function btnBusy(') + '\nreturn btnBusy;')(doc);
  return { doc, btn, btnBusy };
}

test('a busy button gives the keyboard back when it comes alive again', () => {
  const A = driveBtnBusy();
  A.doc.activeElement = A.btn;                 // Enter was pressed on it
  A.btnBusy(A.btn, true);
  assert.equal(A.doc.activeElement, A.doc.body, 'test set-up: disabling really does blur it');
  A.btnBusy(A.btn, false);
  assert.equal(A.doc.activeElement, A.btn,
    'an Auto race takes ten seconds and more, and the reader spent all of it - and the rest of ' +
    'the session - tabbing back from the top of the document to the list they asked for');

  // Started with the mouse, or by the page itself (the remembered Auto on a
  // reopen): the button never held the keyboard, so it must not take it now.
  const B = driveBtnBusy();
  B.btnBusy(B.btn, true); B.btnBusy(B.btn, false);
  assert.equal(B.doc.activeElement, B.doc.body, 'a button nobody was on must not grab the keyboard when it finishes');

  // And a reader who moved on themselves while the work ran is left alone -
  // pulling them back is the same rudeness in the other direction.
  const C = driveBtnBusy();
  const elsewhere = { tag: 'INPUT' };
  C.doc.activeElement = C.btn;
  C.btnBusy(C.btn, true);
  C.doc.activeElement = elsewhere;
  C.btnBusy(C.btn, false);
  assert.equal(C.doc.activeElement, elsewhere, 'the keyboard was somewhere else by then and must stay there');
});

test('import hands the file to fetch instead of reading it into memory', async () => {
  const { file, sent } = await driveImport();
  assert.equal(file.reads, 0,
    'the whole backup was read into a JS string first - a 290 MB export becomes ~580 MB ' +
    'of browser memory once fetch encodes it, which is how a phone runs out');
  assert.equal(sent.body, file,
    'fetch must be given the File itself so the browser streams it from disk');
  // Load-bearing, not decoration: a File picked with no MIME type sends no
  // Content-Type at all, and the import handler answers that with a 415.
  assert.equal(sent.headers['Content-Type'], 'application/json',
    'the explicit Content-Type must survive - the File cannot be relied on to carry one');
});

// The spinner is the only feedback a long import gives: the message line says
// "Importing" once and never changes again, so a restore that takes minutes looks
// identical to one that hung. It has to go up for the whole upload and come down
// on every exit, including the ones that threw.
test('import swaps its label for a spinner while the upload runs, and puts it back', async () => {
  const done = await driveImport();
  assert.equal(done.sent.busyMidUpload, true,
    'a multi-minute restore has to show it is working, or the operator cannot tell it from a hang');
  assert.equal(done.classes.has('busy'), false,
    'and the label has to come back on success, or the button reads as busy forever');
  const refused = await driveImport({ ok: false, resp: { error: 'nope' } });
  assert.equal(refused.classes.has('busy'), false, 'a refused import must not leave the spinner up');
  const broken = await driveImport({ fetchFails: true });
  assert.equal(broken.classes.has('busy'), false, 'nor must a network failure mid-upload');
});

test('import will not take a second click while the first is still uploading', async () => {
  const done = await driveImport();
  assert.equal(done.sent.disabledMidUpload, true,
    'the button stays live during a multi-minute upload, so an impatient second click ' +
    'imports the same file twice');
  assert.equal(done.btn.disabled, false, 'and it must come back after a success');
  const refused = await driveImport({ ok: false, resp: { error: 'nope' } });
  assert.equal(refused.btn.disabled, false, 'a refused import must not leave it stuck');
  const broken = await driveImport({ fetchFails: true });
  assert.equal(broken.btn.disabled, false, 'nor must a connection that dies mid-upload');
});

// B1: the per-outage delete button gates on outageDeletable, which must match the
// server's guard (ts=? AND type='up') - including a repair-nulled 'up' row whose
// duration is gone (has_duration:false). Gating on has_duration hid the button for
// exactly the rows the server still accepts for deletion.
test('outageDeletable: every closing up event is deletable, even a repair-nulled one', () => {
  assert.equal(F.outageDeletable({ type: 'up', has_duration: true, duration_s: 180 }), true);
  assert.equal(F.outageDeletable({ type: 'up', has_duration: false }), true); // repair nulled the duration - server still deletes it
  assert.equal(F.outageDeletable({ type: 'down' }), false);                   // an in-progress outage can't be deleted
  assert.equal(F.outageDeletable(null), false);
});

// A5: the background chart pollers must recognise the restore-reconcile 503 (an
// expected, self-clearing pause) so they suppress the failure toast and back off
// Retry-After instead of treating it as a load failure.
test('isReconcile503: matches the reconcile 503 by Retry-After or body, nothing else', () => {
  const hdr = v => ({ get: k => (k === 'Retry-After' ? v : null) });
  assert.equal(F.isReconcile503({ status: 503, headers: hdr('2') }), true);   // Retry-After signal
  assert.equal(F.isReconcile503({ status: 503, headers: hdr(null) }, 'restoring a backup; try again shortly'), true); // body fallback
  assert.equal(F.isReconcile503({ status: 503, headers: hdr(null) }, ''), false); // a plain 503 with neither signal is a real failure
  assert.equal(F.isReconcile503({ status: 500, headers: hdr('2') }), false);  // wrong status
  assert.equal(F.isReconcile503(null), false);
  assert.equal(F.retryAfterMs('2'), 2000);
  assert.equal(F.retryAfterMs(null), 2000);   // absent -> the server's default
  assert.equal(F.retryAfterMs('99999'), 60000); // clamped so a hostile header can't wedge the loop
});

// ONLY A SEARCHED CITY MAY BE NAMED AS AUTO'S CENTRE. The dropdown used to read
// "Auto - fastest near Miami" from the BROWSING list's centre, which live auto
// does not use - and on the measured link that centre was a Cloudflare PoP a
// country from every city auto races. With no searched city there is no place
// to name at all: the centre is raced fresh on every test.
test('autoOptionText names a searched city, never the browse centre', () => {
  assert.equal(F.autoOptionText(''), 'Auto - fastest near you');
  // "near you" describes the candidates - every city the race considers is an
  // attempt to locate US - so it stays true whichever one wins. What must never
  // come back is a NAMED city that auto did not choose: the browse centre.
  assert.ok(!/Miami|Montreal/.test(F.autoOptionText('')));
});

// A dropdown row survives the fields the daemon cannot promise: the by-ID
// resolve returns an empty country on sparse Ookla records (measured - it
// shipped as "CalNect - Montréal, QC," with a dangling comma), and a 0 distance
// means unknown, not adjacent, so no "(0 km)".
test('a server row renders without a dangling comma or a bogus 0 km', () => {
  assert.equal(F.serverOptionText({sponsor:'CalNect', name:'Montréal, QC', country:'', distance_km:0}),
    'CalNect - Montréal, QC');
  assert.equal(F.serverOptionText({sponsor:'Bell Canada', name:'Scarborough, ON', country:'Canada', distance_km:4.2}),
    'Bell Canada - Scarborough, ON, Canada (4 km)');
  assert.equal(F.serverOptionText({sponsor:'CalNect', name:'Montréal, QC', country:'Canada', distance_km:297}),
    'CalNect - Montréal, QC, Canada (297 km)');
});

// THE SAVED IMAGE CARRIES THE AVERAGES THE SCREEN SHOWS. A PNG leaves the app
// with no pills above it, so the export header repeats them: same reducer
// (spdAverages), same formatters, arrows in the colours of the lines they
// summarize, the house '-' for no-data, and the sampled-mean note when the
// window was thinned.
test('the saved speed image carries the on-screen averages', () => {
  const segs = F.spdExportAvgSegments({down: 486.6, up: 120.7, ping: 13.6}, '');
  const text = segs.map((s) => s[0]).join('');
  assert.ok(/487 Mbps/.test(text), text);
  assert.ok(/121 Mbps/.test(text), text);
  assert.ok(/14 ms/.test(text), text);
  assert.ok(!/avg/.test(text), 'no avg label: the band is values-only');
  assert.equal(segs.find((s) => s[0].includes('\u2193'))[1], 'dl');
  assert.equal(segs.find((s) => s[0].includes('\u2191'))[1], 'ul');
  const wave = segs.find((s) => s[0] === 'icon:ping');
  assert.ok(wave, 'the ping value is introduced by the wave icon, not a text label');
  assert.equal(wave[1], 'ping');
  assert.ok(!/ping /.test(text), text);
  const empty = F.spdExportAvgSegments({down: null, up: null, ping: null}, '').map((s) => s[0]).join('');
  assert.ok(!/NaN|null|0 Mbps/.test(empty), empty);
  assert.ok(/-/.test(empty), empty);
  const noted = F.spdExportAvgSegments({down: 1, up: 1, ping: 1}, ' (mean of the 500 runs charted, of 1200 in range)');
  assert.equal(noted[noted.length - 1][1], 'axis');
  assert.ok(/mean of the 500/.test(noted[noted.length - 1][0]));
});

// A 30-day window returns hundreds of runs into ~900px. Below one bar per ~2px
// the bars touch and the strip shows density instead of level, so columns are
// binned - but only then: a short window must keep every run's own bar.
test('bloatBins leaves a sparse window alone', () => {
  const f = { dDn: p => p.dn, dUp: p => p.up, dDnX: p => p.dnX, dUpX: p => p.upX };
  const pts = [0, 1, 2, 3].map(i => ({ ts: i, dn: 5 + i, up: 6, dnX: 40, upX: 40 }));
  const X = t => 100.4 + t * 200;             // 200px apart: nothing collides
  const out = F.bloatBins(pts, f, X, 1.6);
  assert.equal(out.length, 4);
  assert.equal(out[0].dn, 5);
  assert.equal(out[3].dn, 8);
  // Positions stay EXACT when nothing needed binning. A binned bar sits on a
  // rounded pixel column, but the hover cursor is drawn at the unrounded X, so
  // rounding a window that did not need it would walk the bar off its own cursor.
  assert.equal(out[0].px, 100.4);
  assert.equal(out[3].px, 700.4);
});

test('bloatBins collapses a dense window to one bar per pixel column', () => {
  const f = { dDn: p => p.dn, dUp: p => p.up, dDnX: p => p.dnX, dUpX: p => p.upX };
  // 400 runs across 100px - far past the point where 1.6px bars overlap.
  const pts = Array.from({ length: 400 }, (_, i) => ({ ts: i, dn: 5, up: 6, dnX: 40, upX: 40 }));
  const X = t => 10 + t * (100 / 399);
  const out = F.bloatBins(pts, f, X, 1.6);
  assert.ok(out.length < 120, `binned to ${out.length} bars, want about one per pixel column`);
  assert.ok(out.length > 50, `binned to ${out.length} - collapsed too far`);
});

// The two marks mean different things, so they reduce differently. The solid bar
// is a LEVEL: a column takes the median so the trend sits where the runs sat. The
// pale tail is a SPIKE: a column takes the maximum, because one bad run inside a
// busy column must not be averaged out of existence by its neighbours.
test('bloatBins takes the median level but the peak tail', () => {
  const f = { dDn: p => p.dn, dUp: p => p.up, dDnX: p => p.dnX, dUpX: p => p.upX };
  const pts = [
    { ts: 0, dn: 5, up: 5, dnX: 20, upX: 20 },
    { ts: 1, dn: 7, up: 7, dnX: 900, upX: 900 },   // the spike
    { ts: 2, dn: 9, up: 9, dnX: 30, upX: 30 },
  ];
  const X = t => 50 + t * 0.2;                     // sub-pixel apart: one column
  const out = F.bloatBins(pts, f, X, 1.6);
  assert.equal(out.length, 1);
  assert.equal(out[0].dn, 7, 'level should be the median of 5/7/9');
  assert.equal(out[0].dnX, 900, 'the spike must survive binning');
});

// A threshold far above what the link does must not own the axis. Set a 200ms
// bufferbloat limit on a line that bloats 5-15ms and the old ceiling scaled to
// the limit, flattening every bar into the baseline - the chart went blank to
// make room for a line that was never going to be crossed.
test('bloatCeiling ignores a threshold that is nowhere near the data', () => {
  const far = F.bloatCeiling(15, 200);
  assert.ok(far <= 20, `ceiling ${far} was stretched to a distant 200ms limit`);
  // A limit close to the data still belongs in scale - that is what makes it
  // useful to see.
  assert.ok(F.bloatCeiling(100, 150) >= 150, 'a nearby limit must stay visible');
});

// ...and having refused the axis to it, the strip still has to SHOW it. Dropping
// the line as well left a bufferbloat limit above the data with nothing on screen
// at all, and the two Appearance switches for it doing visibly nothing.
test('a bufferbloat limit above the whole chart is drawn along the edge', () => {
  // The bloat strip's own axis maths: a diverging scale whose Y clamps at maxV,
  // which is what makes an out-of-range line drawable in the first place.
  const maxV = F.bloatCeiling(20, 200), cen = 84, half = 35;
  const Ydn = v => cen + Math.min(v, maxV) / maxV * half;
  const rec = () => ({ ys: [], dash: null, save() {}, restore() {}, beginPath() {},
    setLineDash(d) { this.dash = d; }, moveTo(x, y) { this._y = y; }, lineTo() {},
    stroke() { this.ys.push(this._y); } });

  let x = rec();
  F.threshLine(x, 0, 100, Ydn, 200, maxV, '#fff', true);
  assert.deepEqual(x.ys, [Ydn(maxV)], `a 200ms limit over a ${maxV}ms axis drew nothing`);
  assert.deepEqual(x.dash, [5, 4], 'and it has to read as a threshold, not as a data line');

  // A limit inside the axis is unaffected, and 0 still means "no threshold".
  x = rec(); F.threshLine(x, 0, 100, Ydn, 30, maxV, '#fff', true);
  assert.deepEqual(x.ys, [Ydn(30)]);
  x = rec(); F.threshLine(x, 0, 100, Ydn, 0, maxV, '#fff', true);
  assert.deepEqual(x.ys, []);

  // Without the flag an out-of-range line is still dropped: the quality chart
  // does not fold its ping limit into the axis and wants it to appear only as
  // ping climbs toward it, so its Y does not clamp and the line has nowhere to go.
  x = rec(); F.threshLine(x, 0, 100, v => v, 200, maxV, '#fff');
  assert.deepEqual(x.ys, [], 'a chart that does not clamp must not draw off-canvas');

  // Both bufferbloat directions ask for the clipping; nothing else does.
  for (const call of ['threshLine(x,pad.l,w-pad.r,Yup,chartThresh.bloatUp,maxV,TC.bup,true)',
                      'threshLine(x,pad.l,w-pad.r,Ydn,chartThresh.bloatDown,maxV,TC.bdown,true)'])
    assert.ok(script.includes(call), `the bufferbloat chart no longer asks to clip: ${call}`);
});

// Rounded to a stable step, so the axis number stops drifting between refreshes
// while the underlying data wanders a few ms.
test('bloatCeiling rounds to a stable step', () => {
  const a = F.bloatCeiling(23.4, 0), b = F.bloatCeiling(24.1, 0);
  assert.equal(a, b, `ceiling moved from ${a} to ${b} on a 0.7ms change in the data`);
  assert.ok([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].includes(a), `ceiling ${a} is not a round step`);
});

// THE THREE ICONS HAVE TO SHARE A CAP HEIGHT. As characters they could not: the
// sine is U+223F SINE WAVE, a math operator drawn about the math axis, so it
// occupies roughly x-height while the arrows span nearly the full ascender - it
// read as crushed beside them at any shared font-size. All three also fell out
// of the page font's Latin subset to whatever system-ui resolved to, so their
// relative sizes were the OS's choice. Drawn as SVG they share one height and
// one stroke weight by construction.
test('the average pills draw their icons instead of typing them', () => {
  for (const id of ['spdAvgDn', 'spdAvgUp', 'spdAvgPing']) {
    assert.ok(new RegExp(`id="${id}"[^>]*><i class="stat-face"><svg`).test(html),
      `${id} does not draw its icon; a text glyph cannot be matched to the others`);
  }
  // One rule pins HEIGHT for all three and lets width follow each viewBox, which
  // is what makes a wide wave and a narrow arrow the same size to the eye.
  assert.ok(/\.chart-stat \.stat-face svg\{height:[^;]+;width:auto/.test(html),
    'the icons are not height-matched with free width');
  // Decorative: the pill carries role="img" and the accessible name.
  const icons = html.match(/<i class="stat-face"><svg[^>]*>/g) || [];
  assert.equal(icons.length, 3);
  for (const i of icons) assert.ok(/aria-hidden="true"/.test(i), 'an icon is exposed to assistive tech');
  for (const i of icons) assert.ok(/stroke="currentColor"/.test(i), 'an icon does not follow the pill colour');
  // The number still needs separating from the icon now that no space joins them.
  assert.ok(/\.chart-stat\{[^}]*gap:/.test(html),
    'nothing separates the icon from the value');
});

// THE HEATMAP TINTS BY OUTAGE COUNT, NOT BY DOWNTIME. The README described the
// cells as "per-day outage time", "tinted by how much outage time it saw" - the
// one thing the fill does not encode. A day with a single 23-hour outage is
// level 1, exactly like a day with a single one-second blip; three trivial blips
// outrank both.
//
// This pins the semantics the README now states. If the fill is ever changed to
// encode duration (a reasonable thing to want), this test fails and whoever
// changes it is told to go fix the prose too.
test('heatmap level counts outages and ignores how long they lasted', () => {
  // Lifted the same way driveHeatmap lifts it: a one-line arrow const, which
  // extract() cannot brace-match.
  const hmLevel = new Function(
    script.match(/const hmLevel = [^;]*;/)[0] + '\nreturn hmLevel;')();
  assert.equal(hmLevel(0), 0, 'a clean day is empty');
  assert.equal(hmLevel(1), 1);
  assert.equal(hmLevel(2), 2);
  assert.equal(hmLevel(3), 3);
  assert.equal(hmLevel(99), 3, 'the ramp saturates at 3');

  // The claim in prose form: one outage is one outage, whatever it cost.
  const dayWithOneLongOutage = hmLevel(1);   // 23h down
  const dayWithOneBlip = hmLevel(1);         // 1s down
  const dayWithThreeBlips = hmLevel(3);      // 3s down total
  assert.equal(dayWithOneLongOutage, dayWithOneBlip,
    'duration must not affect the level - that is the documented behaviour');
  assert.ok(dayWithThreeBlips > dayWithOneLongOutage,
    'three brief outages outrank one long one; the README must not claim otherwise');
});

// ONE BAD MOMENT MUST NOT OWN THE AXIS. The bufferbloat chart reduced its p95
// tails with a median (robust) but its TYPICAL values with a plain max, so a
// single run whose upload median hit 256ms set the ceiling to 500 while every
// other bar in the window sat around 8ms. The chart went flat to make room for
// one spike the overflow caret was going to mark anyway.
test('bloatDataMax: a single spike does not set the scale', () => {
  // 41 ordinary runs around 8ms and one catastrophic one, both directions.
  const typical = Array(82).fill(8.4).concat([256.1, 30.0]);
  const tails = Array(82).fill(13.5).concat([1014.7, 95.1]);

  const dm = F.bloatDataMax(typical, tails);
  assert.ok(dm < 60, `ceiling input ${dm} is still being dragged up by the outlier`);
  assert.ok(dm >= 13.5, 'the typical tail level must still fit under the ceiling');

  // The whole point, stated as the user sees it: the axis stays within a small
  // multiple of the level the bars actually occupy.
  assert.ok(F.bloatCeiling(dm, 0) <= 8.4 * 12,
    'the axis is more than 12x the typical bar - the chart reads as flat');
});

// The clamp must not become a lie in the other direction: a link that really is
// this bad has to scale up, or the chart would clip everything and say nothing.
test('bloatDataMax: a genuinely bad link still gets a big axis', () => {
  const typical = Array(40).fill(300);
  const tails = Array(40).fill(420);
  const dm = F.bloatDataMax(typical, tails);
  assert.ok(dm >= 300, `sustained 300ms bloat must raise the ceiling, got ${dm}`);
});

test('bloatDataMax: floors a quiet link and survives empty input', () => {
  assert.equal(F.bloatDataMax([], []), 20, 'no data still needs a sane axis');
  assert.equal(F.bloatDataMax([0.2, 0.4, 0.1], [0.5]), 20,
    'a link with no bloat should not magnify sub-millisecond noise');
  // The tail median counts even when the typical values are tiny.
  assert.ok(F.bloatDataMax(Array(20).fill(1), Array(20).fill(75)) >= 75,
    'a sustained tail level must fit under the ceiling');
});

// ONE SELECTION, THREE CHARTS, ONE LINE. The selection cursor marks the same run
// down a stack of three charts, so it has to read as a single continuous line.
// Each chart used to anchor it to its own plot box, and those boxes reserve
// padding for their own data: the speed chart keeps 10px at the top so a line at
// the ceiling is not clipped, the bufferbloat chart keeps 8px at the bottom for
// the caret its downward bars clip into. The result was three different lengths,
// the bufferbloat one visibly stopping short of the floor.
test('cursorSpan: the selection cursor is the same height on every chart', () => {
  const h = 150;
  // Whatever each chart reserves internally, the cursor spans the canvas.
  assert.deepEqual(F.cursorSpan(h, false), { top: 0, bot: h });
  // Three charts, same canvas height, no axis: identical spans.
  const spans = [false, false, false].map(() => F.cursorSpan(h, false));
  assert.deepEqual(spans[0], spans[1]);
  assert.deepEqual(spans[1], spans[2]);
});

test('cursorSpan: only the x-axis label strip is excluded', () => {
  const h = 150;
  const plain = F.cursorSpan(h, false), axis = F.cursorSpan(h, true);
  assert.equal(axis.top, 0, 'the cursor always starts at the canvas top');
  assert.ok(axis.bot < plain.bot,
    'the chart drawing the timestamps must stop above them, not run dashes through');
  assert.ok(axis.bot > h * 0.5, 'but it must still cross the great majority of the chart');
});

// The rule is worth nothing if a chart goes back to using its own padding, and
// that is exactly how the three drifted apart in the first place - each was
// edited for its own reasons and nothing tied them together.
test('every speed chart takes its cursor span from the shared rule', () => {
  const calls = script.split('\n')
    .filter(l => l.includes('drawCursor(') && !l.includes('function drawCursor'));
  assert.ok(calls.length >= 6, `expected the three charts' six cursor draws, found ${calls.length}`);
  for (const l of calls) {
    assert.ok(/cs\.top,\s*cs\.bot/.test(l),
      `a cursor is drawn from something other than cursorSpan: ${l.trim()}`);
    assert.ok(/,\s*sy\)/.test(l),
      `a cursor is drawn without its stack offset, so its dashes restart: ${l.trim()}`);
  }
  // And all three ask for it the same way.
  assert.equal((script.match(/cursorSpan\(h,\s*mine\)/g) || []).length, 3,
    'each of the three speed charts must derive its cursor span from cursorSpan(h, mine)');
});

// A recording 2d context: enough for drawCursor, and it REMEMBERS the state it
// was handed so a test can prove the function does not inherit it.
const penCtx = (pre = {}) => ({
  lineWidth: 2, globalAlpha: 1, strokeStyle: '', lineDashOffset: 0, dash: null,
  ops: [], ...pre,
  save() { this.ops.push('save'); }, restore() { this.ops.push('restore'); },
  setLineDash(d) { this.dash = d; }, beginPath() {}, moveTo() {}, lineTo() {},
  stroke() { this.ops.push({ lw: this.lineWidth, alpha: this.globalAlpha, off: this.lineDashOffset }); },
});

// THE CURSOR MUST NOT INHERIT THE CHART'S PEN. Every stroke property in
// drawCursor was set explicitly except lineWidth, so the one shared selection
// marker came out at two thicknesses: the speed and quality charts set
// lineWidth to TC.lw (appearance slider, default 2) drawing their data lines,
// while the bufferbloat chart draws bars with fillRect and its caret with
// fill(), touching lineWidth not at all and leaving the canvas reset value of 1.
// It also moved with settings - threshLine drops lineWidth to 1, so enabling a
// threshold thinned that chart's cursor.
test('drawCursor: the same width whatever the chart was drawing with', () => {
  // Two contexts left in the states the real charts leave them in.
  const afterLines = penCtx({ lineWidth: 2 });   // speed/quality: TC.lw
  const afterBars = penCtx({ lineWidth: 1 });    // bufferbloat: never set
  const afterThresh = penCtx({ lineWidth: 4 });  // and an arbitrary third

  for (const c of [afterLines, afterBars, afterThresh]) F.drawCursor(c, 10, 0, 100, true, 0);

  const widths = [afterLines, afterBars, afterThresh].map(c => c.ops.find(o => o.lw !== undefined).lw);
  assert.deepEqual(widths, [1, 1, 1],
    `the cursor drew at ${widths.join('/')} px depending on what the chart drew last`);
});

test('drawCursor: still dashed, still phase-shifted, still dimmer when not selected', () => {
  const a = penCtx(), b = penCtx();
  F.drawCursor(a, 10, 0, 100, true, 14);
  F.drawCursor(b, 10, 0, 100, false, 0);
  assert.deepEqual(a.dash, [3, 3], 'the cursor must stay dashed');
  assert.equal(a.ops.find(o => o.off !== undefined).off, 14 % 6,
    'the stack offset must still shift the dash phase');
  const alphaSel = a.ops.find(o => o.alpha !== undefined).alpha;
  const alphaHover = b.ops.find(o => o.alpha !== undefined).alpha;
  assert.ok(alphaSel > alphaHover, 'the pinned selection stays stronger than a hover');
  // and it must not leak its pen back to the caller
  assert.equal(a.ops[0], 'save');
  assert.equal(a.ops[a.ops.length - 1], 'restore');
});

// THE GAPS BETWEEN THE THREE CHARTS CARRY MEANING - AND LIVE INSIDE THE
// CANVASES. Speed and quality are two line charts sharing one x axis and read
// as a pair, so they sit tight together; bufferbloat is a different kind of
// chart - diverging about a centre zero, with its own scale - and the wider
// gap is what says so.
//
// Two failed shapes, both pinned against here. (1) The grouping was once
// flattened to a uniform 2px while chasing cursor continuity - uniformity
// looked like an improvement in the diff and was a regression on screen, so
// the spacing itself must stay (bufferbloat clearly apart, the pair joined).
// (2) The spacing then lived as CSS margin-top on the canvases - but a margin
// is a strip NO canvas can paint, so the shared selection cursor visibly broke
// across the 18px before bufferbloat; dash phase (drawCursor's stackY) aligns
// the pattern across canvases but cannot draw in a gap between them. So the
// spacing lives INSIDE each canvas as its plot pad.t, the canvases sit flush,
// and the full-canvas cursor runs through the spacing unbroken. Grouping and
// continuity, both.
test('the chart stack spaces bufferbloat apart, inside the canvases', () => {
  // No dead strips: the stacked pair below the speed chart must carry no
  // margin, or the cursor breaks there again.
  for (const id of ['qualityChart', 'bloatChart']) {
    const tag = html.match(new RegExp(`<canvas id="${id}"[^>]*>`))[0];
    assert.ok(!/margin/.test(tag),
      `${id} has a CSS margin - a strip the cursor cannot paint: ${tag}`);
  }
  // The grouping spacing, now as in-canvas top padding on the chart plots.
  const padT = fn => {
    const m = script.match(new RegExp(`spdAxisOwner\\(points\\)==='${fn}';\\r?\\n\\s*const pad=\\{[^}]*t:(\\d+)`));
    assert.ok(m, `${fn}: pad literal not found beside its axis-owner line`);
    return Number(m[1]);
  };
  const quality = padT('qualityChart'), bloat = padT('bloatChart');
  assert.ok(quality <= 4,
    `quality reserves ${quality}px under speed; the pair must stay visually joined`);
  assert.ok(bloat >= 12,
    `bufferbloat reserves only ${bloat}px under quality - it reads as part of the pair above it`);
  assert.ok(bloat > quality * 3,
    'the break before bufferbloat must be clearly larger than the one inside the pair');
});

// WCAG AA WANTS 4.5:1 FOR NORMAL-SIZE TEXT, AND THESE TOKENS ARE NORMAL-SIZE
// TEXT. --muted/--up/--down/--warn colour 11-13px headings, log lines, badges
// and status readouts on .panel and .card, whose backgrounds are gradients
// between --panel and --panel2 - so a token has to clear the bar against BOTH
// ends, not just the one that flatters it.
//
// Five of the eight built-in themes shipped below the bar (twelve token/surface
// pairs, worst 2.38:1). Eyeballing colour is exactly the thing people cannot do,
// so this computes it: any theme added or retuned later is measured the same way
// rather than trusted.
const srgb = h => {
  let x = h.replace('#', '');
  if (x.length === 3) x = [...x].map(c => c + c).join('');
  return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16) / 255);
};
const relLuminance = h => {
  const [r, g, b] = srgb(h).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [relLuminance(a), relLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('contrast: relLuminance/contrast agree with the WCAG reference points', () => {
  // Anchors from the spec itself, so a broken formula cannot quietly pass the
  // theme sweep below by rating everything as fine.
  assert.equal(Math.round(contrast('#ffffff', '#000000')), 21);
  assert.equal(Math.round(contrast('#ffffff', '#ffffff')), 1);
  assert.ok(Math.abs(contrast('#767676', '#ffffff') - 4.54) < 0.02,
    '#767676 on white is the canonical "just passes AA" grey');
});

test('every built-in theme meets WCAG AA for its normal-size text tokens', () => {
  const readVars = block => Object.fromEntries(
    [...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map(m => [m[1], m[2]]));
  const base = readVars(html.match(/:root\{([\s\S]*?)\n {2}\}/)[1]);
  const themes = {};
  for (const m of html.matchAll(/html\[data-theme="([a-z]+)"\]\{([^}]*)\}/g)) {
    const v = readVars(m[2]);
    if (Object.keys(v).length) themes[m[1]] = { ...(themes[m[1]] || {}), ...v };
  }
  assert.ok(Object.keys(themes).length >= 5, 'no themes parsed - the selector shape changed');

  const failures = [];
  for (const [name, over] of Object.entries(themes)) {
    const t = { ...base, ...over };
    if (!t.panel || !t.panel2) continue;
    for (const tok of ['muted', 'up', 'down', 'warn']) {
      if (!t[tok]) continue;
      for (const surface of ['panel', 'panel2']) {
        const r = contrast(t[tok], t[surface]);
        if (r < 4.5) failures.push(`${name} --${tok} on --${surface}: ${r.toFixed(2)}:1`);
      }
    }
  }
  assert.deepEqual(failures, [],
    `theme text below WCAG AA 4.5:1:\n  ${failures.join('\n  ')}`);
});

// The stylesheet as rules, comments stripped first so a brace or a ⚠ inside one
// cannot pass for CSS. Media blocks flatten: their inner rules are found on
// their own, which is all the warning tests below need.
const cssRules = [...[...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(m => ({ sels: m[1].split(',').map(s => s.trim()), body: m[2] }));
const cssRule = sel => {
  const r = cssRules.find(r => r.sels.includes(sel));
  assert.ok(r, `${sel} no longer has a rule of its own`);
  return r.body;
};
const cssProp = (body, name) => (body.match(new RegExp('(?:^|;)\\s*' + name + ':([^;]+)')) || [])[1];
// The last rule naming exactly this selector wins its colour, as in the cascade.
const cssColour = sel => cssRules.filter(r => r.sels.includes(sel)).map(r => cssProp(r.body, 'color')).filter(Boolean).pop();

// A WARNING IS MARKED BY ITS ⚠, NOT BY A HUE OF ITS OWN. The note beside
// .warn-bubble .wi says so, and every warning bubble tints, rings and marks
// itself with the theme's accent. Two things showing the same ⚠ did not: the
// data estimate above four servers, tinted with --warn, and the log-stall line,
// written in it. --warn is amber or yellow in every coloured theme and the accent
// is amber, orange or rust in only three, so elsewhere each was the one amber,
// yellow or olive thing among blue, cyan and purple controls - on Slate a grey ⚠
// dimmer than the ≈ it replaces - and an Accents choice reached neither. Which
// elements carry a ⚠ is read from the page rather than listed here, so a warning
// added later answers to the same rule. Each is named by its id as well as its
// classes: a rule spelled #speedDataEst.warn paints the same box as .info-note.warn,
// and a scan that only knew classes let exactly the old amber back in that way.
test('a warning is marked by its ⚠, never by a hue of its own', () => {
  const surfaces = new Set();
  const attrs = (a, name) => (a.match(new RegExp('\\b' + name + '="([^"]+)"')) || [])[1];
  for (const m of html.matchAll(/<[a-z]+\b([^>]*)>(?:<span class="wi">)?\u26A0/g)) {
    for (const c of (attrs(m[1], 'class') || '').split(/\s+/)) if (c) surfaces.add('.' + c);
    if (attrs(m[1], 'id')) surfaces.add('#' + attrs(m[1], 'id'));
  }
  // Bubbles whose ⚠ the script writes in (#netinfoWarn, #netNoAuthWarn, #qsNoAuthWarn)
  // share the class the scan found; their ids count too.
  for (const m of html.matchAll(/<[a-z]+\b([^>]*)>/g))
    if (/(?:^|\s)warn-bubble(?:\s|$)/.test(attrs(m[1], 'class') || '') && attrs(m[1], 'id')) surfaces.add('#' + attrs(m[1], 'id'));
  // The data estimate is the one that gets its ⚠ from the script, together with
  // the .warn class its heavy look hangs on.
  const est = extract('function updateSpeedEstimate');
  assert.match(html, /<div class="info-note[^"]*" id="speedDataEst">/, 'the data estimate is no longer an .info-note');
  assert.match(est, /el\.classList\.toggle\('warn', heavy\);/, 'the heavy estimate is no longer the .warn state');
  assert.match(est, /heavy \? '\\u26A0\\uFE0E' : '\\u2248'/, 'a heavy estimate is no longer told apart by its ⚠');
  surfaces.add('.info-note.warn');
  surfaces.add('#speedDataEst');
  for (const s of ['.warn-bubble', '.log-stall', '.stale-bar', '.info-note.warn', '#speedDataEst', '#logStall', '#staleBar', '#netinfoWarn'])
    assert.ok(surfaces.has(s), `${s} was not found carrying a ⚠ - the scan has gone blind`);

  const names = sel => [...surfaces].some(s => new RegExp(s.replace(/[.#-]/g, '\\$&') + '(?![\\w-])').test(sel));
  const foreign = cssRules.flatMap(r => r.sels.filter(names).filter(() => /var\(--warn\b/.test(r.body))
    .map(sel => `${sel}{${r.body.trim()}}`));
  assert.deepEqual(foreign, [],
    `a ⚠ surface takes a hue of its own from --warn:\n  ${foreign.join('\n  ')}`);

  // The heavy estimate is a warning like the bubbles, so it takes the accent they take,
  // in every theme and under any Accents choice - and it shares its box with the calm
  // estimate, which wears the accent too, so it has to be plainly the stronger of the
  // two: a deeper tint, and a solid ring in its ⚠'s own colour. With the bubbles' 12%
  // tint and 38% ring it differed from the calm note by little more than the glyph, and
  // that ring read 2.3-2.5:1 on dark, amoled, retro and ember, where the amber one before
  // it had read 3.3-3.9:1.
  const calm = cssRule('.info-note'), heavy = cssRule('.info-note.warn');
  const tintPct = body => +((cssProp(body, 'background') || '').match(/^color-mix\(in srgb,var\(--accent\) (\d+)%,transparent\)$/) || [])[1];
  assert.ok(tintPct(heavy) > tintPct(calm), 'the heavy estimate is tinted no more deeply than the calm one');
  assert.equal(tintPct(heavy), tintPct(cssRule('.info.conn-off')), 'the heavy estimate no longer takes the off-marker’s deeper tint');
  assert.match(cssProp(calm, 'border') || '', /^1px solid color-mix\(in srgb,var\(--accent\) \d+%,transparent\)$/,
    'the calm estimate is no longer ringed in an accent mix, apart from the heavy ring in its ⚠’s colour');
  assert.equal(cssProp(heavy, 'border-color'), 'var(--accent-mark)', 'the heavy estimate is not ringed solid in its ⚠’s colour');
  assert.equal(cssColour('.info-note.warn .wi'), cssColour('.warn-bubble .wi'),
    'the heavy estimate’s ⚠ is not the colour of every other warning’s ⚠');
  // The stall line is a statement of fact, and the note written beside it for
  // .log-trunc promised it the same muted treatment; its ⚠ is what marks it.
  assert.match(cssRule('.log-stall'), /(?:^|;)color:var\(--muted\);/, 'the log-stall line is no longer muted');
});

// ONLY A WARNING IS DRAWN IN THE WARNING TOKENS. --warning-fg, --accent-mark and
// --accent-bold are tuned to read on a warning's tint, so they part from --fg and
// --accent in Solarized and under a picked Accents colour, and anything else drawn in
// one changes colour with them. The ≈ of the calm data estimate and the ℹ of the notes
// beside it did: drawn in the tuned mark, they turned a greyer blue in Solarized and a
// darker green under a green accent on Light and Parchment, though none is a warning.
test('only a warning is drawn in the warning tokens; a note that is not one keeps the plain accent', () => {
  assert.equal(cssColour('.info-note .wi'), 'var(--accent)',
    'the calm estimate’s ≈ and the ℹ notes are no longer drawn in the plain accent');
  const warning = /^(?:\.warn-bubble|\.info-note\.warn|\.info\.conn-off|\.stale-bar)(?![\w-])/;
  const readers = cssRules.filter(r => /var\(--(?:warning-fg|accent-mark|accent-bold)\)/.test(r.body))
    .flatMap(r => r.sels.filter(s => s !== ':root'));
  for (const s of ['.warn-bubble', '.warn-bubble .wi', '.warn-bubble b', '.info-note.warn', '.info-note.warn .wi', '.info-note.warn b', '.info.conn-off', '.stale-bar'])
    assert.ok(readers.includes(s), `${s} is not drawn in a warning token - the scan has gone blind`);
  const strays = readers.filter(s => !warning.test(s));
  assert.deepEqual(strays, [], `rules that are not warnings are drawn in a warning token:\n  ${strays.join('\n  ')}`);
  // The script only writes them: the tuner, and applyPaletteVars passing a picked Text
  // colour on to a warning's words. Comments are left out of the count.
  const mentions = s => (s.replace(/\/\/[^\n]*/g, '').match(/--(?:warning-fg|accent-mark|accent-bold)\b/g) || []).length;
  assert.ok(mentions(extract('function tuneTintMarks')) >= 4, 'the tuner no longer names the tokens it writes - the count has gone blind');
  assert.equal(mentions(script), mentions(extract('function tuneTintMarks')) + mentions(extract('function applyPaletteVars')),
    'the script reads or writes a warning token outside tuneTintMarks and applyPaletteVars');
});

// A THEME THAT PAINTS ITS OWN SURFACES CHOOSES ITS OWN --warn. Warnings take the
// accent, but --warn is still read where a level has no mark to carry it - WARN
// lines in the log, the light that pulses while an iperf3 server is checked - and
// a theme that leaves it out does not get no warning colour: it gets Dark's amber,
// tuned for a blue theme. Amoled, Dracula's purple and pink on true black, did.
test('every theme with a palette of its own chooses its own --warn', () => {
  const themes = {};
  for (const m of html.matchAll(/html\[data-theme="([a-z]+)"\]\{([^}]*)\}/g))
    themes[m[1]] = (themes[m[1]] || '') + m[2];
  const painted = Object.keys(themes).filter(t => /--panel:/.test(themes[t]));
  assert.ok(painted.length >= 8, `only ${painted.length} themes paint their own panels - the selector shape changed`);
  assert.deepEqual(painted.filter(t => !/--warn:/.test(themes[t])), [],
    'these themes inherit --warn from :root, the colour chosen for Dark');
  // Declaring one is not choosing one: Dark's amber spelled out again is still Dark's.
  const rootWarn = html.match(/:root\{[\s\S]*?--warn:(#[0-9a-fA-F]{3,6})/)[1].toLowerCase();
  const ownWarn = t => ((themes[t].match(/--warn:\s*(#[0-9a-fA-F]{3,6})/) || [])[1] || '').toLowerCase();
  assert.deepEqual(painted.filter(t => ownWarn(t) === rootWarn), [],
    `these themes spell out Dark's ${rootWarn} as their own --warn`);
});

// Every theme's colour tokens, :root (Dark) under each, and the grounds a warning is
// drawn on: the settings drawer belongs to the header, so --header-bg over the page;
// panels and dialogs run a --panel2 to --panel gradient, so both ends count.
const themeTokens = () => {
  const readTok = block => Object.fromEntries(
    [...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6}|rgba\([^)]*\)|var\(--[a-z0-9-]+\))/g)].map(m => [m[1], m[2]]));
  const base = readTok(html.match(/:root\{([\s\S]*?)\n {2}\}/)[1]);
  const themes = { dark: { ...base } };
  for (const m of html.matchAll(/html\[data-theme="([a-z]+)"\]\{([^}]*)\}/g))
    themes[m[1]] = { ...(themes[m[1]] || base), ...readTok(m[2]) };
  assert.ok(Object.keys(themes).length >= 9, 'fewer than nine themes parsed');
  // A token that names another takes that token's value in its own theme, as var() does.
  for (const t of Object.values(themes))
    for (const [k, v] of Object.entries(t)) { const to = (v.match(/^var\(--([a-z0-9-]+)\)$/) || [])[1]; if (to) t[k] = t[to]; }
  return themes;
};
const rgbOf = v => v.startsWith('#') ? [...srgb(v).map(c => Math.round(c * 255)), 1] : v.match(/[\d.]+/g).map(Number);
const overRgb = (top, a, under) => [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a));
const hexOf = c => '#' + c.slice(0, 3).map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
const warnGrounds = t => {
  const hb = rgbOf(t['header-bg']);
  return { drawer: overRgb(hb, hb[3] ?? 1, rgbOf(t.bg)), panel: rgbOf(t.panel), panel2: rgbOf(t.panel2) };
};
const tokOf = v => ((v || '').match(/^var\(--([a-z0-9-]+)\)$/) || [])[1];

// A WARNING'S WORDS HAVE TO READ WHERE THEY ARE DRAWN. They are --warning-fg on a tint of
// the accent (the bubbles and the heavy data estimate) or of --down (the stale bar), and
// on a dark theme that tint lifts the ground toward the text: Solarized's base1 #93a1a1,
// already 4.1:1 on its own raised panel, came out 3.6-4.3:1 inside its warnings, the
// data estimate among them. --warning-fg is a step lighter there and --fg everywhere else,
// so the words read without recolouring the rest of the theme. The tints and grounds are
// read from the stylesheet, so a retuned recipe is measured rather than trusted.
test('a warning’s words clear 4.5:1 where they are drawn, in every theme', () => {
  const mixOf = sel => {
    const m = (cssProp(cssRule(sel), 'background') || '').match(/^color-mix\(in srgb,var\(--([a-z0-9-]+)\) (\d+)%,(?:transparent|var\(--([a-z0-9-]+)\))\)$/);
    assert.ok(m, `${sel} is no longer tinted as a color-mix of one token`);
    return { tok: m[1], a: +m[2] / 100, into: m[3] };
  };
  const low = [];
  for (const [name, t] of Object.entries(themeTokens())) {
    const P = k => rgbOf(t[k]);
    const check = (what, sel, ground) => {
      const text = tokOf(cssColour(sel));
      assert.ok(text && t[text], `${sel} no longer draws its words in a token`);
      const r = contrast(hexOf(P(text)), hexOf(ground));
      if (r < 4.5) low.push(`${name} ${what}: --${text} ${t[text]} = ${r.toFixed(2)}:1`);
    };
    for (const [tinted, words] of [['.warn-bubble', ['.warn-bubble']], ['.info-note.warn', ['.info-note.warn', '.info-note.warn b']]]) {
      const { tok, a } = mixOf(tinted);
      for (const sel of words) for (const [g, ground] of Object.entries(warnGrounds(t))) check(`${sel} on ${g}`, sel, overRgb(P(tok), a, ground));
    }
    const bar = mixOf('.stale-bar');
    assert.ok(bar.into, '.stale-bar is no longer mixed into a token of its own');
    check('.stale-bar', '.stale-bar', overRgb(P(bar.tok), bar.a, P(bar.into)));
  }
  assert.deepEqual(low, [], `warning text below 4.5:1:\n  ${low.join('\n  ')}`);
});

// THE ⚠, THE HEAVY RING AND THE BOLD WORDS HAVE TO READ, WHATEVER THE ACCENT. They are
// the accent drawn on the accent's own tint, so how far apart the two land is up to the
// theme and to any Accents colour or palette the user picks: Solarized's blue was 2.6:1
// as a mark, a navy accent on Dark put the heavy estimate's ⚠ at 1.2:1 and a pale blue
// one on Light at 1.1:1 - and that ⚠ is what tells a heavy estimate from a light one.
// tuneTintMarks is run here the way the page runs it (computed tokens in, inline custom
// properties out) for every theme, with its own accent and with picked ones, and what it
// leaves in force is measured on the strongest tint each is drawn on, read from the
// stylesheet - the mark on the bare ground as well, being the heavy estimate's ring. The
// mark's floor is 3.5: a 14px ⚠ is antialiased part-way into its tint, and drawn at
// 3.1-3.4:1 it measured 2.7-3.0 on screen.
test('a warning’s ⚠, ring and bold words clear their floors, under any accent', () => {
  for (const sel of ['.warn-bubble .wi', '.info-note.warn .wi', '.info.conn-off'])
    assert.equal(cssColour(sel), 'var(--accent-mark)', `${sel} is not drawn in --accent-mark`);
  assert.equal(cssProp(cssRule('.info-note.warn'), 'border-color'), 'var(--accent-mark)', 'the heavy estimate’s ring is not drawn in --accent-mark');
  assert.equal(cssColour('.warn-bubble b'), 'var(--accent-bold)', 'bubble bold is not drawn in --accent-bold');
  const rootBlock = html.match(/:root\{([\s\S]*?)\n {2}\}/)[1];
  assert.match(rootBlock, /--warning-fg:var\(--fg\);/, 'a warning’s words no longer default to the text colour');
  assert.match(rootBlock, /--accent-mark:var\(--accent\);/, 'the mark no longer defaults to the accent itself');
  assert.match(rootBlock, /--accent-bold:color-mix\(in srgb,var\(--accent\) 55%,var\(--warning-fg\)\);/,
    'bold no longer defaults to the 55% accent recipe');
  // Re-tuned wherever its inputs change, once the new input is in place.
  for (const [fn, anchor] of [['function setTheme', "if(ov) st.setProperty('--accent', ov);"],
    ['function applyViz', "else { st.removeProperty('--accent'); st.removeProperty('--on-accent'); }"],
    ['function applyPalette()', 'applyPaletteVars();']]) {
    const body = extract(fn), i = body.indexOf(anchor);
    assert.ok(i >= 0, `${fn}: the line it re-tunes after has moved`);
    assert.ok(body.indexOf('tuneTintMarks()', i) > i, `${fn} does not re-tune the warning marks after changing their inputs`);
  }
  // But not from applyPaletteVars. Boot runs that before setTheme, while <html> still
  // carries the resting theme, and a computed-style read there resolved the page in that
  // one first (Retro then): in every other theme the rounded corners of panels and chart frames
  // then painted a shade (1-2 of 255) off a page that never did. What it does do is pass a
  // picked Text colour on to a warning's words - the user's choice for every word.
  const pal = extract('function applyPaletteVars');
  assert.doesNotMatch(pal, /tuneTintMarks\(|getComputedStyle\(/, 'applyPaletteVars reads computed style before boot has set the theme');
  assert.match(pal, /if\(palettePrefs\.fg\) st\.setProperty\('--warning-fg', palettePrefs\.fg\); else st\.removeProperty\('--warning-fg'\);/,
    'a picked Text colour no longer reaches a warning’s words');

  const pctOf = sel => +((cssProp(cssRule(sel), 'background') || '').match(/^color-mix\(in srgb,var\(--accent\) (\d+)%,transparent\)$/) || [])[1];
  const markTint = Math.max(...['.warn-bubble', '.info-note.warn', '.info.conn-off'].map(pctOf)) / 100;
  const boldTint = pctOf('.warn-bubble') / 100;
  assert.ok(markTint >= 0.1 && boldTint >= 0.1, 'the tints were not read from the stylesheet');
  const factory = new Function('document', 'getComputedStyle',
    ['function _rgb', 'function relLum', 'function tintShare', 'function tuneTintMarks'].map(extract).join('\n') +
    '\nreturn tuneTintMarks;');

  // Each theme is taken through a run of inputs on ONE page, the way a user takes it:
  // its own accent, picked ones, a Text colour picked to match the panels and a mid-grey
  // one (where nothing reads, the least bad step is what should be drawn, and that is
  // sometimes the accent and sometimes the words' colour), a Panel colour apart from
  // Panel 2 (a warning on a panel is judged on both ends of its gradient), and back to
  // the theme - so an override the previous input left behind is caught. One made-up
  // palette, a half-clear header over a white page with black panels, is there because
  // only a translucent header puts the drawer on a ground of its own.
  const runs = [null, '#22c55e', '#1e2a44', '#e6f2ff', '#ff0000', '#ffff00', '#000000', '#ffffff']
    .map(a => ({ '--accent': a })).concat([{ '--fg': 'panel2' }, { '--fg': 'panel2', '--accent': '#1e2a44' },
      { '--fg': '#808080', '--accent': '#1e2a44' }, { '--panel': '#808080' }, { '--panel': '#808080', '--accent': '#1e2a44' },
      { '--panel': '#3060b4', '--accent': '#e6f2ff' }, {}]);
  const themes = { ...themeTokens(),
    'made-up translucent header': { bg: '#ffffff', 'header-bg': 'rgba(0,0,0,.5)', panel: '#000000', panel2: '#000000', fg: '#ffffff', 'warning-fg': '#ffffff', accent: '#808080' } };
  const low = [];
  for (const [name, t] of Object.entries(themes)) {
    const inline = new Map();
    const doc = {
      documentElement: { style: { setProperty: (k, v) => inline.set(k, v), removeProperty: k => inline.delete(k) } },
      // A canvas whose fillStyle echoes what it is given, as toHex's harness has.
      createElement: () => ({ getContext: () => ({ fillStyle: '#000' }) }),
    };
    const tune = factory(doc, () => ({ getPropertyValue: k => inline.get(k) ?? t[k.slice(2)] ?? '' }));
    for (const run of runs) {
      for (const k of ['--accent', '--fg', '--panel']) { const v = run[k]; if (v) inline.set(k, v.startsWith('#') ? v : t[v]); else inline.delete(k); }
      // As applyPaletteVars does it: a picked Text colour is a warning's words too.
      if (inline.has('--fg')) inline.set('--warning-fg', inline.get('--fg')); else inline.delete('--warning-fg');
      tune();

      const who = name + Object.entries(run).filter(([, v]) => v).map(([k, v]) => ` ${k}=${v}`).join('');
      const tok = k => inline.get('--' + k) ?? t[k];
      const acc = rgbOf(tok('accent')), to = rgbOf(tok('warning-fg')), grounds = Object.values(warnGrounds({ ...t, panel: tok('panel') }));
      for (const [part, prop, backs, floor, from] of [
        ['⚠ and ring', 'mark', [...grounds.map(g => overRgb(acc, markTint, g)), ...grounds], 3.5, 0],
        ['bold', 'bold', grounds.map(g => overRgb(acc, boldTint, g)), 4.5, 45]]) {
        const step = s => [0, 1, 2].map(i => Math.round(acc[i] * (1 - s / 100) + to[i] * s / 100));
        const worst = c => Math.min(...backs.map(b => contrast(hexOf(c), hexOf(b))));
        const set = inline.get(`--accent-${prop}`);
        const drawn = set ? rgbOf(set) : step(from);
        const rDrawn = worst(drawn), rRecipe = worst(step(from)), rTo = worst(to);
        // Short of the floor only when not even the words' own colour clears it, and then no worse than either end.
        if (rDrawn < floor - 1e-3 && (rTo >= floor || rDrawn < Math.max(rRecipe, rTo) - 1e-3))
          low.push(`${who}: ${part} ${hexOf(drawn)} reads ${rDrawn.toFixed(2)}:1 (recipe ${rRecipe.toFixed(2)}, --warning-fg ${rTo.toFixed(2)})`);
        // Where the recipe already reads, the stylesheet's live var(--accent) mix stays in charge.
        if (rRecipe >= floor + 0.01 && set) low.push(`${who}: --accent-${prop} overridden though the recipe reads ${rRecipe.toFixed(2)}:1`);
        // And an override moves no further toward the words' colour than it has to, in the page's 5% steps.
        if (set) {
          let s = from; while (s <= 100 && hexOf(step(s)) !== set.toLowerCase()) s += 5;
          if (s > 100) low.push(`${who}: --accent-${prop} ${set} is not a 5% step from the accent toward --warning-fg`);
          else if (rDrawn >= floor - 1e-3 && s - 5 >= from && worst(step(s - 5)) >= floor + 1e-3)
            low.push(`${who}: --accent-${prop} mixed ${s}% toward --warning-fg where ${s - 5}% already reads`);
        }
      }
    }
  }
  assert.deepEqual(low, [], `a warning mark, ring or bold word below its floor:\n  ${low.join('\n  ')}`);
});

// ORDINARY WORDS HAVE TO READ ON EVERY GROUND THEY ARE DRAWN ON. --fg is the page's text
// on the panels and dialogs (a --panel2 to --panel gradient), in the settings drawer, and
// inside the calm notes, whose accent tint lifts a dark ground toward the text. Solarized's
// classic base1 #93a1a1 read 4.1:1 on its own raised panel and 3.7:1 inside a calm note
// there. The note's tint is read from the stylesheet, so a retuned recipe is measured.
test('ordinary text clears 4.5:1 on every ground and inside the calm notes, in every theme', () => {
  const m = (cssProp(cssRule('.info-note'), 'background') || '').match(/^color-mix\(in srgb,var\(--accent\) (\d+)%,transparent\)$/);
  assert.ok(m, '.info-note is no longer tinted as a mix of the accent');
  assert.equal(tokOf(cssColour('.info-note')), 'fg', 'a calm note no longer writes in --fg');
  const low = [];
  for (const [name, t] of Object.entries(themeTokens())) {
    for (const [g, ground] of Object.entries(warnGrounds(t))) {
      for (const [where, back] of [[`on ${g}`, ground], [`in a calm note on ${g}`, overRgb(rgbOf(t.accent), +m[1] / 100, ground)]]) {
        const r = contrast(t.fg, hexOf(back));
        if (r < 4.5) low.push(`${name} --fg ${t.fg} ${where}: ${r.toFixed(2)}:1`);
      }
    }
  }
  assert.deepEqual(low, [], `ordinary text below 4.5:1:\n  ${low.join('\n  ')}`);
});

// A WARN LINE IS READ ON THE LOG'S OWN GROUND. The log window is --bg2, darker than the
// panels on the light themes, and Light's and Parchment's amber, chosen against the panels,
// read 4.1 and 3.8:1 there.
test('WARN lines in the log clear 4.5:1 on the log’s own ground, in every theme', () => {
  assert.equal(tokOf(cssColour('.log-window .lg-warn')), 'warn', 'WARN lines are no longer written in --warn');
  const ground = tokOf(cssProp(cssRule('.log-window'), 'background'));
  assert.equal(ground, 'bg2', 'the log window is no longer drawn on --bg2 - this test measures the wrong ground');
  const low = Object.entries(themeTokens()).map(([name, t]) => [name, t.warn, contrast(t.warn, t[ground])])
    .filter(([, , r]) => r < 4.5).map(([name, warn, r]) => `${name} --warn ${warn} on --${ground}: ${r.toFixed(2)}:1`);
  assert.deepEqual(low, [], `WARN lines below 4.5:1:\n  ${low.join('\n  ')}`);
});

// A PALE ACCENTS COLOUR LIFTS A WARNING'S TINT THE MOST. The bubbles and the heavy estimate
// are a tint of the accent under --warning-fg, and under a near-white accent (#e6f2ff) that
// tint lifts a dark panel toward the words: Solarized's read 4.2:1 on its raised panel, in
// the connection panel's bubble and the Quick Setup dialog.
test('a warning’s words still clear 4.5:1 under a pale Accents colour, in every theme', () => {
  const pale = '#e6f2ff', low = [];
  const parts = ['.warn-bubble', '.info-note.warn'].map(sel => {
    const m = (cssProp(cssRule(sel), 'background') || '').match(/^color-mix\(in srgb,var\(--accent\) (\d+)%,transparent\)$/);
    assert.ok(m, `${sel} is no longer tinted as a mix of the accent`);
    const words = tokOf(cssColour(sel));
    assert.equal(words, 'warning-fg', `${sel} no longer writes in --warning-fg`);
    return [sel, +m[1] / 100, words];
  });
  for (const [name, t] of Object.entries(themeTokens()))
    for (const [sel, a, words] of parts)
      for (const [g, ground] of Object.entries(warnGrounds(t))) {
        const r = contrast(t[words], hexOf(overRgb(rgbOf(pale), a, ground)));
        if (r < 4.5) low.push(`${name} ${sel} on ${g}: --${words} ${t[words]} = ${r.toFixed(2)}:1`);
      }
  assert.deepEqual(low, [], `warning words below 4.5:1 under Accents ${pale}:\n  ${low.join('\n  ')}`);
});

// THE LIGHT THAT SAYS A SERVER IS BEING CHECKED HAS TO STAY SEEN. It pulsed its own opacity
// down to 30%, where it all but vanished on the server list in every theme (1.5-2.3:1). It
// stays solid now and a ring grows and fades around it, so it still moves; for someone who
// has asked for less motion it just stays lit.
test('the iperf3 checking light never fades, reads 3:1 on the list, and holds still for reduced motion', () => {
  const rule = cssRule('.iperf-dot.loading');
  const colour = tokOf(cssProp(rule, 'background'));
  assert.equal(colour, 'warn', 'the checking light is no longer drawn in --warn');
  assert.match(rule, /(?:^|;)opacity:1;/, 'the checking light is no longer fully opaque');
  const name = (cssProp(rule, 'animation') || '').trim().split(/\s+/)[0];
  assert.ok(name && name !== 'none', 'the checking light no longer moves at all');
  const frames = (html.match(new RegExp('@keyframes ' + name + '\\{((?:[^{}]*\\{[^{}]*\\})+)\\}')) || [])[1];
  assert.ok(frames, `@keyframes ${name} is missing`);
  assert.doesNotMatch(frames, /opacity/, 'the checking light fades itself again');
  assert.match(html, /@media \(prefers-reduced-motion:reduce\)\{\s*\.iperf-dot\.loading\{animation:none;\}\s*\}/,
    'the checking light keeps moving for someone who asked for less motion');
  const ground = tokOf(cssRules.filter(r => r.sels.includes('.fp-list')).map(r => cssProp(r.body, 'background')).filter(Boolean).pop());
  assert.equal(ground, 'bg2', 'the server list is no longer drawn on --bg2 - this test measures the wrong ground');
  const low = Object.entries(themeTokens()).map(([n, t]) => [n, t[colour], contrast(t[colour], t[ground])])
    .filter(([, , r]) => r < 3).map(([n, c, r]) => `${n} --${colour} ${c} on --${ground}: ${r.toFixed(2)}:1`);
  assert.deepEqual(low, [], `the checking light below 3:1:\n  ${low.join('\n  ')}`);
});

// AN ERROR DOES NOT SIT INSIDE A GLOW THAT SAYS OTHERWISE. A server search that finds nothing
// turns the city field's edge red, and while the field keeps focus the accent glow every
// focused search field wears went on surrounding that red edge.
test('a city field showing an error keeps its focus glow in the error colour', () => {
  assert.match(cssProp(cssRule('.server-search input:focus'), 'box-shadow') || '', /var\(--accent\)/,
    'the ordinary focus glow has moved - this test guards the wrong rule');
  const glow = cssProp(cssRule('#serverCity.field-error:focus'), 'box-shadow') || '';
  assert.match(glow, /var\(--down\)/, 'a city field in error is not glowing in --down');
  assert.doesNotMatch(glow, /var\(--accent\)/, 'a city field in error still glows in the accent');
});

// AN OUTLINE HAS TO BE SEEN AGAINST WHAT IS AROUND IT. The warning bubbles, the calm notes, the
// "!" box and the stale bar are each a tint with an edge, and those edges read 1.6-3.0:1 in
// most themes, under the 3:1 a boundary needs. Each edge is read from the stylesheet and
// painted over its own tint and ground: bubbles on the drawer and on panels, calm notes in
// the drawer (on a Solarized panel its accent itself reads under 3:1, so no mix of it can),
// the "!" box on its panel, the stale bar over the page. The warning edges take --accent-mark,
// worked out here as the page works it out. Where a theme rule gives the "!" box a grey
// .info edge instead, that edge is the one measured.
test('warning, note, "!" box and stale bar outlines clear 3:1 against their ground, in every theme', () => {
  const mixIn = (value, what) => {
    const m = (value || '').match(/color-mix\(in srgb,var\(--([a-z0-9-]+)\) (\d+)%,(?:transparent|var\(--([a-z0-9-]+)\))\)/);
    assert.ok(m, `${what} is no longer a color-mix of one token`);
    return { tok: m[1], a: +m[2] / 100, into: m[3] };
  };
  const factory = new Function('document', 'getComputedStyle',
    ['function _rgb', 'function relLum', 'function tintShare', 'function tuneTintMarks'].map(extract).join('\n') + '\nreturn tuneTintMarks;');
  const tuned = t => {
    const inline = new Map();
    const doc = { documentElement: { style: { setProperty: (k, v) => inline.set(k, v), removeProperty: k => inline.delete(k) } },
      createElement: () => ({ getContext: () => ({ fillStyle: '#000' }) }) };
    factory(doc, () => ({ getPropertyValue: k => inline.get(k) ?? t[k.slice(2)] ?? '' }))();
    return { ...t, 'accent-mark': inline.get('--accent-mark') ?? t['accent-mark'] };
  };
  // cssRules splits selectors on every comma, the ones inside :is() too, so the rule is
  // matched on its selectors joined back up.
  const greyRule = cssRules.find(r => /^:is\((?:html\[data-theme="[a-z]+"\],?)+\) \.info$/.test(r.sels.join(',')));
  const greyThemes = greyRule ? [...greyRule.sels.join(',').matchAll(/data-theme="([a-z]+)"/g)].map(m => m[1]) : [];
  const parts = [
    ['warning bubble', '.warn-bubble', 'border', g => ['drawer', 'panel', 'panel2']],
    ['calm note', '.info-note', 'border', g => ['drawer']],
    ['"!" box', '.info.conn-off', 'border-color', g => ['panel2', 'panel']],
    ['stale bar', '.stale-bar', 'border-top', g => ['page']],
  ];
  const low = [];
  for (const [name, raw] of Object.entries(themeTokens())) {
    const t = tuned(raw), grounds = { ...warnGrounds(t), page: rgbOf(t.bg) };
    for (const [what, sel, prop, where] of parts) {
      const body = cssRule(sel), tint = mixIn(cssProp(body, 'background'), `${sel} background`);
      let edge = mixIn(cssProp(body, prop), `${sel} ${prop}`);
      if (sel === '.info.conn-off' && greyThemes.includes(name)) edge = { tok: tokOf(cssProp(greyRule.body, 'border-color')), a: 1 };
      for (const g of where()) {
        const box = overRgb(rgbOf(t[tint.tok]), tint.a, tint.into ? rgbOf(t[tint.into]) : grounds[g]);
        const r = contrast(hexOf(overRgb(rgbOf(t[edge.tok]), edge.a, box)), hexOf(grounds[g]));
        if (r < 3) low.push(`${name} ${what} edge on ${g}: ${r.toFixed(2)}:1`);
      }
    }
  }
  assert.ok(greyThemes.length, 'the light themes’ grey .info edge was not found - the scan has gone blind');
  assert.deepEqual(low, [], `outlines below 3:1:\n  ${low.join('\n  ')}`);
});

// The legacy-RSA-padding toggle is gated on what the LOCAL iperf3 can actually
// send, and both edges are real upstream behavior, verified against esnet/iperf:
// the flag arrives in 3.17, and 3.20 marks it server-only so a 3.20+ client
// refuses to start with it ("some option you are trying to set is server only").
// Offering the toggle outside that window turns a well-meant tick into a run that
// never connects, which is exactly the confusion this gate exists to prevent.
test('pkcs1FlagUsable spans only [3.17, 3.20)', () => {
  const { pkcs1FlagUsable } = F;
  assert.equal(pkcs1FlagUsable(316), false, '3.16 has no such flag - PKCS#1 is already its default');
  assert.equal(pkcs1FlagUsable(317), true, '3.17 introduced the client-settable flag');
  assert.equal(pkcs1FlagUsable(318), true);
  assert.equal(pkcs1FlagUsable(319), true, '3.19 is the last client-settable build');
  assert.equal(pkcs1FlagUsable(320), false, '3.20 made it server-only; a client rejects it outright');
  assert.equal(pkcs1FlagUsable(321), false);
  assert.equal(pkcs1FlagUsable(0), true, 'undetectable version must not disable the operator\'s choice');
});

// Disabling the toggle when the flag is unusable stops it being turned ON, but a
// server SAVED with it on (ticked under a 3.17-3.19 build, or before the host's
// iperf3 was upgraded past 3.20) keeps sending the flag - and a disabled checkbox
// cannot be unticked, so the only remaining cure was deleting the server and
// losing its stored password. Locked against turning on, never against turning off.
test('an already-on legacy-padding toggle stays clearable on a build that cannot send it', () => {
  const { pkcs1BoxState } = F;
  for (const [vnum, ver] of [[321, '3.21'], [320, '3.20'], [316, '3.16']]) {
    const off = pkcs1BoxState(vnum, ver, false);
    assert.equal(off.disabled, true, `${ver}: an unusable flag must not be tickable`);
    assert.ok(off.note.length > 0, `${ver}: a locked toggle must say why`);
    const on = pkcs1BoxState(vnum, ver, true);
    assert.equal(on.disabled, false, `${ver}: a saved-on flag must stay clearable`);
    assert.match(on.note, /off/i, `${ver}: the note must tell the operator to turn it off`);
    assert.notEqual(on.note, off.note, `${ver}: on-and-broken is not the same message as unavailable`);
  }
  const ok = pkcs1BoxState(318, '3.18', true);
  assert.equal(ok.disabled, false, '3.18 can send the flag');
  assert.equal(ok.note, '', 'a usable flag needs no note');
  assert.equal(pkcs1BoxState(0, '', false).disabled, false, 'an undetectable build locks nothing');
});

// The coach must never mount behind the Quick Setup dim: its once/capture
// pointerdown would let a click INSIDE the dialog mark the never-seen coach as
// seen forever. And the save path's guards: the byte cap that stops a bcrypt
// rejection landing after the marker persisted, and the access latch that
// stops a retry re-posting credentials the server already took.
test('Quick Setup guard rails: coach deferral, byte cap, access latch', () => {
  const coach = extract('function showCoach');
  assert.match(coach, /if\(!\$\('qsDlg'\)\.hidden\) return;/, 'showCoach must defer behind the dialog');
  const save = extract('function qsSave');
  assert.match(save, /encode\(pass\)\.length>72/, 'the 72-byte bcrypt cap is checked before the round trip');
  const dec = extract('function qsDecline');
  assert.match(dec, /qsGo'\)\.disabled\) return;/, 'Esc must not decline mid-save');
  assert.match(html, /id="qsPass" placeholder="Password" maxlength="72"/, 'the field cap matches the server');
});

// The coachmark anchors to the header's BOTTOM, and on narrow viewports the
// header grows after the card mounts (the toolbar wraps as status pills fill
// in). A window-resize listener never fires for that, which left the card
// overlapping the wrapped pill rows at ~390px - so the anchor itself must be
// observed, and the observer must die with the card.
test('the coachmark tracks header growth, not just window resizes', () => {
  const coach = extract('function showCoach');
  assert.match(coach, /new ResizeObserver\(repositionCoach\)/, 'showCoach must observe the header');
  assert.match(coach, /coachRO\.observe\(hdr\)/, 'the observer must watch the header element');
  const dis = extract('function dismissCoach');
  assert.match(dis, /coachRO\.disconnect\(\)/, 'dismissCoach must disconnect the observer');
});

// The save gate must judge what is IN the editor, not what was last captured:
// a typed replacement password (or a just-cleared field) exists only in the
// DOM until captureIperfEditor folds it in.
// Quick Setup applies as ONE atomic call to /api/quick-setup - not a sequence of
// partial settings/access/marker POSTs (which froze settings, could commit
// opposite choices on retry, and could mark done half-applied). The server marks
// the install answered in the same transaction; the client just posts once.
test('Quick Setup applies via one atomic /api/quick-setup call', () => {
  const save = extract('function qsSave');
  // Exactly one write, to the atomic endpoint - no /api/settings, /api/access,
  // /api/update, or a separate marker POST.
  assert.match(save, /fetch\('api\/quick-setup'/, 'qsSave posts to the atomic endpoint');
  assert.doesNotMatch(save, /fetch\('api\/settings'/, 'no separate settings POST');
  assert.doesNotMatch(save, /fetch\('api\/access'/, 'no separate access POST');
  assert.doesNotMatch(save, /fetch\('api\/update'/, 'no separate update POST');
  assert.doesNotMatch(save, /quick_setup_done/, 'the marker is the server\'s job, not a client write');
  // The body carries the full answer, and "This machine only" maps to local_only.
  assert.match(save, /local_only: !network/, 'machine-only maps to local_only:true');
  assert.match(save, /encode\(user\)\.length>128/, 'username byte cap checked before the round trip');
});

test('the orphan save-gate captures the open editor before judging', () => {
  const save = script.slice(script.indexOf("$('saveSettings').addEventListener"));
  const cap = save.indexOf('captureIperfEditor();');
  const gate = save.indexOf('iperfPwOrphan()');
  assert.ok(cap >= 0 && gate >= 0 && cap < gate, 'captureIperfEditor() must run before the orphan check');
});

// A renamed iperf3 server whose stored password was never re-entered is one
// Save away from losing the credential: the store files passwords strictly by
// address, so the rename orphans it. v0.60.0's render-time message clear made
// that loss SILENT (Done's own click wiped the warning); the orphan predicate
// is what now keeps the warning alive and blocks the save.
test('iperfPwOrphan: exactly the one-save-from-loss state', () => {
  const { iperfPwOrphan } = F;
  const base = { _del: false, orig_has_password: true, orig_addr: 'a.example:5201', addr: 'b.example:5201', password: '', label: '' };
  fakeIperfServers.length = 0;
  fakeIperfServers.push({ ...base });
  assert.ok(iperfPwOrphan(), 'renamed + stored password + nothing typed = orphan');
  fakeIperfServers[0].password = 'newpw';
  assert.equal(iperfPwOrphan(), null, 'a typed replacement un-orphans');
  fakeIperfServers[0].password = ''; fakeIperfServers[0].addr = 'a.example:5201';
  assert.equal(iperfPwOrphan(), null, 'restoring the address un-orphans');
  fakeIperfServers[0].addr = 'b.example:5201'; fakeIperfServers[0]._del = true;
  assert.equal(iperfPwOrphan(), null, 'a deleted row is an explicit choice, not an orphan');
  fakeIperfServers[0]._del = false; fakeIperfServers[0].orig_has_password = false;
  assert.equal(iperfPwOrphan(), null, 'no stored password, nothing to lose');
  fakeIperfServers.length = 0;
});

// The warning outlives the editor exactly while its reason does, and the save
// is blocked while the reason stands. Source-order pins: the orphan branch runs
// before the editor-closed clear, and the guard sits before the body capture.
test('the orphaned-password warning survives Done and blocks Save', () => {
  const render = script.slice(script.indexOf('function renderIperfServers()'));
  const rbody = render.slice(0, render.indexOf('\nfunction '));
  assert.ok(rbody.indexOf('iperfPwOrphan()') >= 0 && rbody.indexOf('iperfPwOrphan()') < rbody.indexOf('iperfEditingId==null'),
    'render must consult the orphan predicate before the editor-closed clear');
  const save = script.slice(script.indexOf("$('saveSettings').addEventListener"));
  assert.ok(save.indexOf('iperfPwOrphan()') >= 0 && save.indexOf('iperfPwOrphan()') < save.indexOf('const body = settingsBody()'),
    'save must refuse an orphaning payload before it is built');
});

// The no-server gate exists because iperf3 with nothing to dial fails every
// run, so it has to be judged on the engine that will RUN. The body's
// speed_engine is the saved preference, kept as iperf3 while the binary is
// missing so it survives a temporarily-absent iperf3 - and while it is missing
// the daemon runs Ookla, the pill is forced to Ookla, and no control clears the
// preference. Judged on the preference alone the gate refused every Save (theme,
// alerts, retention - anything) once the server list was empty, over an engine
// the drawer showed as not selected. The condition is lifted out of the save
// handler and driven directly, so a rewrite that drops the availability check
// fails here rather than in a drawer nobody can save.
test('the no-server gate is judged on the engine that will run, not the hidden iperf3 preference', () => {
  const save = script.slice(script.indexOf("$('saveSettings').addEventListener"));
  const m = save.match(/if\((body\.speed_engine==='iperf3'[^\n]*?!body\.iperf_server)\)\{/);
  assert.ok(m, 'the no-server gate is present in the save handler');
  const refuses = new Function('body', 'iperfAvailable', 'return !!(' + m[1] + ');');
  const noServer = { speed_engine: 'iperf3', iperf_server: '' };
  assert.equal(refuses(noServer, true), true, 'iperf3 selected, binary present, no server: still refused');
  assert.equal(refuses(noServer, false), false, 'binary missing: Ookla is what runs, so there is nothing to refuse');
  assert.equal(refuses({ speed_engine: 'iperf3', iperf_server: 'nas.local:5201' }, true), false, 'a picked server clears the gate');
  assert.equal(refuses({ speed_engine: 'ookla', iperf_server: '' }, false), false, 'Ookla never needs an iperf3 server');
});

// Quick Setup's cost line is arithmetic shown to a stranger deciding whether to
// consent to data spend - the numbers are pinned, not trusted, and pinned as a
// CEILING. A speedtest-go transfer runs a fixed 15s per direction (the library's
// DataManager captureTime, which production never shortens) unless the rate
// converges early, and the earliest that can happen is 10.05s, so on the 1 Gbit
// reference line one ATTEMPT at one direction tops out at 15s x 125 MB/s =
// 1.875 GB.
//
// An attempt is not a run. speedDefaultRetries is 1 (speedtest.go, "2 attempts
// per direction"), the retry re-runs the whole window rather than resuming, and
// both attempts are billed on purpose: ookla.go rebuilds the transfer per
// attempt and sums the bytes into the run's usage, and the iperf engine's
// TestIperfRunFailureSumsRetryBytes pins a retried direction at 2 x 125 MB to
// keep that property. So the figure below is a per-attempt ceiling, and it
// is only honest while the note also says the retry can double it: that
// disclosure is asserted here next to the number so neither can be edited away
// alone.
//
// The old copy priced the window mid-range (1.8 GB down, 1.275 GB up) and so
// promised 30.6 GB up per day for the hourly cadence where the per-attempt
// ceiling is 45.0 GB - 47% more data than the dialog asked consent for, on a
// link that may be metered. The rule enforced here is one-directional: the
// figure may over-state, never under-state.
test('Quick Setup cost note: never under-states the data spend', () => {
  const { qsUseNote } = F;
  const CEILING_GB = 1.875; // 15s cap x 125 MB/s: one attempt at one direction
  const stated = s => {
    const m = s.match(/([\d.]+)\u00a0GB down \+ ([\d.]+)\u00a0GB up per day/);
    assert.ok(m, 'the note must quote a down and an up figure: ' + s);
    return [Number(m[1]), Number(m[2])];
  };
  // Runs per day per branch, priced at the interval the install is ACTUALLY on.
  // The on-reconnect trigger no choice here switches off is spaced by
  // reconnectSpeedGap = max(15 min, the configured interval) (main.go), and
  // reconnectGate.allow enforces that as a minimum SPACING, not a per-day quota:
  // it refuses a run only while now-last is under the gap, so runs land at t,
  // t+gap, t+2gap, ... and a day holds ceil(86400/gap) of them - one at the start
  // plus one per whole gap after it. The two scheduled branches apply their own
  // interval (qsSave posts speed_seconds 3600 / 21600), so 24 and 4 hold whatever
  // the daemon is currently set to. "Manually" applies none (ApplyQuickSetup
  // writes keySpeed only when tests are enabled), so it inherits the daemon's -
  // and at any interval under 15 minutes the floor takes over at 96 runs a day,
  // four times what the hourly default gets. That case is the reason the figure is
  // derived rather than hardcoded, so it is priced here at 1m and 5m alike. 25m and
  // 5h are the intervals that do NOT divide the day, where the run that starts the
  // day is the whole difference between the two roundings.
  //
  // 8h is here for the OTHER way this figure could come in low: not the run count
  // but the printing of it. 3 runs is 5.625 GB, which one decimal cannot express,
  // and rounding to the nearest one printed "5.6" - 25 MB under what the install
  // can spend. It is the smallest of the reachable ties (every runs%4===3 lands on
  // .625 or .125: 3, 7, 11 ... 95, so 24 of the 96 reachable counts), and an
  // 8-hour interval is an ordinary setting rather than a corner. The assertions
  // below compare against the unrounded ceiling, so they catch a rounding that
  // goes the wrong way as readily as a wrong run count.
  for (const [sel, intervalS, runs] of [[0, 3600, 24], [1, 3600, 4], [2, 3600, 24],
    [0, 60, 24], [1, 60, 4], [2, 60, 96], [2, 300, 96], [2, 900, 96], [2, 21600, 4],
    [2, 1500, 58], [2, 18000, 5], [2, 28800, 3], [2, 12343, 7]]) {
    const [down, up] = stated(qsUseNote(sel, intervalS));
    const ceil = runs * CEILING_GB;
    assert.ok(down >= ceil, `sel=${sel} at ${intervalS}s promises ${down} GB down, under the ${ceil} GB ceiling`);
    assert.ok(up >= ceil, `sel=${sel} at ${intervalS}s promises ${up} GB up, under the ${ceil} GB ceiling`);
  }
  // The exact figures, so a re-derivation has to come through this test.
  assert.match(qsUseNote(0, 3600), /up to <b>45\.0\u00a0GB down \+ 45\.0\u00a0GB up per day<\/b>/);
  assert.match(qsUseNote(1, 3600), /up to <b>7\.5\u00a0GB down \+ 7\.5\u00a0GB up per day<\/b>/);
  // "Manually" on a 1-minute install: 15-minute floor, 96 runs, 180.0 GB per
  // direction. A hardcoded 24 quoted 45.0 GB here - a quarter of the truth on
  // the one screen whose job is consent for data on a metered link.
  assert.match(qsUseNote(2, 60), /up to <b>180\.0\u00a0GB down \+ 180\.0\u00a0GB up per day<\/b>/);
  assert.match(qsUseNote(2, 3600), /up to <b>45\.0\u00a0GB down \+ 45\.0\u00a0GB up per day<\/b>/);
  assert.match(qsUseNote(2, 21600), /up to <b>7\.5\u00a0GB down \+ 7\.5\u00a0GB up per day<\/b>/);
  // A gap that does not divide the day. 86400/1500 = 57.6, so 57 whole gaps fit -
  // but the run that opens the day is a run too, and the 58th starts at 85500s,
  // still inside it: 58 x 1.875 = 108.8 GB. floor() quoted 106.9 and left a whole
  // run of consent unasked for.
  assert.match(qsUseNote(2, 1500), /up to <b>108\.8\u00a0GB down \+ 108\.8\u00a0GB up per day<\/b>/);
  // The same one-run miss, and the wider the gap the bigger a share of the day it
  // is: 4 runs where 5 fit is a fifth of the spend.
  assert.match(qsUseNote(2, 18000), /up to <b>9\.4\u00a0GB down \+ 9\.4\u00a0GB up per day<\/b>/);
  // A run count the printed decimal cannot express: 3 x 1.875 = 5.625, rounded UP
  // to 5.7 rather than to the nearer 5.6, which was 25 MB under the spend.
  assert.match(qsUseNote(2, 28800), /up to <b>5\.7\u00a0GB down \+ 5\.7\u00a0GB up per day<\/b>/);
  // The next tie up, to pin the rule rather than the one case: 7 x 1.875 = 13.125.
  assert.match(qsUseNote(2, 12343), /up to <b>13\.2\u00a0GB down \+ 13\.2\u00a0GB up per day<\/b>/);
  // The spacing the copy quotes has to be the spacing the figure came from, or
  // the number is unexplainable on screen.
  assert.match(qsUseNote(2, 60), /once every 15 minutes/);
  assert.match(qsUseNote(2, 3600), /once every hour/);
  assert.match(qsUseNote(2, 21600), /once every 6 hours/);
  assert.match(qsUseNote(2, 1500), /once every 25 minutes/);
  assert.match(qsUseNote(2, 18000), /once every 5 hours/);
  // A payload that omits speed_interval_s falls back to the shipped 1h
  // (config.Default) rather than pricing the screen at zero runs.
  assert.equal(qsUseNote(2, undefined), qsUseNote(2, 3600));
  // "roughly" reads as a two-sided estimate; a ceiling is one-sided.
  assert.doesNotMatch(qsUseNote(0, 3600), /roughly/, 'a ceiling is quoted as "up to", not "roughly"');
  assert.doesNotMatch(qsUseNote(0, 3600), /month/, 'the monthly total was deliberately dropped');
  // The retry is the difference between a per-attempt figure and a cap, so no
  // branch may quote the figure without it - and naming it has to mean asserting
  // it HAPPENS. A bare /retr(y|ies)/ pin passes just as happily on copy that says
  // the opposite ("A failed test NEVER retries"), so each branch's affirmative
  // phrasing is pinned and a negated one is rejected outright.
  const retryClaim = {0: /\bretries once\b/, 1: /\bretries once\b/, 2: /\bfails? and retr(y|ies)\b/};
  for (const sel of [0, 1, 2]) {
    assert.match(qsUseNote(sel, 3600), retryClaim[sel],
      `sel=${sel} quotes a per-attempt figure without saying a failed test retries`);
    assert.doesNotMatch(qsUseNote(sel, 3600), /\b(never|not|no|without)\b(\s+\w+){0,2}\s+retr/i,
      `sel=${sel} denies the retry that its per-attempt figure depends on`);
  }
});

// reconnectGate holds its spacing in a plain time.Time field on an in-process
// struct (main.go), whose zero value that file documents as an OPEN gate - the
// first reconnect of a process is never suppressed. So a daemon that restarts
// starts the day's budget over, and NO per-day ceiling on this screen survives a
// crash loop. The disclosure has to sit on all three branches: the scheduled ones
// carry the same hole, since their extra reconnect run is gated by the same
// in-memory field. Persisting the timestamp instead was rejected - it would
// invert the tested invariant in main.go and still leave the startup run open -
// so this is a disclosure, and the disclosure is what gets pinned.
test('Quick Setup says its daily ceilings assume the daemon stays up', () => {
  const { qsUseNote } = F;
  for (const [sel, intervalS] of [[0, 3600], [1, 3600], [2, 60], [2, 3600], [2, 21600]]) {
    const note = qsUseNote(sel, intervalS);
    assert.match(note, /assume the daemon keeps running/,
      `sel=${sel} at ${intervalS}s quotes a daily figure without saying it assumes an uninterrupted daemon`);
    assert.match(note, /\brestart\b/,
      `sel=${sel} at ${intervalS}s names no restart, so nothing on screen says what breaks the ceiling`);
  }
});

// SpeedtestOnReconnect defaults ON, and main.go's reconnect dispatch consults it
// without ever consulting SpeedtestEnabled - so no choice on this screen turns it
// off. Under "Manually" Quick Setup leaves the interval alone (ApplyQuickSetup
// writes keySpeed, "speed_interval_s", only when tests are enabled;
// speed_seconds is the request field the screen POSTs), so it inherits whatever
// the daemon already runs at and reconnectSpeedGap = max(15 min, that interval)
// lets a flapping line run 24 tests a day on the shipped 1h and 96 on a 1m
// install: exactly the branch whose old copy implied the data cost was near
// zero. Every branch has to disclose it, at every interval.
test('Quick Setup discloses the after-outage tests this screen cannot switch off', () => {
  const { qsUseNote } = F;
  for (const [sel, intervalS] of [[0, 3600], [1, 3600], [2, 60], [2, 3600], [2, 21600]]) {
    assert.match(qsUseNote(sel, intervalS), /outage/, `sel=${sel} at ${intervalS}s must mention the after-outage run`);
    assert.match(qsUseNote(sel, intervalS), /on by default/, `sel=${sel} at ${intervalS}s must say that trigger is on by default`);
  }
  assert.match(qsUseNote(2, 3600), /not switched off here/, '"Manually" must say it does not disable the trigger');
  // Both scheduled cadences get one extra run per interval at worst - the whole
  // figure again - and the default single retry can double each of those, so the
  // worst case they must quote is four times the headline, not two.
  assert.match(qsUseNote(0, 3600), /four times that/);
  assert.match(qsUseNote(1, 3600), /four times that/);
  // "Manually" has no schedule: its headline is already the reconnect runs, so
  // the retry alone is what doubles it - at every interval, not just the default.
  for (const intervalS of [60, 3600, 21600]) assert.match(qsUseNote(2, intervalS), /twice that/);
});

// The gate is strict equality: an older daemon or the demo shim simply lacks
// the field, and absent must mean never - not truthy-by-accident.
test('Quick Setup only shows on quick_setup_pending === true, and defaults access to how it booted', () => {
  assert.match(script, /s\.quick_setup_pending===true\)\{ qsBootLocalOnly = s\.access_local_only!==false; showQuickSetup\(\); \}/,
    'the boot hook gates on strict === true and captures the booted access mode');
  // When the install booted network-reachable (e.g. -access network), "This
  // machine only" would lock the operator out, so the note must warn instead of
  // promising "nothing is reachable".
  const mo = extract('function qsMachineOnlyNote');
  assert.match(mo, /qsBootLocalOnly/, 'the machine-only note branches on how the install booted');
  assert.match(mo, /lock you out/, 'a network-reachable install warns that "This machine only" locks you out');
  // showQuickSetup preselects the access radio from the booted mode.
  assert.match(script, /segChoose\.qsAcc\(qsBootLocalOnly \? 0 : 1, false\)/,
    'the access choice defaults to the booted mode so accepting it never locks the operator out');
});

// qsUseNote is pure so its numbers can be pinned above, which only means anything
// if the page hands it the real interval: both places that paint the note have to
// pass it, and it has to come off the status payload on the POLLED path rather
// than being read once at boot. The dialog is long-lived - it sits there until the
// operator answers it - and the value is the daemon's, not the page's, so one read
// at startup could be stale by the time anything prices itself from it.
//
// Source order is deliberately NOT asserted. The capture does sit above the
// quick_setup_pending branch in refreshStatus, but nothing visible turns on that:
// showQuickSetup runs at most once (qsShown) and paints qsSchedSel, which starts
// at 0 - the Hourly branch, which never looks at intervalS - so the automatic
// paint prices nothing from it. Every later paint is a segment click (wireSeg
// 'qsSched'), with refreshStatus re-capturing on its 3s interval underneath.
// Asserting that one line precedes the other would pin source order, not
// behaviour, and the reason given for it before ("a 1m install priced at the
// shipped 1h for the whole of its life") was not true of any of those paths.
test('Quick Setup prices its note from the interval /api/status reported', () => {
  assert.match(script, /let qsSpeedIntervalS=3600;/,
    'the interval has a module-level default to fall back on');
  const calls = script.match(/qsUseNote\([^)]*\)/g).filter(c => !/^qsUseNote\(sel/.test(c));
  assert.ok(calls.length >= 2, 'both the initial paint and the segment change must be covered');
  for (const c of calls) assert.match(c, /qsSpeedIntervalS/, `a caller quotes the default figure: ${c}`);
  assert.ok(script.indexOf('qsSpeedIntervalS=s.speed_interval_s') > 0,
    'nothing reads speed_interval_s off the status payload');
  assert.ok(extract('async function refreshStatus').includes('qsSpeedIntervalS=s.speed_interval_s'),
    'the capture sits outside refreshStatus, so the interval never refreshes under an open dialog');
  // Guarded on a positive number: a payload without the field must leave the
  // shipped default standing, not price the screen at zero runs a day.
  assert.match(script, /typeof s\.speed_interval_s==='number' && s\.speed_interval_s>0/,
    'an absent or nonsense interval must not reach the arithmetic');
});

// The two exits differ, permanently: dismissal persists the answer and applies
// nothing (the previewed theme reverts); the dialog itself is a real modal.
test('Quick Setup markup and decline semantics', () => {
  assert.match(html, /id="qsDlg" role="dialog" aria-modal="true"/);
  assert.equal((html.match(/class="qs-sw(?: on)?" data-sw=/g) || []).length, 9, 'nine theme swatches');
  assert.match(html, /id="qsX" aria-label="Dismiss and keep the defaults"/);
  const dec = extract('function qsDecline');
  assert.match(dec, /applyTheme\(t\)/, 'decline must un-preview the theme');
  assert.match(dec, /qsMark\(\)/, 'decline must persist the answer');
  const mark = extract('function qsMark');
  assert.match(mark, /api\/quick-setup/, 'decline marks done via the atomic endpoint, not the freezing settings post');
  assert.match(mark, /dismiss:true/, 'decline sends dismiss (marker only, freezes nothing)');
  const save = extract('function qsSave');
  assert.match(save, /local_only: !network/, 'access scope is derived from the chosen option');
  assert.match(save, /loadSettings\(\)/, 'a save re-syncs the drawer from server truth');
});

// Leaving a saved-on toggle enabled is only half the rule: the moment it is
// unticked, the reason to leave it enabled is gone. Without a re-gate the box
// stays clickable on a build that cannot send the flag, and the note still reads
// "turn this off" for a flag that is already off - so it can be ticked straight
// back on and every run to that server fails before it connects. This drives the
// real DOM function through the transition, not just the pure rule.
test('unticking the legacy-padding toggle re-locks it and drops the stale note', () => {
  const els = {
    setIperfPKCS1: { checked: true, disabled: false, closest: () => ({ classList: { toggle() {} } }) },
    // The note writes into an inner span now: textContent on the bubble itself
    // would take the glyph with it, and this was the only note rendering bare.
    iperfPKCS1Note: { classList: { add() {}, remove() {} } },
    iperfPKCS1Text: { textContent: '' },
  };
  const gate = new Function('$', 'iperfVersion',
    extract('function iperfVerNum') + '\n' + extract('function pkcs1FlagUsable') + '\n'
    + extract('function pkcs1BoxState') + '\n' + extract('function applyPKCS1Gate')
    + '\nreturn applyPKCS1Gate;')(id => els[id], '3.21');

  gate();  // a server saved with the flag on, opened on a 3.21 host
  assert.equal(els.setIperfPKCS1.disabled, false, 'a saved-on flag must stay clearable');
  assert.match(els.iperfPKCS1Text.textContent, /^Turn this off/);

  els.setIperfPKCS1.checked = false;  // the operator unticks it; the change listener re-gates
  gate();
  assert.equal(els.setIperfPKCS1.disabled, true, 'once off, it must not be tickable again');
  assert.match(els.iperfPKCS1Text.textContent, /^Unavailable/,
    'the note must stop telling the operator to turn off a flag that is already off');
});

// The transition above only happens if something calls the gate on change.
test('the legacy-padding toggle re-gates on change', () => {
  assert.match(script, /\$\('setIperfPKCS1'\)\.addEventListener\('change', applyPKCS1Gate\)/,
    'no change listener: the gate is computed once and never revisited');
});

// The address/password warning is scoped to the edit that raised it. Save, Done,
// Load defaults and a discarded change all close the editor and re-render, so the
// render is where the message dies - otherwise reopening Settings claims a
// password needs re-entering after it was successfully saved.
test('an edit-scoped iperf message cannot outlive its editor', () => {
  const render = script.slice(script.indexOf('function renderIperfServers()'));
  const body = render.slice(0, render.indexOf('\nfunction '));
  assert.match(body, /if\(iperfEditingId==null\) \$\('iperfMsg'\)\.textContent='';/,
    'renderIperfServers does not clear the edit message when no editor is open');
  assert.ok(body.indexOf("if(iperfEditingId==null)") < body.indexOf("if(need)"),
    'the clear must come BEFORE the list status line, or it wipes it');
});

// A saved server can still carry an address the tester refuses - written before
// the editor checked them, or restored from a backup. settingsBody used to drop
// exactly those rows on the way out, so an unrelated Save deleted a server
// nobody had touched; now the row rides along and the gate names it, judged on
// the engine that will RUN so it can never block an Ookla save.
test('an unusable saved address is refused by name, not dropped from the payload', () => {
  const body = extract('function settingsBody');
  assert.match(body, /iperfServers\.filter\(s=>!s\._del && s\.addr\)/, 'only address-less drafts are dropped');
  assert.doesNotMatch(body, /filter\(s=>!s\._del && iperfAddrValid/, 'a save of something else must not delete a server it cannot parse');
  const save = script.slice(script.indexOf("$('saveSettings').addEventListener"));
  const m = save.match(/if\((body\.speed_engine==='iperf3'[^\n]*?!iperfAddrValid\(body\.iperf_server\))\)\{/);
  assert.ok(m, 'the save handler checks the target address against the tester’s rules');
  const refuses = new Function('body', 'iperfAvailable', 'iperfAddrValid', 'return !!(' + m[1] + ');');
  const valid = a => a === 'nas.local:5201';
  assert.equal(refuses({ speed_engine: 'iperf3', iperf_server: '127.0.0.1:99999' }, true, valid), true, 'iperf3 runs and cannot dial it: refuse');
  assert.equal(refuses({ speed_engine: 'iperf3', iperf_server: '127.0.0.1:99999' }, false, valid), false, 'binary missing: Ookla runs, so it is not this save’s problem');
  assert.equal(refuses({ speed_engine: 'ookla', iperf_server: '127.0.0.1:99999' }, true, valid), false, 'Ookla never dials it either');
  assert.equal(refuses({ speed_engine: 'iperf3', iperf_server: 'nas.local:5201' }, true, valid), false, 'a usable address passes');

  // And the refusal itself, run: the sentence and the `return` under it are each
  // one line, and a gate that says its piece and then saves anyway is precisely
  // the silent success this exists to stop.
  const said = [];
  const gate = new Function('body', 'iperfAvailable', 'iperfAddrValid', 'activateTab', 'saveFailed',
    extract("if(body.speed_engine==='iperf3' && iperfAvailable && !iperfAddrValid(body.iperf_server))")
    + '\nreturn "saved";');
  const press = (b, avail) => { said.length = 0;
    return gate(b, avail, valid, t => said.push(['tab', t]), m => said.push(['said', m])); };
  assert.equal(press({ speed_engine: 'iperf3', iperf_server: '1.2.3.4:5201:9' }, true), undefined,
    'a refused address stops the save here rather than falling through to it');
  assert.deepEqual(said[0], ['tab', 'iperf'], 'on the tab where the fix is');
  assert.match(said[1][1], /1\.2\.3\.4:5201:9/, 'and it names the address it cannot use');
  assert.equal(press({ speed_engine: 'iperf3', iperf_server: 'nas.local:5201' }, true), 'saved',
    'an address the tester takes is not stopped');
  assert.equal(said.length, 0, 'and nothing is said about it');
});

// The address is committed on blur and a refused one is deliberately left in the
// box to be fixed, with the model still on its last good value. Closing the
// details over it therefore dropped the edit: iperfAddrError only speaks while
// the editor is open, so Save then posted the OLD address and reported success -
// the silent failure the address gate exists to prevent. Every way out of the
// details has to go through the same guard.
// The guard is run and Done is pressed, not read. `return true` is a line of its
// own: without it the guard states the refusal and then answers "nothing wrong
// here", and every source assertion about it stays true. The same goes for
// Done's own two lines - and the slice a source assertion had to take to find
// them ran to the end of the file, so an `iperfEditingId=null` seven hundred
// lines further down satisfied it whether or not Done had one.
function driveIperfBlocked(err) {
  const said = [], field = { focused: 0, focus() { this.focused++; } };
  const B = new Function('iperfAddrError', 'iperfAddrBad', '$',
    extract('function iperfEditorBlocked') + '\nreturn iperfEditorBlocked;')(
    () => err, m => said.push(m), () => field);
  return { verdict: B(), said, focused: field.focused };
}
function driveIperfDone(opts) {
  const out = { captured: 0, rendered: 0, focused: '' };
  const listEl = { querySelector(sel) { return { focus() { out.focused = sel; } }; } };
  const body = extract("$('iperfEditDone').addEventListener");
  const press = new Function('$', 'iperfEditorBlocked', 'editingIperfServer', 'captureIperfEditor',
    'renderIperfServers', 'out', 'startId',
    'let iperfEditingId=startId;\n(() => ' + body.slice(body.indexOf('{')) + ')();\n'
    + 'out.editingId=iperfEditingId; return out;');
  return press(() => listEl, () => opts.blocked, () => opts.editing, () => { out.captured++; },
    () => { out.rendered++; }, out, opts.editing ? opts.editing._id : null);
}

test('the details cannot be closed over an address that was refused', () => {
  const refused = driveIperfBlocked('that is not a valid host');
  assert.equal(refused.verdict, true, 'a refused address blocks every way out of the details');
  assert.deepEqual(refused.said, ['that is not a valid host'], 'and the refusal is re-stated rather than closing quietly');
  assert.equal(refused.focused, 1, 'with the keyboard put back in the box that has to be fixed');
  const fine = driveIperfBlocked('');
  assert.equal(fine.verdict, false, 'nothing wrong with it: the details close as usual');
  assert.equal(fine.said.length, 0);
  assert.equal(fine.focused, 0);

  const open3 = { _id: 7, label: 'Home NAS', addr: 'nas.local:5201' };
  const stopped = driveIperfDone({ blocked: true, editing: open3 });
  assert.equal(stopped.editingId, 7, 'blocked, Done leaves the details open on the same server');
  assert.equal(stopped.captured, 0, 'captures nothing');
  assert.equal(stopped.rendered, 0, 'and rebuilds nothing');
  const closed = driveIperfDone({ blocked: false, editing: open3 });
  assert.equal(closed.captured, 1, 'allowed, Done folds the fields back onto the server it was editing');
  assert.equal(closed.editingId, null, 'closes the details');
  assert.equal(closed.rendered, 1, 'and rebuilds the list');
  assert.equal(closed.focused, '.ipl-edit[data-id="7"]', 'handing the keyboard to the pencil that reopens them');

  const open = extract('function openIperfEditor');
  assert.ok(open.indexOf('iperfEditorBlocked()') >= 0 && open.indexOf('iperfEditorBlocked()') < open.indexOf('captureIperfEditor'),
    'and so does the pencil, which closes one editor to open another');
  assert.match(extract('function iperfAddServer'), /if\(iperfEditorBlocked\(\)\) return;/, 'and adding a server, which also moves the editor');
});

// That guard - and the save gate behind it - judge the field, so they must not
// judge a field nobody typed in. A saved server can carry an address the tester
// refuses (written before this page checked them, or restored from a backup);
// merely opening its details put the editor in the refused state, and from there
// Done, the other pencils and every Save refused, whichever engine was going to
// run. Nothing is lost by letting that row be looked at and left alone: the save
// gate that knows which engine will run still names it.
test('an address the operator never typed is not an edit to refuse', () => {
  const ERR = extract('function iperfAddrError') + '\n' + extract('function iperfAddrValid') + '\n'
    + extract('function hostPortSplit') + '\n' + extract('function ipLiteral') + '\n' + extract('function ip4Literal')
    + '\nreturn iperfAddrError;';
  const err = (s, typed, list) => new Function('editingIperfServer', '$', 'iperfServers', ERR)(
    () => s, () => ({ value: typed }), list || [s])();
  const legacy = { label: 'Legacy', addr: '127.0.0.1:99999', orig_addr: '127.0.0.1:99999' };
  assert.equal(err(legacy, '127.0.0.1:99999'), '', 'the stored address, untouched, is not this editor’s problem');
  assert.match(err(legacy, '127.0.0.1:999999'), /valid host/, 'a value typed over it is judged as ever');
  assert.match(err(legacy, ''), /use Remove/, 'and blanking a saved server still means Remove');
  const good = { label: 'Good', addr: 'good.example:5201', orig_addr: 'good.example:5201' };
  assert.match(err(good, 'nas.local:5201', [good, { addr: 'nas.local:5201' }]), /already used/, 'a typed duplicate still is one');
  assert.equal(err({ addr: '' }, ''), '', 'a draft with nothing in it yet is dropped on save, not refused');
  assert.equal(err(null, 'anything'), '', 'and a closed editor has nothing to validate');
});

// The red outline and aria-invalid belong to the value in the box. Only the
// change handler and Add ever cleared them, so loading another server's (good)
// address left it looking refused, and Reset/Discard left the outline on a box
// with nothing in it.
test('the address outline describes the address on screen', () => {
  assert.match(extract('function loadIperfEditor'), /iperfAddrOK\(\);/, 'loading a server clears the previous one’s refusal');
  assert.match(extract('function renderIperfEditor'), /iperfLoadedId=null; iperfAddrOK\(\);/, 'and so does closing the editor with nothing loaded');
});

// The cap is the daemon's, and the daemon counts what it keeps: settingsBody
// drops rows marked for removal before posting. Counting them here left "Add a
// server" inert at twelve with a tooltip claiming twelve were being kept, which
// blocked the retire-and-replace edit the address check goes out of its way to
// allow.
test('the twelve-server cap counts the rows that will be kept', () => {
  const m = extract('function renderIperfServers').match(/const full=([^;]+);/);
  assert.ok(m, 'the add row is gated on a computed `full`');
  const full = new Function('iperfServers', 'IPERF_MAX', 'return ' + m[1] + ';');
  const list = Array.from({ length: 12 }, (_, i) => ({ addr: 's' + i + '.example:5201' }));
  assert.equal(full(list, 12), true, 'twelve kept servers is the cap');
  list[11]._del = true;
  assert.equal(full(list, 12), false, 'one marked for removal leaves eleven kept, so a replacement fits');
});

// The iperf3 list, DRAWN rather than read. The tests around here used to ask what
// renderIperfServers and iperfRowHTML say in the source, and a sentence about
// where a line sits is still true when that line has been deleted - which matters
// most where a single `const` declares the names the row template then goes on to
// use, because dropping it is a ReferenceError on every draw. So the real
// functions are lifted and run against a small stand-in for the list element.
// renderIperfEditor is a stub that blanks #iperfMsg the way loadIperfEditor does,
// since that is the whole reason the order of the two matters.
function driveIperfList(opts) {
  opts = opts || {};
  const servers = opts.servers || [];
  const log = { editor: 0, order: [], loopback: 0, probed: [] };
  const msg = { textContent: opts.msg || '' };
  // One card per server, the shape refreshIperfDots walks: the row carries the
  // id it matches on and the light it repaints.
  const cards = servers.map(s => ({
    dataset: { id: String(s._id) },
    dot: { className: '', title: '', disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
    querySelector(sel) { return sel === '.iperf-dot' ? this.dot : null; },
  }));
  const listEl = { innerHTML: '', querySelectorAll: () => cards, querySelector: () => null };
  const els = { iperfServerList: listEl, iperfMsg: msg, setSpeedEngine: { checked: opts.engine !== false } };
  const api = new Function('$', 'esc', 'IPERF_MAX', 'IPL_PLUS', 'IPL_PENCIL', '_drawer', 'iperfHealth',
    'iperfPwOrphan', 'renderIperfEditor', 'updateIperfLoopbackWarn', 'probeIperfSoon', 'seed',
    'let iperfServers=seed.servers, iperfActiveId=seed.activeId, iperfEditingId=seed.editingId;\n'
    + ['function iperfDotTitle', 'function iperfDotWord', 'function iperfDotState',
      'function iperfAddrValid', 'function hostPortSplit', 'function ipLiteral', 'function ip4Literal',
      'function iperfRowName', 'function iperfRowHTML', 'function refreshIperfDots',
      'function renderIperfServers'].map(extract).join('\n')
    + '\nreturn { renderIperfServers, refreshIperfDots, iperfRowHTML,'
    + ' state: () => ({ activeId: iperfActiveId, editingId: iperfEditingId }) };')(
    id => els[id], esc, 12, '[+]', '[pencil]',
    { classList: { contains: () => opts.drawerOpen !== false } }, opts.health || {},
    () => { log.order.push('orphan'); return opts.orphan || null; },
    () => { log.editor++; log.order.push('editor'); msg.textContent = ''; },
    () => { log.loopback++; }, a => log.probed.push(a),
    { servers, activeId: opts.activeId == null ? null : opts.activeId, editingId: opts.editingId == null ? null : opts.editingId });
  return { api, log, msg, listEl, cards };
}

// The orphaned-password warning is written by renderIperfServers and promises to
// stay while the orphan does, but loadIperfEditor blanks that same line - so with
// the editor loaded last, opening another server's details (or adding one) wiped
// the warning while the password was still one Save from being lost.
test('the orphan warning is decided after the editor has loaded, not before', () => {
  const orphan = { _id: 2, label: 'Home NAS', addr: 'new.example:5201', orig_addr: 'old.example:5201',
    orig_has_password: true, password: '' };
  const { api, log, msg } = driveIperfList({ servers: [{ _id: 1, label: 'A', addr: 'a.example:5201' }, orphan],
    activeId: 1, editingId: 2, orphan });
  api.renderIperfServers();
  assert.equal(log.editor, 1, 'the render loads the editor - once: a second load blanks the message again');
  assert.deepEqual(log.order, ['editor', 'orphan'], 'the editor first, then the message is decided');
  assert.match(msg.textContent, /Home NAS/, 'so the warning is still standing when the draw is done');
  assert.match(extract('function loadIperfEditor'), /\$\('iperfMsg'\)\.textContent='';/, 'which is what makes the order matter');
});

test('a server row is built, and says which server it is and what state it is in', () => {
  const chosen = { _id: 1, label: 'Home NAS', addr: 'a.example:5201', auth: true, ipver: '6' };
  const editing = { _id: 2, label: '', addr: 'b.example:5201' };
  const going = { _id: 3, label: 'Retiring', addr: 'c.example:5201', _del: true };
  const { api } = driveIperfList({ servers: [chosen, editing, going], activeId: 1, editingId: 2,
    health: { 'a.example:5201': 'on', 'b.example:5201': 'off' } });
  const rows = [chosen, editing, going].map(sv => api.iperfRowHTML(sv));
  assert.match(rows[0], /class="fp-btn on"/, 'the test target draws as the one in force');
  assert.match(rows[0], /aria-pressed="true"/, 'and reports it');
  assert.match(rows[0], /class="iperf-dot on"/, 'its light shows the state iperfDotState worked out');
  assert.match(rows[0], /aria-label="Home NAS status: reachable"/, 'named, rather than "Server status" on every row');
  assert.match(rows[0], /<span class="ipl-ip" [^>]*>v6<\/span>/, 'the IP column says which family');
  assert.match(rows[0], /RSA<\/span>/, 'and the auth column, which kind of login');
  assert.match(rows[0], /title="Edit this server"/);
  assert.match(rows[1], /class="fp-btn"/, 'a row that is not the target does not draw as one');
  assert.match(rows[1], /class="iperf-dot off"/);
  assert.match(rows[1], /aria-pressed="true" title="Close the details" aria-label="Close b\.example:5201"/,
    'the pencil on the open row says it closes them');
  assert.match(rows[2], /class="fp-row ipl-row pending-del"/, 'a server on its way out keeps its row, struck through');
  assert.match(rows[2], /data-act="undo"/, 'with Undo where the pencil was');
  assert.doesNotMatch(rows[2], /ipl-edit/);
  const dead = api.iperfRowHTML({ _id: 4, label: 'Legacy', addr: '127.0.0.1:99999' });
  assert.match(dead, /class="iperf-dot unknown"[^>]*disabled/, 'an address the tester refuses has nothing to dial');
  assert.match(dead, /title="Fix this address before checking"/);
});

// The duplicate check ignores rows marked for removal on purpose, so a
// replacement can be added at a retiring server's address. Undo then put the old
// row back on top of it: two live rows, one address, and the store keeps the
// first - so the replacement, its label and its credentials vanished on Save
// with nothing said.
// Undo is a branch of the delegated row-click handler, so these press the
// button rather than reading the source: an assertion about where `if(clash)`
// sits in the file is just as true when the whole `if` has been deleted, and
// the guard's job is what it does to the list.
function driveIperfUndo(list, idx, activeId) {
  const msg = { textContent: '' };
  const block = extract("btn.dataset.act==='undo'");
  const press = new Function('$', 'iperfServers', 'idx', 'id', 'IPERF_MAX', 'renderIperfServers', 'out',
    'let iperfActiveId=out.activeId;\ntry{' + block.slice(block.indexOf('{')) + '}finally{ out.activeId=iperfActiveId; }');
  const out = { activeId };
  press(id => (id === 'iperfMsg' ? msg : { querySelector: () => null }),
    list, idx, list[idx]._id, 12, () => {}, out);
  return { msg: msg.textContent, activeId: out.activeId };
}

test('Undo will not put a server back on an address another row now holds', () => {
  const acts = script.slice(script.indexOf("btn.dataset.act==='undo'"), script.indexOf("$('iperfEditRemove')"));
  const m = acts.match(/const clash=([^;]+);/);
  assert.ok(m, 'Undo looks for a live row on the same address first');
  const clash = new Function('iperfServers', 's', 'return ' + m[1] + ';');
  const old = { label: 'Old box', addr: 'a.example:5201', _del: true };
  const other = { label: 'Other', addr: 'b.example:5201' };
  assert.equal(clash([old, other], old), undefined, 'nothing took the address: Undo goes ahead');
  const repl = { label: 'New box', addr: 'a.example:5201' };
  assert.equal(clash([old, other, repl], old), repl, 'the replacement holds it now, so Undo has to refuse');
  repl._del = true;
  assert.equal(clash([old, other, repl], old), undefined, 'a row on its way out is not holding anything');
  const blank = { label: '', addr: '', _del: true }, blank2 = { label: '', addr: '' };
  assert.ok(!clash([blank, blank2], blank), 'two drafts with no address yet are not fighting over one');

  // And the press itself: refused, the row stays struck through and the target
  // stays where the removal put it.
  const gone = { _id: 1, label: 'Old box', addr: 'a.example:5201', _del: true, _delWasTarget: true };
  const taken = { _id: 3, label: 'New box', addr: 'a.example:5201' };
  const refused = driveIperfUndo([gone, { _id: 2, label: 'Other', addr: 'b.example:5201' }, taken], 0, 3);
  assert.equal(gone._del, true, 'two live rows on one address: the store keeps the first and drops the replacement in silence');
  assert.match(refused.msg, /New box/, 'and the refusal has to name the row holding the address now');
  assert.equal(refused.activeId, 3, 'a refused Undo must not move the test target either');

  const free = { _id: 1, label: 'Old box', addr: 'a.example:5201', _del: true, _delWasTarget: true };
  const ok = driveIperfUndo([free, { _id: 2, label: 'Other', addr: 'b.example:5201' }], 0, 2);
  assert.ok(!('_del' in free), 'with the address free, Undo is just an undo');
  assert.equal(ok.msg, '');
  assert.equal(ok.activeId, 1, 'and it takes the test target back with the row');
});

// The cap counts the rows that will be kept, so Undo is the other way past it:
// at twelve, a removal frees the slot a replacement takes, and un-deleting
// afterwards leaves thirteen. sanitizeIperfServers keeps the first twelve and
// drops the rest in silence - and the row at the end is the replacement just
// typed, with its label and its credentials.
test('Undo will not put back a server the store would have to drop', () => {
  const acts = script.slice(script.indexOf("btn.dataset.act==='undo'"), script.indexOf("$('iperfEditRemove')"));
  const m = acts.match(/if\((iperfServers\.filter\(o=>!o\._del\)\.length>=IPERF_MAX)\)\{/);
  assert.ok(m, 'Undo counts the kept rows, the same count the Add row is gated on');
  const full = new Function('iperfServers', 'IPERF_MAX', 'return ' + m[1] + ';');
  const list = Array.from({ length: 12 }, (_, i) => ({ addr: 's' + i + '.example:5201' }));
  list[11]._del = true;
  assert.equal(full(list, 12), false, 'the slot the removal freed is still free: Undo is just an undo');
  list.push({ label: 'Replacement', addr: 'replacement.example:5201' });
  assert.equal(full(list, 12), true, 'a replacement took it, so putting the old row back asks for thirteen');

  // Pressed: eleven live rows and a struck-through twelfth put the twelfth back.
  const rows = n => Array.from({ length: n }, (_, i) => ({ _id: i + 1, label: 'S' + i, addr: 's' + i + '.example:5201' }));
  const room = rows(12); room[11]._del = true; room[11]._delWasTarget = true;
  const undone = driveIperfUndo(room, 11, 1);
  assert.ok(!('_del' in room[11]), 'eleven kept rows and a twelfth on its way out: there is room for it');
  assert.equal(undone.msg, '');

  // Twelve live rows and a struck-through thirteenth do not.
  const atCap = rows(12); atCap[11]._del = true; atCap[11]._delWasTarget = true;
  atCap.push({ _id: 13, label: 'Replacement', addr: 'replacement.example:5201' });
  const refused = driveIperfUndo(atCap, 11, 1);
  assert.equal(atCap[11]._del, true, 'thirteen live rows, and the store drops the last one - the replacement just typed');
  assert.match(refused.msg, /12 servers are already being kept/, 'and it says which limit was reached');
});

// The schedule window Remove, pressed: the delegated branch lifted out of the
// page and run against stand-in rows, so what is checked is where the keyboard
// ends up rather than which selector appears in the source.
function driveWinRemove(opts) {
  const out = { removed: 0, synced: 0, warned: 0, focused: '' };
  const focuser = name => ({ focus() { out.focused = name; },
    classList: { contains: c => c === 'hidden' && !!opts.neighbourHidden } });
  const neighbour = { querySelector: () => focuser('next .win-rm') };
  const row = { nextElementSibling: opts.rows > opts.at + 1 ? neighbour : null,
    previousElementSibling: opts.at > 0 ? neighbour : null,
    remove() { out.removed++; } };
  const cont = { querySelectorAll: () => new Array(opts.rows) };
  const body = extract("const rm=e.target.closest('.win-rm')");
  const press = new Function('e', '$', 'f', 'feat', 'syncWinRm', 'updateConflictWarnings', 'document', 'out',
    body + '\nreturn out;');
  return press({ target: { closest: sel => (sel === '.win-rm' ? { closest: () => row } : null) } },
    () => cont, { cont: 'schedLatWins' }, 'lat',
    () => { out.synced++; }, () => { out.warned++; },
    { querySelector: () => focuser('add-win') }, out);
}

// Remove, Undo, Done and the pencil all rebuild the list with innerHTML, which
// destroys the button that was just pressed - the keyboard landed on <body>
// every time. The pick branch has always handed focus on; these follow it, and
// so does removing a schedule window.
test('the controls that rebuild a list hand the keyboard to what replaced them', () => {
  const rm = script.slice(script.indexOf("$('iperfEditRemove').addEventListener"), script.indexOf('// The address box:'));
  assert.match(rm, /\.ipl-undo\[data-id="'\+s\._id\+'"\]'\)\?\.focus/, 'Remove focuses the Undo that took its place');
  const acts = script.slice(script.indexOf("btn.dataset.act==='undo'"), script.indexOf("$('iperfEditRemove')"));
  assert.match(acts, /\.ipl-edit\[data-id="'\+id\+'"\]'\)\?\.focus/, 'Undo focuses the pencil that took its place');
  const done = script.slice(script.indexOf("$('iperfEditDone').addEventListener"), script.indexOf('function repaintIperfRow'));
  assert.match(done, /\.ipl-edit\[data-id="'\+s\._id\+'"\]'\)\?\.focus/, 'Done focuses the pencil that reopens what it closed');
  assert.match(extract('function openIperfEditor'), /\.ipl-edit\[data-id="'\+id\+'"\]'\)\?\.focus/, 'and the pencil keeps itself when it toggles closed');
  // The schedule's Remove is pressed rather than read: the fallback is the half a
  // regex can see, and pinning only that let the primary path - hand the keyboard
  // to the neighbouring row's own Remove - be deleted with the suite green.
  const three = driveWinRemove({ rows: 3, at: 1 });
  assert.equal(three.removed, 1, 'the row goes');
  assert.equal(three.synced, 1, 'the Remove buttons are re-synced with what is left');
  assert.equal(three.focused, 'next .win-rm', 'and the keyboard lands on the neighbouring row\u2019s own Remove');
  const last = driveWinRemove({ rows: 2, at: 1, neighbourHidden: true });
  assert.equal(last.focused, 'add-win', 'with one row left its Remove is hidden, so the add button takes the keyboard');
  const only = driveWinRemove({ rows: 1, at: 0 });
  assert.equal(only.removed, 0, 'and the last window is not removable at all: an enabled schedule always has a slot');
});

// The light's accessible name was the constant "Server status" on every row, so
// the state lived only in the colour and the title; and a row with no usable
// address answered a click with nothing at all, because probeIperf returns
// immediately on one.
test('the status light names its state, and says so instead of taking a dead click', () => {
  const DOT = new Function('iperfHealth',
    extract('function iperfDotTitle') + '\n' + extract('function iperfDotWord') + '\n' + extract('function iperfDotState') + '\n'
    + extract('function iperfAddrValid') + '\n' + extract('function hostPortSplit') + '\n' + extract('function ipLiteral') + '\n'
    + extract('function ip4Literal') + '\nreturn iperfDotState;')({ 'a.example:5201': 'on', 'b.example:5201': 'off' });
  const on = DOT({ label: 'Home NAS', addr: 'a.example:5201' });
  const off = DOT({ label: '', addr: 'b.example:5201' });
  const unknown = DOT({ label: 'Fresh', addr: 'c.example:5201' });
  assert.match(on.label, /reachable/); assert.equal(on.dead, false);
  assert.match(off.label, /unreachable/);
  assert.match(unknown.label, /not checked yet/);
  assert.notEqual(on.label, off.label, 'two lights in different states cannot announce the same thing');
  const draft = DOT({ label: '', addr: '' });
  assert.equal(draft.dead, true, 'a draft with no address has nothing to dial');
  assert.match(draft.title, /Add an address/);
  const broken = DOT({ label: 'Legacy', addr: '127.0.0.1:99999' });
  assert.equal(broken.dead, true, 'nor has an address the tester would refuse');
  assert.match(broken.title, /Fix this address/);
  const row = extract('function iperfRowHTML');
  assert.match(row, /\$\{d\.dead\?' disabled':''\}/, 'and the light is disabled rather than clickable-but-silent');
  assert.match(row, /aria-label="\$\{esc\(d\.label\)\}"/, 'the name is escaped: it carries the operator’s own label');
  assert.match(html, /\.iperf-dot:disabled\{cursor:default;\}/, 'and it stops pointing at itself, like every other disabled control here');

  // The in-place repaint, run rather than read. It reads one iperfDotState and
  // then writes the class, the title, the disabled state and the name from it -
  // four things off one line, and a source assertion about any of them survives
  // the deletion of that line.
  const live = { _id: 1, label: 'Home NAS', addr: 'a.example:5201' };
  const blank = { _id: 2, label: '', addr: '' };
  const { api, cards } = driveIperfList({ servers: [live, blank], health: { 'a.example:5201': 'on' } });
  api.refreshIperfDots();
  assert.equal(cards[0].dot.className, 'iperf-dot on', 'the light takes the state it was given');
  assert.equal(cards[0].dot.title, 'Reachable - click to recheck', 'and the tooltip that goes with it');
  assert.equal(cards[0].dot.attrs['aria-label'], 'Home NAS status: reachable', 'the repaint keeps the name in step');
  assert.equal(cards[0].dot.disabled, false);
  assert.equal(cards[1].dot.className, 'iperf-dot unknown');
  assert.equal(cards[1].dot.disabled, true, 'a row with no address still cannot be checked after a repaint');
  assert.equal(cards[1].dot.attrs['aria-label'], 'new server status: no address yet');
});

// opacity on a label multiplies into everything inside it, including the help
// tooltip - which is body-size text that then fails contrast. .srow.dep-off has
// carried an escape for this all along; the server editor's own field layout
// gained the same greying and needs the same escape.
test('a greyed field does not grey the tooltip it contains', () => {
  assert.match(html, /\.ie-field\.dep-off \.ie-lbl:has\(\.info:hover\),\.ie-field\.dep-off \.ie-lbl:has\(\.info:focus\)\{opacity:1;/,
    'no full-opacity escape for an open tooltip inside a dimmed .ie-field');
});

// The note element the gate writes into must exist, or the explanation silently
// goes nowhere and the toggle just looks broken.
test('the PKCS1 gate has a note element and a disabled style', () => {
  assert.match(html, /id="iperfPKCS1Note"/, 'gate note element missing from the markup');
  assert.match(html, /\.ie-field\.dep-off/, 'no greying rule for a disabled .ie-field toggle');
});

// The saved iperf3 password is filed under the SAVED address, so mapIperfServer
// must remember what the record actually holds (orig_has_password) separately
// from the live flag. Without that the address handler could only latch the flag
// off: typing the original address back left the UI insisting on a retype for a
// password that was still perfectly reachable.
test('mapIperfServer remembers the saved-password state independently', () => {
  const m = PS.mapIperfServer({ addr: '10.0.0.5', has_password: true });
  assert.equal(m.has_password, true);
  assert.equal(m.orig_has_password, true, 'saved state must survive edits to the live flag');
  assert.equal(m.orig_addr, '10.0.0.5', 'the address the password is filed under');
  const fresh = PS.mapIperfServer({ addr: '10.0.0.6' });
  assert.equal(fresh.orig_has_password, false);
});

// --- speedtest server picker: HTTP Legacy Fallback labelling ----------------
// fallback_ok is three-state and the third state is the common one: the daemon
// probes concurrently under a short budget, so a cold list legitimately arrives
// partly unverified. Only an explicit false may be labelled; undefined must look
// exactly like a healthy row - UNLESS an earlier response already proved the
// server broken, in which case the serverHealth memory keeps the warning (F9).
// This drives the REAL rememberServerHealth/annotateOption/populateServers
// chain out of index.html through a sequence of /servers responses, returning
// the dropdown rows the LAST response built.
function driveServerPicker(responseSeq) {
  const defs = extract('function rememberServerHealth') + '\n' + extract('function annotateOption') + '\n'
    + extract('const serverOptionText') + '\n' + extract('function populateServers');
  const rows = [];
  const sel = { set innerHTML(v) { rows.length = 0; }, appendChild(o) { rows.push(o); } };
  const doc = { createElement: () => ({ dataset: {}, textContent: '' }) };
  const populate = new Function('$', 'document', 'serverHealth', 'autoText', 'applyPendingServer', 'updateScopeNote', 'fpAdopt',
    defs + '\nreturn populateServers;')(() => sel, doc, new Map(), () => 'Auto', () => {}, () => {}, () => {});
  for (const list of responseSeq) populate(list);
  return rows; // rows[0] is the Auto option
}

const UNAVAIL = / - unavailable \(no speedtest endpoint\)$/;

test('picker labels only servers proven to have no fallback', () => {
  const rows = driveServerPicker([[
    { id: 1, sponsor: 'Good', name: 'A', fallback_ok: true },
    { id: 2, sponsor: 'Dead', name: 'B', fallback_ok: false },
    { id: 3, sponsor: 'Unknown', name: 'C' },
  ]]);
  assert.equal(rows[1].textContent, 'Good - A');
  assert.match(rows[2].textContent, UNAVAIL);
  assert.equal(rows[2].dataset.unusable, '1');
  assert.equal(rows[3].textContent, 'Unknown - C', 'an undetermined server must not be labelled unavailable');
});

// F9 regression: the daemon's annotate budget can expire (or its verdict cache
// lapse) on a LATER fetch, returning a previously-proven-broken server with no
// fallback_ok at all. The rebuilt row must keep the remembered warning, or the
// user pins a server that fails every run.
test('a proven-broken server keeps its warning when a later listing is undetermined', () => {
  const rows = driveServerPicker([
    [{ id: 5, sponsor: 'Dead', name: 'B', fallback_ok: false }],
    [{ id: 5, sponsor: 'Dead', name: 'B' }],   // the verdict aged out of the response
  ]);
  assert.match(rows[1].textContent, UNAVAIL, 'the remembered false verdict must survive a refetch');
  assert.equal(rows[1].dataset.unusable, '1');
});

// ...and the memory must not win the other way: a fresh verdict beats a stale one.
test('a fresh healthy verdict clears a stale remembered warning', () => {
  const rows = driveServerPicker([
    [{ id: 5, sponsor: 'S', name: 'X', fallback_ok: false }],
    [{ id: 5, sponsor: 'S', name: 'X', fallback_ok: true }],   // repaired since
  ]);
  assert.equal(rows[1].textContent, 'S - X');
  assert.equal(rows[1].dataset.unusable, undefined);
});

// The guard governs automatic selection only. A labelled server stays
// selectable, so a user who wants it can still pin it. The block spans
// annotateOption (the single labelling path) through the end of populateServers.
test('an unavailable server is labelled but never disabled', () => {
  const block = html.slice(html.indexOf('function annotateOption'), html.indexOf('applyPendingServer(); updateScopeNote();'));
  assert.match(block, /unavailable \(no speedtest endpoint\)/, 'the label must be applied');
  assert.match(block, /annotateOption\(o, s\.id\)/, 'every rebuilt row must consult the serverHealth memory');
  assert.doesNotMatch(block, /o\.disabled\s*=\s*true/, 'disabling would block an explicit pin the daemon honours');
});

// FIX-8 regression: a pinned server outside the nearby list gets a synthesized
// "Server <id>" row, and applyPendingServer asks the daemon to probe it by ID so
// the row can gain its "unavailable" annotation. handleSpeedtestServers is
// POST + application/json only (requireJSONCT), so the old bare GET 405/415'd and
// the whole lookup was silently swallowed - the annotation never arrived. This
// drives the REAL applyPendingServer out of index.html and captures the request.
function driveApplyPendingServer({ pendingServer, seen = [] }) {
  const body = extract('function applyPendingServer');
  const options = [];
  const sel = { options, appendChild(o) { options.push(o); }, value: '' };
  const $ = id => (id === 'setServer' ? sel : { value: '' });
  const document = { createElement: () => ({ dataset: {} }) };
  const serverHealth = new Map(seen.map(id => [String(id), false]));
  const calls = [];
  const fetchStub = (url, opts) => { calls.push({ url, opts }); return Promise.resolve({ ok: true, json: async () => ({ servers: [] }) }); };
  const make = new Function('$', 'document', 'pendingServer', 'serverHealth', 'serverProbes', 'annotateOption', 'rememberServerHealth', 'fetch',
    'fpKnown', 'fpNote', 'fpDraw', 'serverOptionText',
    body + '\nreturn applyPendingServer;');
  make($, document, pendingServer, serverHealth, new Map(), () => {}, () => {}, fetchStub, new Map(), () => {}, () => {}, () => '')();
  return calls;
}

// The probe is bounded: one in flight at a time, two tries per page load. An
// inconclusive answer (the daemon could not tell) must not re-fire the lookup
// on every repopulate - that was a fan-out at a third party with no ceiling.
test('applyPendingServer asks about an unknown pin at most twice per page load, never twice at once', async () => {
  const body = extract('function applyPendingServer');
  const options = [];
  const sel = { options, appendChild(o) { options.push(o); }, value: '' };
  const $ = id => (id === 'setServer' ? sel : { value: '' });
  const document = { createElement: () => ({ dataset: {} }) };
  const calls = [];
  const fetchStub = url => { calls.push(url); return Promise.resolve({ ok: true, json: async () => ({ servers: [] }) }); }; // no verdict
  const apply = new Function('$', 'document', 'pendingServer', 'serverHealth', 'serverProbes', 'annotateOption', 'rememberServerHealth', 'fetch',
    'fpKnown', 'fpNote', 'fpDraw', 'serverOptionText',
    body + '\nreturn applyPendingServer;')($, document, '54321', new Map(), new Map(), () => {}, () => {}, fetchStub, new Map(), () => {}, () => {}, () => '');
  // A repopulate rebuilds the select, which is what used to re-fire the
  // probe every time; the harness mimics it by emptying the options first.
  const repopulate = () => { options.length = 0; apply(); };
  repopulate(); repopulate();
  assert.equal(calls.length, 1, 'a repopulate while the first probe is in flight must not ask again');
  await tick(); await tick();
  repopulate();
  assert.equal(calls.length, 2, 'the answer was inconclusive, so one retry is allowed');
  await tick(); await tick();
  repopulate(); repopulate(); repopulate();
  assert.equal(calls.length, 2, 'and after two tries the picker stops asking until the next page load');
});

test('applyPendingServer resolves an unseen pin with POST+JSON, not a bare GET', () => {
  const calls = driveApplyPendingServer({ pendingServer: '54321', seen: [] });
  assert.equal(calls.length, 1, 'an unseen pin must trigger exactly one by-ID lookup');
  const { url, opts } = calls[0];
  assert.equal(opts?.method, 'POST', 'the handler is POST-only; a GET 405s and the lookup is swallowed');
  assert.equal(opts?.headers?.['Content-Type'], 'application/json', 'requireJSONCT rejects a missing JSON content type with 415');
  assert.ok(!url.startsWith('/'), 'a relative url so it resolves under a reverse-proxy subpath (got ' + url + ')');
  assert.match(url, /^api\/speedtest\/servers\?id=54321$/);
});

test('applyPendingServer does not re-fetch a pin whose health is already known', () => {
  const calls = driveApplyPendingServer({ pendingServer: '77', seen: ['77'] });
  assert.equal(calls.length, 0, 'a known verdict must not re-issue the by-ID lookup');
});

// --- the two-pane Ookla picker ----------------------------------------------
// A star KEEPS a server (settings speed_servers, capped at 12); the radio CHOOSES
// the one a run uses (speed_server_id, still carried by the hidden #setServer).
// Everything below drives the REAL fp* functions out of index.html against a
// stub DOM small enough to assert on: elements remember their class, dataset,
// attributes, children and parent, which is all the picker touches.
const fpMatches = (n, sel) => String(n.className || '').split(/\s+/).includes(sel.slice(1));
function fpEl(tag) {
  const e = {
    tag, className: '', dataset: {}, attrs: {}, children: [], parent: null,
    innerHTML: '', title: '', type: '', scrollTop: 0, clientHeight: 0, scrollHeight: 0,
    listeners: {},
    appendChild(c) { c.parent = e; e.children.push(c); return c; },
    // fpFill asks whether the pane holds the focused control before it redraws.
    contains(n) { for (let x = n; x; x = x.parent) if (x === e) return true; return false; },
    setAttribute(k, v) { e.attrs[k] = String(v); },
    getAttribute(k) { return e.attrs[k]; },
    addEventListener(type, fn) { (e.listeners[type] = e.listeners[type] || []).push(fn); },
    fire(type) { for (const fn of e.listeners[type] || []) fn(); },
    get textContent() { return ''; },
    set textContent(v) { if (v === '') e.children.length = 0; },
    classList: {
      add(c) { if (!e.classList.contains(c)) e.className = (e.className + ' ' + c).trim(); },
      remove(c) { e.className = e.className.split(/\s+/).filter(x => x && x !== c).join(' '); },
      contains(c) { return e.className.split(/\s+/).includes(c); },
      toggle(c, on) { if (on) e.classList.add(c); else e.classList.remove(c); },
    },
    // Only ever asked for a single class, and only for descendants of this node.
    querySelector(sel) {
      const walk = n => { for (const c of n.children) { if (fpMatches(c, sel)) return c; const d = walk(c); if (d) return d; } return null; };
      return walk(e);
    },
    closest(sel) { let n = e; while (n) { if (fpMatches(n, sel)) return n; n = n.parent; } return null; },
  };
  return e;
}
function drivePicker({ chosen = '', health = [] } = {}) {
  const els = { fpFav: fpEl('div'), fpAll: fpEl('div'), setServer: { value: chosen }, settingsMsg: { textContent: '' } };
  const src = script.match(/const FP_MAX=[^;]*;/)[0] + '\n'
    + script.match(/const STAR_ON=[^;]*;/)[0] + '\n'
    + script.match(/const STAR_OFF=[^;]*;/)[0] + '\n'
    + script.match(/const fpUnsupported = [^;]*;/)[0] + '\n'
    + script.match(/const fpKept = [^;]*;/)[0] + '\n'
    + 'let speedServers=[], fpBrowse=[], pendingServer="", fpListLabel="Server", fpPinging=false, fpPingedAt=0, fpPingsStale=false;\n'
    + script.match(/const FP_AUTO_FRESH_MS=[^;]*;/)[0] + '\n'
    // The saved pane's two ping sources are network calls; the pure half (what
    // the rows show for a ping and where it came from) is what these tests pin.
    + 'function fpLoadStoredPings(){} let refreshes=0; function fpRefreshPings(){ refreshes++; fpPinging=true; }\n'
    + extract('function fpRefreshPingsIfStale') + '\n'
    // applyPendingServer reduced to the one thing the picker leans on - it puts
    // the pin on #setServer. Its option synthesis and by-ID probe are pinned by
    // their own tests above.
    + 'function applyPendingServer(){ $("setServer").value=pendingServer; }\n'
    + 'function updateScopeNote(){}\n'
    // Focus restoration across the redraw is driven for real in the browser;
    // here it only has to exist so fpFill can call it.
    + 'function focusMark(){ return null; } function refocus(){}\n'
    // fpChoose retires an unverified-pin footer notice on a pick; the search
    // error machinery it consults is pinned by the driveServers tests.
    + 'let serverSearchFailed=false, serverErrShown=""; function clearServerFieldError(){}\n'
    + extract('function fpRefuse') + '\n'
    + script.match(/const FP_UNSUPPORTED_TIP=[^;]*;/)[0] + '\n'
    + script.match(/const fpKnown=new Map\(\);/)[0] + '\nlet fpCentre=null;\n'
    + ['function fpNote', 'function fpKmFrom', 'function fpPanes', 'function fpHeldServer', 'function fpHeader', 'function fpPingText', 'function fpKmText', 'function fpRow',
      'function fpAutoRow', 'function fpCue', 'function fpFill', 'function fpDraw',
      'function fpAdopt', 'function fpAdoptSaved', 'function fpToggleStar', 'function fpChoose',
      'function fpClick'].map(extract).join('\n')
    + '\nreturn { FP_MAX, fpPanes, fpHeldServer, fpHeader, fpDraw, fpAdopt, fpAdoptSaved, setLabel: l => { fpListLabel = l; }, setCentre: c => { fpCentre = c; }, known: () => fpKnown,'
    + ' fpRefreshPingsIfStale, refreshes: () => refreshes, pinged: (at, stale) => { fpPingedAt = at; fpPingsStale = !!stale; fpPinging = false; },'
    + ' fpToggleStar, fpChoose, fpClick, saved: () => speedServers, pin: () => pendingServer };';
  const api = new Function('$', 'document', 'esc', 'serverHealth', 'window', src)(
    id => els[id], { createElement: fpEl }, esc,
    new Map(health.map(id => [String(id), false])), {});
  return { ...api, els, click: n => api.fpClick({ target: n, preventDefault() {} }) };
}
// children[0] of a pane is the header; children[1] is the scroller holding the rows.
const fpRows = host => host.children[1].children;
const fpIds = host => fpRows(host).map(r => r.dataset.pick);
const fpRowOf = (host, id) => fpRows(host).find(r => r.dataset.pick === id);
const fpBtn = r => r.children[0];
const fpStar = r => r.children[1];
const SRV = (id, extra) => Object.assign({ id, sponsor: 'Sponsor ' + id, name: 'City', distance_km: 10 }, extra);

test('the picker cap is the one the settings layer enforces', () => {
  const p = drivePicker();
  const go = readSource(here, '..', '..', 'settings', 'settings.go');
  const n = go.match(/const maxSpeedServers = (\d+)/)[1];
  assert.equal(String(p.FP_MAX), n,
    'the star would go on refusing at a different count than the store keeps, or the store would silently drop rows the picker showed as kept');
});

test('the thirteenth star is refused, and says why instead of vanishing', () => {
  const p = drivePicker();
  p.fpAdopt(Array.from({ length: 15 }, (_, i) => SRV('S' + i)));
  for (let i = 0; i < 15; i++) p.fpToggleStar('S' + i);
  assert.equal(p.saved().length, 12, 'the kept list is capped at twelve');
  assert.deepEqual(p.saved().map(s => s.id), Array.from({ length: 12 }, (_, i) => 'S' + i),
    'the first twelve stars are the ones that took');
  const star = fpStar(fpRowOf(p.els.fpAll, 'S12'));
  assert.ok(star.classList.contains('full'),
    'a star that cannot take must look inert, not identical to one that can');
  assert.match(star.title, /12/, 'and say what the limit is');
  assert.equal(star.getAttribute('aria-pressed'), 'false');
  assert.equal(fpStar(fpRowOf(p.els.fpFav, 'S0')).getAttribute('aria-pressed'), 'true',
    'a kept star has to report itself as pressed, or the three states sound like one');
  // Unstarring is never capped - it is the only way back under the limit.
  p.fpToggleStar('S0');
  assert.equal(p.saved().length, 11);
  p.fpToggleStar('S12');
  assert.deepEqual(p.saved().map(s => s.id).slice(-1), ['S12'], 'room freed is room usable');
});

test('a kept server is listed once, in the saved pane', () => {
  const p = drivePicker();
  p.fpAdopt([SRV('1'), SRV('2')]);
  p.fpToggleStar('1');
  assert.deepEqual(fpIds(p.els.fpFav), ['', '1'], 'the saved pane leads with the Auto row, then what you kept');
  assert.deepEqual(fpIds(p.els.fpAll), ['2'],
    'a kept server printed in the results as well is the same table twice');
});

test('a kept server the current search does not cover is still shown', () => {
  const p = drivePicker();
  p.fpAdopt([SRV('1'), SRV('2')]);
  p.fpToggleStar('1');
  p.fpAdopt([SRV('7'), SRV('8')]);   // a Find in another city
  assert.deepEqual(fpIds(p.els.fpFav), ['', '1'],
    'the saved pane is the saved list, not a filter over whatever was last searched');
  assert.match(fpBtn(fpRowOf(p.els.fpFav, '1')).innerHTML, /Sponsor 1/,
    'and it still names the server, from what was stored when it was kept');
  assert.deepEqual(fpIds(p.els.fpAll), ['7', '8']);
});

test('a row names the server well enough to act on', () => {
  const p = drivePicker();
  p.fpAdopt([{ id: 1993, sponsor: 'CalNect', name: 'Montréal, QC', distance_km: 356.4 }]);
  assert.deepEqual(fpIds(p.els.fpAll), ['1993'],
    'ids arrive as whatever JSON held them and are compared against a string everywhere else');
  const btn = fpBtn(fpRowOf(p.els.fpAll, '1993'));
  assert.match(btn.innerHTML, /#1993/, 'the ID is what gets typed into the search box and shows in the runs table');
  assert.match(btn.innerHTML, /356 km/, 'distance is most of why one server is picked over another');
  assert.match(btn.innerHTML, /CalNect/);
  assert.match(btn.innerHTML, /Montréal, QC/);
  p.fpToggleStar('1993');
  assert.equal(p.saved()[0].sponsor, 'CalNect',
    'a numeric id must still find its own row, or the server is kept with no name at all');
});

test('an unsupported server cannot be chosen, but can still be kept', () => {
  const p = drivePicker({ health: ['9'] });
  p.fpAdopt([SRV('1'), SRV('9')]);
  p.fpChoose('9');
  assert.equal(p.els.setServer.value, '',
    'its endpoint answers errors, so choosing it would schedule a run that cannot measure properly');
  assert.match(p.els.settingsMsg.textContent, /Server 9 has no speedtest endpoint/,
    'a refused click says why - a silent no-op is how the row click and the ID search came to disagree');
  const row = fpRowOf(p.els.fpAll, '9');
  assert.ok(fpBtn(row).classList.contains('bad'), 'the row has to say it is unusable');
  assert.match(fpBtn(row).innerHTML, /<span class="fp-badge bad" title="This server’s HTTP speedtest endpoint[^"]*answers errors[^"]*measure speed with no ping[^"]*cannot be chosen[^"]*">Unsupported<\/span>/,
    'hovering the badge says why');
  p.fpToggleStar('9');
  assert.deepEqual(p.saved().map(s => s.id), ['9'],
    'keeping is not choosing - a server can be watched while it is broken');
});

test('a server chosen before it went unsupported keeps its radio and its name', () => {
  const p = drivePicker({ chosen: '9', health: ['9'] });
  p.fpAdopt([SRV('9')]);
  const btn = fpBtn(fpRowOf(p.els.fpAll, '9'));
  assert.ok(btn.classList.contains('on'),
    'hiding the mark would misreport which server the next run uses');
  assert.doesNotMatch(btn.innerHTML, /fp-radio off/, 'the radio it still owns is not the faded one');
  p.fpChoose('9');
  assert.equal(p.els.setServer.value, '9', 're-clicking the row it already holds must not clear it');
  assert.equal(p.pin(), '9',
    'and the pin has to agree with the select: the next repopulate re-applies the pin, '
    + 'so a refusal that left them disagreeing would quietly un-choose the server');
});

test('the whole row chooses, and the star owns only its own button', () => {
  const p = drivePicker();
  p.fpAdopt([SRV('1')]);
  // The row is a grid of [button | star] with a gap between: the gap belongs to
  // neither child, so a click there arrives on the row itself.
  p.click(fpRowOf(p.els.fpAll, '1'));
  assert.equal(p.els.setServer.value, '1', 'the gap beside the star still chooses the row');
  assert.deepEqual(p.saved(), [], 'and must not keep it - that is the star’s job');
  const star = fpStar(fpRowOf(p.els.fpAll, '1'));
  p.click(star);
  assert.deepEqual(p.saved().map(s => s.id), ['1'], 'the star wins inside its own button');
  assert.equal(p.els.setServer.value, '1', 'and keeping a server must not re-choose anything');
  // The row rebuilds on every change, so the button inside it is the live one.
  p.click(fpBtn(fpRowOf(p.els.fpFav, '1')));
  assert.equal(p.els.setServer.value, '1');
});

test('the Auto row is a choice, not a server', () => {
  const p = drivePicker({ chosen: '1' });
  p.fpAdopt([SRV('1')]);
  const auto = fpRowOf(p.els.fpFav, '');
  assert.ok(auto, 'Auto is always offered, whatever is kept');
  assert.equal(fpStar(auto).tag, 'span',
    'the star column is filled but empty: a button there would be a focusable control that keeps nothing');
  p.click(auto);
  assert.equal(p.els.setServer.value, '', 'choosing Auto clears the pin, which is what empty means');
});

test('starring captures the coordinate the browse listing reported', () => {
  const p = drivePicker();
  p.fpAdopt([{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC', country: 'Canada', distance_km: 356, lat: 45.5, lon: -73.5 }]);
  p.fpToggleStar('1993');
  assert.deepEqual(p.saved(), [{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC', country: 'Canada', lat: 45.5, lon: -73.5 }],
    'the catalogue position and country are stored with the server: the row draws from this record alone, and a pinned run can place it when the catalogue cannot');
  // The by-ID reply carries no coordinate on purpose (handleSpeedtestServers
  // omits it): that endpoint reports OUR position for a server on our own ISP.
  const q = drivePicker();
  q.fpAdopt([{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC' }]);
  q.fpToggleStar('1993');
  assert.equal(q.saved()[0].lat, 0, 'no coordinate is kept as none, never as a borrowed one');
  assert.equal(q.saved()[0].lon, 0);
});

test('a redraw keeps the results where the reader left them', () => {
  const p = drivePicker();
  p.fpAdopt(Array.from({ length: 20 }, (_, i) => SRV('S' + i)));
  p.els.fpAll.children[1].scrollTop = 190;
  p.fpToggleStar('S15');   // any change redraws, which replaces the scroller
  assert.equal(p.els.fpAll.children[1].scrollTop, 190,
    'the list jumped back to the top, so a quick second click lands on whichever row slid under the cursor');
});

test('the fade shows only while there is more to scroll', () => {
  const p = drivePicker();
  p.fpAdopt([SRV('1')]);
  const list = p.els.fpAll, rows = list.children[1];
  assert.ok(!list.classList.contains('more-below'), 'nothing overflowing, nothing to cue');
  rows.clientHeight = 100; rows.scrollHeight = 400;
  rows.fire('scroll');
  assert.ok(list.classList.contains('more-below'));
  assert.ok(!list.classList.contains('more-above'), 'at the top there is nothing above');
  rows.scrollTop = 300;
  rows.fire('scroll');
  assert.ok(list.classList.contains('more-above'));
  assert.ok(!list.classList.contains('more-below'), 'at the bottom the lower fade has to go');
});

test('the saved list arrives from settings normalised and capped', () => {
  const p = drivePicker();
  p.fpAdoptSaved(Array.from({ length: 20 }, (_, i) => ({ id: i, sponsor: 'S', name: 'N', lat: 1, lon: 2 })));
  assert.equal(p.saved().length, 12, 'a stored list longer than the cap is trimmed on the way in too');
  assert.equal(p.saved()[0].id, '0', 'speed_server_id is a string, so the kept ids are compared as strings');
  p.fpAdoptSaved([{ sponsor: 'nameless' }]);
  assert.deepEqual(p.saved(), [], 'an entry with no id names no server');
  p.fpAdoptSaved(undefined);
  assert.deepEqual(p.saved(), [], 'a settings response with no list at all is an empty list');
});

// The daemon sends each row's ping; the row shows it the way the connection
// panel does, and a row without one shows a dash rather than a zero.
test('rows show the ping the daemon listed them with', () => {
  const p = drivePicker();
  p.fpAdopt([{ id: '1', sponsor: 'A', name: 'X', ping_ms: 27.7 }, { id: '2', sponsor: 'B', name: 'Y', ping_ms: 3.26 }, { id: '3', sponsor: 'C', name: 'Z' }]);
  assert.match(fpBtn(fpRowOf(p.els.fpAll, '1')).innerHTML, /<span class="fp-ping">28 ms<\/span>/, 'whole milliseconds above 10');
  assert.match(fpBtn(fpRowOf(p.els.fpAll, '2')).innerHTML, /<span class="fp-ping">3.3 ms<\/span>/, 'one decimal under 10');
  assert.match(fpBtn(fpRowOf(p.els.fpAll, '3')).innerHTML, /<span class="fp-ping none">/, 'no ping is a dash, not 0 ms');
  assert.equal(p.fpHeader(false).innerHTML.includes('Server'), true, 'a browse list is headed Server');
  p.setLabel('Candidates');
  const hdr = p.fpHeader(false).innerHTML;
  assert.match(hdr, /Candidates/, 'after Auto the results pane is headed as the race field');
  assert.doesNotMatch(hdr, /fp-refresh/, 'and it is still not a list to re-measure');
});

test('a kept server shows the median of past runs until the listing or a refresh measures it', () => {
  const p = drivePicker();
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal' }]);
  const kept = p.saved()[0];
  kept.ping = 8.4; kept.pingSrc = 'history';   // what fpLoadStoredPings writes
  p.fpDraw();
  let cell = fpBtn(fpRowOf(p.els.fpFav, '1993')).innerHTML;
  assert.match(cell, /class="fp-ping hist" title="Median[^"]*">8\.4 ms/, 'a history ping is shown, and marked as history');
  p.fpAdopt([SRV('1993', { ping_ms: 6 })]);
  cell = fpBtn(fpRowOf(p.els.fpFav, '1993')).innerHTML;
  assert.match(cell, /class="fp-ping">6\.0 ms/, 'a listing that measured it wins over the history');
  assert.doesNotMatch(cell, /hist/);
  kept.ping = 0; kept.pingSrc = 'none'; p.fpAdopt([]); p.fpDraw();
  assert.match(fpBtn(fpRowOf(p.els.fpFav, '1993')).innerHTML, /fp-ping none/, 'a refresh that got no answer shows none, not the stale median');
  assert.match(extract('function fpAdoptSaved'), /fpLoadStoredPings\(\)/, 'loading the kept list asks the daemon for their history');
  assert.match(extract('async function fpLoadStoredPings'), /api\/speed\/server-pings\?ids=/);
});

test('the saved pane refresh measures the kept servers and shows itself busy', () => {
  const p = drivePicker();
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal' }]);
  let hdr = p.fpHeader(true).innerHTML;
  assert.match(hdr, /<button class="fp-refresh" id="fpRefreshPings" type="button" title="Measure/, 'the refresh is live, not disabled');
  assert.doesNotMatch(hdr, /not wired up/);
  const btn = fpEl('button'); btn.className = 'fp-refresh';
  p.els.fpFav.children[0].appendChild(btn);
  p.click(btn);                                  // the harness stub flips fpPinging
  hdr = p.fpHeader(true).innerHTML;
  assert.match(hdr, /class="fp-refresh spin" id="fpRefreshPings" type="button" disabled/, 'while measuring, the button spins and refuses a second click');
  const src = extract('async function fpRefreshPings');
  assert.match(src, /api\/speedtest\/ping/, 'it asks the daemon to ping by ID');
  assert.match(src, /method:'POST'/, 'as a POST with a JSON content type - the daemon reaches out for it');
  assert.match(src, /status===409/, 'and says so when a speedtest is running');
  assert.match(src, /pingSrc='live'/, 'a fresh measurement replaces the history median');
  assert.match(src, /for\(const id in h\) serverHealth\.set\(String\(id\), !!h\[id\]\);/,
    'the refresh carries the endpoint verdict, so a starred server outside every listing can earn its Unsupported mark');
  assert.match(src, /fpBrowse\.find\(x=>x\.id===s\.id\); if\(b\) b\.ping = ms>0 \? ms : 0;/,
    'the listing\u2019s copy of a kept server must agree with the refresh, or fpPanes shows the stale listing ping over it');
});

test('a refresh result is shown even when the listing also carries the server', () => {
  const p = drivePicker();
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal' }]);
  p.fpAdopt([SRV('1993', { ping_ms: 31 })]);
  // What fpRefreshPings writes (the harness stubs the fetch): onto the kept row AND the listing's copy.
  const kept = p.saved()[0]; kept.ping = 6.2; kept.pingSrc = 'live';
  const cell = () => fpBtn(fpRowOf(p.els.fpFav, '1993')).innerHTML;
  p.fpDraw();
  assert.match(cell(), /31 ms/, 'without the browse copy updated, the listing wins - which is the defect the refresh has to write around');
  const src = extract('async function fpRefreshPings');
  assert.match(src, /const b=fpBrowse\.find/, 'so the refresh updates the browse copy too');
});

// The only loading affordance the list fetch had toggled a class on
// #serverSelectWrap, which the picker keeps display:none - so the whole
// round-trip to Ookla looked exactly like an empty list.
test('a list fetch in flight says so where the list is', () => {
  const src = extract('function setServerLoading');
  assert.match(src, /\$\('fpAll'\)/, 'the results pane is the only part of this the user can see');
  assert.match(html, /\.fp-list\.loading \.fp-rows::before\{content:"Loading/,
    'an empty pane has to say it is still loading rather than that there is nothing here');
  // Gated on :empty it said nothing whenever the pane held anything at all -
  // and the chosen server the browse list does not carry is drawn as a row in
  // exactly that pane, so a pinned server made the whole round trip silent.
  assert.doesNotMatch(html, /:empty::after\{content:"Loading/,
    'a pane holding the pinned row it could not list is not empty, and said nothing for the whole fetch');
});

// The settings payload carries no pings, so rebuilding the kept rows from it -
// which every Save, drawer reopen and Discard does - threw away whatever the
// pane had just measured, while the ten-minute freshness rule refused to
// measure it again.
test('a kept server keeps its ping across a Save', () => {
  const p = drivePicker();
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal' }]);
  const kept = p.saved()[0]; kept.ping = 13.2; kept.pingSrc = 'live';   // what fpRefreshPings writes
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal' }]);  // the settings reload a Save triggers
  assert.match(fpBtn(fpRowOf(p.els.fpFav, '1993')).innerHTML, /class="fp-ping">13 ms/,
    'the measurement was seconds old and the pane blanked it');
  assert.equal(p.saved()[0].pingSrc, 'live', 'and it is still a live measurement, not a history median');
  p.fpAdoptSaved([{ id: '7', sponsor: 'Other', name: 'Elsewhere' }]);
  assert.equal(p.saved()[0].ping, undefined, 'a different server carries nothing over');
});

// Starring a listed server and then searching elsewhere left the kept row with
// no ping at all: the star saved the row without the one the listing showed.
test('starring a listed server keeps the ping it was listed with', () => {
  const p = drivePicker();
  p.fpAdopt([SRV('1001', { ping_ms: 17.2 })]);
  p.fpToggleStar('1001');
  p.fpAdopt([SRV('3001')]);   // a Find in another city: the listing no longer carries it
  assert.match(fpBtn(fpRowOf(p.els.fpFav, '1001')).innerHTML, /class="fp-ping">17 ms/,
    'the pane knew this server’s ping a moment ago');
  // And through the rebuild a Save, a reopen or a Discard does. The star copies
  // the number the listing showed and records nothing about where it came from,
  // so a carry-over that asks for a source drops precisely this ping.
  p.fpAdoptSaved([{ id: '1001', sponsor: 'Sponsor 1001', name: 'City' }]);
  assert.match(fpBtn(fpRowOf(p.els.fpFav, '1001')).innerHTML, /class="fp-ping">17 ms/,
    'and a Save is not what blanks it, with ten minutes to go before anything measures it again');
});

// A row can arrive with only half a name: a pin the browse list does not carry
// has no city, and a catalogue row can come through with no sponsor at all.
// Joining the halves unconditionally printed a separator with nothing after it
// and named the star after a sponsor that was not there.
test('a row with only half a name prints the half it has', () => {
  const p = drivePicker();
  p.fpAdopt([{ id: '424242', sponsor: 'Server 424242', name: '' },
    { id: '747', sponsor: '', name: 'NoSponsor City' },
    { id: '9', sponsor: 'Both', name: 'City' }]);
  const txt = id => fpBtn(fpRowOf(p.els.fpAll, id)).innerHTML;
  assert.match(txt('9'), /Both<span class="fp-sub"> · City<\/span>/, 'both halves still read as one name');
  assert.doesNotMatch(txt('424242'), /fp-sub/, 'a pin Ookla could not resolve has no city to put after the separator');
  assert.match(txt('424242'), /<span class="fp-txt">Server 424242<\/span>/);
  assert.doesNotMatch(txt('747'), /fp-sub/, 'and a sponsorless row must not lead with a separator');
  assert.match(txt('747'), /<span class="fp-txt">NoSponsor City<\/span>/, 'the city is the name it has');
  assert.equal(fpStar(fpRowOf(p.els.fpAll, '747')).getAttribute('aria-label'), 'Keep NoSponsor City',
    'the star has to name what it keeps; "Keep " with nothing after it names nothing');
  assert.equal(fpStar(fpRowOf(p.els.fpAll, '424242')).getAttribute('aria-label'), 'Keep Server 424242');
});

// The pick control is a plain button whose choice was carried only by a CSS
// class and a decorative dot, and both text fallbacks (the hidden select, the
// hidden caption) are display:none - so nothing said which server a run uses.
test('the chosen row reports itself as chosen', () => {
  const p = drivePicker();
  p.fpAdopt([SRV('1'), SRV('2')]);
  assert.equal(fpBtn(fpRowOf(p.els.fpFav, '')).getAttribute('aria-pressed'), 'true',
    'with nothing pinned the Auto row is the choice in force');
  // The two halves are separate lines and the eye reads the class, so pin both:
  // without the class Auto reports itself as chosen while looking like every
  // other row.
  assert.equal(fpBtn(fpRowOf(p.els.fpFav, '')).className, 'fp-btn on', 'and it looks it');
  assert.equal(fpBtn(fpRowOf(p.els.fpAll, '1')).getAttribute('aria-pressed'), 'false');
  p.fpChoose('1');
  assert.equal(fpBtn(fpRowOf(p.els.fpAll, '1')).getAttribute('aria-pressed'), 'true', 'the picked row');
  assert.equal(fpBtn(fpRowOf(p.els.fpFav, '')).getAttribute('aria-pressed'), 'false', 'and Auto gives the state up');
  assert.equal(fpBtn(fpRowOf(p.els.fpFav, '')).className, 'fp-btn', 'in both channels');
  assert.equal(fpBtn(fpRowOf(p.els.fpAll, '2')).getAttribute('aria-pressed'), 'false');
});

// The refresh measures speedServers; with none there is nothing to measure and
// the click did nothing at all - no request, no message, no busy state.
test('the saved pane refresh is inert when nothing is kept', () => {
  const p = drivePicker();
  p.fpAdoptSaved([]);
  const hdr = p.fpHeader(true).innerHTML;
  assert.match(hdr, /class="fp-refresh" id="fpRefreshPings" type="button" disabled/,
    'a button that cannot do anything must not look like one that can');
  assert.match(hdr, /title="Star a server[^"]*"/, 'and it says what would make it work');
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal' }]);
  assert.doesNotMatch(p.fpHeader(true).innerHTML, /disabled/, 'with something kept it is live again');
});

// fpPingText chooses its precision from the raw value but rounds inside the
// branch, so 9.96 printed "10.0" directly above a 10.2 printing "10".
test('fpPingText rounds before it picks a precision', () => {
  const fpPingText = new Function(extract('function fpPingText') + '\nreturn fpPingText;')();
  assert.equal(fpPingText(9.94), '9.9', 'under ten keeps the decimal that is the difference');
  assert.equal(fpPingText(3.26), '3.3');
  assert.equal(fpPingText(9.96), '10', 'rounding to ten IS ten - "10.0" beside "10" reads as two different numbers');
  assert.equal(fpPingText(9.99), '10');
  assert.equal(fpPingText(10), '10');
  assert.equal(fpPingText(10.4), '10');
  assert.equal(fpPingText(27.7), '28');
});

// The header's latency pills choose their precision at the same seam, one
// decimal place higher: a 99.97 rounded to 100 while it was still being read as
// under 100 printed "100.0 ms" in a slot beside a 100.2 printing "100 ms".
test('the header latency pills round before they pick a precision', () => {
  const fmtMs = new Function(script.match(/const fmtMs = [^\n]*/)[0] + '\nreturn fmtMs;')();
  assert.equal(fmtMs(99.9), '99.9 ms', 'under a hundred keeps the decimal that is the difference');
  assert.equal(fmtMs(99.97), '100 ms', 'rounding to a hundred IS a hundred - "100.0 ms" beside "100 ms" reads as two different numbers');
  assert.equal(fmtMs(100.2), '100 ms');
  assert.equal(fmtMs(8.42), '8.4 ms');
});

test('the runs table says how each run chose its centre', () => {
  const raceCell = new Function('esc', 'num1', extract('function raceCell') + '\nreturn raceCell;')(esc, v => (typeof v === 'number' ? v : 0).toFixed(1));
  assert.equal(raceCell({}), '<span class="muted">-</span>', 'a row from before the verdict existed says nothing');
  const decided = raceCell({ race_outcome: 'decided', race_winner_kind: 'exit', race_winner_label: 'Montréal, QC', race_winner_ms: 8.4,
    race_origins: 'exit:Montréal, QC(8.4ms) | isp:Toronto(15.1ms) | geo(-)' });
  assert.match(decided, /^<span title="exit:Montréal, QC\(8\.4ms\) · isp:Toronto\(15\.1ms\) · geo\(-\)">Montréal, QC <span class="muted">· 8\.4 ms<\/span><\/span>$/,
    'a decided race names the winning city and its fastest answer, every city in the title');
  assert.match(raceCell({ race_outcome: 'silent', race_winner_label: 'Montréal' }), /Montréal.*race unanswered/);
  assert.equal(raceCell({ race_outcome: 'bypassed_pin' }), '<span class="muted">pinned</span>');
  assert.equal(raceCell({ race_outcome: 'unanchored' }), '<span class="muted">no city to race</span>');
  assert.equal(raceCell({ race_outcome: '<b>' }), '&lt;b&gt;', 'an outcome the page does not know is shown escaped, not hidden');
  assert.match(raceCell({ race_outcome: 'decided', race_winner_label: '<img>' }), /&lt;img&gt;/);
  assert.match(html, /<th title="How the run chose where to test from[^"]*">Centre<\/th>/, 'the column is headed and explained');
  assert.match(script, /<td>\$\{raceCell\(r\)\}<\/td>/, 'and rendered per run');
  assert.match(script, /colspan="24"/, 'the empty-table row spans the new column');
});

test('the picker explains itself on the buttons, not in a paragraph under the list', () => {
  assert.match(html, /id="serverSearchBtn" type="button" title="List the Ookla servers near a place[^"]*Ookla ID[^"]*"/, 'Find says what it does on hover');
  assert.match(html, /id="serverAuto" type="button" title="Show what Auto would pick right now[^"]*no speedtest runs[^"]*"/, 'Auto says it lists and pings, never runs or chooses');
  assert.doesNotMatch(html, /id="serverLoc"/, 'there is no caption under the list');
  assert.doesNotMatch(script, /setAutoLoc/, 'nothing reads the deleted Auto-location checkbox');
});

test('a server at the city\u2019s own point is near, not unknown', () => {
  const p = drivePicker();
  p.fpAdopt([SRV('1', { distance_km: 0.3 }), SRV('2', { distance_km: 12.4 }), SRV('3', { distance_km: 0 }), SRV('4', { distance_km: undefined })]);
  const km = id => fpBtn(fpRowOf(p.els.fpAll, id)).innerHTML.match(/<span class="fp-km">([^<]*)<\/span>/)[1];
  assert.equal(km('1'), '&lt;1 km', 'a fraction of a kilometre is a distance, not a blank');
  assert.equal(km('2'), '12 km');
  assert.equal(km('3'), '', 'a literal 0 is the catalogue saying it does not know');
  // A kept server sitting on the list's own centre point reads near, not blank.
  p.setCentre({ lat: 45.5017, lon: -73.5673 });
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal', lat: 45.5017, lon: -73.5673 }]);
  assert.match(fpBtn(fpRowOf(p.els.fpFav, '1993')).innerHTML, /<span class="fp-km">&lt;1 km<\/span>/, 'a saved server at the centre itself is "<1 km", never "unknown"');
  assert.equal(km('4'), '');
});

test('the Ookla tab leads with Best of 3, and the challenger has no knobs', () => {
  const ookla = html.slice(html.indexOf('<div class="tabpane tab-uniform" data-tab="ookla">'), html.indexOf('<!-- /ookla pane -->'));
  const at = id => ookla.indexOf('id="' + id + '"');
  assert.ok(at('setSpeedBestOf') < at('setSpeedRetries') && at('setSpeedRetries') < at('setOoklaConnections'),
    'Best of 3 takes the first cell; Parallel connections moved to where it was');
  assert.doesNotMatch(html, /setSpeedChallengeEvery|setSpeedChallengeMargin|speed_challenge/,
    'the challenger just works: its cadence is an API-only setting and its bar is derived from the incumbent\u2019s own record');
});

test('the runs table says why each run\u2019s server was the one measured', () => {
  const winTag = new Function('esc', script.match(/const WIN_TAGS=\{[\s\S]*?\n\};/)[0] + '\n' + extract('function winTag') + '\nreturn winTag;')(esc);
  assert.equal(winTag({}), '', 'a run without a selection report carries no tag');
  assert.equal(winTag({ win_reason: 'incumbent' }), ' <span class="muted" title="The server the previous test measured, kept because it still pinged within a hair of the fastest">· incumbent</span>');
  assert.match(winTag({ win_reason: 'challenger_won' }), /· challenger won</, 'a seat change reads as one');
  assert.match(winTag({ win_reason: 'pinned_companion' }), /· companion</);
  assert.equal(winTag({ win_reason: '<b>' }), ' <span class="muted">· &lt;b&gt;</span>', 'an unknown reason is shown escaped, not hidden');
  for (const reason of ['fastest_ranked', 'fallback', 'incumbent', 'on_net', 'challenger', 'challenger_won', 'challenger_failed', 'score', 'ping_bootstrap', 'pinned', 'pinned_bestof', 'pinned_companion'])
    assert.ok(new RegExp('\\b' + reason + ':\\[').test(script), reason + ' (a win reason the daemon writes) has a label');
  assert.match(script, /\$\{esc\(r\.server\)\}\$\{winTag\(r\)\}/, 'the tag sits right after the server name');
});

test('a chosen server keeps its name, ping and distance when the list moves away from it', () => {
  const p = drivePicker();
  p.setCentre({ lat: 43.65, lon: -79.38 });   // Toronto
  p.fpAdopt([SRV('47343', { sponsor: 'Rogers', name: 'Toronto, ON', ping_ms: 15.2, distance_km: 1, lat: 43.65, lon: -79.38 })]);
  p.fpChoose('47343');
  // Auto lands in Montréal: the chosen server is in neither pane now.
  p.setCentre({ lat: 45.5017, lon: -73.5673 });
  p.fpAdopt([SRV('1993', { sponsor: 'CalNect', name: 'Montréal, QC', ping_ms: 8, distance_km: 1 })]);
  const held = fpRowOf(p.els.fpAll, '47343');
  assert.ok(held, 'the chosen server still has a row');
  const html = fpBtn(held).innerHTML;
  assert.match(html, /Rogers<span class="fp-sub"> · Toronto, ON<\/span>/, 'its name is what the picker learned, not "Server 47343"');
  assert.match(html, /15 ms/, 'its last ping stays');
  assert.match(html, /<span class="fp-km">(50[0-9]|51[0-9]) km<\/span>/, 'its distance is re-measured from the new centre (~505 km), not the old list\u2019s 1 km');
  // Without a centre the distance is honestly blank, and a server never seen falls back to the id.
  p.setCentre(null); p.fpDraw();
  assert.match(fpBtn(fpRowOf(p.els.fpAll, '47343')).innerHTML, /<span class="fp-km"><\/span>/);
  p.els.setServer.value = '999'; p.fpDraw();
  assert.match(fpBtn(fpRowOf(p.els.fpAll, '999')).innerHTML, /Server 999/);
});

// A typed ID the daemon reports as unsupported is listed, not pinned - and a
// Save straight after must not slip past on the old pin: 3c8fd65 pinned the
// typed ID, so the user's intent was never silently ignored there either.
test('server list: an unsupported ID typed in Find is listed, refused, and blocks Save until acted on', async () => {
  const { api, els, fetches, log } = driveServers();
  els.serverCity.value = '14236';
  const search = api.searchServers();
  await tick();
  fetches[0].ok({ servers: [{ id: '14236', sponsor: 'Frontier', name: 'Los Angeles, CA', fallback_ok: false }] });
  await search; await tick();
  const st = api.state();
  assert.equal(st.pendingServer, '', 'an unsupported server is never pinned by typing its ID');
  assert.equal(st.pinRefused, '14236', 'the refusal is held for Save to answer');
  assert.deepEqual(log.populated, [[{ id: '14236', sponsor: 'Frontier', name: 'Los Angeles, CA', fallback_ok: false }]], 'but it is listed, with its badge');
  assert.match(els.settingsMsg.textContent, /Server 14236 has no speedtest endpoint/, 'and the footer says why');
  const save = script.slice(script.indexOf("const unverified=serverPinUnverified; serverPinUnverified='';"), script.indexOf('const addrErr=iperfAddrError();'));
  assert.match(save, /if\(serverPinRefused\)\{ const id=serverPinRefused; serverPinRefused=''; *\n?\s*saveFailed\(/, 'Save blocks on a held refusal with the reason, like a failed search');
  assert.match(extract('function fpChoose'), /serverPinRefused='';/, 'picking a row on purpose supersedes the refused ID');
  assert.match(extract('async function searchServers'), /serverSearchFailed=false; serverPinRefused='';/, 'and so does the next search');
});

// The list you were looking at is the drawer's to keep: a reopen fetches the
// same place again with today's pings, Save leaves it alone, and only Reset to
// defaults puts the default list back.
test('server list: a reopen re-runs the last Find on the same place', async () => {
  const { api, fetches } = driveServers();
  api.fetchServers({ city: 'Toronto' });
  await tick();
  fetches[0].ok({ lat: 43.7, lon: -79.4, location: 'Toronto, ON, Canada', servers: [{ id: 't' }] });
  await tick();
  assert.equal(api.state().browseLabel, 'Toronto');
  // What applySettings does on a reopen: the same coordinates, fetched again.
  api.fetchServers({ lat: '43.7', lon: '-79.4' });
  await tick();
  assert.match(fetches[1].url, /lat=43\.7&lon=-79\.4/, 'the refetch goes back to the searched place, not the default centre');
  fetches[1].ok({ lat: 43.7, lon: -79.4, location: '', centre: '', servers: [{ id: 't', ping_ms: 12 }] });
  await tick();
  const st = api.state();
  assert.equal(st.browseLabel, 'Toronto', 'the place name survives a coordinate refetch (the daemon names none for one)');
  assert.equal(st.browseLoc, '43.7,-79.4');
  const apply = extract('function applySettings');
  assert.match(apply, /if\(drawerReopening && reopenHadList && !\$\('serverAuto'\)\.disabled\)\{[^\n]*\n\s*serversLoaded=false;[^\n]*\n\s*if\(fpListLabel==='Candidates'\) startOnAuto=true;/,
    'a reopen refetches the list showing - the same place, or the same race - unless a race is already in flight for it (a fetch then would supersede the race and show the default list); any other settings load keeps it');
  assert.doesNotMatch(apply, /browseLoc='';/, 'a settings load must not throw the search away');
  assert.match(script, /drawerReopening=true; reopenHadList=serversLoaded;[\s\S]*?try\{ await loadSettings\(\); \} finally\{ drawerReopening=false; \}/, 'only the drawer\u2019s own reopen refetch counts as a reopen, and only when it had a list to fetch again');
  assert.match(script, /pendingServer=''; browseLoc=''; browseLabel=''; fpListLabel='Server'; startOnAuto=false; fpAutoCache=null; rememberFind\(\);[\s\S]*?serversLoaded=false; loadServers\(\);\s*\/\/ back to the default list/, 'Reset to defaults is the act that starts over');
});

// The last Find outlives a reload: the browser remembers the place (never the
// daemon), the page starts on it, and an Auto or a Reset forgets it.
test('server list: the last listing is remembered - a Find by its place, an Auto by its result, shown again while fresh', async () => {
  const { api, fetches, log } = driveServers();
  api.fetchServers({ city: 'Ottawa' });
  await tick();
  fetches[0].ok({ lat: 45.42, lon: -75.69, location: 'Ottawa, Ontario, Canada', servers: [{ id: 'o' }] });
  await tick();
  assert.deepEqual(api.state().remembered, ['{"loc":"45.42,-75.69","label":"Ottawa"}'], 'a successful Find is remembered, place and label');
  const race = { winner: { kind: 'exit', label: 'Montréal, CA', lat: 45.5, lon: -73.57 },
    origins: [{ kind: 'exit', label: 'Montréal, CA', lat: 45.5, lon: -73.57 }, { kind: 'isp', label: 'Toronto, CA', lat: 43.65, lon: -79.38 }],
    servers: [{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC', ping_ms: 8, distance_km: 0.01 }] };
  api.fetchServers({ candidates: true });
  await tick();
  fetches[1].ok(race);
  await tick();
  const kept = JSON.parse(api.state().remembered[1]);
  assert.equal(kept.auto, true, 'an Auto is remembered by its RESULT, not as an act');
  assert.deepEqual(kept.servers, race.servers, 'the rows the daemon sent, pings and all');
  assert.ok(Date.now() - kept.at < 5000, 'stamped with when it was raced');
  // A page load (or reopen) with a fresh remembered Auto shows it again without a request.
  const before = fetches.length, shown = log.populated.length;
  api.state().setStartOnAuto(true);
  api.loadServers();
  await tick();
  assert.equal(fetches.length, before, 'fresh: no race, no fetch');
  assert.deepEqual(log.populated[shown], race.servers, 'the remembered rows are what shows');
  assert.deepEqual(api.state().autoCities, ['Montréal', 'Toronto'], 'with the cities the box names');
  assert.equal(api.state().startOnAuto, false, 'and the memory is spent once shown');
  // Older than ten minutes: the tab races again instead.
  api.state().ageAuto(11 * 60 * 1000);
  api.state().setStartOnAuto(true);
  api.loadServers();
  await tick();
  assert.equal(fetches[before].url, 'api/speedtest/candidates', 'stale: raced again, not shown as it was');
  fetches[before].status(409);   // a speedtest is in flight: the page-started race cannot run
  await tick(); await tick();
  assert.deepEqual(log.populated[log.populated.length - 1], race.servers, 'a page-started race that cannot run shows the remembered result rather than an empty pane');
  // A speedtest completing marks the memory stale: the next showing races.
  api.state().stale();
  assert.equal(api.state().autoCache.at, 0, 'a run spends the remembered Auto');
  assert.equal(JSON.parse(api.state().remembered[api.state().remembered.length - 1]).at, 0, 'and says so in the browser\u2019s memory');
  assert.match(script, /if \(hadRun\)\{ serversLoaded=false; fpAutoStale\(\); \}/, 'wired to the status poll\u2019s new-run detection');
  assert.match(script, /pendingServer=''; browseLoc=''; browseLabel=''; fpListLabel='Server'; startOnAuto=false; fpAutoCache=null; rememberFind\(\);/, 'Reset to defaults forgets both');
  assert.match(script, /if\(drawerReopening && reopenHadList && !\$\('serverAuto'\)\.disabled\)\{[^\n]*\n\s*serversLoaded=false;[^\n]*\n\s*if\(fpListLabel==='Candidates'\) startOnAuto=true;/, 'a reopen shows or re-races an Auto the same way');
  assert.doesNotMatch(extract('function fpShowAutoCache'), /as of|ago/i, 'no "as of" note: the list is either fresh enough to stand or raced again');
});

// The favourites' pings are measured again on a reopen and on the tab's first
// visit - unless measured within the last ten minutes with no speedtest since,
// the same rule the Auto candidates follow.
test('the saved servers are re-measured on reopen when their pings are stale', () => {
  const p = drivePicker();
  p.fpRefreshPingsIfStale();
  assert.equal(p.refreshes(), 0, 'nothing kept, nothing to measure');
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal' }]);
  p.fpRefreshPingsIfStale();
  assert.equal(p.refreshes(), 1, 'never measured this page: measure');
  p.pinged(Date.now() - 60 * 1000, false);
  p.fpRefreshPingsIfStale();
  assert.equal(p.refreshes(), 1, 'measured a minute ago: stands');
  p.pinged(Date.now() - 11 * 60 * 1000, false);
  p.fpRefreshPingsIfStale();
  assert.equal(p.refreshes(), 2, 'older than ten minutes: measure again');
  p.pinged(Date.now() - 60 * 1000, true);
  p.fpRefreshPingsIfStale();
  assert.equal(p.refreshes(), 3, 'a speedtest since: measure again, however recent');
  assert.match(extract('async function loadServers'), /fpRefreshPingsIfStale\(\{quiet:true\}\);/, 'wired to the tab\u2019s first visit and every reopen (loadServers runs on both)');
  assert.match(extract('function fpAutoStale'), /fpPingsStale=true;/, 'a completed run marks them stale, like the Auto memory');
  assert.match(extract('async function fpRefreshPings'), /fpPingedAt=Date\.now\(\); fpPingsStale=false;/, 'a successful measurement resets the clock');
  assert.match(extract('async function fpRefreshPings'), /if\(!\(opts && opts\.quiet\)\)\s*\n\s*\$\('settingsMsg'\)/, 'a page-started measurement that fails does not shout in the footer');
});

test('Best of is a count, not a switch: a number box that drives the data estimate', () => {
  const ookla = html.slice(html.indexOf('<div class="tabpane tab-uniform" data-tab="ookla">'), html.indexOf('<!-- /ookla pane -->'));
  assert.match(ookla, /<input type="number" id="setSpeedBestOf" min="1" max="16" step="1">/, 'one to sixteen servers');
  assert.match(script, /\['setSpeedBestOf','speed_best_of_count','int',1\]/, 'saved as the count; blank falls back to one server');
  assert.doesNotMatch(script, /'speed_best_of','bool'/, 'the on/off descriptor is gone');
  const est = extract('function updateSpeedEstimate');
  assert.match(est, /const n=Math\.max\(1, intOf\(\$\('setSpeedBestOf'\)\.value\)\|\|1\), bestOf=n>1;/,
    'the estimate multiplies by the count, read the same way Save reads it (intOf, not parseInt: they disagreed on "1e1")');
  assert.match(est, /const min=Math\.max\(1, intOf\(\$\('setSpeed'\)\.value\)\|\|60\);/,
    'and prices the interval the same way');
  assert.match(est, /const heavy = n>4;/, 'and marks a heavy round above four servers');
  assert.match(est, /wi\.textContent = heavy \? '\\u26A0\\uFE0E' : '\\u2248'/,
    'with the GLYPH, not a hue: both states wear the accent, so the mark (and the heavy ring drawn in its colour) is what tells them apart');
  assert.match(html, /\.info-note\.warn\{/, 'the heavy style exists');
  const tags = script.match(/const WIN_TAGS=\{[\s\S]*?\n\};/)[0];
  assert.match(tags, /favourite:\['favourite'/, 'a starred server winning a round has its own tag');
  assert.doesNotMatch(tags, /best[ -]of[ -]3/i, 'no tag hard-codes three any more');
  const tagOf = new Function('esc', 'fmtTime', script.match(/const WIN_TAGS=\{[\s\S]*?\n\};/)[0] + '\n' + extract('function winTag') + '\nreturn winTag;')(esc, ts => 'T' + ts);
  assert.match(tagOf({round_ts: 1700000000, win_reason: 'score'}), /· round/, 'a round member is tagged as such, whatever else the row says');
  assert.match(tagOf({round_ts: 1700000000}), /round of T1700000000/, 'and the tag names the winner it belongs to');
  assert.match(script, /\['setSpeedDiscardLosers','speed_discard_losers','bool'\]/, 'Discard losers is a saved on/off');
  assert.doesNotMatch(extract('function drawSpeedChart') + extract('function drawQualityChart'), /round_ts|roundResults|roundMembers/,
    'a kept loser is PLOTTED like any other run: the charts draw the rows they are given, with no special mark');
  assert.match(extract('function spdAverages'), /if\(p\.round_ts\) continue;/,
    'but it is not a RUN, so the range averages leave it out - the pills say "average across the range" of tests');
  assert.match(extract('function runTip'), /Best-of round member/, 'hovering a member says what it is');
  const pane = html.slice(html.indexOf('<div class="tabpane tab-uniform" data-tab="ookla">'), html.indexOf('<!-- /ookla pane -->'));
  const pos = id => pane.indexOf('id="' + id + '"');
  assert.ok(pos('setSpeedDirection') < pos('setSpeedDiscardLosers') && pos('setSpeedDiscardLosers') < pos('setOoklaLoss'),
    'Discard losers opens the second row, right before the packet-loss probe');
  assert.doesNotMatch(script, /best[ -]of[ -]3\b/i, 'nothing the page says to the user names three: the round is whatever count is set');
  assert.match(est, /const servers=n\/\(have\?Math\.max\(1, speedAvgServers\):1\);/,
    'a recorded average is a round of however many servers those runs MEASURED, taken back to one server before the count in the box multiplies it');

});

test('only the saved pane offers to re-measure', () => {
  const p = drivePicker();
  const kept = p.fpHeader(true).innerHTML, results = p.fpHeader(false).innerHTML;
  assert.match(kept, /Saved/);
  assert.match(kept, /id="fpRefreshPings"/, 'the refresh belongs to the servers you keep');
  assert.match(kept, /fp-hdr-ping"><span>Ping<\/span><button class="fp-refresh"/,
    'it sits immediately right of the PING label, inside the same cell');
  assert.match(results, /Server/);
  assert.doesNotMatch(results, /fp-refresh/, 'a search result is not a list to re-measure');
});

test('a server name from Ookla cannot inject markup into the row', () => {
  const p = drivePicker();
  p.fpAdopt([{ id: '1', sponsor: '<img src=x onerror=alert(1)>', name: 'a"b', distance_km: 1 }]);
  const btn = fpBtn(fpRowOf(p.els.fpAll, '1'));
  assert.doesNotMatch(btn.innerHTML, /<img/, 'the list is third-party text built with innerHTML');
  assert.match(btn.innerHTML, /&lt;img/);
});

// The picker writes through the ordinary save path: settingsBody is what Save
// posts AND what formSnapshot compares for the unsaved-changes check, so being
// in it is what makes a star a real, discardable edit.
function driveSettingsBody(speedServers) {
  const els = { setServer: { value: '55' } };
  return new Function('$', 'captureIperfEditor', 'activeIperfServer', 'iperfServers', 'iperfAddrValid',
    'iperfWanted', 'FIELDS', 'getField', 'collectWindows', 'speedServers',
    extract('function settingsBody') + '\nreturn settingsBody();')(
    id => els[id] || { value: '', checked: false }, () => {}, () => null, [], () => false,
    false, [], () => '', () => [], speedServers);
}

test('starring a server reaches what Save posts, and the dirty check with it', () => {
  const kept = [{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC', country: 'Canada', lat: 45.5, lon: -73.5 }];
  const body = driveSettingsBody(kept);
  assert.deepEqual(body.speed_servers, kept,
    'without this the star changes nothing: Save posts a body that never mentions it');
  assert.equal(body.speed_server_id, '55',
    'the chosen server still travels as speed_server_id, exactly as before');
  assert.notEqual(JSON.stringify(driveSettingsBody([]).speed_servers), JSON.stringify(body.speed_servers),
    'two different kept lists must serialize differently, or the dirty check cannot see a star');
  assert.match(extract('function formSnapshot'), /settingsBody\(\)/,
    'the unsaved-changes check is built on settingsBody, which is why the star reaches it');
});

test('the picker is drawn from every path a list can arrive by', () => {
  // populateServers is the single arrival point: the deferred first load, Find
  // and Auto all end there, so hooking it is what keeps one code path.
  assert.match(extract('function populateServers'), /fpAdopt\(list\)/);
  assert.match(extract('function applySettings'), /fpAdoptSaved\(s\.speed_servers\)/);
  const reset = html.slice(html.indexOf("$('resetSettings').addEventListener"));
  assert.match(reset.slice(0, reset.indexOf('});')), /fpAdoptSaved\(d\.speed_servers\)/,
    'Reset to defaults has to clear the kept list too, or it survives a reset unmentioned');
});

test('the old dropdown is kept as hidden state, not left on screen', () => {
  assert.match(html, /<div class="server-select hidden" id="serverSelectWrap">/,
    '#setServer still carries speed_server_id for settingsBody and applyPendingServer');
  assert.match(html, /<select id="setServer">/);
  assert.match(extract('function settingsBody'), /speed_server_id: \$\('setServer'\)\.value/);
});

test('the search bar is the results header, with Find and Auto matched', () => {
  const bar = html.slice(html.indexOf('<div class="server-search fp-find">'), html.indexOf('id="fpAll"'));
  assert.match(bar, /id="serverCity"[^>]*placeholder="Place or Ookla server ID"/);
  // The placeholder grows a "(Current: ...)" once the list is centred somewhere
  // known, so the box says what "here" is; it is rewritten with the caption.
  const findBoxText = new Function(script.match(/const findBoxText = \(cur, autoCities\) => \{[\s\S]*?\n\};/)[0] + '\n' + script.match(/const joinPlaces = [^;]*;/)[0] + '\nreturn findBoxText;')();
  assert.equal(findBoxText(''), 'Place or Ookla server ID');
  assert.equal(findBoxText('Toronto, ON'), 'Place or Ookla server ID (Current: Toronto, ON)');
  // After Auto the list spans every city that raced, so the box names them all, winner first.
  assert.equal(findBoxText('Montréal', ['Montréal', 'Toronto']), 'Place or Ookla server ID (Auto: Montréal and Toronto)');
  assert.equal(findBoxText('Montréal', ['Montréal', 'Toronto', 'Ottawa']), 'Place or Ookla server ID (Auto: Montréal, Toronto and Ottawa)');
  assert.equal(findBoxText('Montréal', ['Montréal']), 'Place or Ookla server ID (Auto: Montréal)');
  assert.equal(findBoxText('Toronto', []), 'Place or Ookla server ID (Current: Toronto)', 'a Find after an Auto is a place again');
  assert.match(extract('function updateScopeNote'), /box\.placeholder = findBoxText\(browseLabel\|\|autoDefaultLoc, fpListLabel==='Candidates' \? fpAutoCities : null\)/,
    'a searched place first, then where Auto last centred; the raced cities only while the Candidates list is up');
  assert.match(bar, /id="serverSearchBtn"[^>]*><span class="btn-lbl">Find<\/span><span class="btn-busy btn-spin"/,
    'Find uses the shared spinner, so its label does not have to be rebuilt by hand');
  assert.match(bar, /id="serverAuto"[^>]*><span class="btn-lbl">Auto<\/span><span class="btn-busy btn-spin"/);
  assert.match(html, /#serverRow \.fp-find \.btn\{min-width:72px;\}/,
    'two ways of filling the same list, so the two buttons are one size');
  assert.match(extract('async function searchServers'), /btnBusy\(b, true\)/);
});

// The Server tab is two tabs now, one per engine, and both are always on the bar:
// an Ookla user can see what iperf3 offers, and switching Engine moves nothing.
// Engine itself sits at the top of Speedtest, because it decides what the two
// tabs mean rather than being one of their settings.
test('Ookla and iperf3 have their own tabs, and Engine heads the Speedtest tab', () => {
  const bar = html.slice(html.indexOf('<div class="tabbar"'), html.indexOf('</div>', html.indexOf('<div class="tabbar"')));
  assert.match(bar, /data-tab="speedtest">Speedtest<\/button>\s*<button[^>]*data-tab="ookla">Ookla<\/button>\s*<button[^>]*data-tab="iperf">iperf3<\/button>/,
    'the two engine tabs follow Speedtest, in engine order');
  assert.doesNotMatch(bar, /data-tab="server"/, 'the combined Server tab is gone');
  const speed = html.slice(html.indexOf('<div class="tabpane tab-uniform active" data-tab="speedtest">'),
    html.indexOf('<div class="tabpane tab-uniform" data-tab="ookla">'));
  const firstRow = speed.slice(speed.indexOf('<label class="srow'), speed.indexOf('</label>'));
  assert.match(firstRow, /class="srow eng-row"/, 'Engine is the first row of the Speedtest pane, on a line of its own');
  assert.match(firstRow, /id="setSpeedEngine"/);
  assert.equal((html.match(/id="setSpeedEngine"/g) || []).length, 1, 'one engine toggle, not one per tab');
  assert.match(html, /\.srow\.eng-row\{grid-column:1\/-1;/, 'the engine row spans the pane');
  assert.match(html, /@media \(max-width:600px\)\{ \.srow\.eng-row\{grid-template-columns:1fr 150px;\} \}/,
    'in the one-column pane the engine row is a plain row again, or its toggle sits mid-line while every other control is at the edge');
  assert.doesNotMatch(html, /data-tab="server"/, 'no button, pane or selector still names the removed tab');
  assert.match(speed, /id="iperfMissingNote"/, 'the "iperf3 is not installed" note explains the Engine toggle, so it sits beside it');
});

test('the iperf3 tab is laid out like the Ookla tab: the knobs on top, the servers in a picker list below', () => {
  const iperf = html.slice(html.indexOf('<div class="tabpane tab-uniform" data-tab="iperf">'), html.indexOf('<!-- /iperf3 pane -->'));
  const at = needle => iperf.indexOf(needle);
  assert.ok(at('class="tp-grid"') > 0 && at('class="tp-grid"') < at('id="iperfServerRow"'), 'the twelve knobs come first');
  assert.ok(at('id="iperfServerRow"') < at('id="iperfEditor"'), 'the details open under the list, not above the knobs');
  assert.doesNotMatch(iperf, /class="server-search fp-find"|iperfNewAddr|iperfCheckBtn/,
    'nothing sits above the list: adding is its last row, and a row\u2019s own light does what Check did');
  assert.match(iperf, /<div class="fp-list fp-kept ipl" id="iperfServerList">/, 'the servers use the picker\u2019s list frame and grow with their content');
  const ed = iperf.slice(iperf.indexOf('id="iperfEditor"'));
  assert.match(ed, /<div class="iperf-editor-foot">\s*<button class="btn danger sm" id="iperfEditRemove"[\s\S]*?id="iperfEditDone"/,
    'Remove and Done close the details from the bottom right, in that order');
  assert.ok(ed.indexOf('id="iperfEditRemove"') > ed.indexOf('id="setIperfRSAKey"'), 'after the last field, not above the first');
  assert.match(html, /\.iperf-editor-foot\{display:flex;justify-content:flex-end;/, 'right-aligned, like Save and Discard below them');
  assert.doesNotMatch(html, /iperfEditTitle|iperf-editor-head/, 'and the details carry no heading: the list already marks the row being edited');
  assert.doesNotMatch(script, /iperfEditTitle/, 'nothing still writes one');
  assert.doesNotMatch(html, /iperf-card|iperfPick|iperfCardHTML|\+ Add server/, 'the cards and their radios are gone');
  const row = extract('function iperfRowHTML');
  assert.match(row, /class="fp-btn\$\{on\?' on':''\}" type="button" data-act="pick"/, 'the row itself is the pick, like an Ookla row');
  assert.match(row, /class="iperf-dot \$\{d\.st\}" type="button" data-act="check"/, 'the status light still re-checks on click');
  assert.match(row, /class="fp-star ipl-edit" type="button" data-act="edit"/, 'the pencil sits where the star does');
  assert.match(row, /data-act="undo"/, 'a server marked for removal keeps its row with Undo');
  const render = extract('function renderIperfServers');
  assert.match(render, /<span>Server<\/span><span>IP<\/span><span>Auth<\/span><span>Status<\/span>/, 'the header names the columns');
  const acts = script.slice(script.indexOf("$('iperfServerList').addEventListener('click'"), script.indexOf("$('iperfEditDone').addEventListener"));
  assert.match(acts, /btn\.dataset\.act==='pick'/, 'picking is a row action');
  assert.match(acts, /btn\.dataset\.act==='add'/, 'and so is adding one');
  assert.match(html, /#serverRow \.fp-find\{/, 'the Ookla search bar keeps its own style, now the only one');
  // Both sit between the list and the details as flex items, so while empty
  // they cost their own height AND the column's gap.
  assert.match(html, /#iperfMsg:empty\{display:none;\}/, 'the message line takes no room until there is a message');
  assert.match(html, /#iperfServerRow \.warn-bubble:not\(\.show\)\{display:none;\}/, 'nor does the collapsed loopback bubble, whose borders still paint');
});

test('the iperf3 list owns its columns: the picker\u2019s later rules cannot take them back', () => {
  // Both blocks style the same element (class="fp-list fp-kept ipl") and the
  // picker's is declared LATER, so every ipl rule that redefines one of its
  // properties has to carry both classes or silently lose the tie.
  assert.match(html, /\.fp-list\.ipl\{--tracks:15px minmax\(0,1fr\) 44px 58px;--star-w:58px;--light-w:56px;\}/,
    'the column tracks outrank .fp-list, or the list lays out with the Ookla picker\u2019s five');
  assert.match(html, /@media \(max-width:560px\)\{\s*\.fp-list\.ipl\{--tracks:15px minmax\(0,1fr\) 44px;--star-w:58px;\}/,
    'and so does the narrow step');
  assert.match(html, /\.btn\.ipl-undo\{[^}]*background:transparent;border:1px solid var\(--line2\);color:var\(--muted\);\}/,
    'Undo is an outline, not the accent-filled .btn: a row waiting to be removed must not be the loudest thing on the tab');
  assert.doesNotMatch(html, /(?<!\.btn)\.ipl-undo\{/,
    'and it names .btn too - a one-class rule loses the tie to .btn, which is declared later');
  assert.doesNotMatch(html, /(?<!\.fp-list)\.ipl\{--tracks/, 'no one-class .ipl track rule is left to lose the tie');
  // The picker hides its narrow columns BY POSITION; the iperf list's 5th
  // header is Status and its 3rd is IP, so those rules must skip it.
  assert.match(html, /\.fp-km,\.fp-list:not\(\.ipl\) \.fp-hdr>span:nth-child\(5\)\{display:none;\}/,
    'the 760px rule must not hide the iperf list\u2019s Status header while its lights stay');
  assert.match(html, /\.fp-id,\.fp-list:not\(\.ipl\) \.fp-hdr>span:nth-child\(3\)\{display:none;\}/,
    'nor the 560px rule its IP header');
  assert.match(html, /@media \(max-width:760px\)\{\s*\.fp-list:not\(\.ipl\)\{--tracks/, 'the picker\u2019s own tracks stay its own');
});

test('adding is the list\u2019s last row, and the row follows its details', () => {
  const render = extract('function renderIperfServers');
  assert.match(render, /<button class="ipl-add" type="button" data-act="add"/, 'the add row closes the list');
  assert.match(script, /const IPL_PLUS='<svg[^']*stroke-width="1\.5"/, 'its glyph is stroked like the pencil, not a ring around a character');
  assert.match(render, /<span class="ipl-plus" aria-hidden="true">'\+IPL_PLUS\+'/, 'and sits in the radio column, where the glyphs line up');
  assert.match(render, /full\?' disabled title="Keeping '\+IPERF_MAX\+' servers already"':''/,
    'and goes inert at the cap, saying why, rather than erroring after the click');
  assert.match(render, /\+'<\/div>';/, 'it sits inside .fp-rows, so a scrolling list scrolls it too');
  assert.doesNotMatch(render, /No servers saved yet/, 'an empty list needs no caption: the row it ends with says what to do');
  const add = extract('function iperfAddServer');
  assert.match(add, /newIperfServer\('',''\)/, 'the new server starts empty - the address is typed in the details');
  assert.match(add, /iperfEditingId=sv\._id/, 'which open straight away');
  assert.match(add, /\$\('setIperfAddr'\)\.focus/, 'with the address field focused');
  assert.match(add, /if\(iperfServers\.filter\(s=>!s\._del\)\.length>=IPERF_MAX\) return;/, 'and a belt behind the disabled row, counting the same rows it does');
  const acts = script.slice(script.indexOf("$('iperfServerList').addEventListener('click'"), script.indexOf("$('iperfEditRemove')"));
  assert.match(acts, /act==='add'\)\{ iperfAddServer\(\); return; \}/, 'the add row is handled before the code that expects a server id');
  assert.doesNotMatch(html, /\.ipl-add\{[^}]*dashed/, 'it separates with the list\u2019s own hairline, not a dashed rule of its own');
  assert.doesNotMatch(html, /\.fp-row:has\(\+ \.ipl-add\)/, 'so the row above keeps the border every other row draws');
  // Every cell the details can change is repainted from one place, against the
  // markup iperfRowHTML writes.
  const paint = extract('function repaintIperfRow'), row = extract('function iperfRowHTML');
  for (const sel of ['.fp-txt', '.ipl-auth', '.ipl-ip']) {
    assert.ok(paint.includes(sel), `repaintIperfRow updates ${sel}`);
    assert.ok(row.includes(sel.slice(1)), `and iperfRowHTML writes ${sel}`);
  }
  assert.match(paint, /\.ipl-row\[data-id="/, 'it finds the row the way the dot repaint does');
  assert.match(extract('function refreshIperfDots'), /querySelectorAll\('\.ipl-row'\)/, 'and the lights follow the same class');
  for (const id of ['setIperfAuth', 'setIperfIPVer', 'setIperfBind', 'setIperfLabel'])
    assert.ok(script.includes(`$('${id}').addEventListener`), `${id} updates the row live`);
});

test('Remove marks the server for removal, and the status light is the only reachability check', () => {
  const rm = script.slice(script.indexOf("$('iperfEditRemove').addEventListener"), script.indexOf("// The list's last row"));
  assert.match(rm, /s\._del=true/, 'Remove marks the server, the row keeps its place with Undo, Save does the deleting');
  assert.match(rm, /iperfEditingId=null/, 'and the details close');
  assert.match(extract('function iperfRowHTML'), /data-act="check"/, 'every row can be re-checked from its light');
  assert.doesNotMatch(script, /iperfCheckBtn|iperfNewAddr/, 'and nothing else offers to check an address');
});

test('each engine tab shows its whole contents whatever the engine is', () => {
  const ookla = html.slice(html.indexOf('<div class="tabpane tab-uniform" data-tab="ookla">'), html.indexOf('<!-- /ookla pane -->'));
  const iperf = html.slice(html.indexOf('<div class="tabpane tab-uniform" data-tab="iperf">'), html.indexOf('<!-- /iperf3 pane -->'));
  for (const id of ['setOoklaConnections', 'setSpeedRetries', 'setSpeedDirection', 'setOoklaLoss', 'setSpeedBestOf', 'serverRow', 'fpFav', 'fpAll'])
    assert.ok(ookla.includes('id="' + id + '"'), `${id} belongs on the Ookla tab`);
  for (const id of ['iperfServerRow', 'iperfEditor', 'setIperfDur', 'setIperfStreams', 'setIperfRetries', 'setIperfDirection', 'setIperfUDP', 'iperfUdpRateRow'])
    assert.ok(iperf.includes('id="' + id + '"'), `${id} belongs on the iperf3 tab`);
  assert.match(iperf, /<div class="srow-wide" id="iperfServerRow">/, 'the iperf3 list is not hidden behind the engine any more');
  assert.match(iperf, /<label class="srow" id="iperfUdpRateRow">/,
    'the UDP rate row must not start hidden: the engine toggle that used to un-hide it is gone');
  assert.match(html, /\.tp-grid\{[^}]*grid-template-columns:repeat\(3,1fr\)/, 'the iperf3 options are three columns by default');
  assert.match(html, /@media \(max-width:600px\)\{ \.tp-grid\{grid-template-columns:1fr;\} \}/, 'and one column on a phone');
  for (const fn of ['function renderIperfEditor', 'function updateIperfAuthRows', 'function updateCongestionHint'])
    assert.doesNotMatch(extract(fn), /setSpeedEngine/, `${fn} must not gate on the engine: the tab is the gate, and under Ookla Add/Edit would otherwise click into nothing`);
  assert.doesNotMatch(script, /\$\('(iperfServerRow|autoLocRow|serverRow)'\)\.classList\.(toggle|add|remove)\('hidden'/,
    'nothing anywhere hides a tab\u2019s rows by engine');
  assert.doesNotMatch(script, /classList\.toggle\('iperf-mode'/);
  assert.doesNotMatch(html, /iperf-opt|ookla-opt/, 'no row is classed for engine gating any more');
  const eng = extract('function updateEngineUI');
  assert.doesNotMatch(eng, /iperfServerRow|serverRow|autoLocRow|tp-grid/,
    'updateEngineUI must not hide either tab\u2019s rows by engine - the tabs are the split');
  assert.match(eng, /speedDataEst/, 'the Ookla data estimate on the Speedtest tab is the one thing still gated');
  assert.match(html, /\.tabpane\[data-tab="ookla"\]\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\);/,
    'the Ookla settings use the three-column layout the Latency tab does');
  assert.match(html, /max-width:900px\)\{ \.tabpane\[data-tab="latency"\],\s*\.tabpane\[data-tab="ookla"\]\{grid-template-columns:repeat\(2/,
    'and step down with it at 900px');
  assert.match(html, /max-width:600px\)\{ \.tabpane\[data-tab="latency"\],\s*\.tabpane\[data-tab="ookla"\]\{grid-template-columns:1fr/,
    'and to one column at 600px');
  assert.doesNotMatch(html, /\.tabpane\[data-tab="ookla"\] \.lbl\{white-space:nowrap/,
    'Ookla labels are longer than Latency\u2019s; nowrap pushed a control over the next column at ~900px');
  assert.doesNotMatch(html, /autoLocRow|setAutoLoc/, 'the Auto-location checkbox is gone, not hidden: Auto is a button beside Find and a row in the saved pane');
});

test('the code that named the Server tab follows it to the Ookla and iperf3 tabs', () => {
  assert.match(script.match(/const serverTabActive = [^;]*;[^;]*;/)[0], /dataset\.tab==='ookla'/,
    'the deferred server-list fetch keys on the Ookla tab');
  assert.match(extract('function activateTab'), /name==='ookla'\) loadServers\(\)/);
  assert.doesNotMatch(script, /activateTab\('server'\)|dataset\.tab==='server'|name==='server'/, 'nothing still names the removed tab');
  const start = script.indexOf("$('saveSettings').addEventListener");
  const save = script.slice(start, script.indexOf("$('discardSettings')", start));
  assert.equal((save.match(/activateTab\('iperf'\)/g) || []).length, 4,
    'a bad iperf3 address, an orphaned password, "the engine needs a server" AND an address iperf3 cannot parse all send ' +
    'the user to the iperf3 tab - a refusal that names a tab has to open it, or the reader is told to fix something they cannot see');
  const restore = extract('function restoreDrawerPlace');
  assert.match(restore, /if\(want==='server'\) want='ookla'/, 'a drawer place saved before the split reopens on the Ookla half');
});

test('the two panes are laid out by one shared column definition', () => {
  const list = html.match(/\n\s*\.fp-list\{[^}]*\}/)[0];
  assert.match(list, /--tracks:/, 'the tracks are declared once, on the list both panes are');
  for (const sel of ['.fp-hdr', '.fp-btn']) {
    assert.match(html.match(new RegExp('\\n\\s*\\' + sel + '\\{[^}]*\\}'))[0], /var\(--tracks\)/,
      sel + ' has to inherit the shared tracks, or the two panes stop lining up');
  }
  assert.match(list, /--rows:6/, 'the results pane shows six rows and scrolls for the rest');
  assert.match(html.match(/\n\s*\.fp-kept \.fp-rows\{[^}]*\}/)[0], /height:auto/,
    'the saved pane is capped at twelve and grows instead of scrolling');
  assert.match(html, /\.fp-list\.more-below::after,\.fp-list\.more-above::before\{opacity:1;\}/,
    'the fade is a scroll cue, so it may only show when there is more to scroll');
  assert.match(html.match(/\n\s*\.fp-row:has\(\.fp-btn\.on\)\{[^}]*\}/)[0], /inset 3px 0 0 var\(--accent\)/,
    'the chosen row needs a mark that survives scrolling past the radio');
  assert.match(html, /<div class="fp-list fp-kept" id="fpFav"><\/div>/, 'the saved pane needs its own host');
  assert.match(html, /<div class="fp-list" id="fpAll"><\/div>/, 'and so do the results');
});

test('the picker borrows no colour that already means something else', () => {
  const css = html.slice(html.indexOf('---- Ookla server picker'), html.indexOf('.drawer-actions{'));
  assert.doesNotMatch(css, /--accent2/,
    '--accent2 is purple, pink, green and magenta across the shipped themes');
  assert.doesNotMatch(css, /--down/, '--down means the link is down, which an unsupported server is not');
  assert.match(html.match(/\n\s*\.fp-badge\.bad\{[^}]*\}/)[0], /var\(--muted\)/);
  for (const c of ['.fp-list', '.fp-star', '.fp-badge']) {
    assert.ok(html.includes('html:not(.round) ' + c + ',\n'),
      c + ' has to follow the flat/round corner setting like every other rounded thing');
  }
});

// --- Ookla list requests: only the newest may write the page's scope ----------
// fetchServers is the single entry point for the city search, the by-ID pin and
// the auto refetch, and every one of them mutates pendingServer
// and repopulates the dropdown when it lands. They overlap for real - ticking Auto
// starts the auto refetch under a running city search - so the real functions are
// driven here against fetches the test resolves by hand, in the order that breaks.
const tick = () => new Promise(r => setTimeout(r, 0));
function driveServers() {
  const fetches = [];
  const fetchStub = url => new Promise((resolve, reject) => {
    fetches.push({ url, ok: body => resolve({ ok: true, json: async () => body }), fail: () => reject(new Error('offline')),
      // A daemon error: text/plain, so the body is not JSON either way - but the
      // text itself distinguishes a restore's 503 from the handler's own.
      status: (code, body = '') => resolve({ ok: false, status: code, text: async () => body,
        json: async () => { throw new Error('not json'); } }),
      // Headers in, body never finishing - a proxy that emits 502 and then
      // stalls, or an upstream killed between the two. This is a real response,
      // not a rejection: nothing here ever throws, so every recovery downstream
      // of reading the body simply never happens.
      stall: (code) => resolve({ ok: false, status: code, text: () => new Promise(() => {}),
        json: () => new Promise(() => {}) }) });
  });
  const els = {
    serverCity: { value: '' },
    setServer: { value: '', disabled: false },
    // Find shares btnBusy with every other spinner button now, so the stub has to
    // answer the same calls a real button does.
    serverSearchBtn: { disabled: false, busy: false, classList: { toggle(c, on) { els.serverSearchBtn.busy = on; } },
      setAttribute() {}, removeAttribute() {} },
    settingsMsg: { textContent: '' },
    serverAuto: { disabled: false, busy: false, classList: { toggle(c, on) { els.serverAuto.busy = on; } },
      setAttribute() {}, removeAttribute() {} },
  };
  const log = { loading: [], populated: [], errs: [], drew: 0 };
  // The wait fetchServers puts on an error body is real wall clock in the page;
  // here it fires at once and records what it was asked for, so a test can see
  // that the read is bounded without spending the bound.
  const timers = [];
  const api = new Function('$', 'fetch', 'setServerLoading', 'populateServers',
    'applyPendingServer', 'updateScopeNote', 'clearServerFieldError', 'serverFieldError', 'serverTabActive', 'btnBusy', 'fpDraw',
    'setTimeout',
    'let serversLoaded=false, serversScope="", serversLatchGen=0, serverTabSeen=true, pendingServer="", '
    + 'autoDefaultLoc="", serverSearchInFlight=null, serverSearchFailed=false, '
    // Every page-level name the lifted functions write, or a sloppy-mode
    // assignment creates a global that leaks between drives and a test passes
    // only because an earlier one ran.
    + 'browseLoc="", browseLabel="", serverPinUnverified="", serverErrShown="", fpListLabel="Server", fpRefusedID="", serverPinRefused="", fpCentre=null, fpAutoCities=[], drawerReopening=false, startOnAuto=false, fpAutoCache=null;\n'
    // The browser-side memory of the last listing: the REAL rememberFind over a capturing lsSet, so a
    // test can assert what a search or an Auto remembers.
    + 'const remembered=[]; function lsSet(k,v){ remembered.push(v); } function lsGet(){ return null; } function fpLoadStoredPings(){} function fpRefreshPingsIfStale(){}\n'
    + 'const LS_FIND="ooklaFind";\n' + script.match(/const FP_AUTO_FRESH_MS=[^;]*;/)[0] + '\n'
    + script.match(/const rememberFind = \(\) => lsSet\([\s\S]*?: ''\);/)[0] + '\n'
    + script.match(/const fpAutoFresh = [^;]*;/)[0] + '\n'
    + ['function fpAutoStale', 'function fpShowAutoCache', 'function fpAutoCitiesOf'].map(extract).join('\n') + '\n'
    + extract('function fpRefuse') + '\n'
    // The generation counter itself is lifted from the page, so deleting it there
    // fails this drive rather than letting the test supply its own.
    + script.match(/let serversGen\s*=\s*0;/)[0] + '\n'
    // ... and so is the footer's write counter, for the same reason.
    + script.match(/let settingsMsgSeq=0;/)[0] + '\n'
    + script.match(/const shortPlace = [^;]*;/)[0] + '\n'
    // The failure line itself, lifted rather than retyped: the assertions below
    // are about a message loadServers both writes and retires, and a copy here
    // would let the two drift apart without a test noticing.
    + script.match(/const SERVER_LIST_ERR=[^\n]*/)[0] + '\n'
    + extract('async function fetchServers') + '\n'
    + extract('async function loadServers') + '\n'
    + extract('async function searchServers') + '\n'
    + extract('function fpAutoList') + '\n'
    // The two statements Reset to defaults ends with, in its order: count the
    // write, then make it. A test that only assigned els.settingsMsg.textContent
    // would be a writer the page does not have.
    + 'function writeFooter(t){ settingsMsgSeq++; $(\'settingsMsg\').textContent=t; }\n'
    + 'return { fetchServers, searchServers, fpAutoList, loadServers, writeFooter, '
    + 'state: () => ({ browseLoc, browseLabel, pendingServer, autoDefaultLoc, pinRefused: serverPinRefused, autoCities: fpAutoCities, remembered, startOnAuto, setStartOnAuto: v => { startOnAuto = v; }, autoCache: fpAutoCache, ageAuto: ms => { fpAutoCache.at = Date.now() - ms; }, stale: fpAutoStale,'
    + ' searchFailed: serverSearchFailed, pinUnverified: serverPinUnverified, errShown: serverErrShown, listLabel: fpListLabel,'
    + ' setAutoCache: c => { fpAutoCache = c; }, loaded: serversLoaded, scope: serversScope, latch: serversLatchGen, gen: serversGen }) };')(
    id => els[id], fetchStub, on => log.loading.push(on), s => log.populated.push(s),
    () => {}, () => {}, () => {}, m => log.errs.push(m), () => true,
    // The real btnBusy, lifted from the page: the button-release assertions below
    // are about what it does, so a hand-written stand-in would prove nothing.
    new Function('document', extract('function btnBusy') + '\nreturn btnBusy;')(FOCUSLESS_DOC), () => { log.drew++; },
    (fn, ms) => { timers.push(ms); return setTimeout(fn, 0); });
  return { api, els, fetches, log, timers };
}
// The sentence loadServers puts up and takes down again, lifted rather than
// retyped so the two cannot drift apart without a test noticing.
const SERVER_LIST_ERR = script.match(/const SERVER_LIST_ERR='([^']*)'/)[1];

// A failing list request tells the reader what went wrong, and the daemon's own
// text is part of that - but the STATUS is the news and the body is only a
// nicety. A response can have its headers and never finish its body: a proxy
// that emits 502 and then stalls, an upstream killed between the two, a link
// dropped mid-response. Waiting for the whole body put every recovery behind it
// - the failure line, letting the reuse latch go so coming back to the tab asks
// again, and the finally that gives Find and Auto their buttons back - so one
// stalled response left the picker inert until the page was reloaded.
test('an error body that never finishes cannot wedge the picker', async () => {
  const { api, els, fetches, log, timers } = driveServers();
  let settled = false;
  api.loadServers().then(() => { settled = true; });
  await tick();
  fetches[0].stall(502);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(settled, true, 'the load finishes on the status alone');
  // The number, not merely that a number was passed: `some(ms => ms > 0)` was
  // true of 2 s and of an hour alike, and an hour is the very wedge this test
  // exists to prevent - the picker inert behind a stalled body until a reload.
  // The stub fires every timer at once and records what it was ASKED for, so the
  // bound can be read here without spending it.
  const bodyWait = timers.find(ms => ms > 0);
  assert.notEqual(bodyWait, undefined, 'because the wait on the body is bounded');
  assert.ok(bodyWait <= 5000, `and bounded in seconds - a stall behind ${bodyWait}ms is the wedge itself`);
  assert.ok(bodyWait >= 500, `while still leaving the daemon's own text time to arrive - ${bodyWait}ms would drop it every time`);
  assert.equal(els.settingsMsg.textContent, SERVER_LIST_ERR, 'and the reader is told the list could not be fetched');
  assert.equal(api.state().loaded, false, 'the reuse latch is let go');
  assert.equal(log.loading[log.loading.length - 1], false, 'and the spinner comes down');
  api.loadServers();
  await tick();
  assert.equal(fetches.length, 2, 'so the retry the message names - leaving the tab and coming back - asks again');

  // Find and Auto release their buttons in a finally, which is downstream of the
  // same await: stuck there, both stayed disabled through a drawer close and
  // reopen, and only a reload got them back.
  const f = driveServers();
  f.els.serverCity.value = 'Toronto';
  let findDone = false;
  f.api.searchServers().then(() => { findDone = true; });
  await tick();
  f.fetches[0].stall(504);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(findDone, true, 'the search finishes');
  assert.equal(f.els.serverSearchBtn.disabled, false, 'and Find is pressable again');
  assert.match(f.els.settingsMsg.textContent, /Could not look up Toronto/, 'having said what happened');

  const a = driveServers();
  let autoDone = false;
  a.api.fpAutoList().then(() => { autoDone = true; });
  await tick();
  a.fetches[0].stall(502);
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(autoDone, true);
  assert.equal(a.els.serverAuto.disabled, false, 'and so is Auto');
});

const RESET_LINE = 'Defaults loaded - click Save to apply.';
// Reset to defaults starts the list load and THEN writes its own line, so a
// failure landing a moment later replaced it - and the reset had happened, still
// needed a Save, and no longer said so. The failure only speaks into a footer
// nobody has spoken into since the load began, which is the rule the webhook test
// button already follows. "Nobody has spoken" is a count of writes and not a
// comparison of words, because the reset writes the same sentence every time:
// pressing it twice in a row left the second press's confirmation looking exactly
// like a footer nobody had touched, and the failure went back to talking over it.
test('a list failure does not speak over a line put up after it started', async () => {
  const { api, els, fetches } = driveServers();
  const load = api.loadServers();
  await tick();
  api.writeFooter(RESET_LINE);   // what the reset writes
  fetches[0].status(502, 'no route to host');
  await load;
  assert.equal(els.settingsMsg.textContent, RESET_LINE,
    'the reset happened and still needs a Save, so its own line is the one that stands');
  assert.equal(api.state().loaded, false, 'the list is un-latched all the same, so the tab can ask again');
  assert.match(script.slice(script.indexOf("$('resetSettings').addEventListener")),
    /serversLoaded=false; loadServers\(\);[\s\S]*?settingsMsgSeq\+\+; \$\('settingsMsg'\)\.textContent='Defaults loaded - click Save to apply\.';/,
    'which is the order the reset does the three things in: start the load, count the write, write');

  // The same press again, with the first press's line still on screen. The words
  // are identical, so only the count can tell that somebody just spoke.
  const twice = driveServers();
  twice.api.writeFooter(RESET_LINE);          // reset #1, its line still up
  const load2 = twice.api.loadServers();      // reset #2 starts a fresh load
  await tick();
  twice.api.writeFooter(RESET_LINE);          // ... and writes the same sentence again
  twice.fetches[0].status(502, 'no route to host');
  await load2;
  assert.equal(twice.els.settingsMsg.textContent, RESET_LINE,
    'the second reset needs a Save just as much as the first, so its line stands too');

  // Every other writer of this footer - Save, the webhook test, an import - knows
  // nothing about a list load and counts nothing. They are covered by the words,
  // which they always change; both halves of the guard have work to do.
  const saving = driveServers();
  const load3 = saving.api.loadServers();
  await tick();
  saving.els.settingsMsg.textContent = 'Saving…';   // a writer that does not count itself
  saving.fetches[0].status(502, 'no route to host');
  await load3;
  assert.equal(saving.els.settingsMsg.textContent, 'Saving…',
    'a save in progress is the newer news, and the list failure must not bury it');

  // With nobody else speaking, the failure still says its piece.
  const quiet = driveServers();
  const load4 = quiet.api.loadServers();
  await tick();
  quiet.fetches[0].status(502, 'no route to host');
  await load4;
  assert.equal(quiet.els.settingsMsg.textContent, SERVER_LIST_ERR);
});

// The other half of that rule, and the deliberate half: a line that was ALREADY
// on the footer when the load began is stale by the time the load fails, and the
// reader still has to be told the list could not be fetched. Only a write made
// after the load started earns the footer - "the footer is not empty" was never
// the test, or a Save's confirmation from a minute ago would silence every list
// failure that followed it.
test('a list failure still speaks into a footer that was already stale when it started', async () => {
  const { api, els, fetches } = driveServers();
  api.writeFooter('Settings saved.');   // said before this load began, and nobody speaks again
  const load = api.loadServers();
  await tick();
  fetches[0].status(502, 'no route to host');
  await load;
  assert.equal(els.settingsMsg.textContent, SERVER_LIST_ERR,
    'nobody has spoken since the load began, so the failure is the news');
});

// The latch may only be taken down by the request that took it out. A list put
// back from memory was fetched by nobody, so it records no owner at all - without
// that, an older request failing after the fact un-latched a list it never
// fetched, and the next visit to the tab paid for a refetch of what was already
// on screen.
test('a list put back from memory is not un-latched by a request already superseded', async () => {
  const { api, fetches, log } = driveServers();
  api.loadServers();                       // request A opens the tab
  await tick();
  assert.equal(api.state().latch, api.state().gen, 'the load that is running owns the latch');
  api.fetchServers({ city: 'Toronto' });   // ... and a newer request supersedes A
  await tick();
  const race = { winner: { kind: 'exit', label: 'Montréal, CA', lat: 45.5, lon: -73.57 }, origins: [],
    servers: [{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC', ping_ms: 8, distance_km: 0.01 }] };
  api.state().setAutoCache({ at: Date.now(), servers: race.servers, winner: race.winner, origins: [] });
  api.state().setStartOnAuto(true);
  const before = fetches.length, shown = log.populated.length;
  api.loadServers();                       // the reopen shows the remembered Auto
  await tick();
  assert.equal(fetches.length, before, 'shown from memory, so nothing is fetched');
  assert.deepEqual(log.populated[shown], race.servers);
  assert.equal(api.state().latch, 0, 'and no request owns what is on screen');
  fetches[0].status(502, 'x');             // A, long superseded, finally fails
  await tick(); await tick();
  assert.equal(api.state().loaded, true, 'which cannot take down a list it never fetched');
  api.loadServers();
  await tick();
  assert.equal(fetches.length, before, 'so the next visit to the tab reuses it instead of asking again');
});

test('a race started for a reopen does not carry the latch of the load it replaced', async () => {
  const { api, fetches } = driveServers();
  api.loadServers();                       // request A
  await tick();
  api.fetchServers({ city: 'Toronto' });   // supersedes it
  await tick();
  api.state().setStartOnAuto(true);        // reopened on Auto with nothing remembered
  api.loadServers();
  await tick();
  assert.equal(fetches[fetches.length - 1].url, 'api/speedtest/candidates', 'so it races');
  assert.equal(api.state().latch, 0, 'and the latch it takes out is nobody\u2019s until the race lands');
  fetches[0].status(502, 'x');             // A finally fails
  await tick(); await tick();
  assert.equal(api.state().loaded, true, 'so the pane the race is filling is not un-latched under it');
});

test('server list: of two overlapping searches the newest wins, whichever answers first', async () => {
  const { api, fetches, log } = driveServers();
  api.fetchServers({ city: 'Paris' });
  api.fetchServers({ city: 'Berlin' });
  await tick();
  assert.equal(fetches.length, 2);
  fetches[1].ok({ lat: 52.5, lon: 13.4, location: 'Berlin, DE', servers: [{ id: 'b' }] });
  await tick();
  fetches[0].ok({ lat: 48.8, lon: 2.3, location: 'Paris, FR', servers: [{ id: 'p' }] });
  await tick();
  const st = api.state();
  assert.equal(st.browseLoc, '52.5,13.4', 'the older search overwrote the newer one');
  assert.equal(st.browseLabel, 'Berlin', 'the city alone: the geocoder\u2019s regional tail is dropped');
  assert.deepEqual(log.populated, [[{ id: 'b' }]], 'and it put the older city list back in the dropdown');
});

test('server list: an abandoned search cannot report a failure the page has moved past', async () => {
  const { api, els, fetches, log } = driveServers();
  els.serverCity.value = 'Nowherecity';
  const search = api.searchServers();
  await tick();
  api.fetchServers({});                // a newer request supersedes it
  await tick();
  fetches[0].fail();                   // the abandoned lookup fails, late
  await search; await tick();
  assert.deepEqual(log.errs, [],
    '"city not found" was painted into the footer under a hidden search box');
  assert.equal(api.state().searchFailed, false,
    'the abandoned failure left the save-blocking flag set');
  assert.equal(els.serverSearchBtn.disabled, false,
    'the Find button must be released even when its search was abandoned');
  assert.equal(els.serverSearchBtn.busy, false, 'and its label restored, not left as a spinner');
});

// The daemon answers 404 only when Ookla knows no such server; a 502/504 - or
// no answer at all - says nothing about the ID. Refusing to save over that
// would lock a real server out for as long as Ookla is unreachable, so the
// typed ID takes unverified instead.
test('server list: an ID the daemon could not check is pinned unverified, not refused', async () => {
  for (const [name, land] of [['502', f => f.status(502)], ['504', f => f.status(504)], ['offline', f => f.fail()]]) {
    const { api, els, fetches, log } = driveServers();
    els.serverCity.value = '1993';
    const search = api.searchServers();
    await tick();
    land(fetches[0]);
    await search; await tick();
    const st = api.state();
    assert.equal(st.pendingServer, '1993', `${name}: the typed ID must take`);
    assert.equal(st.searchFailed, false, `${name}: and must not block Save`);
    assert.deepEqual(log.errs, [], `${name}: nor be painted as "not found"`);
    assert.equal(els.serverCity.value, '', `${name}: the query was consumed`);
    assert.match(els.settingsMsg.textContent, /could not be reached/, `${name}: the user is told it went unchecked`);
    assert.equal(st.errShown, els.settingsMsg.textContent,
      `${name}: the notice is owned like a search error, so typing, the next Find, a row click or closing the drawer retire it`);
    assert.equal(st.pinUnverified, '1993', `${name}: Save can tell the user after the drawer closes over the footer`);
    assert.equal(log.drew, 1, `${name}: the radio moves to the pin now`);
  }
});

// Only 502/504 (or no answer at all) mean Ookla could not be asked. A 401 is the
// daemon refusing the page (the login overlay is opening); a reconcile 503 is a
// restore in progress. Neither is an Ookla outage, and neither pins anything.
test('server list: a status the daemon itself answers with is not "Ookla unreachable"', async () => {
  for (const code of [401, 503]) {
    const { api, els, fetches, log } = driveServers();
    els.serverCity.value = '1993';
    const search = api.searchServers();
    await tick();
    fetches[0].status(code);
    await search; await tick();
    assert.equal(api.state().pendingServer, '', `${code}: nothing may be pinned`);
    assert.equal(api.state().searchFailed, true, `${code}: the box stays in error`);
    assert.deepEqual(log.errs, ['Could not check server 1993'], `${code}: and the message does not blame Ookla or claim "not found"`);
  }
});

test('server list: a 404 on an ID still means no such server', async () => {
  const { api, els, fetches, log } = driveServers();
  els.serverCity.value = '1993';
  const search = api.searchServers();
  await tick();
  fetches[0].status(404);
  await search; await tick();
  assert.equal(api.state().pendingServer, '', 'a server Ookla does not know must not be pinned');
  assert.equal(api.state().searchFailed, true, 'and Save stays blocked until the box is fixed');
  assert.deepEqual(log.errs, ['Server 1993 not found']);
  assert.equal(els.serverCity.value, '1993', 'the typed ID stays so it can be fixed');
});

// Auto is not a browse list around one city: it asks the daemon for the field
// an automatic run would race - every origin's pool, deduplicated and pinged -
// and the results pane says so. A Find afterwards puts the header back.
test('server list: Auto shows the candidates a run would race, and says so', async () => {
  const { api, fetches, log } = driveServers();
  api.fetchServers({ candidates: true });
  await tick();
  assert.equal(fetches[0].url, 'api/speedtest/candidates', 'the race field, not the browse list');
  fetches[0].ok({ winner: { kind: 'saved', label: 'Montréal, QC, Canada', lat: 45.5, lon: -73.57 },
    origins: [{ kind: 'exit', label: 'Montreal, CA', lat: 45.5017, lon: -73.5673 }, { kind: 'isp', label: 'Toronto, CA', lat: 43.65, lon: -79.38 },
      { kind: 'saved', label: 'Montréal, QC, Canada', lat: 45.5, lon: -73.57 }, { kind: 'geo', label: 'your connection' }],
    servers: [{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC', ping_ms: 10.4, origin: 'saved' }] });
  await tick();
  let st = api.state();
  assert.equal(st.listLabel, 'Candidates', 'the results pane is headed as the race field');
  assert.equal(st.autoDefaultLoc, 'Montréal', 'the winner is where a run now would centre');
  assert.deepEqual(st.autoCities, ['Montréal', 'Toronto'], 'every city that raced, the winner first, each once (the star in Montréal folds into it; the unanchored placement has no place)');
  assert.equal(st.pendingServer, '', 'listing the field chooses nothing');
  assert.deepEqual(log.populated[0][0].ping_ms, 10.4, 'the ping reaches the rows');
  assert.equal(log.populated[0][0].distance_km, undefined,
    'a racer\u2019s distance is from its own origin, not from the user: not comparable across pools, so not shown');
  api.fetchServers({ city: 'Toronto' });
  await tick();
  fetches[1].ok({ lat: 43.7, lon: -79.4, location: 'Toronto, ON', servers: [{ id: 't', ping_ms: 27.7 }] });
  await tick();
  assert.equal(api.state().listLabel, 'Server', 'a Find is a browse list again');
  assert.match(extract('function fpAutoList'), /fetchServers\(\{candidates:true\}\)/, 'the Auto button is what asks for the field');
  assert.match(script, /\$\('serverAuto'\)\.addEventListener\('click', fpAutoList\)/);
});

// Find paints its failures; Auto used to swallow every one. The daemon refuses
// the race during a run (409) and reports a race that could not be run (502),
// and each is told in the footer, owned like a search error so it retires.
test('server list: an Auto that could not race says why', async () => {
  for (const [code, want] of [[409, /speedtest is running/], [502, /could not race/i], [503, /not available/]]) {
    const { api, els, fetches } = driveServers();
    const p = api.fpAutoList();
    await tick();
    fetches[0].status(code);
    await p; await tick();
    assert.match(els.settingsMsg.textContent, want, `${code}`);
    assert.equal(api.state().errShown, els.settingsMsg.textContent, `${code}: owned like a search error`);
    assert.equal(els.serverAuto.busy, false, `${code}: the button is released`);
  }
  // A failure of a request the page already moved past says nothing.
  const { api, els, fetches } = driveServers();
  const p = api.fpAutoList();
  await tick();
  api.fetchServers({ city: 'Paris' });
  await tick();
  fetches[0].status(502);
  await p; await tick();
  assert.equal(els.settingsMsg.textContent, '', 'an abandoned Auto must not paint its failure over the Find that replaced it');
});

test('server list: a city the geocoder does not know is "not found"', async () => {
  const { api, els, fetches, log } = driveServers();
  els.serverCity.value = 'Nowherecity';
  const search = api.searchServers();
  await tick();
  fetches[0].status(404);   // the daemon's answer when the geocoder knows no such place
  await search; await tick();
  assert.deepEqual(log.errs, ['City not found']);
  assert.equal(api.state().searchFailed, true);
  assert.equal(api.state().pendingServer, '', 'a city search never pins anything');
});

// Find and Auto both report their failures. The list load did not, so a daemon
// that could not reach Ookla left a pane indistinguishable from "no servers
// near here", with nothing to say it could be asked again.
test('server list: a browse list that could not be fetched says so', async () => {
  const { api, els, fetches } = driveServers();
  const first = api.loadServers();
  await tick();
  fetches[0].status(502, 'could not reach the server catalogue');
  await first; await tick();
  assert.match(els.settingsMsg.textContent, /Could not load the server list/);
  assert.equal(api.state().errShown, els.settingsMsg.textContent,
    'owned like a search error, so typing, the next Find or closing the drawer retire it');
  api.loadServers(); await tick();
  assert.equal(fetches.length, 2, 'and a failed fetch must not latch the list as loaded');

  // ... unless the page has moved past it. A Find that landed first is the list
  // on screen: blaming it for a request it replaced is a message about nothing,
  // and forgetting that it was fetched for the centre now in effect costs a
  // refetch of the place the user is already looking at.
  const { api: late, els: lateEls, fetches: lateFetches } = driveServers();
  const abandoned = late.loadServers();
  await tick();
  lateEls.serverCity.value = 'Toronto';
  const find = late.searchServers();
  await tick();
  lateFetches[1].ok({ lat: 43.65, lon: -79.38, location: 'Toronto, ON, Canada', servers: [{ id: 't' }] });
  await find; await tick();
  lateFetches[0].status(502, 'could not reach the server catalogue');
  await abandoned; await tick();
  assert.equal(lateEls.settingsMsg.textContent, '',
    'an abandoned load must not paint its failure over the Find that replaced it');
  late.loadServers(); await tick();
  assert.equal(lateFetches.length, 2, 'nor drop the scope that Find left reusable');
});

// The generation guard above is there to protect the list that REPLACED this
// one. When the request that replaced it failed too there is no such list: the
// pane is empty, and the latch still says a list has been loaded for this
// centre - so coming back to the tab, which is the cheapest retry there is,
// asks for nothing at all.
test('server list: two failures in a row still leave the list loadable', async () => {
  for (const [what, supersede] of [
    ['a Find', d => { d.els.serverCity.value = 'Toronto'; return d.api.searchServers(); }],
    ['an Auto', d => d.api.fpAutoList()],
  ]) {
    const d = driveServers();
    const load = d.api.loadServers();                                   // the tab's own list
    await tick();
    const next = supersede(d);                                          // ... replaced before it answers
    await tick();
    d.fetches[1].status(502, 'could not reach the server catalogue');   // and the replacement fails
    await next; await tick();
    d.fetches[0].status(502, 'could not reach the server catalogue');   // as does the one it replaced
    await load; await tick();
    d.api.loadServers(); await tick();
    assert.equal(d.fetches.length, 3, `${what}: nothing was ever loaded, and the next visit asks for nothing`);
  }
});

// The other half of that rule, and the reason the scope alone cannot decide it:
// Auto's list is centred nowhere, exactly like the default list this load asked
// for, so the two scopes are the same string and only the generation tells the
// abandoned request from the answer that replaced it.
test('server list: an abandoned load leaves the Auto that replaced it alone', async () => {
  const { api, fetches } = driveServers();
  const load = api.loadServers();
  await tick();
  const auto = api.fpAutoList();
  await tick();
  fetches[1].ok({ servers: [{ id: 'c1' }], winner: { label: 'Toronto, ON, Canada', lat: 43.65, lon: -79.38 }, origins: [] });
  await auto; await tick();
  fetches[0].status(502, 'could not reach the server catalogue');
  await load; await tick();
  api.loadServers(); await tick();
  assert.equal(fetches.length, 2, 'the candidates on screen were thrown away and refetched as a browse list');
});

// The failure line is owned like a search error, and owning it cuts both ways:
// a Find, an Auto or a row click retire it, but the retry it actually
// advertises - come back to the tab - did not, so the sentence sat under a full
// list of servers saying the list could not be fetched.
test('server list: a load that succeeds takes its own failure line back down', async () => {
  const { api, els, fetches } = driveServers();
  const failed = api.loadServers();
  await tick();
  fetches[0].status(502, 'could not reach the server catalogue');
  await failed; await tick();
  assert.match(els.settingsMsg.textContent, /Could not load the server list/);
  const again = api.loadServers();                 // the retry the message asks for
  await tick();
  fetches[1].ok({ location: 'Toronto, ON, Canada', servers: [{ id: 't1' }, { id: 't2' }] });
  await again; await tick();
  assert.equal(els.settingsMsg.textContent, '', 'the servers are on screen under a line saying they could not be fetched');
  assert.equal(api.state().errShown, '', 'and the message is still owned, so the next thing to speak is not fighting it');
});

// Taking it down is the newest request's business too. An older load landing
// late has already had its answer dropped, so letting it clear the footer would
// un-say a failure the page is still standing on.
test('server list: an abandoned load does not un-say a failure that still stands', async () => {
  const { api, els, fetches } = driveServers();
  const failed = api.loadServers();
  await tick();
  fetches[0].status(502, 'could not reach the server catalogue');
  await failed; await tick();
  assert.match(els.settingsMsg.textContent, /Could not load the server list/);
  const late = api.loadServers();                  // the retry ...
  await tick();
  api.fetchServers({});                            // ... superseded before it answers, and still in flight
  await tick();
  fetches[1].ok({ location: 'Toronto, ON, Canada', servers: [{ id: 't1' }] });
  await late; await tick();
  assert.match(els.settingsMsg.textContent, /Could not load the server list/,
    'a request whose answer was thrown away still cleared the footer');
});

// The daemon answers 404 only when the geocoder knows no such place; every
// other status means the lookup could not be made, which says nothing about
// what was typed. A city search commits nothing to settings, so a failure of
// one must not refuse to save the rest of the drawer either.
test('server list: a city lookup that could not run does not blame the typed city', async () => {
  for (const [name, land] of [['502', f => f.status(502)], ['503', f => f.status(503)], ['offline', f => f.fail()]]) {
    const { api, els, fetches, log } = driveServers();
    els.serverCity.value = 'Toronto';
    const search = api.searchServers();
    await tick();
    land(fetches[0]);
    await search; await tick();
    assert.deepEqual(log.errs, [], `${name}: a real city painted as a typo`);
    assert.equal(api.state().searchFailed, false, `${name}: and the whole Save refused with it`);
    assert.match(els.settingsMsg.textContent, /Could not look up Toronto/, `${name}: the failure is still reported`);
    assert.equal(api.state().errShown, els.settingsMsg.textContent, `${name}: owned like a search error`);
  }
});

// The split above is a contract with three parties: the daemon draws the line
// (its handler is tested on its own side), the page reports the two sides
// differently, and docs/api.md tells anyone writing against the API which is
// which. The reference was the only one of the three nothing checked, so a
// rewrite of that entry could quietly drop the distinction while both
// implementations kept it.
test('the API reference states the city-lookup split the page and the daemon keep', () => {
  const doc = readSource(here, '..', '..', '..', 'docs', 'api.md').replace(/\s+/g, ' ');
  const i = doc.indexOf('`POST /api/speedtest/servers?city=`');
  assert.ok(i >= 0, 'the servers endpoint is documented');
  const entry = doc.slice(i, doc.indexOf('- `POST /api/iperf/check', i));
  assert.match(entry, /`404`[^;]{0,80}geocoder knows no such place/,
    '404 is the geocoder knowing no such place - the one failure that IS about what was typed');
  assert.match(entry, /`502`[^;]{0,80}could not be asked/,
    'and 502 is not having been able to ask, which says nothing about the query');
});

// Every route answers 503 during a restore's reconcile window, and the picker
// read all of them as "this feature is not available".
test('server list: an Auto refused by a restore says to come back', async () => {
  const { api, els, fetches } = driveServers();
  const p = api.fpAutoList();
  await tick();
  fetches[0].status(503, 'restoring a backup; try again shortly');
  await p; await tick();
  assert.match(els.settingsMsg.textContent, /restoring a backup/i,
    'the daemon said something more specific than "not available", and it is the difference between waiting and giving up');
  assert.match(els.settingsMsg.textContent, /shortly|again/, 'and it says the wait is short');
});

// A search moves the browse list and commits nothing, so the list it fetched is
// the list for the centre now in effect. Leaving the scope unchanged made the
// very next load - a click on the already-active tab, or the settings reload a
// Save triggers - fetch the same place all over again.
test('server list: a Find leaves the list it fetched reusable', async () => {
  const { api, els, fetches } = driveServers();
  els.serverCity.value = 'Toronto';
  const search = api.searchServers();
  await tick();
  fetches[0].ok({ lat: 43.65, lon: -79.38, location: 'Toronto, ON, Canada', servers: [{ id: 't' }] });
  await search; await tick();
  assert.equal(fetches.length, 1);
  api.loadServers();
  await tick();
  assert.equal(fetches.length, 1, 'the list on screen was fetched for exactly this centre; refetching it costs a round of pings at every listed server');
});

// openDrawer starts the Ookla tab's deferred fetch itself; the settings reload
// that follows it then started a second identical one and threw one answer away.
test('server list: the first drawer open fetches the list once', () => {
  assert.match(extract('function applySettings'), /if\(drawerReopening && reopenHadList &&/,
    'a reopen refetches "the list you were looking at" - on a page load’s first open there is not one yet');
  assert.match(script, /reopenHadList=serversLoaded/,
    'and what decides that is whether a list had been loaded when the drawer opened');
});

// Reset loaded the default list before it emptied the kept one, so the load's
// staleness check fired a live ping round at servers the same click discarded.
test('server list: Reset clears the kept servers before it reloads the list', () => {
  const src = script.slice(script.indexOf("$('resetSettings').addEventListener"));
  const adopt = src.indexOf('fpAdoptSaved(d.speed_servers)'), load = src.indexOf('loadServers();');
  assert.ok(adopt > 0 && load > 0);
  assert.ok(adopt < load, 'a reset that reloads first pings the servers it is about to throw away');
});

// Every list, grid and pane here is redrawn wholesale and refocus puts the
// keyboard back - but the control it was on can be GONE rather than redrawn:
// un-starring a kept server the current list does not carry removes its only
// row. With nothing to find, focus stayed on <body>.
function driveRefocus(found) {
  const body = { tag: 'body' };
  const doc = { body, activeElement: body, querySelector: s => found[s] || null };
  return new Function('document', 'var focusPending=null;\n' + extract('function refocus') + '\nreturn refocus;')(doc);
}
test('the keyboard goes to a neighbour when the control it was on is gone', () => {
  let landed = '';
  const star = { focus() { landed = 'star'; } }, neighbour = { focus() { landed = 'neighbour'; } };
  const mark = '[data-pick="9001"] .fp-star', fallback = '#fpFav .fp-rows .fp-star';
  driveRefocus({ [mark]: star, [fallback]: neighbour })(mark, fallback);
  assert.equal(landed, 'star', 'a control that survived the redraw is still where the keyboard belongs');
  landed = '';
  driveRefocus({ [fallback]: neighbour })(mark, fallback);
  assert.equal(landed, 'neighbour', 'and one that did not hands it to the pane it was in, not to <body>');
  // The neighbour has to be another star. The saved pane's first button is the
  // Auto row's, and Space on that changes which server every test runs against -
  // so falling back to "any button in the pane" put the keyboard on a setting.
  assert.match(extract('function fpDraw'), /refocus\(mark, mark \? \(inFav \? '#fpFav \.fp-rows \.fp-star' : '#fpAll \.fp-rows \.fp-star'\)/,
    'the picker is where rows vanish under the keyboard, so it is what names the neighbour - and it names a star');
});

// --- container-awareness surfaces (I1/I5/I8/I9) ------------------------------
// I5: family "auto" resolves invisibly - a dual-stack native host measures IPv6
// where an IPv6-less bridge silently measures IPv4 - so a recorded family is
// named in the detailed run views, and an unrecorded one shows NOTHING (older
// rows / engines that never captured it must not be guessed at).
test('famLabel: names only a recorded family', () => {
  assert.equal(F.famLabel('4'), 'IPv4');
  assert.equal(F.famLabel('6'), 'IPv6');
  // iperf runs down and up as separate processes, and a dual-stack hostname can
  // land them on DIFFERENT families; the engine stores that as 'mixed' rather
  // than letting one direction speak for the row, and the UI must name it.
  assert.equal(F.famLabel('mixed'), 'IPv4+IPv6');
  assert.equal(F.famLabel(''), '');
  assert.equal(F.famLabel(undefined), '');
  assert.equal(F.famLabel('ipv6'), '', 'only the stored enum, never a lookalike');
});

// 'mixed' alone reads like a single dual-stack transfer, so it - and only it -
// carries an explaining tooltip; the plain families need none.
test('famTitle: explains mixed, and ONLY mixed', () => {
  assert.match(F.famTitle('mixed', 'iperf3'), /different IP famil/i, 'the mixed tooltip says what really happened');
  assert.equal(F.famTitle('4', 'iperf3'), '');
  assert.equal(F.famTitle('6', 'ookla'), '');
  assert.equal(F.famTitle('', 'ookla'), '');
  assert.equal(F.famTitle(undefined, 'ookla'), '');
});

// The two engines earn different sentences. iperf3 runs each direction as its
// own process, so 'mixed' really does mean the directions differed; Ookla
// records one family set across both directions AND every retry, so claiming
// per-direction knowledge there would be a lie the data can't support.
test('famTitle: only iperf3 may claim the directions differed', () => {
  assert.match(F.famTitle('mixed', 'ookla'), /across its directions and any retries/i);
  assert.doesNotMatch(F.famTitle('mixed', 'ookla'), /Download and upload were measured over different/i,
    'an Ookla run cannot claim per-direction families');
  assert.match(F.famTitle('mixed', undefined), /across its directions and any retries/i,
    'unknown engine gets the weaker, always-true wording');
});

// I9: which way the UDP loss/jitter probe sampled. Anything but the closed
// down/up enum (older rows, Ookla, a crafted backup) yields no label at all.
test('udpDirLabel / udpDirTitle: down/up -> path labels, anything else -> nothing', () => {
  assert.equal(F.udpDirLabel('down'), 'download path');
  assert.equal(F.udpDirLabel('up'), 'upload path');
  assert.equal(F.udpDirLabel(''), '');
  assert.equal(F.udpDirLabel(undefined), '');
  assert.equal(F.udpDirTitle({ udp_direction: 'up' }), 'Loss/jitter probe: upload path');
  assert.equal(F.udpDirTitle({}), '', 'no direction -> no tooltip attribute at all');
});

// qualityParts needs lossStr (a brace-less arrow const), so it is compiled with
// its real dependencies rather than through the shared factory.
// pingMeasured rides along for the same reason (it gates the ping readout), and
// isNum - a brace-less arrow const - is injected exactly as the shared factory does.
const qualityParts = new Function('isNum', script.match(/const lossStr = [^;]*;/)[0] + '\n'
  + extract('function udpDirLabel') + '\n' + extract('function pingMeasured') + '\n'
  + extract('function qualityParts')
  + '\nreturn qualityParts;')(v => typeof v === 'number');

test('the tooltip labels loss/jitter with the probed direction ONLY when the sample carries one', () => {
  const parts = qualityParts({ ping_ms: 4.5, jitter_ms: 0.4, packet_loss: 0.5, udp_direction: 'down' });
  assert.ok(parts.includes('probed on the download path'), 'a recorded direction must be spoken: ' + parts);
  assert.ok(qualityParts({ packet_loss: 1.2, udp_direction: 'up' }).includes('probed on the upload path'));
  const bare = qualityParts({ ping_ms: 4.5, jitter_ms: 0.4, packet_loss: 0.5 });
  assert.ok(!bare.some(p => /path/.test(p)), 'no recorded direction -> no label (older rows stay unlabelled)');
  const pingOnly = qualityParts({ ping_ms: 4.5, udp_direction: 'up' });
  assert.ok(!pingOnly.some(p => /path/.test(p)), 'a direction without loss/jitter shown would label nothing the probe measured');
});

// --- ping_ms 0 is "not probed" on EVERY surface, not just the tiles -----------
// A successful iperf3 run with the latency probe off: real bytes both ways, a
// real jitter/loss sample, and ping_ms 0 - the documented sentinel. The tiles,
// the range average and /metrics already drop it; the tooltip, the runs table
// and the quality chart rendered it as a genuine zero-millisecond reading, so
// the same row read "-" in one place and a perfect 0.0 ms an inch away.
const iperfNoPing = { ts: 1770000000, engine: 'iperf3',
  down_mbps: 940.2, up_mbps: 912.7, download_bytes: 5.9e8, upload_bytes: 5.7e8,
  ping_ms: 0, jitter_ms: 0.4, packet_loss: 0, udp_direction: 'down' };

test('a run that moved bytes with no ping probe reads as unmeasured, never 0.0 ms', () => {
  // The run is not empty - both directions really were measured, which is exactly
  // why "the speed is real, so the ping must be too" is the wrong inference.
  assert.equal(F.spMeasured(iperfNoPing, 'down_mbps'), true);
  assert.equal(F.spMeasured(iperfNoPing, 'up_mbps'), true);

  assert.equal(F.pingMeasured(iperfNoPing), false);
  assert.equal(F.pingMeasured({ ping_ms: 0.4 }), true, 'a sub-millisecond LAN ping is a real reading');
  assert.equal(F.pingMeasured({}), false, 'omitempty dropped the field entirely');
  assert.equal(F.pingMeasured({ ping_ms: null }), false);

  // Tooltip: the ping line is omitted, the rest of the Quality line is not.
  const parts = qualityParts(iperfNoPing);
  assert.ok(!parts.some(p => /ping/.test(p)), 'the tooltip claimed a 0.0 ms ping: ' + parts.join(' · '));
  assert.ok(parts.some(p => /jitter/.test(p)) && parts.some(p => /loss/.test(p)),
    'the probe DID measure jitter/loss - those must survive: ' + parts.join(' · '));

  // Tiles and the range average already agreed; assert it so the three cannot drift.
  assert.equal(F.pingText(iperfNoPing.ping_ms), '-');
  assert.equal(F.spdAverages([iperfNoPing]).ping, null);
  assert.equal(F.spdAverages([iperfNoPing]).down, 940.2, 'only the ping is unmeasured');
});

test('the runs table and the quality chart gate ping on the same predicate', () => {
  // Both render from DOM/canvas machinery too heavy to drive here, so assert the
  // shipped source consumes the predicate - the same way the family/direction
  // helpers are pinned above.
  const runs = extract('async function loadRuns');
  assert.match(runs, /pingMeasured\(r\)\?num1\(r\.ping_ms\):'-'/,
    'the runs table prints num1(0) = "0.0" for a run that never probed');
  const q = extract('function drawQualityChart');
  assert.match(q, /const pp=points\.filter\(pingMeasured\);\n\s*const env=pp\.map\(p=>p\.ping_ms/,
    'the jitter envelope must be built from the gated rows, so a 0 ms ping can neither anchor it nor leak in as a placeholder');
  assert.match(q, /points\.filter\(pingMeasured\)/, 'the plotted set still includes the sentinel');
  assert.match(q, /spdLine\(x,pp,X,Y,'ping_ms'/,
    "spdLine's own filter is isNum, which keeps 0 - it must be handed the gated set");
  assert.match(q, /if\(pingMeasured\(p\)\) chartDot/, 'a single 0 ms run still draws a dot at the floor');
  assert.ok(!/isNum\(p\.ping_ms\)/.test(q), 'a bare isNum ping gate is left in the chart');
});

// --- one unprobed run must not take the whole quality chart down with it ------
// The envelope that sets the ping axis used to map every unprobed row to a NaN
// placeholder and then filter with isNum - a typeof check, for which NaN IS a
// number. The placeholder reached Math.max, the ceiling became NaN, every Y
// became NaN, and canvas silently drops NaN coordinates: one iperf3 run with the
// latency probe off blanked the strip for the entire window and printed "NaN" as
// its only axis label, while the Ping tile an inch above read a real number. The
// source-shape test above could not see it, because it never ran the axis math.
// So this drives the REAL drawQualityChart against a context that records every
// label and every path coordinate, the way drawHeatmap and drawXAxis are driven.
function driveQuality(rows, tc = {}) {
  const calls = [];
  const rec = m => (...a) => { calls.push([m, ...a]); };
  const x = { font: '', fillStyle: '', strokeStyle: '', textAlign: 'left', textBaseline: '', lineWidth: 1,
    lineJoin: '', lineCap: '', globalAlpha: 1, lineDashOffset: 0,
    save() {}, restore() {}, setLineDash() {}, translate() {}, rotate() {}, scale() {}, clearRect() {},
    beginPath: rec('beginPath'), closePath: rec('closePath'), moveTo: rec('moveTo'), lineTo: rec('lineTo'),
    arc: rec('arc'), stroke: rec('stroke'), fill: rec('fill'), fillText: rec('fillText') };
  const canvas = { classList: { contains: () => false }, clientWidth: 900, clientHeight: 80, offsetTop: 0 };
  const TC = { xLab: true, yLab: true, yTitle: false, gridOn: true, axis: '#888', grid: '#333',
    jit: '#0f0', ping: '#f00', lw: 1.5, thrPing: false, ...tc };
  const defs = script.match(/const isNum = [^;]*;/)[0] + '\n'
    + extract('function pingMeasured') + '\n' + extract('function spanOne') + '\n' + extract('function xMap') + '\n'
    + extract('function padL') + '\n' + extract('function padR') + '\n' + extract('function spdLine') + '\n'
    + extract('function chartDot') + '\n' + extract('function threshLine') + '\n'
    + script.match(/const axisWorthDrawing = [^;]*;/)[0] + '\n' + extract('const cursorSpan') + '\n'
    + extract('function drawQualityChart');
  // The time axis, the sideways title and the selection cursor are covered
  // elsewhere; the axis owner is pointed at the speed chart so none of them draw
  // here and every recorded coordinate belongs to the ping data.
  new Function('$', 'setupCanvas', 'TC', 'AX_PAD', 'chartThresh', 'drawYTitle', 'spdAxisOwner', 'drawXAxis',
    'cursorX', 'drawCursor', 'emptyHint', 'speedEmptyMsg', 'ROWS',
    'let qPlot = null, qHover = -1;\n' + defs + '\ndrawQualityChart(ROWS);')(
    () => canvas, () => ({ x, w: 900, h: 80 }), TC, 26, { ping: tc.thr || 0 },
    () => {}, () => 'speedChart', () => {}, () => null, () => {}, () => {}, () => '', rows);
  const coords = calls.filter(c => c[0] === 'moveTo' || c[0] === 'lineTo' || c[0] === 'arc');
  return { calls, coords, labels: calls.filter(c => c[0] === 'fillText').map(c => c[1]),
    nan: coords.filter(c => c.slice(1).some(v => Number.isNaN(v))) };
}

test('one run with no ping probe cannot blank the quality chart or print a NaN axis', () => {
  const probed = [{ ts: 1770000000, ping_ms: 20, jitter_ms: 2 }, { ts: 1770007200, ping_ms: 25, jitter_ms: 3 }];
  const withGap = [probed[0], { ...iperfNoPing, ts: 1770003600 }, probed[1]];
  const r = driveQuality(withGap);
  assert.deepEqual(r.nan, [], 'NaN coordinates reached the canvas, which drops them without a word');
  // The ceiling is the largest ping+jitter (28) with 20% headroom, labelled at half height.
  assert.deepEqual(r.labels, ['17'], 'the one axis label must scale to the PROBED pings');
  // Three evenly spread runs sit at x=40, 465 and 890; the unprobed middle one may
  // leave nothing on the chart.
  assert.ok(!r.coords.some(c => Math.round(c[1]) === 465),
    'the unprobed run put a point on the chart: ' + JSON.stringify(r.coords));
  // And the two probed runs land on the same two x positions with or without it,
  // so the drawing must be identical: an unprobed run contributes nothing at all.
  assert.deepEqual(r.calls, driveQuality(probed).calls, 'an unprobed run changed what was drawn for the probed ones');
  // Without jitter the envelope is the bare ping: 25 * 1.2 / 2.
  assert.deepEqual(driveQuality([{ ts: 1, ping_ms: 20 }, { ts: 2, ping_ms: 0 }, { ts: 3, ping_ms: 25 }]).labels, ['15']);
  // The max-ping threshold rides the same axis, so it can only draw once the axis is finite.
  const t = driveQuality(withGap, { thrPing: true, thr: 25 });
  assert.deepEqual(t.nan, []);
  assert.equal(t.coords.length, r.coords.length + 2, 'the ping threshold line did not draw');
});

test('a window where nothing probed ping draws an empty strip on the floor axis, not NaN', () => {
  const r = driveQuality([{ ...iperfNoPing, ts: 1770000000 }, { ...iperfNoPing, ts: 1770003600 }]);
  assert.deepEqual(r.nan, []);
  assert.deepEqual(r.labels, ['6'], 'the 10 ms floor with headroom, halved - there is nothing else to scale to');
  // Only the mid gridline: no band, no line, no dot for runs that never probed.
  assert.equal(r.coords.length, 2, 'something was plotted for runs that never probed: ' + JSON.stringify(r.coords));
});

// The helpers must actually be consumed where runs are detailed, or the labels
// exist only in tests.
test('the run tooltip and the runs table consume the family/direction helpers', () => {
  const tip = extract('function runTip');
  assert.match(tip, /famLabel\(p\.ip_family\)/, 'the tooltip must name the measured family');
  assert.match(tip, /qualityParts\(p\)/, 'the tooltip quality line must ride the labelled builder');
  const runs = extract('async function loadRuns');
  assert.match(runs, /famLabel\(r\.ip_family\)/, 'the runs table must name the measured family');
  assert.match(runs, /famTitle\(r\.ip_family,\s*engOf\(r\)\)/, 'a mixed row must carry the explaining tooltip, scoped to its engine');
  assert.match(runs, /udpDirTitle\(r\)/, 'the loss/jitter cells must carry the probe-direction tooltip');
  const tiles = extract('function setSpeedTiles');
  assert.match(tiles, /udpDirLabel\(sp\.udp_direction\)/, 'the jitter/loss tiles must carry the probe-direction tooltip');
});

// I8: a bridged container cannot read the host's allowed-congestion list
// (/proc/sys/net/ipv4/tcp_allowed_congestion_control is init-netns-only), so an
// empty suggestions list there gets an explanation. Natively an empty list is a
// real answer, a populated list needs no hint, and an older daemon that never
// sends the containerized flag must not hint either.
test('congestion hint: exactly the empty-list-inside-a-container state', () => {
  assert.equal(F.congestionContainerHint([], true), true);
  assert.equal(F.congestionContainerHint(undefined, true), true);
  assert.equal(F.congestionContainerHint(['cubic', 'bbr'], true), false);
  assert.equal(F.congestionContainerHint([], false), false);
  assert.equal(F.congestionContainerHint([], undefined), false, 'absent flag must mean no hint, not truthy-by-accident');
});

test('the congestion hint has a note element and repaints with the engine UI', () => {
  assert.match(html, /id="congestionContainerNote"/, 'hint element missing from the markup');
  assert.match(extract('function updateEngineUI'), /updateCongestionHint\(\)/, 'engine changes must repaint the hint');
  assert.match(extract('function updateCongestionHint'), /congestionContainerHint\(congestionAlgosList, iperfInContainer\)/,
    'the DOM toggle must ride the tested predicate');
});

// I1: inside a BRIDGED container 127.0.0.1/localhost is the CONTAINER itself,
// so a loopback iperf3 target dials itself and gets "connection refused" with
// no explanation. The host must be judged with the port split off first.
test('loopbackHost: 127/8, ::1 and localhost in every host:port shape', () => {
  for (const a of ['localhost', 'LOCALHOST:5201', '127.0.0.1', '127.0.0.1:5201', '127.255.0.7', '[::1]', '[::1]:5201', '::1'])
    assert.equal(F.loopbackHost(a), true, a + ' must read as loopback');
  for (const a of ['192.168.1.10:5201', 'host.docker.internal', 'iperf.example:5201', '[2001:db8::1]:5201', '2001:db8::1', '127.example.com', 'mylocalhost', ''])
    assert.equal(F.loopbackHost(a), false, a + ' must NOT read as loopback');
});

// iperfLoopbackTrap reads the page globals, so it is compiled with injected ones.
function driveLoopbackTrap(servers, bridged) {
  return new Function('iperfServers', 'iperfBridged',
    extract('function loopbackHost') + '\n' + extract('function iperfLoopbackTrap')
    + '\nreturn iperfLoopbackTrap;')(servers, bridged)();
}

test('the loopback trap fires only in a BRIDGED container, skips deleted rows, and warns without blocking Save', () => {
  const lo = { addr: '127.0.0.1:5201', label: '' };
  assert.ok(driveLoopbackTrap([lo], true), 'loopback + bridged container = trap');
  assert.equal(driveLoopbackTrap([lo], false), null,
    'not bridged (native OR host-network container, where localhost IS the host) - a loopback target is legitimate');
  assert.equal(driveLoopbackTrap([{ ...lo, _del: true }], true), null, 'a row being deleted is not a trap');
  assert.equal(driveLoopbackTrap([{ addr: 'lan.box:5201' }], true), null);
  assert.match(html, /id="iperfLoopbackWarn"/, 'the warn bubble markup must exist');
  assert.match(extract('function renderIperfServers'), /updateIperfLoopbackWarn\(\)/,
    'the live bubble must follow every list change');
  // Save-time: the warning is spoken AFTER the successful POST - the save is
  // never gated on it (a loopback target must still save).
  const save = script.slice(script.indexOf("$('saveSettings').addEventListener"));
  const post = save.indexOf("fetch('api/settings'");
  const trap = save.indexOf('iperfLoopbackTrap()');
  assert.ok(post >= 0 && trap > post, 'the loopback check must sit in the success path, not block the save');
});

// The trap itself asks only "bridged container + a loopback server in the list",
// which is the right question for the drawer: its bubble sits on the iperf3 tab
// beside the list it describes, so the reader has the context. The post-save
// TOAST has no such context - it fires on every save - so it alone must consult
// the engine: an install running Ookla, with an iperf3 server still sitting in
// the saved list (added while trying iperf3, or kept for later), used to be told
// on every single save that its iperf3 server would refuse connections - about
// an engine that never runs.
test('the post-save loopback toast is gated on iperf3 actually being the engine', () => {
  const save = script.slice(script.indexOf("$('saveSettings').addEventListener"));
  const j = save.indexOf('const lb=');
  assert.ok(j > 0, 'the save path must still compute the loopback trap');
  const guard = save.slice(j, save.indexOf(';', j));
  assert.match(guard, /setSpeedEngine/,
    'the toast fires without consulting the engine, so an Ookla install with a leftover iperf3 server ' +
    'is warned about iperf3 on every save - the drawer bubble has the iperf3 tab around it for context; ' +
    'the toast has nothing');
});

// M5: the trap must key on the settings payload's BRIDGED flag, never on the
// broader containerized one - in a host-network container the containerized
// flag is true but localhost IS the host, so keying on it warned about (and
// after a save, toasted about) a configuration that works. The congestion-empty
// hint is the opposite case and stays on containerized: the sysctl is readable
// under host networking, so its list is populated there and the hint never
// shows wrongly.
test('bridged vs containerized: each hint keys on its own flag', () => {
  const trapSrc = extract('function iperfLoopbackTrap');
  assert.match(trapSrc, /iperfBridged/, 'the trap must read the bridged flag');
  assert.doesNotMatch(trapSrc, /iperfInContainer/, 'the trap must not key on merely-containerized');
  assert.match(extract('function applySettings'), /iperfBridged\s*=\s*s\.bridged === true/,
    'applySettings must wire iperfBridged from the settings payload\'s bridged flag');
  assert.match(extract('function updateCongestionHint'), /iperfInContainer/,
    'the congestion hint stays keyed on containerized');
  // The bubble and the post-save toast both name the failing setup precisely.
  assert.match(html.match(/id="iperfLoopbackWarn"[^]*?<\/div>/)[0], /bridged container/,
    'the warn bubble must say BRIDGED container, not just container');
});

// M4: the old access model let a bridged container bypass local-only, and the
// Access tab carried a "Local-only cannot be enforced in this container" bubble
// for it. Local-only is enforced for everyone now (a container opts into
// network reach with -access network at start), so that bubble is a false
// claim and must be gone.
test('the old cannot-enforce-local-only-in-a-container bubble is gone', () => {
  assert.doesNotMatch(html, /localOnlyContainerNote/, 'dead old-access-model bubble still present');
  assert.doesNotMatch(html, /cannot be enforced in this container/i, 'old-access-model wording still present');
});

// A roving-tabindex radiogroup puts focus on the CHECKED option, and the checked
// Quick Setup segment is filled with --accent. An --accent focus ring on it is
// invisible, so the keyboard indicator disappeared on the one element that had
// to show it. --on-accent is the token picked for contrast against that fill.
test('the checked Quick Setup segment has a focus ring you can actually see', () => {
  const base = /\.qs-seg b:focus-visible\{([^}]*)\}/.exec(html);
  assert.ok(base, 'the segments declare a focus-visible ring');
  const onFill = /\.qs-seg b\.on\{([^}]*)\}/.exec(html);
  assert.ok(onFill, 'the checked segment declares its fill');
  assert.match(onFill[1], /background:var\(--accent\)/, 'the checked segment is filled with --accent');

  const checkedRing = /\.qs-seg b\.on:focus-visible\{([^}]*)\}/.exec(html);
  assert.ok(checkedRing, 'the CHECKED segment needs its own focus-ring colour, or the ring is accent-on-accent');
  assert.match(checkedRing[1], /outline-color:var\(--on-accent\)/,
    'the checked segment\'s ring must use the token chosen to contrast with the accent fill');
});

// The <html> element carries the resting theme in the markup, so a theme block
// wins from the very first style resolution - and nearly every one of them points
// --logo-ping (and on Cyber and Slate --logo-ul too) at --theme-accent, which no
// rule in this stylesheet declares: setTheme writes it, and the script is the last
// thing in the body. Until it runs there is nothing to substitute, `fill` is
// invalid at computed-value time and the half paints BLACK - measured on a
// throttled first paint. The radar icon beside it has carried fallbacks for
// exactly this reason all along; the wordmark had none. Retro was the resting theme
// then. With Dark resting the first frame no longer needs the wordmark's fallbacks;
// they guard the day the resting theme changes again.
test('the wordmark falls back to its own SVG colours before setTheme runs', () => {
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.doesNotMatch(css, /--theme-accent2?\s*:/,
    'if the stylesheet ever declares --theme-accent itself, this whole hazard is gone and so is the need for the fallbacks');
  const routed = [...css.matchAll(/--logo-(?:ping|ul):var\(--theme-accent2?\)/g)];
  assert.ok(routed.length >= 5, 'the themes still route the wordmark through the JS-only accent');

  const ping = /\.logo path\[fill="#8B5CF6"\]\{([^}]*)\}/.exec(css);
  const ul = /\.logo path\[fill="#6B8EF5"\]\{([^}]*)\}/.exec(css);
  assert.ok(ping && ul, 'the wordmark halves are still painted from the tokens');
  assert.match(ping[1], /fill:var\(--logo-ping,#8B5CF6\)/,
    '"Ping" needs the baked-in SVG colour as its fallback or it paints black on the first frame');
  assert.match(ul[1], /fill:var\(--logo-ul,#6B8EF5\)/,
    '"ularity" needs one too - Cyber and Slate route it through --theme-accent as well');
});

// .tabbar scrolls sideways when the tabs outrun it, which makes it clip
// vertically as well, and a .tab fills its full height. The shared ring is drawn
// 2px OUTSIDE the box, so its top and bottom edges are cut away and a focused tab
// shows two bare vertical bars. The negative offset is the same trick .qs-seg b,
// .fp-btn and .ipl-add already use.
test('a focused settings tab draws its ring inside the clipping tab bar', () => {
  const shared = /\n {2}:focus-visible\{([^}]*)\}/.exec(html);
  assert.ok(shared, 'the shared focus ring is still there');
  assert.match(shared[1], /outline-offset:2px/, 'the shared ring is drawn outside the box - which is the half that gets clipped');
  const bar = /\n {2}\.tabbar\{([^}]*)\}/.exec(html);
  assert.match(bar[1], /overflow-y:hidden/, 'the tab bar still clips vertically');
  assert.doesNotMatch(bar[1], /padding[^;]*:[^;]*\d/, 'the bar still has no vertical padding to hold an outset ring');
  const ring = /\n {2}\.tab:focus-visible\{([^}]*)\}/.exec(html);
  assert.ok(ring, 'a focused tab needs its own offset or the bar cuts the ring down to two bars');
  assert.match(ring[1], /outline-offset:-2px/, 'the ring has to be drawn inside the tab');
});

// Same clipping, one panel down: .targets is overflow-x:auto (which computes
// overflow-y to auto too) and .targets .pill is exactly as tall as the strip. The
// outset ring lost its top and bottom edges on every pill, and its left edge as
// well on the first one at scrollLeft 0 - a single amber bar as the only sign of
// where the keyboard was.
test('a focused anchor pill draws its ring inside the scrolling strip', () => {
  const strip = /\n {2}\.targets\{([^}]*)\}/.exec(html);
  assert.match(strip[1], /overflow-x:auto/, 'the anchor strip still scrolls, so it still clips');
  assert.match(strip[1], /padding-bottom:0/, 'the strip still has no vertical padding to hold an outset ring');
  const pill = /\n {2}\.targets \.pill\{([^}]*)\}/.exec(html);
  assert.match(pill[1], /height:24px/, 'the pills still fill the strip exactly');
  const ring = /\n {2}\.targets \.pill:focus-visible\{([^}]*)\}/.exec(html);
  assert.ok(ring, 'the pills need their own offset or the strip clips the ring away');
  assert.match(ring[1], /outline-offset:-2px/, 'the ring has to be drawn inside the pill');
});

// The (i) icons wear a --line2 ring, which reads on the dark grounds but all but
// vanishes on a pale one, so the light themes swap it for the darker --muted.
// Parchment is a light theme too and was left out of that selector, leaving its
// ring at 1.93:1 on the cream panel - there, but you have to hunt for it. Themes
// are matched by their own color-scheme here rather than by name, so a light
// theme added later cannot quietly miss the swap the same way.
test('every light theme gets the darker (i) help-icon ring', () => {
  const readVars = block => Object.fromEntries(
    [...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map(m => [m[1], m[2]]));
  const base = readVars(html.match(/:root\{([\s\S]*?)\n {2}\}/)[1]);
  const themes = {};
  for (const m of html.matchAll(/html\[data-theme="([a-z]+)"\]\{([^}]*)\}/g)) {
    const t = themes[m[1]] || (themes[m[1]] = { vars: {}, light: false });
    Object.assign(t.vars, readVars(m[2]));
    if (/color-scheme:\s*light/.test(m[2])) t.light = true;
  }
  const lightThemes = Object.keys(themes).filter(n => themes[n].light).sort();
  assert.deepEqual(lightThemes, ['light', 'parchment'], 'the set of light themes changed - the (i) ring rule has to keep up');

  const rule = /:is\(([^)]*)\) \.info\{([^}]*)\}/.exec(html);
  assert.ok(rule, 'the light-theme (i) ring rule is still there');
  assert.match(rule[2], /border-color:var\(--muted\)/, 'the light ring is the darker --muted, not --line2');
  // That resting rule out-specifies the plain .info:hover/:focus, so the accent
  // ring is re-asserted for the same themes - miss one and its (i) stops
  // reacting to the pointer and to the keyboard alike.
  const lit = /\n {2}([^{}]*\.info:focus)\{border-color:var\(--accent\);\}/.exec(html);
  assert.ok(lit, 'the light themes still re-assert the accent ring on hover and focus');
  // The pointer and the keyboard are two selectors sharing one declaration, so
  // read them apart: a theme named in the :focus half says nothing about the
  // :hover half, and either one on its own is enough to make the whole list look
  // covered. The alternation steps over the commas INSIDE :is(), so the split
  // falls only on the commas that divide one selector from the next.
  const half = {};
  for (const state of ['hover', 'focus']) {
    const m = new RegExp(`(?:^|,)((?:[^,(]|\\([^()]*\\))*)\\.info:${state}`).exec(lit[1]);
    assert.ok(m, `the light themes still re-assert the accent ring on :${state}`);
    half[state] = m[1];
  }
  for (const name of lightThemes) {
    const v = { ...base, ...themes[name].vars };
    assert.ok(rule[1].includes(`html[data-theme="${name}"]`),
      `${name} is a light theme and needs the darker (i) ring`);
    for (const state of ['hover', 'focus'])
      assert.ok(half[state].includes(`html[data-theme="${name}"]`),
        `${name}'s resting ring outranks .info:${state}, so that selector has to name ${name} too`);
    assert.ok(contrast(v.line2, v.panel) < 3,
      `${name}'s default ring is already ${contrast(v.line2, v.panel).toFixed(2)}:1 - this rule would have nothing to fix`);
    assert.ok(contrast(v.muted, v.panel) >= 3,
      `${name}'s (i) ring is only ${contrast(v.muted, v.panel).toFixed(2)}:1 against its panel`);
  }
});

// The selected row in the uptime/data popovers was tinted with 16% of the accent
// under text in --fg. That reads in eight themes and not in Solarized, whose --fg
// is under 4.5:1 against the popover ground for EVERY row before the tint lifts
// that ground further (3.4:1 on it) - and no text token gets a tinted row to
// 4.5:1 in every theme. Solid accent under --on-accent does: it is the pairing
// every "on" chip already uses, and the one each theme keeps readable on purpose.
test('the selected row in the status popovers reads in every theme', () => {
  const readVars = block => Object.fromEntries(
    [...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map(m => [m[1], m[2]]));
  const base = readVars(html.match(/:root\{([\s\S]*?)\n {2}\}/)[1]);
  const themes = { default: base };
  for (const m of html.matchAll(/html\[data-theme="([a-z]+)"\]\{([^}]*)\}/g))
    themes[m[1]] = { ...base, ...(themes[m[1]] || {}), ...readVars(m[2]) };
  assert.ok(Object.keys(themes).length >= 9, 'test set-up: every theme block found');

  const ground = /\.data-pop \.row\.sel\{([^}]*)\}/.exec(html);
  const text = /\.data-pop \.row\.sel \.k,\.data-pop \.row\.sel \.v\{([^}]*)\}/.exec(html);
  assert.ok(ground && text, 'the selected row still declares a ground and a text colour');
  assert.match(ground[1], /^background:var\(--accent\);$/,
    'the selected row went back to a tint over the popover panel, which no text token reads on in Solarized');
  assert.match(text[1], /color:var\(--on-accent\)/,
    'text on a solid accent has to be the colour each theme picked to go on its accent');
  assert.match(text[1], /font-weight:600/, 'the selected row carries the weight the total row uses');

  const failures = [];
  for (const [name, v] of Object.entries(themes)) {
    const got = contrast(v['on-accent'], v.accent);
    if (got < 4.5) failures.push(`${name}: --on-accent on --accent at ${got.toFixed(2)}:1, under AA for 12.5px text`);
  }
  assert.deepEqual(failures, [], `the popovers' selected row:\n  ${failures.join('\n  ')}`);
});

// --- the marked fetch, and the three downloads that exist because of it ---
//
// Every request the SPA issues THROUGH THE WRAPPER carries `X-Pingularity-UI: 1`,
// and the daemon reads it as "this caller is the dashboard, not curl". Through the
// wrapper is the accurate scope, and the exception is deliberate: the login POST
// goes out via `_fetch`, the raw handle captured before the wrapper is installed,
// so it is NOT marked (index.html says so where it does it). That is harmless
// because /api/auth/login is authExempt and neither writer of `WWW-Authenticate`
// sits on the login path - but it means this file's tests bound the wrapper, not
// the set of call sites. A second `_fetch` caller would be equally unmarked and
// equally invisible here. Verified consumers, both of them
// on the 401 path: the session guard in internal/web/auth.go, and the Quick Setup
// dismiss branch in internal/web/web.go. Each one withholds the
// `WWW-Authenticate: Basic` response header when the request carries the marker.
// Unmarked, the daemon offers Basic to the browser instead, and a same-origin
// fetch answered 401+Basic raises the browser's NATIVE credentials dialog on top
// of the SPA's own login overlay - once per API poll, and the status poll alone
// runs every 3 seconds. Suppressing the challenge never weakens the auth check
// itself; curl/wget/Prometheus never send the marker and still get their Basic
// challenge, which is why the discriminator has to be a REQUEST header.
//
// That last point is the whole reason the log, backup-export and speed-runs-CSV
// downloads were converted from <a href> links to fetch: a navigation cannot send
// a request header, so a plain link is unmarkable by construction - middle-click
// and "save link as" would bypass the marker and draw the browser's Basic prompt
// on an expired session.

// A bare indexOf into an 8000-line file can quietly land on a second occurrence
// and compile the wrong code, which looks exactly like a test that fails to
// discriminate. Every anchor below is pinned to exactly one match first.
// `what` names what the anchor holds, because two of them are not downloads at
// all: they are the global fetch binding itself. Reporting "the download it
// drives has gone somewhere untested" when someone breaks `.bind(window)` points
// the reader at the wrong end of the page - that change takes the WHOLE dashboard
// down, not one button.
function soleAnchor(anchor, what = 'whatever it anchors is no longer under test') {
  const n = script.split(anchor).length - 1;
  assert.equal(n, 1,
    `expected exactly one \`${anchor}\` in the page script, found ${n} - if it is 0 the shipped ` +
    `code no longer has this call site, and ${what}`);
  return anchor;
}

// downloadVia is the one definition here that `extract` cannot lift: its
// Content-Disposition regex literal, /filename="?([^"';]+)"?/i, holds a lone
// apostrophe inside the character class, and the brace-walker reads that as the
// start of a string literal - from there the quote parity is inverted and it
// walks straight past the closing brace into the next function. So this one is
// taken as the slice between two pinned anchors instead.
function sliceBetween(from, to) {
  const i = script.indexOf(soleAnchor(from)), j = script.indexOf(soleAnchor(to));
  assert.ok(i >= 0 && j > i, `\`${from}\` must still sit before \`${to}\` in the page script`);
  return script.slice(i, j);
}

// Compile the REAL wrapper, the REAL downloadVia and the REAL click handlers of
// all three downloads together, behind a raw fetch stub that records what the
// network actually saw. Nothing here re-implements the marking: `_fetch` binds off
// the injected window (so the stub stands in for the browser's own fetch), the
// page then overwrites window.fetch with the wrapper, and the requests recorded by
// the stub are whatever the shipped wrapper chose to send.
function driveDownloads({ status = 200 } = {}) {
  const seen = [];
  const rawFetch = async (url, init) => {
    seen.push({ url: String(url), headers: new Headers((init && init.headers) || undefined) });
    // Sampled on the wire: the spinner has to be up WHILE the export is fetching,
    // which is the only window a stuck-looking button would be observed in.
    if (els.exportBtn) out.busyOnWire = els.exportBtn.classes.has('busy');
    return {
      ok: status >= 200 && status < 300, status,
      headers: new Headers({ 'Content-Disposition': 'attachment; filename="from-server.txt"' }),
      blob: async () => ({ size: 12 }),
    };
  };
  // downloadVia hands the buffered bytes to the browser through a throwaway blob
  // anchor, so record every anchor it makes - that is how we can tell a blob
  // handoff from a navigation to the API url.
  const anchors = [];
  const doc = {
    body: { appendChild() {} },
    // listeners: downloadVia muzzles the anchor's own click so the handoff does not
    // read as the reader clicking on the page (see the download-trigger test).
    createElement: () => { const a = { clicked: false, listeners: [], click() { this.clicked = true; }, remove() {},
      addEventListener(ev) { this.listeners.push(ev); } }; anchors.push(a); return a; },
  };
  const els = {}, handlers = {};
  const out = { busyOnWire: null };
  const $ = id => els[id] || (els[id] = (() => {
    const classes = new Set();
    return {
      textContent: '', classes, disabled: false,
      addEventListener: (ev, fn) => { handlers[id + ':' + ev] = fn; },
      classList: { toggle: (c, on) => { on ? classes.add(c) : classes.delete(c); },
        add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
      setAttribute() {}, removeAttribute() {},
    };
  })());
  Object.assign(out, { seen, anchors, handlers, els, flashed: [], loginShown: 0 });
  const src =
    soleAnchor('const _fetch=window.fetch.bind(window);',
      'the raw pre-wrapper handle the login POST uses is gone, and the page has no unmarked escape hatch') + '\n' +
    extract(soleAnchor('window.fetch=async(...a)=>',
      'nothing is installing the marked wrapper, so no request carries the header')) + '\n' +
    // In the browser that assignment IS the rebinding of the global every bare
    // `fetch(...)` in the page resolves to. A `new Function` body has its own
    // scope, so the two are tied together by hand here - downloadVia below still
    // calls a bare `fetch`, exactly as it ships, and reaches the wrapper only
    // because the wrapper is what window.fetch now holds.
    //
    // MODELLING LIMIT, since a harness that looks this faithful invites more
    // trust than it has earned: these two statements are emitted in a FIXED
    // order, not in the order index.html happens to put them. Swap them in the
    // page - capture `_fetch` after the wrapper is installed - and the real
    // browser recurses on the first request until the stack blows, while this
    // harness reproduces the working order and notices nothing. The order is
    // load-bearing and nothing here pins it.
    'const fetch=window.fetch;\n' +
    script.match(/const downloadCapBytes = [^;]*;/)[0] + '\n' +
    sliceBetween('async function downloadVia(', "$('exportBtn').addEventListener('click'") + '\n' +
    extract('function btnBusy(') + '\n' +
    extract(soleAnchor("$('exportBtn').addEventListener('click'")) + ');\n' +
    extract(soleAnchor("$('logDownload').addEventListener('click'")) + ');\n' +
    extract(soleAnchor("$('csvDownload').addEventListener('click'")) + ');\n' +
    'return window.fetch;';
  // setTimeout is stubbed rather than borrowed: downloadVia schedules the blob
  // revoke a minute out, and a real timer would hold the test process open for
  // that whole minute after the assertions have finished.
  out.markedFetch = new Function('window', '$', 'document', 'URL', 'setTimeout',
    'getCats', 'flashStatus', 'showLogin', 'logMasked', src)(
      { fetch: rawFetch }, $, doc,
      { createObjectURL: () => 'blob:pingularity/stub', revokeObjectURL() {} },
      () => {}, () => ['pings'], m => out.flashed.push(m), () => { out.loginShown++; }, true);
  return out;
}

// The swap is half JS and half stylesheet: the class the handlers toggle does
// nothing on its own. These pin the two rules that carry the meaning, and the
// one that keeps the button from resizing under the operator.
test('the busy class actually hides the label and shows the spinner', () => {
  const rule = sel => {
    const m = html.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}'));
    assert.ok(m, `${sel} is not in the stylesheet, so the busy state renders as nothing at all`);
    return m[1];
  };
  assert.match(rule('.btn.busy .btn-lbl'), /visibility:hidden/,
    'the label has to stay in the layout while it is hidden - display:none would shrink the button ' +
    'mid-click and shift the row under the pointer');
  assert.match(rule('.btn.busy .btn-busy'), /display:block/,
    'the spinner is display:none by default, so without this the busy button shows nothing at all');
  assert.match(rule('.btn .btn-busy'), /display:none/,
    'an idle button must not show a spinner beside its label');
});

// A default export is the whole database and can take a while to build, during
// which downloadVia shows nothing at all - no progress, no message. Without the
// swap the button looks untouched and invites a second click that starts the
// whole export again.
test('export swaps its label for a spinner while the file is being fetched, and puts it back', async () => {
  const d = driveDownloads();
  await d.handlers['exportBtn:click']({ preventDefault() {} });
  assert.equal(d.busyOnWire, true,
    'the export button looked idle while the server was building the file, so a second click starts a second export');
  assert.equal(d.els.exportBtn.classes.has('busy'), false,
    'and the label has to come back once the file is handed over');
  assert.equal(d.els.exportBtn.disabled, false, 'a finished export must leave a usable button');
});

test('requests through the fetch wrapper are marked, or the browser stacks its own password box on top of the login overlay', async () => {
  const d = driveDownloads();
  await d.markedFetch('api/status');
  assert.equal(d.seen[0].headers.get('X-Pingularity-UI'), '1',
    'a plain GET went out unmarked - the daemon then answers a 401 with a Basic challenge and the ' +
    'browser raises its own credentials dialog over the SPA login overlay, once per poll');
  await d.markedFetch('api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(d.seen[1].headers.get('X-Pingularity-UI'), '1',
    'a request that brings its own headers went out unmarked - saving settings would draw the native prompt');
  assert.equal(d.seen[1].headers.get('Content-Type'), 'application/json',
    "the caller's own headers must survive the marking, or every POST body is refused as the wrong type");
  // The other half of the same bargain: the SPA suppresses the browser's prompt
  // because it raises its own. If a 401 stopped doing that, an expired session
  // would look like a dashboard that has simply stopped updating.
  const expired = driveDownloads({ status: 401 });
  await expired.markedFetch('api/status');
  assert.equal(expired.loginShown, 1, 'a 401 must raise the SPA login overlay, since the native prompt is suppressed');
});

test('the log, backup and CSV downloads all go out marked, so an expired session gets the SPA login', async () => {
  for (const [id, url] of [['exportBtn', 'api/export'], ['logDownload', 'api/logs'], ['csvDownload', 'api/speed/runs.csv']]) {
    const d = driveDownloads();
    const click = d.handlers[id + ':click'];
    assert.ok(click, `#${id} has no click handler, so whatever downloads now is not the marked fetch`);
    await click({ preventDefault() {} });
    assert.equal(d.seen.length, 1,
      `#${id} put ${d.seen.length} requests on the wire instead of 1 - if it is 0 the download became a ` +
      'navigation, which cannot carry X-Pingularity-UI and draws the browser password box on an expired session');
    assert.ok(d.seen[0].url.startsWith(url), `#${id} requested ${d.seen[0].url}, expected ${url}`);
    assert.equal(d.seen[0].headers.get('X-Pingularity-UI'), '1',
      `#${id} fetched ${url} unmarked - on an expired session the daemon offers Basic and the browser ` +
      'raises its own credentials dialog instead of the SPA login overlay');
    // The anchor it does build points at a blob, not at the API url: that is what
    // makes it a handoff of already-fetched bytes rather than a fresh, unmarked
    // GET performed by the browser's navigation machinery.
    assert.equal(d.anchors.length, 1, `#${id} must hand the file over through exactly one throwaway anchor`);
    assert.equal(d.anchors[0].clicked, true, `#${id} built an anchor but never clicked it, so nothing is saved`);
    assert.ok(String(d.anchors[0].href).startsWith('blob:'),
      `#${id} pointed its anchor at ${d.anchors[0].href} - an api url there is a second, unmarked GET`);
    assert.equal(d.anchors[0].download, 'from-server.txt',
      `#${id} must take the filename the server sent in Content-Disposition`);
  }
});

// The two log/CSV controls are already pinned as href-less native buttons above.
// The Export control is the third download and had no such pin: driving its click
// handler proves what the button does, but not that the markup has not ALSO
// sprouted a link beside it, so that one claim is made against the source.
test('the backup export is a button, never a link that would download unmarked', () => {
  assert.match(html, /<button[^>]*id="exportBtn"[^>]*type="button"/, 'export is a native button');
  assert.doesNotMatch(html, /<a[^>]*id="exportBtn"/, 'no anchor faking the export button');
  assert.doesNotMatch(html, /href="api\/export/, 'nothing in the page navigates to api/export - a navigation goes out unmarked');
});

// Locked-out recovery. Inside a container "the host" is the wrong machine: the
// CLI lives in the image and the database on the volume, so a host shell either
// has no `pingularity` at all or opens some other (empty) database, reports
// success, and leaves the login that locked the operator out exactly where it
// was. The README's Docker section gives the real recipe - a one-off container
// sharing the volume, then a restart, because the running daemon caches settings
// in memory - and both of the page's instructions have to say that instead.
//
// The two strings below are pulled out of the SHIPPED markup rather than typed
// out here, so rewording either one without teaching the rewrite about it fails
// these tests instead of quietly shipping a container branch that does nothing.
// Pulled at MODULE scope, so a miss here throws before any test registers and the
// whole file reports one unnamed TypeError instead of a failure that names what
// moved. mustExtract turns that into a message, and the assertion below turns it
// into a failing TEST rather than a dead run - a rename in the markup should cost
// one red test, not the other 195.
function mustExtract(re, what) {
  const m = html.match(re);
  if (!m) throw new Error('could not find ' + what + ' in index.html - it was renamed or restructured, so the ' +
    'password-reset tests below are no longer reading the shipped markup');
  return m[1];
}
let pageLoginTip = '', pagePwTip = '', resetMarkupErr = null;
try {
  pageLoginTip = mustExtract(/id="loginResetInfo"[^>]*data-tip="([^"]*reset-auth[^"]*)"/, 'the login-overlay reset tooltip');
  pagePwTip = mustExtract(/data-tip="([^"]*Forgot it\? Run pingularity reset-auth[^"]*)"/, 'the password tooltip');
} catch (e) {
  resetMarkupErr = e;
}

test('the password-reset markup these tests read is still present', () => {
  assert.equal(resetMarkupErr, null, String(resetMarkupErr && resetMarkupErr.message));
});

test('the password-reset instructions send a container operator into the container, not to the host', () => {
  const resetAuthText = new Function(extract('function resetAuthText') + '\nreturn resetAuthText;')();
  for (const [what, s] of [['the login-overlay tooltip', pageLoginTip], ['the password tooltip', pagePwTip]]) {
    assert.match(s, /pingularity reset-auth/, what + ' must still name the recovery command');
    assert.equal(resetAuthText(s, false), s, what + ' must keep its wording word-for-word on a native host');
    assert.equal(resetAuthText(s, undefined), s,
      what + ': an older daemon sends no containerized flag, and a guess must not send a native operator into a container');
    const c = resetAuthText(s, true);
    assert.notEqual(c, s,
      what + ' came back unchanged for a container - the rewrite no longer matches the string the page ships, so the advice is still "the host"');
    assert.doesNotMatch(c, /on the host/, what + ' still points at the host, which in a container is the wrong machine');
    assert.match(c, /one-off container sharing the volume/, what + " must give the README's container recipe");
    assert.match(c, /restart/, what + ' must say to restart, or the reset lands and the running daemon keeps asking for the old password');
  }
});

// updateResetAuthHint reads the page globals and writes to two elements, so it is
// compiled with an injected `$` and containerized flag, and driven against fakes
// carrying the real shipped strings.
function resetHintHarness() {
  const els = {
    pwInfo: { dataset: { tip: pagePwTip }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
    loginResetInfo: { dataset: { tip: pageLoginTip }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
  };
  const src = extract('function resetAuthText') + '\n' + extract('function updateResetAuthHint');
  const repaint = new Function('$',
    'return function(iperfInContainer){ ' + src + '\nreturn updateResetAuthHint(); };')(id => els[id] || null);
  return { els, repaint };
}

test('both password-reset instructions turn container-aware together, screen readers included', () => {
  const native = resetHintHarness();
  native.repaint(false);
  assert.equal(native.els.loginResetInfo.dataset.tip, pageLoginTip, 'a native host must see today’s login tooltip untouched');
  assert.equal(native.els.pwInfo.dataset.tip, pagePwTip, 'a native host must see today’s tooltip untouched');

  const h = resetHintHarness();
  h.repaint(true);
  assert.match(h.els.loginResetInfo.dataset.tip, /one-off container sharing the volume/, 'the login-overlay tooltip stayed host-only in a container - the one copy a locked-out operator can reach');
  assert.match(h.els.pwInfo.dataset.tip, /one-off container sharing the volume/, 'the password tooltip stayed host-only in a container');
  // labelInfoBubbles copies data-tip into aria-label ONCE at startup and skips
  // bubbles that already have one, so without rewriting the label here a screen
  // reader would keep reading the host-only instruction no matter what the
  // sighted tooltip says.
  assert.match(h.els.pwInfo.attrs['aria-label'] || '', /one-off container sharing the volume/,
    'the tooltip’s accessible name still tells a screen-reader user to run it on the host');

  // applySettings runs on every settings GET and after every Save, so each of
  // these elements is repainted over and over. Every repaint has to start from
  // the wording stashed on the first call, never from what the last one left:
  // the rewrite is a replace of the "on the host" clause, which the rewritten
  // text no longer contains, so an element rewritten in place could never be
  // painted back. Paint container, then native, and the shipped sentences must
  // return word-for-word. (Repainting container twice proves nothing here - the
  // replace simply finds nothing the second time, cache or no cache.)
  h.repaint(false);
  assert.equal(h.els.loginResetInfo.dataset.tip, pageLoginTip,
    'the login tooltip would not paint back to the shipped wording - the repaint is rewriting its own output, not the page’s sentence');
  assert.equal(h.els.pwInfo.dataset.tip, pagePwTip,
    'the tooltip would not paint back to the shipped wording - the repaint is rewriting its own output, not the page’s sentence');

  // The flag arrives with the settings payload, so the repaint has to run AFTER
  // applySettings stores it. Above that line it paints with the previous value of
  // the global - false until some later settings load repaints it - so the first
  // paint a container operator gets is the host-only advice. Matching the call
  // anywhere in the function would pass either way, hence the positions.
  const apply = extract('function applySettings');
  const flagAt = apply.search(/iperfInContainer\s*=\s*s\.containerized/);
  const repaintAt = apply.search(/updateResetAuthHint\(\)/);
  assert.ok(flagAt >= 0, 'applySettings no longer stores the containerized flag that the repaint reads');
  assert.ok(repaintAt > flagAt,
    'applySettings does not repaint the advice after the containerized flag lands, so it stays host-only in a container');
  assert.match(html, /id="pwInfo"/, 'the password tooltip has no id, so the repaint cannot find it');
});

// The README's Access-tab bullet answers the same "forgot the password?" question
// as the dashboard, and the two drifted the moment the page learned to branch on
// the container (the README still carried the older combined sentence). The
// fragments below are taken out of the page's own rewrite rather than typed here,
// so a reword of the advice that leaves the README behind fails instead of
// shipping two different answers. The container half also points readers at the
// README's Docker section, so that section has to exist.
test('the README gives the same locked-out recovery advice as the dashboard', () => {
  const readmeRaw = readSource(here, '..', '..', '..', 'README.md');
  const readme = readmeRaw.replace(/\s+/g, ' '); // the bullet is hard-wrapped; compare on one line
  const m = extract('function resetAuthText').match(/replace\('([^']+)',\s*'([^']+)'\)/);
  assert.ok(m, 'resetAuthText no longer swaps one literal clause for another, so the wordings the README must match cannot be read out of it');
  const [, hostClause, containerClause] = m;
  const shared = 'to clear it and disable auth', restart = 'then restart the container';
  assert.ok(hostClause.endsWith(shared) && containerClause.includes(shared) && containerClause.includes(restart),
    'the page reworded the advice, so this test can no longer split it into the fragments the README must carry');
  const where = containerClause.split(shared)[0].trim(); // "from a one-off container sharing the volume"
  for (const frag of [hostClause, where, restart]) {
    assert.ok(readme.includes(frag),
      'the README no longer says "' + frag + '", so it and the dashboard now answer "forgot the password?" differently');
  }
  // The command itself is not in the page: it needs an entrypoint override, the
  // pinned -db path and the operator's own volume and tag. So the advice has to
  // say where it is, and that place has to exist.
  assert.ok(/README/.test(containerClause) && /Docker/.test(containerClause),
    'the container advice says to run the reset from a one-off container but no longer says where the command is, and it is not one an operator can guess');
  assert.match(readmeRaw, /^#+ +Docker\b/m,
    'the container advice sends the operator to the README’s Docker section for the command, and there is no such section');
});

// --- hidden tiles do not poll ------------------------------------------------
//
// A tile dragged off the dashboard is display:none (.section-hidden), and every
// refresher behind one used to keep fetching anyway: its own timer, tick() at
// boot / on tab focus / on `online`, and the stale-recovery burst in
// refreshStatus. The gate lives inside each refresher, which is what covers all
// of those call sites at once.
test('tileIdle: a hidden tile stands down, a visible one polls, a forced refresh always runs', () => {
  const gate = hidden => new Function('document', TILE_GATE + '\nreturn tileIdle;')(gateDoc('latency', hidden));
  assert.equal(gate(true)('latency'), true, 'a hidden tile must not poll - nothing it draws is on screen');
  assert.equal(gate(true)('latency', true), false,
    'a FORCED refresh must run even while hidden: force means the rows underneath changed (import, ' +
    'delete, a window change), and skipping it leaves the tile\'s fetch-once guard pointing at data ' +
    'that no longer exists, with nothing to make it refetch later');
  assert.equal(gate(false)('latency'), false, 'a visible tile must poll');
  assert.equal(gate(true)('speed'), false, 'the gate must key on its OWN panel, not on whether any panel is hidden');
});

// Each of the five refreshers is DRIVEN behind a hidden tile further down (see
// "the gate, driven rather than grepped"), which is what an inert or a misplaced
// gate has to fail. The one thing that cannot be tested that way is a gate that
// must NOT be there: refreshStatus owns the top bar, the coachmark, Quick Setup,
// the power button and the speedtest-running state, none of which live inside a
// panel, so it deliberately polls whatever is hidden. Absence is not something an
// inert version can fake, so a source check is the right shape here.
test('refreshStatus is deliberately ungated', () => {
  assert.doesNotMatch(extract('async function refreshStatus'), /tileIdle/,
    'refreshStatus drives the top bar and the power button, which no tile can hide');
});

test('a hidden connection tile fetches nothing, and a forced refresh still lands', async () => {
  const off = await driveNetinfo({ hidden: true });
  assert.deepEqual(off.fetched, [], 'a hidden Connection tile still asked the daemon for a snapshot');
  assert.equal(off.polls, 0, 'and still armed the 3s catch-up poll behind a panel nobody can see');
  const on = await driveNetinfo({ hidden: false });
  assert.deepEqual(on.fetched, ['GET'], 'a visible tile must still fetch - the gate has to key on hidden, not on nothing');
  const forced = await driveNetinfo({ hidden: true, force: true });
  assert.deepEqual(forced.fetched, ['POST'], 'the manual refresh button must work whatever the tile is doing');
});

// Restoring a tile has to REFETCH: redrawCharts paints from the latPoints /
// spdData / hmData caches, and a tile hidden at PAGE LOAD has never filled them.
function driveRefreshSection(id, { outages = 'block', runs = 'block' } = {}) {
  const calls = [];
  new Function('refreshChart', 'refreshSpeedChart', 'refreshNetinfo', 'refreshHeatmap', 'loadOutages', 'loadRuns', '$',
    extract('function refreshSection') + '\nreturn refreshSection;')(
    f => calls.push(['latency', f]), f => calls.push(['speed', f]), f => calls.push(['connection', f]),
    f => calls.push(['heatmap', f]), f => calls.push(['outages', f]), f => calls.push(['runs', f]),
    id => ({ style: { display: id === 'runsSection' ? runs : outages } }))(id);
  return calls;
}

test('restoring a tile refetches it, and the connection tile refetches with the cheap GET', () => {
  assert.deepEqual(driveRefreshSection('latency'), [['latency', undefined]]);
  // The speed tile's TABLE too, the way the downtime tile's has always been:
  // nothing is fetched while a tile is hidden, so an open runs table comes back
  // as old as the moment it was hidden. force, because this runs while the tile
  // is still flagged hidden and the gate would otherwise refuse.
  assert.deepEqual(driveRefreshSection('speed'), [['speed', undefined], ['runs', true]]);
  assert.deepEqual(driveRefreshSection('speed', { runs: 'none' }), [['speed', undefined]],
    'a collapsed runs table must not be loaded just because its tile came back');
  assert.deepEqual(driveRefreshSection('downtime'), [['heatmap', undefined], ['outages', undefined]]);
  assert.deepEqual(driveRefreshSection('downtime', { outages: 'none' }), [['heatmap', undefined]],
    'a collapsed outage table must not be loaded just because its tile came back');
  assert.deepEqual(driveRefreshSection('connection'), [['connection', undefined]],
    'restoring the Connection tile must NOT force: refreshNetinfo(true) POSTs, which handleNetinfo ' +
    'answers with a full re-fetch including the exit traceroute under a 25s context, and the forced ' +
    'path skips the in-flight guard - so a few show/hides would stack concurrent 25s POSTs');
});

test('both restore paths refetch, not just redraw', () => {
  assert.match(extract('function unhideSection'), /refreshSection\(id\)/,
    'un-hiding only repaints from cache, so a tile hidden at page load comes back as an empty chart');
  assert.match(extract("rb.addEventListener('click'"), /refreshSection/,
    'Reset tiles brings hidden tiles back the same way, and they have the same empty caches');
});

// --- a failed forced refetch must not freeze the latency chart ---------------
//
// latLoadedFor / latLoadedLive are written only on success; the catch returns
// without touching them. So a forced refetch that FAILS used to leave the marker
// naming the very query that just failed, and every later unforced poll
// short-circuits on it. A live window self-heals (live skips the guard); a
// pinned span never does.
// A promise a test can hold a fetch on, so a second call can be made while the
// first is still in flight - which is how the ORDER of the gate and the sequence
// bump becomes observable.
const deferred = () => { let go; const p = new Promise(r => { go = r; }); return { p, go }; };
function chartDriver({ hidden = false, live = false } = {}) {
  const state = { fetches: 0, fail: false, r503: false, draws: 0, hold: null, spanFetches: 0 };
  const api = new Function('latWindowQuery', 'fget', 'isReconcile503', 'retryAfterMs', 'chartLoadFailed',
    'drawChart', 'syncLatPanel', 'refreshLatSpans', 'document', 'state',
    TILE_GATE + '\nlet chartSeq = 0, latLoadedFor = "", latLoadedLive = false, latPoints = [], latBackoffMs = 0,'
    + ' latSpansStale = true, latSpansFor = "";\n'
    + extract('async function refreshChart')
    + '\nreturn { refreshChart, seq: () => chartSeq, backoff: () => latBackoffMs };')(
    () => ({ q: 'from=1000&to=2000', live, base: 'from=1000&to=2000' }),
    async () => {
      state.fetches++;
      if (state.hold) await state.hold;
      if (state.fail) throw new Error('the server went away');
      if (state.r503) return { ok: false, status: 503, headers: { get: () => '4' }, text: async () => 'reconciling' };
      return { ok: true, json: async () => [{ t: 1 }] };
    },
    () => state.r503, () => 4000, () => {},
    () => { state.draws++; }, () => {}, () => { state.spanFetches++; },
    gateDoc('latency', hidden), state);
  return Object.assign(api, { state });
}

test('a failed forced refetch cannot freeze a pinned latency span forever', async () => {
  const c = chartDriver();                  // live:false - a pinned span
  await c.refreshChart(true);               // the picker's first load
  assert.equal(c.state.fetches, 1);
  c.state.fail = true;
  await c.refreshChart(true);               // e.g. "delete all latency data", and it fails
  assert.equal(c.state.fetches, 2);
  c.state.fail = false;
  await c.refreshChart();                   // the next ordinary poll
  assert.equal(c.state.fetches, 3,
    'the forced refetch failed, so the chart is still drawing rows the user just deleted - and the ' +
    'failure left the fetch-once marker naming this exact query, so every later poll returns before ' +
    'requesting anything. Nothing on a pinned span ever clears it again.');
});

test('a pinned latency span that loaded cleanly is still fetched exactly once', async () => {
  const c = chartDriver();
  await c.refreshChart(true);
  await c.refreshChart();
  await c.refreshChart();
  assert.equal(c.state.fetches, 1,
    'the fetch-once guard is the whole reason a pinned span is cheap - invalidating the marker must ' +
    'not turn every poll back into a request');
});

test('a hidden latency tile polls nothing, and forced loads still land', async () => {
  const c = chartDriver({ hidden: true, live: true });
  await c.refreshChart();
  assert.equal(c.state.fetches, 0, 'a live window behind a hidden tile is the most expensive poll in the product');
  await c.refreshChart(true);
  assert.equal(c.state.fetches, 1,
    'an import or a delete must still refresh the cache behind a hidden tile, or restoring it draws rows that are gone');
});

test('a forced refetch that hits a reconcile-503 cannot freeze a pinned latency span either', async () => {
  const c = chartDriver();                  // live:false - a pinned span
  await c.refreshChart(true);
  assert.equal(c.state.fetches, 1);
  c.state.r503 = true;
  await c.refreshChart(true);               // the delete lands mid-reconcile
  assert.equal(c.backoff(), 4000, 'the 503 must still park its Retry-After backoff');
  c.state.r503 = false;
  await c.refreshChart();
  assert.equal(c.state.fetches, 3,
    'the 503 return leaves the chart holding pre-delete rows, and it is not the catch - so clearing ' +
    'the marker in the catch instead of at the start of the forced load would still freeze this span');
});

// --- the same freeze, on the speed chart ------------------------------------
//
// refreshSpeedChart has the identical marker: speedLoadedFor/speedLoadedLive are
// written only on its success line, and both of its non-success exits return
// without touching them. Reachable from the two paths that force it - an import
// and a delete-data - both of which are exactly the case where the rows under a
// pinned span really did change.
function speedDriver({ hidden = false, live = false } = {}) {
  const state = { fetches: 0, fail: false, r503: false, paints: 0, hold: null };
  const api = new Function('speedWindowQuery', 'fget', 'isReconcile503', 'retryAfterMs', 'chartLoadFailed',
    'drawSpeedChart', 'drawQualityChart', 'drawBloatChart', 'paintSpdAvgs', 'syncSpeedPanel', 'document', 'state',
    TILE_GATE + '\nlet speedSeq = 0, speedLoadedFor = "", speedLoadedLive = false, spdData = [], spdSampled = false, '
    + 'spdTotal = 0, speedBackoffMs = 0;\n'
    + extract('async function refreshSpeedChart')
    + '\nreturn { refreshSpeedChart, seq: () => speedSeq, backoff: () => speedBackoffMs };')(
    () => ({ q: 'from=1000&to=2000', live }),
    async () => {
      state.fetches++;
      if (state.hold) await state.hold;
      if (state.fail) throw new Error('the server went away');
      if (state.r503) return { ok: false, status: 503, headers: { get: () => '4' }, text: async () => 'reconciling' };
      return { ok: true, headers: { get: k => (k === 'X-Sampled' ? 'false' : '2') }, json: async () => [{ ts: 1 }] };
    },
    () => state.r503, () => 4000, () => {},
    () => { state.paints++; }, () => {}, () => {}, () => {}, () => {},
    gateDoc('speed', hidden), state);
  return Object.assign(api, { state });
}

test('a failed forced refetch cannot freeze a pinned speed span forever', async () => {
  const s = speedDriver();                  // live:false - a pinned span
  await s.refreshSpeedChart(true);
  assert.equal(s.state.fetches, 1);
  s.state.fail = true;
  await s.refreshSpeedChart(true);          // "delete ALL speed data", and it fails
  assert.equal(s.state.fetches, 2);
  s.state.fail = false;
  await s.refreshSpeedChart();              // the next ordinary poll
  assert.equal(s.state.fetches, 3,
    'the forced refetch failed, so the three speed charts and the stat tiles are still drawing runs ' +
    'the user just deleted - and the failure left the fetch-once marker naming this exact query, so ' +
    'every later poll returns before requesting anything. A pinned span never clears it again.');
});

test('a forced refetch that hits a reconcile-503 cannot freeze a pinned speed span either', async () => {
  const s = speedDriver();
  await s.refreshSpeedChart(true);
  s.state.r503 = true;
  await s.refreshSpeedChart(true);
  assert.equal(s.backoff(), 4000, 'the 503 must still park its Retry-After backoff');
  s.state.r503 = false;
  await s.refreshSpeedChart();
  assert.equal(s.state.fetches, 3,
    'clearing the marker in the catch would miss this exit, which is why it is cleared as the forced load begins');
});

test('a pinned speed span that loaded cleanly is still fetched exactly once', async () => {
  const s = speedDriver();
  await s.refreshSpeedChart(true);
  await s.refreshSpeedChart();
  await s.refreshSpeedChart();
  assert.equal(s.state.fetches, 1,
    'the `force` test on the invalidation is what keeps this at one: clearing the marker on every ' +
    'call would refetch an immutable span on every poll');
});

test('the forced invalidation sits above the fetch-once guard, where its condition still means something', () => {
  // This one is order, not behaviour, and deliberately so: the two orders are
  // behaviourally identical, and moving this line back below the guard passes
  // every other test in this file - which is how it came to sit there. What the
  // order decides is whether `if(force)` is load-bearing. BELOW the guard, an
  // unforced poll of a loaded span returns before ever reaching the line, so
  // dropping the condition would be invisible. ABOVE it, dropping the condition
  // empties the marker on every poll and refetches an immutable span every tick,
  // which the "fetched exactly once" tests above catch. Order is the only thing a
  // test can hold here, so it is held as order.
  for (const [def, invalidate, guard] of [
    ['async function refreshChart', "if(force){ latLoadedFor=''", 'if(!force && !live && latLoadedFor===q'],
    ['async function refreshSpeedChart', "if(force){ speedLoadedFor=''", 'if(!force && !live && speedLoadedFor===q'],
  ]) {
    const body = extract(def);
    const i = body.indexOf(invalidate), j = body.indexOf(guard);
    assert.ok(i > 0 && j > 0, def + ' has lost either the forced invalidation or the fetch-once guard');
    assert.ok(i < j, def + ': the forced invalidation has drifted below the fetch-once guard, so its ' +
      '`force` condition no longer decides anything and the next edit to drop it will pass every test');
  }
});

test('a live speed window is never held back by the fetch-once marker', async () => {
  const s = speedDriver({ live: true });
  await s.refreshSpeedChart();
  await s.refreshSpeedChart();
  assert.equal(s.state.fetches, 2, 'a rolling window gains runs, so it must poll however recently it loaded');
});

// --- the gate, driven rather than grepped ------------------------------------
//
// These five were pinned by asserting the gate's SOURCE TEXT appeared in each
// body, which passes two mutations that both ship a bug: an INERT gate (compute
// the answer, ignore it), which polls behind a hidden tile exactly as before,
// and a MISPLACED one below `const my=++seq`, which stands the poll down but
// bumps the sequence on its way out. That second one matters because ++seq is
// the claim "I am the newest request": a hidden tile ticking every few seconds
// would keep taking that claim from the FORCED load an import or a delete
// started, and the forced load then drops its own result on `my!==seq` - leaving
// the tile's cache holding rows that no longer exist, with nothing to refetch
// them. So the tests below measure requests, sequence and repaints.
function heatmapDriver({ hidden = false } = {}) {
  const state = { fetches: 0, draws: 0, hold: null, rows: [{ date: '2026-05-20', downtime_s: 0 }] };
  const api = new Function('fget', 'drawHeatmap', 'document', 'state',
    TILE_GATE + '\nlet heatmapSeq = 0, hmData = [];\n'
    + extract('async function refreshHeatmap')
    + '\nreturn { refreshHeatmap, seq: () => heatmapSeq, data: () => hmData };')(
    async () => { state.fetches++; if (state.hold) await state.hold; return { json: async () => state.rows }; },
    () => { state.draws++; },
    gateDoc('downtime', hidden), state);
  return Object.assign(api, { state });
}
function outagesDriver({ hidden = false, page = 1, pages = {} } = {}) {
  const state = { fetches: [], hold: null };
  const events = { innerHTML: '', contains: () => false };
  const api = new Function('fget', '$', 'evHighlighted', 'outageDeletable', 'TRASH_SVG', 'fmtTime', 'fmtDur',
    'updateOutagesPager', 'document', 'state',
    TILE_GATE + '\nlet outagesSeq = 0, outagesTotal = 0, outagesPerPage = 10, outagesPage = ' + page + ';\n'
    + 'function chartLoadFailed(){}\n'
    + 'function focusMark(){ return null; } function refocus(){}\n'
    + extract('async function loadOutages')
    + '\nreturn { loadOutages, seq: () => outagesSeq, page: () => outagesPage };')(
    async url => {
      const off = +(/offset=(\d+)/.exec(url) || [0, 0])[1];
      state.fetches.push(off);
      if (state.hold) await state.hold;
      return { ok: true, json: async () => ({ events: pages[off] || [], total: 1 }) };
    },
    () => events, () => false, () => false, '', () => 'T', () => '0s',
    () => {},
    gateDoc('downtime', hidden), state);
  return Object.assign(api, { state, events });
}

test('a hidden tile issues no request and leaves its sequence where it found it', async () => {
  const c = chartDriver({ hidden: true, live: true });
  await c.refreshChart();
  assert.deepEqual([c.state.fetches, c.seq()], [0, 0], 'the latency chart polled behind a hidden tile');
  const s = speedDriver({ hidden: true, live: true });
  await s.refreshSpeedChart();
  assert.deepEqual([s.state.fetches, s.seq()], [0, 0], 'the speed chart polled behind a hidden tile');
  const h = heatmapDriver({ hidden: true });
  await h.refreshHeatmap();
  assert.deepEqual([h.state.fetches, h.seq()], [0, 0], 'the heatmap polled behind a hidden tile');
  const o = outagesDriver({ hidden: true });
  await o.loadOutages();
  assert.deepEqual([o.state.fetches.length, o.seq()], [0, 0], 'the outages table polled behind a hidden tile');
  const n = await driveNetinfo({ hidden: true });
  assert.deepEqual([n.fetched.length, n.seq], [0, 0], 'the connection tile polled behind a hidden panel');
});

test('a forced refresh of a hidden tile runs anyway, sequence and all', async () => {
  const c = chartDriver({ hidden: true, live: true });
  await c.refreshChart(true);
  assert.deepEqual([c.state.fetches, c.seq(), c.state.draws], [1, 1, 1], 'a forced latency load must land');
  const s = speedDriver({ hidden: true, live: true });
  await s.refreshSpeedChart(true);
  assert.deepEqual([s.state.fetches, s.seq(), s.state.paints], [1, 1, 1], 'a forced speed load must land');
  const o = outagesDriver({ hidden: true, pages: { 0: [{ ts: 1, type: 'up' }] } });
  await o.loadOutages(true);
  assert.deepEqual([o.state.fetches.length, o.seq()], [1, 1], 'a forced outages load must land');
  assert.match(o.events.innerHTML, /<tr/, 'and must repaint the table it just fetched');
  const n = await driveNetinfo({ hidden: true, force: true });
  assert.deepEqual([n.fetched, n.seq], [['POST'], 1], 'the manual refresh button must work whatever the tile is doing');
});

test('the heatmap has no forced path, so what its gate must let through is the VISIBLE tile', async () => {
  // refreshHeatmap takes no `force`, because no caller has one to pass: the 60s
  // timer, tick(), the stale-recovery burst, an import, a delete-all, an outage
  // delete and refreshSection all call it bare, and it keeps no fetch-once marker
  // for a stood-down poll to leave stale. So there is no forced-while-hidden case
  // to drive here, unlike the four above. What is left to hold is the other
  // direction: a gate stuck on `true` - or one that swallowed the whole fetch -
  // stops the heatmap for good, and "a hidden tile issues no request" above passes
  // that mutation happily.
  const h = heatmapDriver({ hidden: false });
  await h.refreshHeatmap();
  assert.deepEqual([h.state.fetches, h.seq(), h.state.draws], [1, 1, 1],
    'a visible heatmap must fetch, claim the sequence and repaint');
  assert.equal(h.data().length, 1, 'and the fetched days must reach the cache the tile redraws from');
});

test('a tick behind a hidden tile cannot invalidate a forced load already in flight', async () => {
  // Each of these starts a FORCED load (an import, a delete-data), holds it open,
  // and lets the hidden tile's own timer tick once while it is in the air. The
  // forced load has to come back and paint. It does not if the gate stands the
  // tick down only AFTER letting it bump the sequence.
  const c = chartDriver({ hidden: true, live: true });
  let d = deferred();
  c.state.hold = d.p;
  let forced = c.refreshChart(true);
  c.state.hold = null;
  await c.refreshChart();
  d.go(); await forced;
  assert.equal(c.state.fetches, 1, 'the hidden latency tick must not have fetched');
  assert.equal(c.state.draws, 1,
    'the forced latency load found its sequence taken by a hidden tick and dropped its own result, so ' +
    'the tile keeps its pre-import points and nothing ever refetches them');

  const s = speedDriver({ hidden: true, live: true });
  d = deferred();
  s.state.hold = d.p;
  forced = s.refreshSpeedChart(true);
  s.state.hold = null;
  await s.refreshSpeedChart();
  d.go(); await forced;
  assert.deepEqual([s.state.fetches, s.state.paints], [1, 1], 'same for the speed chart');

  const o = outagesDriver({ hidden: true, pages: { 0: [{ ts: 1, type: 'up' }] } });
  d = deferred();
  o.state.hold = d.p;
  forced = o.loadOutages(true);
  o.state.hold = null;
  await o.loadOutages();
  d.go(); await forced;
  assert.equal(o.state.fetches.length, 1, 'the hidden outages tick must not have fetched');
  assert.match(o.events.innerHTML, /<tr/, 'same for the outages table');
});

test('the outages recursion carries force with it', async () => {
  // Nothing forces loadOutages today - every call site passes nothing, and the
  // downtime tile is deliberately not force-refreshed by an import or a delete
  // (see tileIdle). The recursion is the one line that would silently drop a
  // force if a caller ever passed one: an emptied last page steps back a page and
  // calls itself, and unforced that second call is stopped by the tile's own gate
  // - leaving the table showing the page that just emptied.
  const o = outagesDriver({ hidden: true, page: 2, pages: { 0: [{ ts: 1, type: 'up' }], 10: [] } });
  await o.loadOutages(true);
  assert.deepEqual(o.state.fetches, [10, 0], 'the step back to page 1 never happened');
  assert.equal(o.page(), 1);
  assert.match(o.events.innerHTML, /<tr/, 'the emptied page was never replaced with the one behind it');
});

// --- latency poll cadence ----------------------------------------------------
//
// latPollMs used to answer a flat 6s for every range that was not a preset, so a
// live custom range re-scanned its whole width ten times a minute however wide it
// was. Cadence now comes from the span that will actually be SCANNED, priced
// against the output bucket the server will aggregate it into.
const CAD_NOW_MS = Date.UTC(2026, 4, 20, 10, 0, 0);
const CAD_NOW = Math.floor(CAD_NOW_MS / 1000);
const cadHour = 3600;
const cadWin = mins => ({ kind: 'win', mins });
const cadRange = (from, to) => ({ kind: 'range', from, to });

test('poll cadence: the preset ladder', () => {
  assert.equal(F.latPollDelay(cadWin(5), CAD_NOW_MS), 6000);
  assert.equal(F.latPollDelay(cadWin(60), CAD_NOW_MS), 6000);
  assert.equal(F.latPollDelay(cadWin(360), CAD_NOW_MS), 15000);
  assert.equal(F.latPollDelay(cadWin(1440), CAD_NOW_MS), 60000,
    'a day aggregates into 57-second output buckets, so a 15s poll re-scanned the whole day four times ' +
    'per new bucket - three of those four repaint the same trailing point');
  assert.equal(F.latPollDelay(cadWin(10080), CAD_NOW_MS), 60000);
});

test('poll cadence: the ladder boundaries, and nothing off the rungs', () => {
  assert.equal(F.latPollForMins(120), 6000);
  assert.equal(F.latPollForMins(121), 15000);
  assert.equal(F.latPollForMins(1440), 60000);
  assert.equal(F.latPollForMins(1441), 60000);
  assert.equal(F.latPollForMins(400), 30000);
  assert.equal(F.latPollForMins(774), 30000);
  for (const m of [0, 0.5, 1, 5, 119, 200, 400, 700, 1439, 5000, 525600]) {
    assert.ok(LAT_CONSTS.LAT_POLL_RUNGS.includes(F.latPollForMins(m)),
      m + ' minutes polls at ' + F.latPollForMins(m) + 'ms, which is not one of the declared cadences');
  }
});

test('a live absolute range is priced on the span it has SCANNED, not the span typed', () => {
  // 09:00 to 23:00, read at 10:00: fourteen hours selected, one hour drawn.
  const r = cadRange(CAD_NOW - cadHour, CAD_NOW + 13 * cadHour);
  assert.equal(F.latSpanMins(r, CAD_NOW_MS), 60, 'nothing exists past now, so only the elapsed hour will be scanned');
  assert.equal(F.latPollDelay(r, CAD_NOW_MS), F.latPollDelay(cadWin(60), CAD_NOW_MS),
    'an hour of drawn data costs the same however it was selected');
  assert.notEqual(F.latPollForMins(14 * 60), F.latPollDelay(r, CAD_NOW_MS),
    'pricing it by the width typed would poll a one-hour chart once a minute');
});

test('a live year-wide range is no longer polled like a five-minute one', () => {
  const year = cadRange(CAD_NOW - 365 * 24 * cadHour, 0);   // "since a year ago", still live
  assert.equal(F.latPollDelay(year, CAD_NOW_MS), 60000,
    'every non-preset range answered a flat 6s, so the widest and most expensive scan in the product ran ten times a minute');
});

test('open start and open end resolve the way the server resolves them', () => {
  const capMins = LAT_CONSTS.LAT_MAX_WIN_SEC / 60;
  assert.equal(F.latSpanMins(cadRange(0, 0), CAD_NOW_MS), capMins,
    'from=0 is the open-start sentinel: the server floors the scan at its 366-day bound');
  assert.equal(F.latPollDelay(cadRange(0, 0), CAD_NOW_MS), 60000);
  assert.equal(F.latSpanMins(cadRange(CAD_NOW - 800 * 24 * cadHour, 0), CAD_NOW_MS), capMins,
    'a start older than the bound scans the bound, not the 800 days asked for');
  assert.equal(F.latSpanMins(cadRange(CAD_NOW - 3 * cadHour, 0), CAD_NOW_MS), 180, 'to=0 is the open end: it runs to now');
  assert.equal(F.latPollDelay(cadRange(CAD_NOW - 3 * cadHour, 0), CAD_NOW_MS), 15000);
});

test('a range that has not started yet has a span of zero, never a negative one', () => {
  const soon = cadRange(CAD_NOW + 24 * cadHour, CAD_NOW + 48 * cadHour);
  assert.equal(F.latSpanMins(soon, CAD_NOW_MS), 0, 'a window wholly in the future scans nothing yet');
  assert.equal(F.latPollDelay(soon, CAD_NOW_MS), 6000,
    'a negative span must not become a negative or zero delay - that is a busy loop against the daemon');
});

test('a live range ending in two seconds wakes at its end, not a minute later', () => {
  // 20 hours, not 12: with the 30s rung in place a 12-hour span arms 30s, and the
  // point of this test is a span whose width alone arms the LONGEST delay.
  const ending = cadRange(CAD_NOW - 20 * cadHour, CAD_NOW + 2);
  assert.equal(F.latPollForMins(F.latSpanMins(ending, CAD_NOW_MS)), 60000, 'its width alone would arm a full minute');
  const d = F.latPollDelay(ending, CAD_NOW_MS);
  assert.ok(d >= 2000 && d <= 5000,
    'the range stops being live in two seconds, and only the poll after that loads the final tail and ' +
    'raises the Live button - arming a minute here holds both back for most of it. Got ' + d + 'ms');
});

test('a frozen span keeps the shortest tick, however wide it is', () => {
  assert.equal(F.latPollDelay(cadRange(CAD_NOW - 365 * 24 * cadHour, CAD_NOW - 1), CAD_NOW_MS), 6000,
    'its fetch no-ops before any request is made, so the ticks cost nothing - and the loop re-arms only ' +
    'after that await with no cancellable handle, so a 60s delay armed here still has to expire before ' +
    'the first poll of whatever window Live switches to');
});

// --- the bucket floor's own rung ---------------------------------------------
//
// The floor first overtakes the ladder at 400 minutes - a 16s bucket, one second
// past the 15s rung - and stops biting at 1440, where the bucket has grown to
// 57s. With no rung between 15s and 60s, that whole band armed a full minute, so
// 400 minutes polled at 3.75x its own bucket width while 399 polled at 1x. The
// 30s rung is what keeps the step at the floor to one rung.
const cadBucketMs = m => Math.max(1, Math.floor(m * 60 / 1500)) * 1000;
test('the bucket floor never costs more than one rung', () => {
  assert.equal(F.latPollForMins(399), 15000, 'a 15s bucket is still met by the 15s rung');
  assert.equal(F.latPollForMins(400), 30000,
    'the bucket reaches 16s here; without a 30s rung this one extra second quadrupled the poll interval');
  assert.equal(F.latPollForMins(775), 60000, 'a 31s bucket has to round up to the minute');
  let worst = 0, at = 0;
  for (let m = 400; m <= 1440; m++) {
    const ratio = F.latPollForMins(m) / cadBucketMs(m);
    if (ratio > worst) { worst = ratio; at = m; }
  }
  assert.ok(worst <= 2,
    'across the band where the output bucket drives the cadence, the widest gap between a poll and the ' +
    'bucket it waits for is ' + worst.toFixed(2) + ' buckets per poll at ' + at + ' minutes. Over 2 means a ' +
    'rung is missing and the chart is lagging its own resolution by more than one step');
});

test('the extra rung spends no more than the ladder already spent', () => {
  // Window-minutes re-scanned per second of wall clock: the cost the daemon
  // actually pays. The 30s rung is only defensible because it stays under what
  // the ladder has always run at just BELOW the band it covers.
  const rate = m => m / (F.latPollForMins(m) / 1000);
  let below = 0, band = 0;
  for (let m = 1; m < 400; m++) below = Math.max(below, rate(m));
  for (let m = 400; m <= 774; m++) band = Math.max(band, rate(m));
  assert.ok(band <= below,
    'the 400..774 band now re-scans up to ' + band.toFixed(1) + ' window-minutes per second, past the ' +
    below.toFixed(1) + ' the ladder already runs at below 400 minutes - so this rung is costing more than ' +
    'the thing it was justified against');
});

test('none of the presets moved when the rung was added', () => {
  for (const [mins, ms] of [[5, 6000], [60, 6000], [360, 15000], [1440, 60000], [10080, 60000]])
    assert.equal(F.latPollForMins(mins), ms, mins + '-minute latency preset changed cadence');
  for (const [mins, ms] of [[1440, 30000], [10080, 60000], [43200, 60000], [525600, 60000]])
    assert.equal(F.speedPollForMins(mins), ms, mins + '-minute speed preset changed cadence');
});

// --- speed poll cadence ------------------------------------------------------
//
// speedPollMs had the same shape of defect latPollMs did: a flat 30000 for every
// range that was not a rolling window, so "since a year ago" re-scanned a year of
// runs twice a minute while the 1y PRESET, the identical scan, ran once a minute.
test('speed cadence: the preset ladder and its boundary', () => {
  assert.equal(F.speedPollDelay(cadWin(1440), CAD_NOW_MS), 30000);
  assert.equal(F.speedPollDelay(cadWin(10080), CAD_NOW_MS), 60000);
  assert.equal(F.speedPollDelay(cadWin(43200), CAD_NOW_MS), 60000);
  assert.equal(F.speedPollDelay(cadWin(525600), CAD_NOW_MS), 60000);
  assert.equal(F.speedPollForMins(1440), 30000);
  assert.equal(F.speedPollForMins(1441), 60000);
  for (const m of [0, 0.5, 1, 5, 400, 1439, 5000, 525600]) {
    assert.ok(LAT_CONSTS.SPD_POLL_RUNGS.includes(F.speedPollForMins(m)),
      m + ' minutes polls at ' + F.speedPollForMins(m) + 'ms, which is not one of the declared speed cadences');
  }
});

test('a live year-wide speed range is no longer polled like a one-day one', () => {
  const year = cadRange(CAD_NOW - 365 * 24 * cadHour, 0);
  assert.equal(F.speedPollDelay(year, CAD_NOW_MS), 60000,
    'every range that was not a rolling preset answered a flat 30s, so the widest speed scan in the ' +
    'product ran at twice the cadence of the same width picked from the dropdown');
});

test('a speed range is priced on the span it has SCANNED, not the span typed', () => {
  // Two days typed, one day of it elapsed: it costs a day, so it pays a day's rate.
  const r = cadRange(CAD_NOW - 24 * cadHour, CAD_NOW + 24 * cadHour);
  assert.equal(F.latSpanMins(r, CAD_NOW_MS), 1440, 'nothing exists past now');
  assert.equal(F.speedPollDelay(r, CAD_NOW_MS), F.speedPollDelay(cadWin(1440), CAD_NOW_MS),
    'a day of drawn runs costs the same however it was selected');
});

test('a frozen speed span keeps the shortest tick, and one ending soon wakes at its end', () => {
  assert.equal(F.speedPollDelay(cadRange(CAD_NOW - 365 * 24 * cadHour, CAD_NOW - 1), CAD_NOW_MS), 30000,
    'refreshSpeedChart no-ops on a frozen span, so the tick is free - but the delay armed here still has ' +
    'to expire before the first poll of the window Live switches to');
  const ending = cadRange(CAD_NOW - 40 * 24 * cadHour, CAD_NOW + 2);
  assert.equal(F.speedPollForMins(F.latSpanMins(ending, CAD_NOW_MS)), 60000, 'its width alone would arm a full minute');
  const d = F.speedPollDelay(ending, CAD_NOW_MS);
  assert.ok(d >= 2000 && d <= 5000,
    'the range stops being live in two seconds and only the poll after that loads the runs at its end. ' +
    'Got ' + d + 'ms');
});

// Both pollMs functions are driven rather than grepped: the backoff has to win
// exactly one poll and clear itself, and the cadence has to come from the helper
// the tests above pin, applied to the LIVE range at the CURRENT time. A source
// check passes a version that reads the helper and returns something else.
function drivePollMs(kind, { backoff = 0, range = { kind: 'win', mins: 1 }, now = CAD_NOW_MS } = {}) {
  const rangeVar = kind === 'lat' ? 'latencyRange' : 'speedRange';
  const helper = kind + 'PollDelay';
  const seen = [];
  const call = new Function('b', 'r', 'delay', 'nowMs',
    'let ' + kind + 'BackoffMs = b;\nconst ' + rangeVar + ' = r;\nconst ' + helper + ' = delay;\n'
    + 'const Date = { now: () => nowMs };\n'
    + extract('function ' + kind + 'PollMs')
    + '\nreturn () => ({ ms: ' + kind + 'PollMs(), left: ' + kind + 'BackoffMs });')(
    backoff, range, (r, n) => { seen.push([r, n]); return 12345; }, now);
  return Object.assign(call(), { seen });
}

test('both pollMs functions take their cadence from the pure helper', () => {
  for (const kind of ['lat', 'speed']) {
    const range = { kind: 'win', mins: 7 };
    const r = drivePollMs(kind, { range });
    assert.equal(r.ms, 12345, kind + 'PollMs does not return what its delay helper answered');
    assert.deepEqual(r.seen, [[range, CAD_NOW_MS]],
      kind + 'PollMs must price the range that is actually selected, at the current time');
  }
});

test('a reconcile-503 backoff wins exactly one poll, then clears', () => {
  for (const kind of ['lat', 'speed']) {
    const r = drivePollMs(kind, { backoff: 4000 });
    assert.equal(r.ms, 4000, kind + 'PollMs ignored the Retry-After the 503 parked');
    assert.equal(r.left, 0, kind + 'PollMs kept the backoff, so every later poll waits Retry-After forever');
    assert.deepEqual(r.seen, [], 'the helper must not even be consulted while a backoff is pending');
  }
});

// --- the page copy of the server's window bound ------------------------------
//
// MAX_WIN_MINS (and LAT_MAX_WIN_SEC, derived from it) is a copy of maxWinMins in
// web.go, and the comment above it describes what each handler does with it. A
// copy nothing checks is a copy that drifts: mutating it to 30 days used to leave
// every test green, because the cadence tests computed their expectations from
// the page's own constant.
const webGo = readSource(here, '..', 'web.go');
test('the 366-day bound is the server maxWinMins, not a number that happens to match', () => {
  const m = /\bconst maxWinMins = ([0-9 *]+)/.exec(webGo);
  assert.ok(m, 'maxWinMins is gone or renamed in web.go, so the page constant is pinned to nothing');
  const serverMins = new Function('return ' + m[1])();
  assert.equal(LAT_CONSTS.MAX_WIN_MINS, serverMins,
    'the picker clamps every rolling window to MAX_WIN_MINS before sending it. Too high and the handler ' +
    'rejects the mins and silently answers with its own default window; too low and windows the server ' +
    'would happily answer become unpickable');
  assert.equal(LAT_CONSTS.LAT_MAX_WIN_SEC, serverMins * 60,
    'cadence prices the clamped span, so the clamp has to be the one parseRangeParams applies');
});

test('what the comment on MAX_WIN_MINS says about web.go is still what web.go does', () => {
  // The clause that was wrong before this round: ?mins= is NOT clamped. Both
  // handlers only ACCEPT a mins inside the bound and otherwise keep their own
  // default, which is why an over-wide mins would draw the default window under
  // the wrong label rather than a clamped one.
  assert.equal((webGo.match(/n > 0 && n <= maxWinMins/g) || []).length, 2,
    'handleSeries and handleSpeedHistory used to ACCEPT-or-default an out-of-range ?mins=; if that is now ' +
    'a clamp, the comment above MAX_WIN_MINS in index.html is describing something else');
  assert.match(webGo, /mins := 120\b/, 'the /api/series fallback the comment names');
  assert.match(webGo, /mins := 7 \* 24 \* 60\b/, 'the /api/speed fallback the comment names');
  assert.match(webGo, /floor, ceil := now\.Add\(-maxWinMins\*time\.Minute\), now\.Add\(maxWinMins\*time\.Minute\)/,
    'the ?from/?to path IS clamped, each end to its own side of the band - that half of the comment');
  // And the floored bucket width the latPollForMins comment leans on: integer
  // division, so a window holds a handful MORE than maxSeriesPoints buckets.
  assert.match(webGo, /bucket := int\(end\.Sub\(since\)\/time\.Second\) \/ maxSeriesPoints/,
    'seriesBucket no longer floors the width by integer division, so "about 1500 buckets, and a handful ' +
    'more" no longer describes it');
});

test('cadence clamping never reaches the wire', () => {
  assert.doesNotMatch(extract('function latWindowQuery'), /LAT_MAX_WIN_SEC|latSpanMins/,
    'the sent from/to must stay exactly as typed. Clamping them was tried here and reverted: a raised ' +
    'start overtakes the end, which the server reads as a reversed range and quietly answers with the ' +
    'default window - asking for January 2020 silently drew this week');
});

// Advice to copy the database file by hand must always name the stop-first
// precondition. Pingularity runs in WAL mode unconditionally (the pragmaConn DSN
// in internal/store/store.go), and nothing in the tree ever issues a
// wal_checkpoint, so a copy taken while the service runs misses everything
// still sitting in pingularity.db-wal. Measured on a young install: the main
// file was 4 KiB against a 193 KiB sidecar, and the copy opened with "no such
// table: settings" - not a partial backup, an empty one. A clean stop folds the
// sidecar back in and the copy verifies.
//
// This is a guard against a CLASS, not the one line that prompted it. The README
// stated the rule correctly in one place and contradicted it four hundred lines
// later, and the dashboard carried the unsafe version twice - including in the
// export fallback, which is shown to someone who is by definition running the
// instance, since they just clicked Export in its dashboard.
test('advice to copy the database by hand always says to stop the service first', () => {
  const sources = [
    ['README.md', readSource(here, '..', '..', '..', 'README.md')],
    ['index.html', html],
  ];
  // A sentence is any run up to a full stop that does not end a code span, so
  // "-db path." and "pingularity.key." do not split one instruction in half.
  for (const [name, text] of sources) {
    const flat = text.replace(/\s+/g, ' ');
    const sentences = flat.split(/(?<!\b-db)(?<!\.[a-z]{2,4})\.\s/);
    const offenders = sentences.filter((s) =>
      /cop(y|ies|ying) the (SQLite )?database file/i.test(s)
      && !/stop(ping)? the service|service (is )?stopped|stop it first/i.test(s));
    assert.deepEqual(offenders, [],
      `${name} tells a user to copy the database file without saying to stop the service first. `
      + `In WAL mode that copy can be empty - the committed rows are in pingularity.db-wal until a `
      + `clean stop folds them back in.`);
  }
});

// The Access tab governs who can reach this daemon, and the one configuration the
// daemon itself warns about at boot - reachable on the network, no login - had no
// in-tab warning. The boot line goes to stderr once and scrolls out of a detached
// container, and turning the toggle on at runtime never produced it at all, so
// this predicate is the whole warning for anyone who opens access from this tab.
// It is judged on PENDING form state so it clears as the password is typed.
test('the no-login warning fires exactly when network access is open and unprotected', () => {
  const rows = [{ url: 'http://192.168.1.24:9000' }];
  const w = (netOn, r, authOn, hasPw, typed) => F.netNoAuthWarnText(netOn, r, authOn, hasPw, typed);
  assert.match(w(true, rows, false, false, ''), /no login is required/i,
    'open and unprotected is the state the warning exists for');
  assert.equal(w(false, rows, false, false, ''), '',
    'network access off: this machine only, nothing to warn about');
  assert.equal(w(true, [], false, false, ''), '',
    'nothing advertised (a loopback -listen overrules the toggle) must stay silent');
  assert.equal(w(true, rows, true, true, ''), '', 'login on with a stored password is protected');
  assert.equal(w(true, rows, true, false, 'hunter2'), '',
    'the bubble clears as the password is typed, not on the next Save');
  assert.match(w(true, rows, true, false, ''), /no login is required/i,
    'the login toggle alone does not activate auth - the server needs a password too');
  assert.match(w(true, rows, false, true, ''), /no login is required/i,
    'a stored password with the login toggle off protects nothing');
});

test('the no-login warning is recomputed from every input that can change it', () => {
  assert.match(html, /id="netNoAuthWarn"/, 'the bubble must exist in the Access tab markup');
  assert.match(extract('function updateNetNoAuthWarn'), /netNoAuthWarnText\(/);
  assert.match(extract('async function loadAccess'), /updateNetNoAuthWarn\(\)/,
    'the tab must warn when it opens, not only after an edit');
  // One handler body per assertion. A pattern that starts at one addEventListener
  // and scans forward reaches the calls in the handlers AFTER it, so it holds
  // whether or not the handler it names calls anything.
  assert.match(extract("$('setNetAccess').addEventListener"), /updateNetNoAuthWarn\(\)/,
    'flipping network access on must warn immediately');
  assert.match(extract("$('setAuthEnabled').addEventListener"), /updateNetNoAuthWarn\(\)/,
    'the login toggle changes the answer');
  assert.match(script, /\$\('authPass'\)\.addEventListener\('input',\s*updateNetNoAuthWarn\)/,
    'per keystroke: the bubble has to go away as the remedy is typed, inches from it');
});

// A max-height off a named rule, or a named failure when the rule has moved -
// String.match returns null, and indexing that throws a TypeError over whatever
// the assertion was going to say.
function cssPx(re, what) {
  const m = html.match(re);
  assert.ok(m, `${what} is not in the stylesheet any more`);
  return Number(m[1]);
}

// updateNetNoAuthWarn is the show path - nothing else puts this bubble on screen.
const NET_WARN_SRC = [extract('function netOpenNoAuth'), extract('function netNoAuthWarnText'),
  extract('function updateNetNoAuthWarn')].join('\n') + '\nreturn updateNetNoAuthWarn;';
// One fake element per driver, reused for every call: whether a state that hides
// the bubble also CLEARS it is only observable on an element still holding the
// copy the call before it wrote.
function netWarnDriver() {
  const els = {
    setNetAccess: { checked: false }, setAuthEnabled: { checked: false },
    authPass: { value: '' }, netNoAuthText: { innerHTML: '' },
    netNoAuthWarn: { classList: { toggle(cls, on) { els.netNoAuthWarn.toggled = { cls, on }; } } },
  };
  const compile = new Function('$', 'accessLanUrls', 'accessHasPassword', NET_WARN_SRC);
  return ({ netOn = true, rows = [], authOn = false, hasPassword = false, typed = '' } = {}) => {
    els.setNetAccess.checked = netOn; els.setAuthEnabled.checked = authOn; els.authPass.value = typed;
    compile(id => els[id], rows, hasPassword)();
    return { text: els.netNoAuthText.innerHTML, toggled: els.netNoAuthWarn.toggled };
  };
}

test('the bubble is put on screen for the open state and taken off it for every other', () => {
  const rows = [{ url: 'http://192.168.1.24:9000' }];
  const warn = netWarnDriver();
  const open = warn({ rows });
  assert.deepEqual(open.toggled, { cls: 'show', on: true }, 'the class is the whole show path');
  assert.match(open.text, /no login is required/i);
  const shut = warn({ rows, authOn: true, hasPassword: true });
  assert.equal(shut.toggled.on, false,
    'a password closes the gap the warning is about, so the bubble has to come off screen - one that stays up after the fix is one people learn to ignore');
  assert.equal(shut.text, '',
    'a hidden bubble must not keep the copy behind it - this element was showing the warning one call ago');
  // The copy is written with innerHTML for its <b>, so neither what the operator
  // types nor what the daemon lists may reach it.
  const echo = warn({ rows: [{ url: 'http://<img src=x>:9000', iface: '<em>eth0</em>' }], typed: '<script>' });
  assert.doesNotMatch(echo.text, /<img|eth0|<script/);
  // .warn-bubble hides its overflow, and this copy - here and in the wizard - is
  // the longest of these bubbles, so at the shared cap the sentence naming the
  // remedy is the part cut off.
  const cap = cssPx(/\.warn-bubble\.show\{[^}]*max-height:(\d+)px/, 'the shared .warn-bubble.show cap');
  for (const id of ['netNoAuthWarn', 'qsNoAuthWarn']) {
    const own = cssPx(new RegExp('#' + id + '\\.show[^{]*\\{[^}]*max-height:(\\d+)px'),
      `the #${id}.show cap that lifts it off the shared one`);
    assert.ok(own > cap, `#${id}.show is ${own}px, which must exceed the shared ${cap}px cap`);
  }
});

// Quick Setup is the path that produces passwordless installs: pick "Anyone on my
// network", leave both fields blank, and the daemon comes up network-reachable
// with nothing asking for a password. The boot line it prints then is on stderr,
// and the Access tab bubble is in a tab this operator has not opened, so the
// wizard has to say it where the choice is made.
test('Quick Setup warns when its own answer would open the network with no login', () => {
  const rows = [{ url: 'http://192.168.1.24:9000' }];
  const w = (net, r, user, pass) => F.qsNoAuthText(net, r, user, pass);
  assert.match(w(true, rows, '', ''), /no login/, 'both fields blank is the install this exists for');
  assert.equal(w(false, rows, '', ''), '', 'this machine only: nothing to warn about');
  assert.equal(w(true, [], '', ''), '', 'a loopback -listen advertises no address, so the choice opens nothing');
  assert.equal(w(true, rows, 'admin', 'hunter2'), '', 'both fields filled is the auth_enabled qsSave posts');
  assert.match(w(true, rows, 'admin', ''), /no login/, 'a username with no password activates no login');
  assert.match(w(true, rows, '', 'hunter2'), /no login/, 'nor a password with no username');
});

test('the Quick Setup warning is wired to the choice and to both fields, and blocks neither', () => {
  assert.ok(html.indexOf('id="qsNoAuthWarn"') > html.indexOf('id="qsPw"')
    && html.indexOf('id="qsNoAuthWarn"') < html.indexOf('id="qsGo"'),
    'the bubble belongs inside the dialog, under the two fields it names');
  assert.match(extract('function updateQsNoAuthWarn'), /qsNoAuthText\(/);
  assert.match(extract("wireSeg('qsAcc'"), /updateQsNoAuthWarn\(\)/,
    'the choice must warn at the click, not at the POST');
  assert.match(script, /\$\('qsUser'\)\.addEventListener\('input',\s*updateQsNoAuthWarn\)/);
  assert.match(script, /\$\('qsPass'\)\.addEventListener\('input',\s*updateQsNoAuthWarn\)/,
    'per keystroke, so it clears as the fields above it are filled in');
  assert.match(extract('async function loadAccess'), /updateQsNoAuthWarn\(\)/,
    'the address list arrives from that fetch, which can land after the dialog is up');
  assert.doesNotMatch(extract('async function qsSave'), /qsNoAuth/,
    'it warns about the choice; it does not gate Start monitoring');
});

// updateQsNoAuthWarn is the wizard's show path - nothing else puts this bubble on
// screen - so only running it pins that the answer reaches the operator. The
// access choice is read off the pills the way qsSave reads it: the second <b> of
// #qsAcc is "Anyone on my network", so the two fakes carry `on` between them.
const QS_WARN_SRC = [extract('function netOpenNoAuth'), extract('function qsNoAuthText'),
  extract('function updateQsNoAuthWarn')].join('\n') + '\nreturn updateQsNoAuthWarn;';
function qsWarnDriver() {
  const pill = which => ({ classList: { contains: c => c === 'on' && els.qsAcc.network === which } });
  const els = {
    qsAcc: { network: false, querySelectorAll: () => [pill(false), pill(true)] },
    qsUser: { value: '' }, qsPass: { value: '' }, qsNoAuthText: { innerHTML: '' },
    qsNoAuthWarn: { classList: { toggle(cls, on) { els.qsNoAuthWarn.toggled = { cls, on }; } } },
  };
  const compile = new Function('$', 'accessLanUrls', QS_WARN_SRC);
  return ({ network = true, rows = [], user = '', pass = '' } = {}) => {
    els.qsAcc.network = network; els.qsUser.value = user; els.qsPass.value = pass;
    compile(id => els[id], rows)();
    return { text: els.qsNoAuthText.innerHTML, toggled: els.qsNoAuthWarn.toggled };
  };
}

test('the Quick Setup bubble is put on screen for the open answer and taken off it for every other', () => {
  const rows = [{ url: 'http://192.168.1.24:9000' }];
  const warn = qsWarnDriver();
  const open = warn({ rows });
  assert.deepEqual(open.toggled, { cls: 'show', on: true }, 'the class is the whole show path');
  assert.match(open.text, /no login/, 'and the copy has to be written, not only the class flipped');
  // Each of these follows a shown bubble on the SAME element, so the empty string
  // is evidence the copy was cleared rather than the value it started at.
  for (const [why, answer] of [
    ['this machine only reaches no network', { rows, network: false }],
    ['a loopback -listen advertises no address, so the choice opens nothing', { rows: [] }],
    ['both fields filled is the auth_enabled qsSave posts', { rows, user: 'admin', pass: 'hunter2' }],
  ]) {
    warn({ rows });
    const shut = warn(answer);
    assert.equal(shut.toggled.on, false, why);
    assert.equal(shut.text, '', `${why}: the copy goes with the bubble`);
  }
  // The copy goes in through innerHTML, for its <b>. That is only safe while
  // qsNoAuthText returns literals, so hand every input it reads a marker - the
  // two fields, and the address list the daemon supplies - and require none of it
  // back. The marker outlives escaping, so escaping it would not rescue this.
  // (Both fields at once cannot warn: that is a login.)
  for (const [user, pass] of [['MARK<script>', ''], ['', 'MARK<script>']]) {
    const echo = warn({ rows: [{ url: 'http://MARK:9000', iface: 'MARK' }], user, pass });
    assert.match(echo.text, /no login/, 'the hostile answer is still the open one, so there is copy to inspect');
    assert.doesNotMatch(echo.text, /MARK/,
      'qsNoAuthText interpolates nothing it is handed, which is the whole licence for that innerHTML');
  }
});

// At phone width a long IPv6 URL wraps to two lines inside this pill, and .url-a
// hides no overflow, so a fixed height paints the second line below the border,
// over the row beneath. Only IPv6 rows are long enough to reach that.
test('the address pill grows for a long IPv6 URL instead of spilling out of it', () => {
  const rule = html.match(/\n\s*\.url-a\{[^}]*\}/)[0];
  assert.match(rule, /min-height:\s*30px/);
  assert.doesNotMatch(rule, /[^-]height:\s*30px/,
    'a fixed height clips or spills the second line of a wrapped IPv6 URL');
});

// This tip has to be readable in one hover, so it carries facts about the panel
// and nothing else. Address-reservation advice is about running a LAN, and is the
// likeliest line here to be quietly wrong for the reader. The rotation caveat
// stays: the IPv6 row shown may be a temporary address, and nothing here can say
// which.
test('the address-list tooltip states facts about this panel, not advice about running a LAN', () => {
  const tip = html.match(/data-tip="Where the dashboard answers[^"]*"/)[0];
  assert.doesNotMatch(tip, /DHCP/, 'address-reservation advice is not a fact about this panel');
  assert.match(tip, /rotate/, 'the do-not-bookmark caveat has to stay');
  assert.ok(tip.length < 1000, `tooltip is ${tip.length} chars`);
});

// Dead plumbing in both directions: the server populated warnings and the client
// read only r.ok, so the caveat that local-only CANNOT block visitors arriving
// through a declared reverse proxy reached nobody. Pin both ends together, and
// run the client half rather than read it: only the server knows which caveat
// applies, so which sentence lands in the toast is the whole point.
async function drivePostAccess(resp) {
  const toasts = [];
  const msg = { textContent: '' };
  const post = new Function('$', 'fetch', 'flashStatus',
    extract('async function postAccess') + '\nreturn postAccess;')(
    () => msg, async () => ({ ok: true, json: async () => resp, text: async () => '' }),
    t => toasts.push(t));
  return { ok: await post({ access: 'local' }), toasts, msg };
}

test('a caveat the server returns with a successful access save reaches the operator', async () => {
  const said = 'Local-only will not exclude visitors arriving through the reverse proxy you declared.';
  const one = await drivePostAccess({ warnings: [said] });
  assert.equal(one.ok, true, 'a caveat is not a refusal - the save happened');
  assert.deepEqual(one.toasts, [said],
    'the server writes this sentence and only the server knows which caveat applies; '
    + 'a fixed client string would be wrong the day the server adds a second one');
  assert.equal(one.msg.textContent, '',
    'Save blanks #settingsMsg and closes the drawer, so the toast is what outlives it');
  const two = await drivePostAccess({ warnings: ['First.', 'Second.'] });
  assert.deepEqual(two.toasts, ['First. Second.'], 'every caveat is shown, not just the first');
  assert.deepEqual((await drivePostAccess({})).toasts, [], 'and a clean save says nothing');
  assert.match(readSource(here, '..', 'auth.go'), /status\["warnings"\]/,
    'the server half of this must still be there');
});

// --- the heartbeat Test button ----------------------------------------------
//
// Healthchecks.io, Uptime Kuma push and every other push-style watchdog count ANY
// request as a check-in, so this button is not a rehearsal: one click really does
// reset the countdown. That makes two things load-bearing. The URL sent has to be
// the one visible in the field (testing a saved value while the operator edits a
// different one reports on the wrong watchdog), and the path has to stay relative
// so a dashboard served under a subpath still reaches its own API. Both are driven
// through the REAL click handler lifted out of index.html.
function driveHeartbeatTest({ url = 'https://hc-ping.com/uuid', ok = true, body = '', fetchFails = false } = {}) {
  let handler = null;
  const btn = { disabled: false, innerHTML: 'Test', addEventListener: (_ev, fn) => { handler = fn; } };
  const msg = { textContent: '' };
  const els = { testHeartbeat: btn, setHeartbeat: { value: url }, settingsMsg: msg };
  const calls = [], timers = [];
  const fetchStub = async (u, opt) => {
    // Snapshot the button as the request leaves: after the await it is restored,
    // so this is the only place the in-flight state can be seen.
    calls.push({ url: u, opt, disabledInFlight: btn.disabled, labelInFlight: btn.innerHTML });
    if (fetchFails) throw new Error('network went away');
    return { ok, status: ok ? 200 : 502, text: async () => body };
  };
  const register = new Function('$', 'fetch', 'setTimeout', 'document',
    extract("$('testHeartbeat').addEventListener('click'") + ');');
  register(id => els[id], fetchStub, (fn, ms) => { timers.push({ fn, ms }); }, FOCUSLESS_DOC);
  return handler().then(() => ({ btn, msg, calls, timers }));
}

// Neither Test button goes through btnBusy - each swaps its own label for a
// spinner - so each has to hand the keyboard back itself, and the two are driven
// here rather than trusted to stay in step. The stub button blurs itself when it
// is disabled, the way a real one does.
function driveNotifyTest(which, { focused = false, url = 'https://example.test/hook' } = {}) {
  let handler = null;
  const pageBody = { tag: 'BODY' };
  const doc = { body: pageBody, activeElement: pageBody };
  const btn = { _disabled: false, innerHTML: 'Test', addEventListener: (_ev, fn) => { handler = fn; },
    get disabled() { return this._disabled; },
    set disabled(v) { this._disabled = v; if (v && doc.activeElement === this) doc.activeElement = doc.body; },
    focus() { doc.activeElement = this; } };
  const msg = { textContent: '' };
  const els = { [which]: btn, settingsMsg: msg,
    setHeartbeat: { value: url }, setWebhook: { value: url }, setWebhookFormat: { value: 'json' } };
  const fetchStub = async () => ({ ok: true, status: 200, text: async () => '' });
  const register = new Function('$', 'fetch', 'setTimeout', 'document',
    extract("$('" + which + "').addEventListener('click'") + ');');
  register(id => els[id], fetchStub, () => {}, doc);
  if (focused) doc.activeElement = btn;
  return handler().then(() => ({ btn, msg, doc }));
}

test('the Test buttons give the keyboard back once the test has been sent', async () => {
  for (const which of ['testHeartbeat', 'testWebhook']) {
    const pressed = await driveNotifyTest(which, { focused: true });
    assert.equal(pressed.doc.activeElement, pressed.btn,
      which + ': pressing Test with the keyboard threw focus to <body>, so the answer the button ' +
      'just wrote was a whole drawer away from where the keyboard had been left');
    const clicked = await driveNotifyTest(which);
    assert.equal(clicked.doc.activeElement, clicked.doc.body,
      which + ': a button nobody was on must not take the keyboard when it finishes');
  }
});

test('the heartbeat Test button refuses an empty field instead of checking in with nothing', async () => {
  const { calls, msg, btn } = await driveHeartbeatTest({ url: '   ' });
  assert.equal(calls.length, 0,
    'a blank or whitespace-only field must never reach the server: it would be a 400 dressed up as a test');
  assert.match(msg.textContent, /heartbeat URL/,
    'and the operator has to be told which field is empty');
  assert.equal(btn.disabled, false, 'a refusal is instant, so the button must stay usable');
});

test('the heartbeat Test button posts the typed URL to the heartbeat endpoint', async () => {
  const { calls, msg } = await driveHeartbeatTest({ url: '  https://hc-ping.com/typed  ' });
  assert.equal(calls.length, 1, 'one click, one check-in');
  assert.equal(calls[0].url, 'api/notify/heartbeat/test',
    'relative with no leading slash - a leading slash escapes a subpath deployment and 404s');
  assert.equal(calls[0].opt.method, 'POST', 'the endpoint answers 405 to anything else');
  assert.equal(calls[0].opt.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].opt.body), { url: 'https://hc-ping.com/typed' },
    'the value currently in the field wins over whatever is saved, trimmed the same way the refusal trims');
  assert.match(msg.textContent, /checked in/,
    'the reply has to say a real check-in was recorded - the watchdog countdown just restarted');
});

test('a refused heartbeat test shows what the server said, not a generic failure', async () => {
  // Wire format copied from the real 502 body: notify formats a bad status as
  // "status %d", and the handler prefixes it.
  const { msg } = await driveHeartbeatTest({ ok: false, body: 'ping failed: status 404' });
  assert.equal(msg.textContent, 'Test failed: ping failed: status 404',
    'the server text names the actual fault, and it is already scrubbed of the URL');
  const dead = await driveHeartbeatTest({ fetchFails: true });
  assert.equal(dead.msg.textContent, 'Test failed.',
    'a dead connection has no server text to show, and must not read as a success');
});

test('the heartbeat Test button spins while the check-in is in flight, and comes back', async () => {
  const done = await driveHeartbeatTest();
  assert.equal(done.calls[0].disabledInFlight, true,
    'a live button takes a second click, and each click is another real check-in');
  assert.match(done.calls[0].labelInFlight, /btn-spin/,
    'a watchdog that is slow to answer looks identical to a hang without the spinner');
  assert.equal(done.btn.disabled, false, 'and it has to be usable again afterwards');
  assert.equal(done.btn.innerHTML, 'Test', 'with its own label back, not a spinner left up forever');
  for (const broken of [await driveHeartbeatTest({ ok: false, body: 'nope' }),
                        await driveHeartbeatTest({ fetchFails: true })]) {
    assert.equal(broken.btn.disabled, false, 'a failed test must not leave the button stuck');
    assert.equal(broken.btn.innerHTML, 'Test', 'nor leave the spinner up');
  }
});

test('the heartbeat result clears itself, without wiping a newer message', async () => {
  const done = await driveHeartbeatTest();
  assert.equal(done.timers.length, 1);
  assert.equal(done.timers[0].ms, 4000, 'same dwell as the webhook test result');
  done.timers[0].fn();
  assert.equal(done.msg.textContent, '', 'the success line goes away on its own');
  const raced = await driveHeartbeatTest();
  raced.msg.textContent = 'Saved.';
  raced.timers[0].fn();
  assert.equal(raced.msg.textContent, 'Saved.',
    'settingsMsg is shared, so a late timer must not blank whatever replaced its own line');
});

// The two rows sit one above the other with a fixed label column, so any
// difference in how the field is wrapped shows up as misaligned inputs.
test('the heartbeat field is wrapped and sized exactly like the webhook one', () => {
  const lines = html.split('\n');
  const at = lines.findIndex(l => l.includes('id="setHeartbeat"'));
  const row = lines.slice(at - 1, at + 4).join('\n');
  assert.match(row, /<div class="server-search">\s*<input type="text" id="setHeartbeat"/,
    'the input needs the flex wrapper, or it stretches full width and the two rows stop lining up');
  assert.match(row, /<button class="btn" id="testHeartbeat" type="button">Test<\/button>/,
    'the Test button belongs inside that wrapper, beside its own field');
  assert.match(row, /<\/button>\s*<\/div>\s*<\/div>/, 'and the wrapper has to be closed');
  const size = html.match(/\n\s*#testWebhook[^{]*\{[^}]*width:90px[^}]*\}/)[0];
  assert.match(size, /#testHeartbeat/, 'without this the two Test buttons are different widths');
  const hold = html.match(/\n\s*#testWebhook[^{]*\{min-width:54px;\}/)[0];
  assert.match(hold, /#testHeartbeat/, 'without this the button shrinks when the spinner replaces its label');
  assert.doesNotMatch(html, /[^,]#testHeartbeat\s*\{/,
    'extend the webhook selectors instead of copying the declarations, which drift apart');
});

// The dangerous misreading is that Test is a rehearsal. It is not: the watchdog
// records the check-in and starts its countdown over, which can mask a real
// outage for a full period.
test('the heartbeat tip says Test is a real check-in', () => {
  const tip = html.match(/data-tip="Pingularity pings this URL[^"]*"/)[0];
  assert.match(tip, /\n• Test sends a real check-in/, 'a bullet, shaped like the ones already there');
  assert.match(tip, /resets the watchdog/, 'saying it is real is only half of it - name the consequence');
  assert.match(tip, /\n• Pausing monitoring stops the pings/, 'the existing bullets stay');
  assert.match(tip, /\n• Blank = off\./, 'both of them');
  assert.doesNotMatch(tip, /simulat/, 'nothing here may read as a rehearsal');
});

test('a long settings message wraps inside its own column instead of moving the buttons', () => {
  // Sized to its own text the message overflowed the action row, and the iperf3
  // no-server warning pushed Reset tiles onto a line of its own.
  const rule = html.match(/\n\s*#settingsMsg\s*\{[^}]*\}/);
  assert.ok(rule, 'the message needs its own rule, or it sizes to its text and overflows the row');
  assert.match(rule[0], /flex:\s*1 1 0/, 'it has to take the leftover space rather than demand its own');
  assert.match(rule[0], /min-width:\s*0/,
    'without this a long unbroken message refuses to shrink below its content width');
  const foot = html.match(/id="resetSettings"[^>]*>/)[0];
  assert.doesNotMatch(foot, /margin-left:auto/,
    'the message column does the spacing now; two mechanisms for it drift apart');
});

test('every save that does not save turns the button red', () => {
  const rule = html.match(/\n\s*\.btn\.err\s*\{[^}]*\}/);
  assert.ok(rule, 'the failed-save state needs its own rule');
  assert.match(rule[0], /var\(--down\)/,
    'it has to use the palette down colour, so every theme gets its own red');

  const at = html.indexOf("$('saveSettings').addEventListener('click'");
  const end = html.indexOf('saveInFlight=false', at);
  const handler = html.slice(at, end);
  assert.ok(at > 0 && end > at, 'could not find the save handler');
  // Every bail-out routes through saveFailed. A path that writes the message
  // directly would explain itself and still leave the button looking normal.
  assert.doesNotMatch(handler, /\$\('settingsMsg'\)\.textContent\s*=/,
    'a blocked save wrote the message without marking the button');
  assert.match(handler, /classList\.remove\('err'\)/,
    'each attempt has to start clean, or a retry that works still looks failed');
  assert.match(html.slice(html.indexOf('function openDrawer(')), /classList\.remove\('err'\)/,
    'a failure that was discarded must not colour a freshly opened drawer');
});

// A server can be chosen and in neither pane: saved in Montreal, then a search for
// Toronto, or a pin restored from a backup. Without a row the picker shows nothing
// chosen while every run still uses it, and unstarring the last saved copy would
// leave no way back to it.
test('the chosen server is always shown, even when neither list holds it', () => {
  const p = drivePicker();
  p.els.setServer.value = '1993';
  p.els.setServer.selectedOptions = [{ textContent: 'CalNect - Montréal, QC, Canada (356 km)' }];
  p.fpAdoptSaved([]);
  p.fpAdopt([{ id: '55', sponsor: 'Rogers', name: 'North York, ON' },
             { id: '66', sponsor: 'Bell', name: 'Toronto, ON' }]);
  const ids = fpIds(p.els.fpAll);
  assert.ok(ids.includes('1993'),
    `the chosen server has no row: results were ${JSON.stringify(ids)}`);
  const row = fpRowOf(p.els.fpAll, '1993');
  assert.match(fpBtn(row).innerHTML, /CalNect/, 'its label should come from the resolved option');
  assert.ok(fpBtn(row).className.includes('on'), 'and it should read as the chosen one');
});

test('a chosen server already listed is not shown twice', () => {
  const p = drivePicker();
  p.els.setServer.value = '55';
  p.els.setServer.selectedOptions = [{ textContent: 'Rogers - North York, ON (5 km)' }];
  p.fpAdoptSaved([]);
  p.fpAdopt([{ id: '55', sponsor: 'Rogers', name: 'North York, ON' }]);
  assert.deepEqual(fpIds(p.els.fpAll).filter(x => x === '55'), ['55']);
});

test('unstarring the last copy of a chosen server leaves a row to re-star', () => {
  const p = drivePicker();
  p.els.setServer.value = '1993';
  p.els.setServer.selectedOptions = [{ textContent: 'CalNect - Montréal, QC (356 km)' }];
  p.fpAdoptSaved([{ id: '1993', sponsor: 'CalNect', name: 'Montréal, QC' }]);
  p.fpAdopt([{ id: '7', sponsor: 'Bell', name: 'Toronto, ON' }]);
  p.fpToggleStar('1993');
  assert.deepEqual(p.saved(), [], 'it should leave the saved list');
  assert.ok(fpIds(p.els.fpAll).includes('1993'),
    'but it must still have a row, or one stray click strands the server a run uses');
});

// Browsing is not committing. A search moves the list; the scope a run uses is
// changed only by choosing something, never by looking around.
test('server list: searching a city moves the list without committing a scope', async () => {
  const { api, els, fetches } = driveServers();
  els.serverCity.value = 'Toronto';
  const search = api.searchServers();
  await tick();
  fetches[0].ok({ lat: 43.7, lon: -79.4, location: 'Toronto, ON', servers: [{ id: 't' }] });
  await search; await tick();
  const st = api.state();
  assert.equal(st.browseLoc, '43.7,-79.4', 'the list should follow the search');
  assert.equal(st.pendingServer, '', 'and a search must not silently unpin a chosen server');
});

// --- review fixes: proven failing before the change, passing after ---

// A settings load rebuilds the kept list from the payload, which carries no
// pings. The loader must refill them; its "already answered for this list"
// guard remembered the REQUEST, not what came back, so the column went blank
// and stayed blank.
function driveStoredPings(pings) {
  const calls = [];
  const src = "let speedServers=[], serverTabSeen=true, FP_MAX=12;\n"
    + 'function serverTabActive(){ return true; } function fpNote(){} function fpDraw(){}\n'
    + script.match(/let fpStoredGen=0, fpStoredFor='';/)[0] + '\n'
    + extract('async function fpLoadStoredPings') + '\n'
    + extract('function fpAdoptSaved') + '\n'
    + 'return { fpAdoptSaved, saved: () => speedServers };';
  const api = new Function('fetch', 'encodeURIComponent', src)(
    url => { calls.push(url); return Promise.resolve({ ok: true, json: () => Promise.resolve({ pings }) }); },
    encodeURIComponent);
  return { ...api, calls: () => calls };
}

test('the kept servers\u2019 pings come back after a settings load, not just the first one', async () => {
  const p = driveStoredPings({ 1: 8.5, 2: 12 });
  const list = [{ id: 1, sponsor: 'A' }, { id: 2, sponsor: 'B' }];
  p.fpAdoptSaved(list);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(p.calls().length, 1, 'the first load asks for the history pings');
  assert.equal(p.saved()[0].ping, 8.5, 'and fills them in');

  // Save, or reopening the drawer, adopts the same list again - rebuilt, so
  // ping-less. This is the common case: a kept server is usually not in
  // whatever browse listing the pane below holds, so nothing else refills it.
  p.fpAdoptSaved(list);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(p.calls().length, 2, 'fresh truth with no pings has to be asked for again');
  assert.equal(p.saved()[0].ping, 8.5, 'or the Ping column reads \u2014 until the user hits refresh');
});

test('starring the held row keeps the server\u2019s name and coordinate', () => {
  // The held row is the chosen server that neither pane lists - the picker
  // rebuilds it from what it learned earlier. Starring it used to read the
  // browse listing alone, which by definition does not hold it.
  const p = drivePicker({ chosen: '1993' });
  p.fpAdopt([SRV('1993', { sponsor: 'CalNect', name: 'Montreal, QC', country: 'CA', lat: 45.5, lon: -73.57 })]);
  p.fpAdopt([SRV('77', { sponsor: 'Rogers', name: 'Toronto, ON', lat: 43.7, lon: -79.4 })]); // 1993 is now held, not listed
  p.fpToggleStar('1993');
  const kept = p.saved().find(s => s.id === '1993');
  assert.ok(kept, 'the star took');
  assert.equal(kept.sponsor, 'CalNect', 'and kept the name the row was showing a moment earlier');
  assert.equal(kept.name, 'Montreal, QC');
  assert.equal(kept.lat, 45.5, 'and its coordinate - without one the daemon cannot enter its city in the race, which is what starring is for');
  assert.equal(kept.lon, -73.57);
});

test('closing the drawer retires a refused server ID', () => {
  // The refusal blocks the next Save on purpose. It must not survive the
  // drawer: the box it names is emptied on close, so a later Save would be
  // refused over a search the user has already walked away from.
  const els = { gearBtn: { setAttribute() {}, focus() {} }, serverCity: { value: 'x' } };
  const drawer = { style: {}, classList: { remove() {} }, contains: () => false };
  const src = "let serverPinRefused='47343', serverErrShown='';\n"
    + 'function clearServerFieldError(){} function syncBlackout(){}\n'
    + extract('function closeDrawer') + '\n'
    + 'return { closeDrawer, refused: () => serverPinRefused };';
  const api = new Function('$', '_drawer', 'document', src)(id => els[id], drawer, { activeElement: null });
  api.closeDrawer();
  assert.equal(api.refused(), '', 'a refusal the user closed the drawer on cannot block an unrelated Save later');
});

test('the range averages describe runs, not the servers a round rejected', () => {
  const avg = new Function('spMeasured', 'pingMeasured', extract('function spdAverages') + '\nreturn spdAverages;')(
    (p, k) => typeof p[k] === 'number', p => typeof p.ping_ms === 'number');
  // One run of a Best-of round kept with Discard losers off: the winner and
  // two servers it beat. The winner is what the test measured.
  const rows = [
    { down_mbps: 300, up_mbps: 30, ping_ms: 8 },
    { down_mbps: 50, up_mbps: 5, ping_ms: 40, round_ts: 1 },
    { down_mbps: 70, up_mbps: 7, ping_ms: 60, round_ts: 1 },
  ];
  assert.deepEqual(avg(rows), { down: 300, up: 30, ping: 8 },
    'a loser is charted, but it is not a run: averaging it in understates download and flatters ping');
  const count = new Function(script.match(/const spdRunCount = [^;]*;/)[0] + '\nreturn spdRunCount;')();
  assert.equal(count(rows), 1, 'and the caption counts the same rows the average did, not the charted ones');
  // The denominator is the RUNS in range, not every row: X-Total-Count counts
  // the other servers a Best-of round measured, and the numerator deliberately
  // does not, so comparing them understated the mean's coverage about
  // threefold. spdTotal is the fallback for a daemon older than the header.
  assert.match(script, /spdAvgNote\(spdSampled, spdTotalRuns\|\|spdTotal, spdRunCount\(spdData\)\)/, 'at both call sites');
  assert.equal((script.match(/spdAvgNote\(spdSampled, spdTotalRuns\|\|spdTotal, spdRunCount\(spdData\)\)/g) || []).length, 2);
  assert.match(script, /totalRuns = parseInt\(r\.headers\.get\('X-Total-Runs'\)\|\|'0',10\)\|\|0;/,
    'and it comes from the daemon, which is the only place that can count them');
});

// The data estimate predicts what the LINK will carry: the recorded average is
// a whole round's bytes at whatever count those rounds measured, so the count
// the history was measured under is the divisor - and settings cannot supply
// it, because saving a new count changes settings and not the history.
// `windows` (a list of {days,start,end}) turns the speedtest schedule ON and
// hands schedRunsPerDay the rows collectWindows would have read off the DOM;
// covGrid and schedRunsPerDay themselves are the page's own.
function driveEstimate({ avgDown = 0, avgUp = 0, avgServers = 1, box = '1', mins = '60', windows = null } = {}) {
  const wi = { textContent: '' };
  const el = { classList: { add() {}, remove() {}, toggle() {} }, style: {}, querySelector: () => wi };
  const text = { innerHTML: '' };
  const els = {
    speedDataEst: el, speedDataEstText: text,
    setSpeedEngine: { checked: false }, setStEnabled: { checked: true },
    setSpeed: { value: mins }, setSpeedBestOf: { value: box },
    setSchedSpeedEnabled: { checked: !!windows },
  };
  const src = `let speedAvgDown=${avgDown}, speedAvgUp=${avgUp}, speedAvgServers=${avgServers};\n`
    + script.match(/const EST_RUN_DOWN=[^;]*;/)[0] + '\n'
    + script.match(/const bytesStr = b => \{[\s\S]*?\n\};/)[0] + '\n'
    + `function collectWindows(){ return ${JSON.stringify(windows || [])}; }\n`
    + extract('function covGrid') + '\n'
    + extract('function schedRunsPerDay') + '\n'
    + extract('function numOf') + '\n' + extract('function intOf') + '\n'
    + extract('function updateSpeedEstimate') + '\n'
    + 'return updateSpeedEstimate;';
  const run = new Function('$', src)(id => els[id]);
  run();
  return wi.textContent + text.innerHTML;
}

test('the data estimate scales by the count the history was measured under, not the one just saved', () => {
  const MB = 1e6;
  // Twenty single-server runs of ~200 MB each are on record. The user types 8
  // and saves: the link is about to carry eight times what it did, and that is
  // what the only metered-data figure in the drawer has to say - before the
  // click and after it.
  const at8 = driveEstimate({ avgDown: 200 * MB, avgUp: 20 * MB, avgServers: 1, box: '8' });
  assert.match(at8, /38\.4 GB down/, 'eight servers a run, on top of a one-server history');
  // The mirror: history recorded at Best of 8, box back to 1.
  const at1 = driveEstimate({ avgDown: 1600 * MB, avgUp: 160 * MB, avgServers: 8, box: '1' });
  assert.match(at1, /4\.8 GB down/, 'and one server a run, on top of an eight-server history');
  // Unchanged: the count in the box matches what the history measured.
  const same = driveEstimate({ avgDown: 1600 * MB, avgUp: 160 * MB, avgServers: 8, box: '8' });
  assert.match(same, /38\.4 GB down/, 'the recorded average, as measured');
  // Before any test has run the fallback constants are per server already.
  assert.match(driveEstimate({ box: '4' }), /19\.2 GB down/, 'no history: four times the single-server estimate');
  assert.doesNotMatch(script, /savedBestOfN/, 'the settings-derived divisor is gone: it became the new count the moment it was saved');
  assert.match(script, /speedAvgServers = Math\.max\(1, s\.speed_avg_servers\|\|1\)/, 'the divisor comes from the daemon, which counts what the runs measured');
});

// The scheduler is gated on the speedtest windows (Controller.SpeedAllowed), so
// an hourly test confined to office hours does not run 24 times a day - but the
// estimate read the interval alone, and went on claiming 24 tests and a full
// month of bytes. On a metered link that is roughly a four-fold over-statement,
// in the one figure the README calls a measured lower bound. A slot that comes
// due outside a window is DEFERRED rather than dropped (the scheduler re-checks
// and fires as the window opens, without moving its anchor), so each window
// opening pays for one catch-up run on top of those the window has room for.
test('the data estimate counts the speedtest schedule, not just the interval', () => {
  const plain = driveEstimate({ mins: '60' });
  assert.match(plain, /24 tests\/day/);
  assert.match(plain, /4\.8 GB down/);
  // 09:00-17:00 on weekdays: eight runs on each of five days, not 24 every day.
  const office = driveEstimate({ mins: '60', windows: [{ days: '0111110', start: 540, end: 1020 }] });
  assert.match(office, /6 tests\/day/, '40 runs a week is under six a day');
  assert.doesNotMatch(office, /24 tests\/day/);
  assert.match(office, /1\.1 GB down/, 'and the bytes move with the count, not just the caption');
  // A window that covers everything costs exactly what no schedule costs.
  assert.equal(driveEstimate({ mins: '60', windows: [{ days: '1111111', start: 0, end: 0 }] }), plain);
  // A window narrower than the interval still runs once when it opens, so the
  // figure is under one a day rather than zero - and "0 tests/day" beside a real
  // pile of bytes is a contradiction.
  const thin = driveEstimate({ mins: '60', windows: [{ days: '0000010', start: 540, end: 570 }] });
  assert.match(thin, /<1 test\/day/);
  assert.doesNotMatch(thin, /0 tests\/day/);
  // The schedule changes it, so every path that edits a window has to redraw it.
  assert.match(extract('function updateConflictWarnings'), /updateSpeedEstimate\(\)/,
    'window edits all land in updateConflictWarnings');
  assert.match(script, /\$\('setSchedSpeedEnabled'\)\.addEventListener\('change', \(\)=>\{ updateSchedDisabled\(\); updateSpeedEstimate\(\);/,
    'and turning the schedule itself on or off redraws it too');
});

// The runs table used to refresh only when opened, after a delete, or after a
// manual RUN in this tab - so a table left open went stale for up to an hour
// while scheduled runs (and a Best-of round's members) landed behind it.
test('an open runs table follows results as they land', () => {
  const calls = [];
  const build = ({ open = true, page = 1, busy = false }) => new Function('$', 'document',
    `let runsPage=${page}, runsBusy=${busy}; const calls=[];\n`
    + `function runsOpen(){ return ${open}; } function loadRuns(){ calls.push(1); return Promise.resolve(true); }\n`
    + 'function focusMark(){ return null; } function refocus(){}\n'
    + extract('function runsFollowLive')
    + '\nreturn { runsFollowLive, calls };')(
      () => ({ contains: () => false, querySelectorAll: () => [] }), { activeElement: null });
  let p = build({}); p.runsFollowLive();
  assert.equal(p.calls.length, 1, 'open, on the first page, idle: the new row appears on its own');
  p = build({ open: false }); p.runsFollowLive();
  assert.equal(p.calls.length, 0, 'closed: no request for a table nobody is looking at');
  p = build({ page: 3 }); p.runsFollowLive();
  assert.equal(p.calls.length, 0, 'page 3: a new run pushes every row down a page, so it must not shuffle under the reader');
  p = build({ busy: true }); p.runsFollowLive();
  assert.equal(p.calls.length, 0, 'mid-delete: the rebuild would clobber the row the focus logic is counting on');

  // The poll already knows when a run lands - it tracks the newest run's
  // timestamp - and the SERVER name is not the signal: the incumbent rule
  // keeps the same server run after run.
  assert.match(script, /if \(s\.speed && s\.speed\.ts !== lastSpeedTs\)\{\s*lastSpeedTs = s\.speed\.ts;\s*runsFollowLive\(\);/,
    'the status poll compares the newest run\u2019s ts before it stores it, and follows on a change');
  const del = script.slice(script.indexOf("$('runsBody').addEventListener('click'"), script.indexOf("$('runsToggle').addEventListener"));
  assert.match(del, /runsBusy=true/, 'a delete marks the table busy for the window its fetch is in flight');
  assert.match(del, /runsBusy=false/, 'and clears it');
});

test('the delete confirm admits it may take a whole round, and the toast says how many went', () => {
  const del = script.slice(script.indexOf("$('runsBody').addEventListener('click'"), script.indexOf("$('runsToggle').addEventListener"));
  assert.match(del, /same round/i,
    'one confirm that says "this run" while the cascade takes every server the round measured is a prompt that lies about what it destroys');
  assert.match(del, /deleted/,
    'and the toast reads the count back from the daemon rather than always saying one run went');
  assert.match(del, /runs?'/, 'singular for a run, plural for a round');
});

test('Save refuses a number the browser already knows is out of range', () => {
  // -5 days of retention was being saved as 0, which the daemon reads as KEEP
  // FOREVER - the opposite of what was typed - and the drawer closed reporting
  // success. Every one of these fields declares its own min/max in the markup,
  // so the browser has already judged them.
  const pick = new Function(extract('function invalidNumberField') + '\nreturn invalidNumberField;')();
  const el = (ok, extra) => Object.assign({ checkValidity: () => ok, id: 'x' }, extra);
  assert.equal(pick([el(true), el(true)]), null, 'all in range: nothing to stop');
  assert.equal(pick([]), null);
  assert.equal(pick(null), null);
  const bad = el(false, { id: 'setRetention' });
  assert.equal(pick([el(true), bad, el(true)]), bad, 'the first out-of-range field is the one to point at');
  assert.equal(pick([el(false, { disabled: true })]), null, 'a disabled field is not the user\u2019s problem');

  const save = script.slice(script.indexOf("$('saveSettings').addEventListener('click'"), script.indexOf("msg.textContent='Saving\u2026'"));
  assert.match(save, /invalidNumberField/, 'the save handler consults it before it posts anything');
  assert.match(save, /saveFailed\(/, 'and refuses with a message, the way its six other gates do');
});

// A retention box the user emptied saved as 0, and 0 means KEEP FOREVER - the
// Data card says so in bold. getField's 'day' kind has no shipping-default
// fallback the way 'int' and 'min' do (numOf('') is NaN, and the 'day' reader
// answers an unreadable box with 0), so clearing "365" turned a year into
// forever with the drawer closing on success and nothing said. The same
// silence the negative case was closed for.
// The three boxes are `required` now, which is what makes the browser call an
// empty one invalid so the gate above can stop on it.
test('an emptied retention box is refused rather than saved as keep-forever', () => {
  SF.setField('setSpeedRet', 'day', 365 * 86400);
  assert.equal(els.setSpeedRet.value, 365);
  els.setSpeedRet.value = '';
  assert.equal(SF.getField('setSpeedRet', 'day'), 0,
    'the reader still turns a blank box into 0 = keep forever, which is exactly why a blank box must not reach it');
  for (const id of ['setRetention', 'setSpeedRet', 'setDowntime'])
    assert.match(html, new RegExp('<input type="number" id="' + id + '"[^>]*\\srequired[\\s>]'),
      id + ' has to be required, or an empty box sails past the gate and saves as forever');
  // And the card says so before the Save does. `required` turns clearing a box into
  // a refusal, and "0 = keep forever" on its own does not tell anyone that clearing
  // the box is not the same thing - so without this line the only way to learn it
  // is to be refused.
  assert.ok(html.includes('Each box needs a number - to keep everything, type 0 rather than clearing it.'),
    'the Data card no longer says how to keep a dataset forever, leaving a refused Save to teach it');

  // And the gate pressed, not read: an empty box and an out-of-range one are
  // different mistakes, and "outside the range it allows" in front of a box
  // holding nothing at all explains nothing.
  const said = [];
  const gate = new Function('_drawer', 'activateTab', 'saveFailed', 'fieldName',
    extract('function invalidNumberField') + '\n'
    + extract('{ const bad=invalidNumberField(') + '\nreturn "saved";');
  const field = (validity, ok) => ({ id: 'setSpeedRet', min: '0', max: '', validity,
    checkValidity: () => ok, closest: () => ({ dataset: { tab: 'retention' } }), focus() {} });
  const press = f => { said.length = 0;
    return gate({ querySelectorAll: () => [f] }, t => said.push(['tab', t]),
      m => said.push(['said', m]), () => 'Speed'); };

  assert.equal(press(field({ valueMissing: true }, false)), undefined, 'an empty box stops the save here');
  assert.deepEqual(said[0], ['tab', 'retention'], 'on the tab holding it');
  assert.match(said[1][1], /Speed is empty - type a number/, 'and it says the box is empty, not out of range');
  assert.equal(press(field({ valueMissing: false, rangeUnderflow: true }, false)), undefined);
  assert.match(said[1][1], /outside the range it allows \(lowest 0\)/, 'a real range failure still reads as one');
  assert.equal(press(field({ valueMissing: false }, true)), 'saved', 'a box the browser accepts stops nothing');
  assert.equal(said.length, 0);
});

// Every other refusal in this Save takes the reader to what it is complaining
// about - the blank-time gate right above it opens the Schedule tab and focuses
// the empty box, the iperf3 gates open theirs, the number gate opens whichever
// tab holds the bad box. This one only wrote the footer line, so "pick a day"
// arrived in front of the Alerts pane, naming buttons that were not on screen.
// The gate is pressed here, not read.
function driveDayGate() {
  const said = [];
  const day = { name: 'day', focus() { said.push(['focused', this.name]); } };
  const conts = { schedLatWindows: { day: { ...day, name: 'lat day' } },
    schedSpeedWindows: { day: { ...day, name: 'speed day' } } };
  const els = { setSchedLatEnabled: { checked: true }, setSchedSpeedEnabled: { checked: true },
    schedLatWindows: { querySelector: sel => sel === '.days .day' ? conts.schedLatWindows.day : null },
    schedSpeedWindows: { querySelector: sel => sel === '.days .day' ? conts.schedSpeedWindows.day : null } };
  const gate = new Function('$', 'SCHED_FEATS', 'body', 'activateTab', 'saveFailed',
    extract("for(const f of ['lat','speed']){ if($(SCHED_FEATS[f].en).checked && body['sched_'+f+'_windows']")
    + '\nreturn "saved";');
  return { said, press: (lat, speed) => { said.length = 0;
    return gate(id => els[id], SCHED_FEATS_FOR_TESTS,
      { sched_lat_windows: lat, sched_speed_windows: speed },
      t => said.push(['tab', t]), m => said.push(['said', m])); } };
}
// The real descriptor, lifted rather than retyped: it names the checkbox and the
// row container the gate looks up, and a copy here could drift from the page.
const SCHED_FEATS_FOR_TESTS = new Function(extract('const SCHED_FEATS') + '\nreturn SCHED_FEATS;')();

test('a schedule with no active days sends the reader to the rows it is refusing', () => {
  const G = driveDayGate();
  const dead = [{ days: '0000000' }], alive = [{ days: '0111110' }];

  assert.equal(G.press(dead, alive), undefined, 'a schedule that can never run still stops the save');
  assert.deepEqual(G.said[0], ['tab', 'schedule'],
    'the refusal named day buttons on a tab the reader was not looking at, and left them there');
  assert.deepEqual(G.said[1], ['focused', 'lat day'],
    'and the keyboard has to land on the thing the sentence asks to be pressed');
  assert.match(G.said[2][1], /latency schedule has no active days/);

  // The speedtest schedule is the same gate one iteration later, and it has its
  // own rows: focusing the latency ones would point at the wrong schedule.
  assert.equal(G.press(alive, dead), undefined);
  assert.deepEqual(G.said[1], ['focused', 'speed day'], 'the speedtest refusal must point at the speedtest rows');
  assert.match(G.said[2][1], /speedtest schedule has no active days/);

  // And a schedule that does run is not touched: no tab switch, no message, and
  // the Save carries on to everything after it.
  assert.equal(G.press(alive, alive), 'saved');
  assert.deepEqual(G.said, []);
});

// setDep only GREYS a control whose parent toggle is off - its own comment says
// the value is preserved - but settingsBody read every box regardless, and the
// range gate could not see the greyed ones: the browser bars a disabled input
// from constraint validation, so checkValidity answers true however bad the box
// is. 0 was posted as the probe interval and 99999 as the speedtest one, the
// daemon clamped them to 1s and 24h, and the drawer closed reporting success.
// What validity says is a different question from what checkValidity() answers,
// which is the distinction the fix turns on: the stub inputs below model that
// the way the browser does - min/max still judge a disabled box.
function driveDeps() {
  const nodes = {};
  const $ = id => nodes[id] || (nodes[id] = { value: '', checked: false, disabled: false, tagName: 'INPUT',
    min: '', max: '', style: {},
    get validity() { const n = Number(this.value);
      return { valid: !(this.value !== '' && Number.isFinite(n)
        && ((this.min !== '' && n < Number(this.min)) || (this.max !== '' && n > Number(this.max)))) }; },
    // And the asymmetry the fix turns on: a disabled input is not a candidate
    // for constraint validation, so checkValidity() answers true however bad
    // the box is, while validity goes on judging it.
    checkValidity() { return this.disabled || this.validity.valid; } });
  const src = 'let schedServerSkewMs=null;\n'
    + script.match(/const FIELDS=\[[\s\S]*?\n\];/)[0] + '\n'
    + extract('const secOrig') + '\n' + extract('const fieldOrig') + '\n'
    + extract('function setField') + '\n' + extract('function daysShown') + '\n'
    + extract('function fmtExact') + '\n' + extract('function syncDayBox') + '\n'
    + extract('function numOf') + '\n' + extract('function intOf') + '\n'
    + extract('function getField') + '\n' + extract('function setFields') + '\n'
    + extract('function settingsBody') + '\n'
    + 'return { setFields, settingsBody };';
  const api = new Function('$', 'renderWindows', 'updateSchedDisabled', 'updateConflictWarnings',
    'updateSpeedEstimate', 'syncDiscardLosersDep', 'captureIperfEditor', 'activeIperfServer',
    'iperfServers', 'iperfWanted', 'speedServers', 'collectWindows', src)(
    $, () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => null, [], false, [], () => []);
  return { ...api, $ };
}

test('a greyed field posts a number nobody typed as the value it was loaded with', () => {
  const D = driveDeps();
  const bounds = (id, min, max) => { D.$(id).min = min; D.$(id).max = max; };
  // The daemon reports its own clamp limits and applySettings copies them into
  // these two boxes, so min/max here IS the range the daemon would clamp to.
  bounds('setLatency', '1', '3600'); bounds('setSpeed', '1', '1440');
  D.setFields({ latency_enabled: true, latency_seconds: 5, speedtest_enabled: true, speed_seconds: 3600 });
  // Typed while live, then the parent toggle goes off.
  D.$('setLatency').value = '0'; D.$('setLatency').disabled = true;
  D.$('setSpeed').value = '99999'; D.$('setSpeed').disabled = true;
  const b = D.settingsBody();
  assert.equal(b.latency_seconds, 5, '5s stays 5s - it went out as 0 and came back clamped to 1');
  assert.equal(b.speed_seconds, 3600, 'and an hour stays an hour, not 99999 minutes clamped to 24h');
  assert.ok('latency_seconds' in b && 'speed_seconds' in b,
    'the keys still travel: this is a PATCH, and an omitted key keeps the STORED value, which would undo Reset to defaults for everything the defaults themselves grey out');
  // A number the field ACCEPTS is an edit like any other, greyed or not: the
  // operator turned Automatic on, typed 30, thought better of the toggle and
  // left it off. Substituting here would have thrown that 30 away - and hidden
  // it from the unsaved-changes guard too, since formSnapshot is this body, so
  // the drawer would close without asking.
  D.$('setSpeed').value = '30';
  assert.equal(D.settingsBody().speed_seconds, 1800, 'an in-range edit still saves after its parent greys it');
  assert.match(extract('function formSnapshot'), /settingsBody\(\)/,
    'which is the same body the dirty check reads, so the edit is something to be asked about');
  // Live again, and even a refused number goes out - the range gate is what
  // stops that one, and it can only see a field the browser will judge.
  D.$('setLatency').disabled = false;
  assert.equal(D.settingsBody().latency_seconds, 0);
  // Reset to defaults loads the defaults through the same door, so that is what
  // a greyed box posts afterwards (Automatic ships off, greying its whole group).
  D.setFields({ latency_enabled: false, latency_seconds: 5, speedtest_enabled: false, speed_seconds: 5400 });
  D.$('setSpeed').disabled = true; D.$('setSpeed').value = '99999';
  assert.equal(D.settingsBody().speed_seconds, 5400, 'a reset re-baselines what a greyed box will post');
  // Controls with no range to breach - a select, a checkbox, a text box - are
  // never substituted: they cannot hold a value the daemon would clamp, so an
  // edit made just before the greying is all there is to save.
  D.setFields({ latency_enabled: true, dns_probe_enabled: true, ipv6_mode: 'auto', netinfo_enabled: true, exit_target: '1.1.1.1' });
  D.$('setDNSProbe').checked = false; D.$('setIPv6').value = 'off'; D.$('setExitTarget').value = '9.9.9.9';
  ['setDNSProbe', 'setIPv6', 'setExitTarget'].forEach(id => { D.$(id).disabled = true; });
  const nb = D.settingsBody();
  assert.equal(nb.dns_probe_enabled, false, 'an unticked box stays unticked once latency probing goes off');
  assert.equal(nb.ipv6_mode, 'off');
  assert.equal(nb.exit_target, '9.9.9.9');
  // A key the payload does not carry falls back to the box's own shipping
  // default, the same one Save would have used - not to zero, which for a probe
  // interval is not a value at all. That holds for both readings: the box's own,
  // and the loaded value that replaces a refused box.
  D.setFields({ latency_enabled: false });
  D.$('setLatency').disabled = true;
  assert.equal(D.settingsBody().latency_seconds, 5, 'the FIELDS fallback travels with the field');
  D.$('setLatency').value = '0';
  assert.equal(D.settingsBody().latency_seconds, 5, 'and with what a refused box is replaced by');
});

test('Reset to defaults really unpins the server', () => {
  const at = script.indexOf("$('resetSettings').addEventListener");
  const reset = script.slice(at, at + 2500);
  // pendingServer='' alone only says "no NEW pin is waiting" - the radio and
  // #setServer keep the pin that was already saved, and settingsBody reads
  // #setServer, so Save wrote the old pin straight back over the defaults.
  assert.match(reset, /\$\('setServer'\)\.value=''/,
    'the control Save actually reads has to go back to Auto, not just the pending-pin variable');
  assert.ok(reset.indexOf("$('setServer').value=''") < reset.indexOf('loadServers()'),
    'and before the async list refetch, so the reset does not depend on Ookla being reachable');
});

// Reset to defaults resets the theme, brightness, fade, width and corners, but
// left every colour OVERRIDE standing: the page kept its custom background,
// top-bar dots and red Download line through a click that announced "Defaults
// loaded", and Save wrote them all back. The button's own tooltip says it puts
// every setting back to how it shipped, access and security aside.
function driveReset() {
  const calls = [];
  const nodes = {};
  const $ = id => nodes[id] || (nodes[id] = { value: '', checked: false, textContent: '' });
  const whole = extract("$('resetSettings').addEventListener('click', () => {");
  const body = whole.slice(whole.indexOf('=> {') + 4, whole.lastIndexOf('}'));
  const src = "let defaultSettings={speed_servers:[],iperf_servers:[],speed_engine:'ookla'};\n"
    + "let pendingServer='55', browseLoc='x', browseLabel='x', fpListLabel='Candidates', startOnAuto=true, fpAutoCache={};\n"
    + "let serversLoaded=true, iperfServers=[], iperfActiveId=1, iperfEditingId=1, iperfLoadedId=1, iperfWanted=true;\n"
    + "let settingsMsgSeq=0, iperfAvailable=false;\n"
    + "let palettePrefs={bg:'#123456',dotLat:'#00ff00'}, vizPrefs={dl:'#ff0000',lw:4};\n"
    + extract('const PAL_VARS') + '\n'
    + extract('function defaultPalette') + '\n' + extract('function defaultViz') + '\n'
    + body + '\nreturn { palettePrefs, vizPrefs, defaults: { pal: defaultPalette(), viz: defaultViz() } };';
  const note = n => () => calls.push(n);
  const api = new Function('$', 'calls', 'setFields', 'syncLatencyDeps', 'syncSpeedDeps', 'rememberFind',
    'fpAdoptSaved', 'loadServers', 'clearServerFieldError', 'mapIperfServer',
    'nextIperfId', 'applyTheme', 'applyBrightness', 'applyFade', 'applyWide', 'applyCorners',
    'applyPalette', 'syncPaletteControls', 'applyViz', 'syncVizControls', 'updateEngineUI', src)(
    $, calls, note('setFields'), note('syncLatencyDeps'), note('syncSpeedDeps'), note('rememberFind'),
    note('fpAdoptSaved'), note('loadServers'), note('clearServerFieldError'),
    v => v, () => 1, note('applyTheme'), note('applyBrightness'), note('applyFade'), note('applyWide'),
    note('applyCorners'), note('applyPalette'), note('syncPaletteControls'), note('applyViz'),
    note('syncVizControls'), note('updateEngineUI'));
  return { ...api, calls };
}

test('Reset to defaults clears the colour overrides as well as the theme', () => {
  const r = driveReset();
  assert.equal(r.palettePrefs.bg, '', 'the UI-colour override goes');
  assert.equal(r.palettePrefs.dotLat, '', 'and the Top-bar one, which has its own section and its own reset button');
  assert.equal(r.vizPrefs.dl, '', 'and the Chart customization colour');
  assert.equal(r.vizPrefs.lw, 2, 'right down to the line width, which is a number rather than a colour');
  assert.deepEqual(r.palettePrefs, r.defaults.pal, 'every palette key, not a hand-listed few');
  assert.deepEqual(r.vizPrefs, r.defaults.viz);
  // Clearing the objects is only half of it: the page has to repaint and the
  // pickers have to follow, or the swatches keep showing colours nothing uses.
  for (const fn of ['applyPalette', 'syncPaletteControls', 'applyViz', 'syncVizControls'])
    assert.ok(r.calls.includes(fn), fn + ' has to run, or the reset is invisible until a reload');
  assert.ok(r.calls.includes('applyTheme'), 'and the theme reset it already did still happens');
});

test('a save that fails always says so, even when the caller has nothing to add', () => {
  const build = (msg) => {
    const els = { settingsMsg: { textContent: msg }, saveSettings: { classList: { add(){ els.saveSettings.err = true; } } } };
    const fn = new Function('$', extract('function saveFailed') + '\nreturn saveFailed;')(id => els[id]);
    return { fn, els };
  };
  // postAccess returns false from its network catch WITHOUT writing a message,
  // and saveFailed() was called with no argument - so "Saving..." stayed on
  // screen forever while the drawer sat there looking busy.
  let b = build('Saving\u2026'); b.fn();
  assert.notEqual(b.els.settingsMsg.textContent, 'Saving\u2026', 'the spinner text cannot be the last word on a failure');
  assert.match(b.els.settingsMsg.textContent, /not saved|could not reach/i, 'and it says what happened');
  assert.equal(b.els.saveSettings.err, true, 'the button still reddens');
  // A caller WITH something to say still wins.
  b = build('Saving\u2026'); b.fn('server said no');
  assert.equal(b.els.settingsMsg.textContent, 'server said no');
  // A message another path already wrote is not trampled by the fallback.
  b = build('address 1.2.3.4 is not reachable'); b.fn();
  assert.equal(b.els.settingsMsg.textContent, 'address 1.2.3.4 is not reachable', 'postAccess\u2019s own error text survives');
});

test('a page that fails to load leaves the pager where it was, and says so', async () => {
  // The handlers moved the counter first and let the load fail silently, so the
  // caption and rows stayed on the old page while the counter had moved on -
  // and with only that endpoint failing the pager could not be moved again:
  // Next's own guard was already false and Prev was disabled.
  const build = (ok) => {
    const said = [];
    const api = new Function('loadRuns', 'chartLoadFailed',
      'let runsPage=1, runsLoadedPage=1;\n' + extract('async function runsGoTo') +
      '\nreturn { runsGoTo, page: () => runsPage, set: p => { runsPage = p; } };')(
      async () => ok, w => said.push(w));
    return { ...api, said };
  };
  let p = build(true); p.set(1); await p.runsGoTo(2);
  assert.equal(p.page(), 2, 'a page that loads is a page you are on');
  assert.equal(p.said.length, 0, 'and nothing is complained about');
  p = build(false); p.set(1); await p.runsGoTo(2);
  assert.equal(p.page(), 1, 'a page that does not load leaves you where you were');

  // The saying-so lives in the loader, so opening the table on a dead daemon
  // reports too, not just a pager click.
  assert.match(extract('async function loadRuns'), /chartLoadFailed\('runs table'\)/,
    'a failed load is said out loud, the way a failed chart load already is');
  assert.match(extract('async function loadOutages'), /chartLoadFailed\('outages list'\)/, 'same for the outages list');

  // Both loaders have to report the outcome for that to be possible.
  assert.match(extract('async function loadRuns'), /return (true|false)/, 'loadRuns reports whether it loaded');
  assert.match(extract('async function loadOutages'), /return (true|false)/, 'and so does loadOutages');
  const handlers = script.slice(script.indexOf("$('runsPrev').addEventListener"), script.indexOf("$('runsPerPage').addEventListener"));
  assert.match(handlers, /runsGoTo/, 'the runs pager goes through it');
  const oh = script.slice(script.indexOf("$('outagesPrev').addEventListener"), script.indexOf("$('outagesPerPage').addEventListener"));
  assert.match(oh, /outagesGoTo/, 'and so does the outages pager');
});

// --- two page loads in the air at once ---------------------------------------
//
// Nothing disables Prev/Next while a page is being fetched, so two quick clicks
// leave two loads racing. Only the newer one paints (runsSeq/outagesSeq), but the
// older one used to come back from the loader looking exactly like a load that
// FAILED - and the revert above then dragged the counter back to where the older
// click had started, underneath the newer click's rows.
//
// This drives the REAL loader, pager caption and goTo out of index.html, with the
// two responses held open so the overlap can be arranged either way round.
// over replaces a stub with a real helper (spMeasured, pingMeasured, num1,
// bytesStr) for a test that is about what a cell prints: the stubs print
// nothing, so a cell that should say "-" and says "0.0" instead cannot fail
// against them.
function drivePagerRace(which, rowsFor, over = {}) {
  const isRuns = which === 'runs';
  const els = {};
  const $ = id => (els[id] = els[id] || {
    innerHTML: '', textContent: '', disabled: false,
    contains: () => false, querySelectorAll: () => [], querySelector: () => null,
  });
  const gates = [], offsets = [], said = [], blanked = [];
  const respond = async (url) => {
    const off = +(/offset=(\d+)/.exec(url) || [0, 0])[1];
    offsets.push(off);
    if (await new Promise(r => gates.push(r))) return { ok: false, json: async () => ({}) };
    let rows = [];
    for (let k = 0; k < 10; k++) rows.push({ ts: 1000 + off + k, type: 'up', has_duration: true, duration_s: 60 });
    if (rowsFor) rows = rowsFor(off);
    return { ok: true, json: async () => (isRuns ? { runs: rows, total: 160 } : { events: rows, total: 160 }) };
  };
  const str = () => '';
  // The failed-test cell is the page's own, so a row listed as a failed test
  // renders here exactly as it does on the dashboard.
  const fail = new Function('esc', script.match(/const FAIL_REASONS=\{[\s\S]*?\n\};/)[0] + '\n'
    + extract('function isFailedRun') + '\n' + extract('function failCell')
    + '\nreturn { isFailedRun, failCell };')(esc);
  const api = isRuns
    ? new Function('$', 'fetch', 'document', 'chartLoadFailed', 'listLoadFailed',
      'fmtTime', 'spMeasured', 'pingMeasured', 'udpDirTitle', 'msStr', 'lossStr', 'bloatCell',
      'bytesStr', 'showEngine', 'engOf', 'esc', 'winTag', 'famLabel', 'famTitle', 'raceCell',
      'healthBadge', 'TRASH_SVG', 'num1', 'applyRunHighlight', 'isFailedRun', 'failCell',
      TILE_GATE + '\nlet runsPage = 1, runsPerPage = 10, runsTotal = 0, runsSeq = 0, runsLoadedPage = 1, pinnedRunTs = null;\n'
      + extract('async function loadRuns') + '\n' + extract('function updateRunsPager') + '\n'
      + extract('async function runsGoTo')
      + '\nreturn { goTo: runsGoTo, page: () => runsPage };')(
      $, respond, gateDoc('speed', false), w => said.push(w), b => blanked.push(b),
      str, over.spMeasured || (() => false), over.pingMeasured || (() => false), str, str, str, str,
      over.bytesStr || str, () => false, str, s => String(s == null ? '' : s), str, str, str, str,
      str, '', over.num1 || str, () => {}, fail.isFailedRun, fail.failCell)
    : new Function('$', 'fget', 'document', 'chartLoadFailed', 'listLoadFailed',
      'fmtTime', 'fmtDur', 'evHighlighted', 'outageDeletable', 'focusMark', 'refocus', 'TRASH_SVG',
      TILE_GATE + '\nlet outagesPage = 1, outagesPerPage = 10, outagesTotal = 0, outagesSeq = 0, outagesLoadedPage = 1;\n'
      + extract('async function loadOutages') + '\n' + extract('function updateOutagesPager') + '\n'
      + extract('async function outagesGoTo')
      + '\nreturn { goTo: outagesGoTo, page: () => outagesPage };')(
      $, respond, gateDoc('downtime', false), w => said.push(w), b => blanked.push(b),
      str, str, () => false, F.outageDeletable, () => null, () => {}, '');
  const bodyId = isRuns ? 'runsBody' : 'events';
  const infoId = isRuns ? 'runsPageInfo' : 'outagesPageInfo';
  const prevId = isRuns ? 'runsPrev' : 'outagesPrev';
  return {
    ...api, offsets, said, blanked,
    release: (i, fail) => gates[i](!!fail),
    info: () => $(infoId).textContent,
    prevDisabled: () => $(prevId).disabled,
    firstRow: () => { const m = /data-ts="(\d+)"/.exec($(bodyId).innerHTML); return m ? +m[1] : null; },
    body: () => $(bodyId).innerHTML,
  };
}

// The runs table's own row markup, rendered by the shipped loadRuns.
async function renderRuns(runs, over) {
  const p = drivePagerRace('runs', () => runs, over);
  const done = p.goTo(1);
  await tick();
  p.release(0);
  await done;
  return p.body();
}

test('two page clicks in the air at once: counter, caption and rows all land on the newer page', async () => {
  for (const which of ['runs', 'outages']) {
    // Both landing orders: the newer answer can arrive first (a slow first page)
    // or second (the ordinary case), and the counter used to be lost either way -
    // once to a "Page 1" caption over page-3 rows with Prev hard-disabled, once to
    // a "Page 3" caption whose Prev was drawn enabled and did nothing.
    for (const newerFirst of [true, false]) {
      const p = drivePagerRace(which);
      const a = p.goTo(2), b = p.goTo(3);
      await tick();
      assert.deepEqual(p.offsets, [10, 20], `${which}: each click asked for its own page`);
      if (newerFirst) { p.release(1); await tick(); p.release(0); }
      else { p.release(0); await tick(); p.release(1); }
      await Promise.all([a, b]);
      await tick();
      const when = `${which}, newer answer ${newerFirst ? 'first' : 'second'}`;
      assert.equal(p.firstRow(), 1020, `${when}: page 3's rows are the ones on screen`);
      assert.equal(p.page(), 3,
        `${when}: the superseded load reverted the counter to the page the FIRST click left, ` +
        'so Prev/Next then moved relative to a page nobody is looking at');
      assert.match(p.info(), /Page 3 \/ 16/, `${when}: and the caption has to name that same page`);
      assert.equal(p.prevDisabled(), false, `${when}: Prev goes back from page 3`);
    }
  }
});

test('a page that fails still puts the pager back, and a stale answer still does not', async () => {
  // The revert exists for a reason and has to survive the fix above, so both
  // halves are checked against the shipped loader rather than a stand-in for it.
  let p = drivePagerRace('runs');
  const a = p.goTo(2);
  await tick();
  p.release(0, true);      // the daemon refuses page 2
  await a;
  await tick();
  assert.equal(p.page(), 1, 'a page that does not load leaves you where you were');
  assert.equal(p.firstRow(), null, 'and nothing was painted for it');

  p = drivePagerRace('runs');
  const b = p.goTo(2);
  await tick();
  p.release(0);
  await b;
  assert.equal(p.page(), 2, 'a page that loads is a page you are on');
  const c = p.goTo(3), d = p.goTo(4);
  await tick();
  p.release(2);            // page 4 answers and paints
  await tick();
  p.release(1);            // the superseded page-3 load turns up afterwards
  await Promise.all([c, d]);
  await tick();
  assert.equal(p.page(), 4, 'the stale page-3 answer must not drag the reader off page 4');
  assert.equal(p.firstRow(), 1030, 'whose rows are the ones on screen');
});

test('a page that fails puts the pager back on the rows that are showing, not on a page nobody saw', async () => {
  // Two loads in the air and one of them fails. Wherever the counter ends up, it
  // has to name the page whose rows are on screen: the page a click STARTED from
  // can be one that was asked for and never painted, and a counter parked there
  // sits under a "Not loaded" caption with Prev and Next both disabled on a page
  // the 60s live refresh will not touch - it only ever repaints page 1 - so
  // nothing on the page puts the pager back. A load that has already been
  // superseded owns none of this: it must move no counter and blank no pager.

  // The newer click fails; the older one turns up afterwards, superseded.
  let p = drivePagerRace('runs');
  let a = p.goTo(2);
  await tick();
  p.release(0);            // page 2 paints
  await a;
  await tick();
  assert.equal(p.page(), 2, 'page 2 is the one showing');
  let c = p.goTo(3), d = p.goTo(4);
  await tick();
  p.release(2, true);      // the page-4 request is refused
  await tick();
  p.release(1);            // the page-3 answer lands afterwards and is superseded
  await Promise.all([c, d]);
  await tick();
  assert.equal(p.firstRow(), 1010, 'page 2\u2019s rows are still the ones on screen');
  assert.equal(p.page(), 2, 'and the counter names them - page 3 was asked for and never painted');

  // The older click fails while the newer one is still coming. The stale failure
  // must not drag the counter back, and must not blank a pager it no longer owns.
  p = drivePagerRace('runs');
  a = p.goTo(2);
  await tick();
  p.release(0);
  await a;
  await tick();
  c = p.goTo(3); d = p.goTo(4);
  await tick();
  p.release(1, true);      // the page-3 request is refused, already superseded
  await tick();
  p.release(2);            // page 4 answers and paints
  await Promise.all([c, d]);
  await tick();
  assert.equal(p.firstRow(), 1030, 'page 4\u2019s rows are the ones on screen');
  assert.equal(p.page(), 4, 'and the counter followed them');
  assert.match(p.info(), /Page 4 \/ 16/, 'as did the caption');
  assert.deepEqual(p.blanked, [], 'a superseded failure reports no table it is no longer loading');

  // Same again with the stale failure arriving after the newer page has painted.
  p = drivePagerRace('runs');
  c = p.goTo(2); d = p.goTo(3);
  await tick();
  p.release(1);            // page 3 paints
  await tick();
  p.release(0, true);      // the page-2 request fails long afterwards
  await Promise.all([c, d]);
  await tick();
  assert.equal(p.page(), 3, 'the reader is still on page 3');
  assert.match(p.info(), /Page 3 \/ 16/, 'under its own caption');
  assert.deepEqual(p.blanked, [], 'and its pager was not disabled on behalf of a page nobody is on');
  assert.deepEqual(p.said, [], 'nor was a failure announced for it');

  // The outages table is the same code and gets the same guarantee.
  p = drivePagerRace('outages');
  a = p.goTo(2);
  await tick();
  p.release(0);
  await a;
  await tick();
  c = p.goTo(3); d = p.goTo(4);
  await tick();
  p.release(2, true);
  await tick();
  p.release(1);
  await Promise.all([c, d]);
  await tick();
  assert.equal(p.page(), 2, 'outages: the counter names the page on screen');
  assert.equal(p.firstRow(), 1010, 'outages: whose rows are still there');

  // ... including when it is the superseded load that fails.
  p = drivePagerRace('outages');
  c = p.goTo(2); d = p.goTo(3);
  await tick();
  p.release(1);            // page 3 paints
  await tick();
  p.release(0, true);      // the page-2 request fails afterwards
  await Promise.all([c, d]);
  await tick();
  assert.equal(p.page(), 3, 'outages: a superseded failure moves no counter');
  assert.deepEqual(p.blanked, [], 'outages: and disables no pager');
});

// --- what the delete confirms promise ----------------------------------------
//
// Run one of the page's own delegated click handlers over a fake row. The confirm
// text and the toast are what the reader is told, and both used to say the same
// thing whatever the daemon had actually done.
function driveDelete(which, { round = '', dur = '', failed = false, deleted = 1, ok = true } = {}) {
  const src = extract(`$('${which}').addEventListener('click'`);
  const arrow = src.slice(src.indexOf('async e=>'));
  const toast = { textContent: '', hidden: true };
  const btn = { dataset: { ts: '1788279605' }, disabled: false, focus() {}, closest: sel => sel === '.run-del' ? btn : null };
  if (round) btn.dataset.round = round;
  if (dur) btn.dataset.dur = dur;
  if (failed) btn.dataset.failed = '1';
  const els = { [which]: { querySelectorAll: () => [btn] }, undoToast: toast };
  const $ = id => els[id] || { querySelectorAll: () => [], focus() {} };
  const asked = [];
  let msg = null;
  const stub = () => {};
  const aStub = async () => {};
  const fetch = async (url, opt) => {
    asked.push(JSON.parse(opt.body));
    return { ok, text: async () => 'server said no', json: async () => ({ deleted }) };
  };
  const fn = which === 'runsBody'
    ? new Function('confirm', '$', 'fetch', 'loadRuns', 'refreshSpeedChart', 'refreshStatus', 'alert',
      'setTimeout', 'clearTimeout', 'pinPlotted', 'dropGhostPin', 'focusRunOnChart', 'window',
      'pinnedRunTs', 'runsBusy', 'return (' + arrow + ');')(
      m => { msg = m; return true; }, $, fetch, aStub, aStub, stub, stub,
      () => 1, stub, () => false, stub, stub, { getSelection: () => null }, null, false)
    : new Function('confirm', '$', 'fetch', 'fmtDur', 'loadOutages', 'refreshHeatmap', 'refreshStatus',
      'alert', 'setTimeout', 'clearTimeout', 'return (' + arrow + ');')(
      m => { msg = m; return true; }, $, fetch, s => s + 's', aStub, stub, stub,
      stub, () => 1, stub);
  return fn({ target: btn }).then(() => ({ msg, toast: toast.textContent, asked }));
}

test('deleting a Best-of round member does not promise the round will go with it', async () => {
  // The daemon cascades on the DELETED run's own timestamp, so a test's result
  // takes the other servers of its round with it - and one of those other servers
  // takes only itself, because its round_ts names the winner rather than itself
  // (store.DeleteSpeed; the round row answers deleted:2, a member row deleted:1).
  // One sentence for every row therefore made a false promise about a destructive
  // action on exactly the rows tagged "· round".
  const member = await driveDelete('runsBody', { round: '1788279607', deleted: 1 });
  assert.doesNotMatch(member.msg, /go with it/,
    'a member row is the one case where the round does NOT go. Got: ' + member.msg);
  assert.match(member.msg, /rest of that round stays/, 'and it should say what does happen');
  assert.match(member.msg, /cannot be undone/, 'without dropping the warning that matters');

  const own = await driveDelete('runsBody', { deleted: 2 });
  assert.match(own.msg, /same round go with it/,
    'a run that IS a round’s result still warns that the round goes');
  assert.equal(own.toast, 'Round deleted - 2 runs', 'and the toast still reports what went');

  // The handler can only tell the two apart if the row carries it, and only the
  // rows that have a round do.
  const rows = await renderRuns([{ ts: 7, round_ts: 6 }, { ts: 6 }]);
  assert.match(rows, /data-ts="7" data-round="6"/, 'a member row carries the round it belongs to');
  assert.doesNotMatch(rows, /data-ts="6" data-round=/, 'a run with no round carries nothing');
});

// --- Record failed tests ------------------------------------------------------
//
// With the switch on (Speedtest tab, off by default) a speedtest that ends with
// no result leaves one row in Show all runs: failed plus the stage it stopped at.
// It is listed and nothing else - no chart, no average, no verdict - so the row
// has to read as an attempt and never as a measurement.

// The cells of the first rendered row, in column order.
const firstRowCells = rows => (rows.match(/<tr[\s\S]*?<\/tr>/) || [''])[0].match(/<td[^>]*>[\s\S]*?<\/td>/g) || [];

test('Record failed tests is a saved on/off, off by default, last in the Speedtest pane', () => {
  assert.match(script, /\['setStRecordFail','speedtest_record_failures','bool'\]/, 'a saved on/off');
  assert.match(html, /<input type="checkbox" id="setStRecordFail">/, 'drawn unticked: it is opt-in');
  const speed = html.slice(html.indexOf('<div class="tabpane tab-uniform active" data-tab="speedtest">'),
    html.indexOf('<!-- /speedtest pane -->'));
  const at = id => speed.indexOf('id="' + id + '"');
  assert.ok(at('setBusyMbps') > 0 && at('setBusyMbps') < at('setStRecordFail') && at('setStRecordFail') < at('speedDataEst'),
    'after the last trigger knob, before the notes, so the pairs above it keep their places');
  const D = driveDeps();
  D.setFields({ speedtest_record_failures: true });
  assert.equal(D.settingsBody().speedtest_record_failures, true, 'ticked goes out as true');
  D.setFields({ speedtest_record_failures: false });
  assert.equal(D.settingsBody().speedtest_record_failures, false, 'and unticked as false');
  assert.doesNotMatch(extract('function syncSpeedDeps'), /setStRecordFail/,
    'it covers every trigger, manual and reconnect included, so Automatic does not grey it');
});

test('the Record failed tests tip says failures stay out of the charts and a stop is not recorded', () => {
  const row = html.slice(html.indexOf('<span class="lbl">Record failed tests'), html.indexOf('id="setStRecordFail"'));
  const tip = (row.match(/data-tip="([^"]*)"/) || [, ''])[1];
  assert.match(tip, /never appear in the charts, averages, stat tiles or alerts/);
  assert.match(tip, /A test you stop yourself is not recorded/);
  assert.match(tip, /fail during an outage are/, 'an outage can add a row every time a test comes due, so say so');
  assert.match(tip, /already recorded stay until you delete them/,
    'the switch controls recording, not display: turning it off hides nothing');
  assert.doesNotMatch(tip, /—/, 'no em dashes in the help text');
});

test('a failed test renders a failed badge, its reason, and no readings', async () => {
  // Real num1/bytesStr and a spMeasured that says yes: a failed test that spent
  // bytes is exactly what spMeasured reads as a measured direction, so only the
  // row's own check can keep 0.0 out of the speed cells.
  const num1 = v => (typeof v === 'number' ? v : 0).toFixed(1);
  const bytesStr = extract('const bytesStr');
  const realBytes = new Function(bytesStr + '\nreturn bytesStr;')();
  const rows = await renderRuns([{ ts: 1788290400, failed: true, fail_stage: 'server_list', trigger: 'scheduled',
    down_mbps: 0, up_mbps: 0, ping_ms: 0, download_bytes: 125000, upload_bytes: 4000 }],
  { spMeasured: () => true, pingMeasured: () => true, num1, bytesStr: realBytes });
  const cells = firstRowCells(rows);
  assert.equal(cells.length, 24, 'the same 24 cells as any run: no colspan, nothing moves');
  assert.equal(cells[2], '<td class="mono">-</td>', 'download is "-", not a measured 0.0');
  assert.equal(cells[3], '<td class="mono">-</td>', 'upload is "-", not a measured 0.0');
  assert.match(cells[8], /125 KB/, 'the data it spent is real and still shown');
  assert.match(rows, /<span class="badge bad">failed<\/span>/, 'the word, not only a colour');
  assert.match(rows, /couldn’t get the server list/, 'and the reason in plain words');
  assert.match(cells[22], /badge bad">failed</, 'in the Health column');
  assert.doesNotMatch(rows, /run-pick/, 'nothing to show on the chart');
  assert.match(rows, /<tr data-ts="1788290400" class="run-failed">/);
  assert.match(rows, /data-failed="1"/, 'the delete button knows what it deletes');

  // A run that measured keeps its chart button and its readings.
  const ok = await renderRuns([{ ts: 1788290500, down_mbps: 94.5, up_mbps: 12.25, download_bytes: 1, upload_bytes: 1 }],
    { spMeasured: () => true, num1 });
  assert.match(ok, /run-pick/);
  assert.match(firstRowCells(ok)[2], />94\.5</);
  assert.doesNotMatch(ok, /run-failed|data-failed/);
});

test('an unknown stage shows the generic words and never the raw token', async () => {
  const rows = await renderRuns([{ ts: 1788290400, failed: true, fail_stage: 'x_<b>raw</b>' }]);
  assert.match(rows, /see the log for details/);
  assert.doesNotMatch(rows, /x_|raw/, 'a crafted backup cannot put its own words in the table');
  // A stage without the marker is not a failed test: the daemon never lists one,
  // and the row does not draw one either.
  const stray = await renderRuns([{ ts: 1788290400, fail_stage: 'download' }]);
  assert.doesNotMatch(stray, /badge bad">failed|run-failed/);
});

// Run the table's delegated click handler over a plain (non-button) click on a
// row, and report whether it pinned the run on the chart.
function driveRowClick(failed) {
  const src = extract("$('runsBody').addEventListener('click'");
  const arrow = src.slice(src.indexOf('async e=>'));
  const pinned = [];
  const row = { dataset: { ts: '1788279605' }, classList: { contains: c => failed && c === 'run-failed' } };
  const target = { closest: sel => (sel === 'tr[data-ts]' ? row : null) };
  const stub = () => {};
  const fn = new Function('confirm', '$', 'fetch', 'loadRuns', 'refreshSpeedChart', 'refreshStatus', 'alert',
    'setTimeout', 'clearTimeout', 'pinPlotted', 'dropGhostPin', 'focusRunOnChart', 'window',
    'pinnedRunTs', 'runsBusy', 'return (' + arrow + ');')(
    () => true, () => ({}), stub, stub, stub, stub, stub, stub, stub, () => false, stub,
    ts => pinned.push(ts), { getSelection: () => null }, null, false);
  return fn({ target }).then(() => pinned);
}

test('a failed-test row pins nothing on the chart', async () => {
  assert.deepEqual(await driveRowClick(false), [1788279605], 'a run that measured is pinned by a row click');
  assert.deepEqual(await driveRowClick(true), [],
    'a failed test is on no chart: pinning it drew a cursor on all three charts where nothing was measured');
  assert.match(html, /\.runs-table tbody tr\.run-failed\{cursor:default;\}/, 'and the row does not look clickable');
});

test('deleting a failed test says what it is deleting', async () => {
  const d = await driveDelete('runsBody', { failed: true, deleted: 1 });
  assert.match(d.msg, /^Delete this failed test\?/, 'Got: ' + d.msg);
  assert.match(d.msg, /cannot be undone/);
  assert.doesNotMatch(d.msg, /round/, 'a failed test has no round to take with it');
  assert.equal(d.toast, 'Failed test deleted');
  assert.deepEqual(d.asked, [{ ts: 1788279605 }]);
  const gone = await driveDelete('runsBody', { failed: true, deleted: 0 });
  assert.equal(gone.toast, 'That run was already gone', 'deleted:0 still says nothing went');
});

test('the Health header explains failed', () => {
  const th = (html.match(/<th title="([^"]*)">Health<\/th>/) || [, ''])[1];
  assert.match(th, /Healthy or unhealthy/);
  assert.match(th, /Failed: the test ended without a result/);
  assert.match(th, /Record failed tests/, 'and names the switch that keeps those rows');
});

test('deleting an outage that was already gone does not report a deletion', async () => {
  // /api/outages/delete is idempotent and answers {"deleted": n}: n is 0 when
  // nothing matched - the outage went in another tab, or retention swept it, in
  // the minute between this table's refresh and the click. The handler never read
  // the body, so it congratulated the reader on work the daemon had not done.
  const gone = await driveDelete('events', { dur: '600', deleted: 0 });
  assert.deepEqual(gone.asked, [{ ts: 1788279605 }], 'the row’s closing "up" event is what identifies it');
  assert.equal(gone.toast, 'That outage was already gone',
    'deleted:0 means nothing was deleted, and the toast has to say so');

  // One outage is up + its "Link down" markers, so any count above zero is that
  // one outage - never "2 outages".
  const real = await driveDelete('events', { dur: '600', deleted: 2 });
  assert.equal(real.toast, 'Outage deleted');
  const one = await driveDelete('events', { dur: '600', deleted: 1 });
  assert.equal(one.toast, 'Outage deleted');
});

test('iperf3 reachability probes are queued, and a settings load does not throw away what it knows', async () => {
  // Twelve servers meant twelve dials at once - and the drawer\u2019s own settings
  // refetch wiped the results and did all twelve again, so opening the tab cost
  // 24 four-second probes and Save queued behind them.
  let running = 0, peak = 0; const release = [];
  const api = new Function('iperfAddrValid', 'refreshIperfDots', 'probeIperf',
    'let iperfHealth={};\n' + script.match(/const IPERF_PROBE_PARALLEL=[^;]*;/)[0] + '\n'
    + 'let iperfProbeRunning=0; const iperfProbeWaiting=[];\n'
    + extract('function pumpIperfProbes') + '\n' + extract('function probeIperfSoon') + '\n'
    + 'return { probeIperfSoon, waiting: () => iperfProbeWaiting.length, health: () => iperfHealth };')(
    () => true, () => {},
    () => new Promise(res => { running++; peak = Math.max(peak, running); release.push(() => { running--; res(); }); }));
  for (let i = 0; i < 12; i++) api.probeIperfSoon('h' + i + ':5201');
  await new Promise(r => setTimeout(r, 0));
  assert.ok(peak <= 4 && peak > 0, `peak ${peak} probes at once, want at most a handful - a browser gives one origin six connections and Save needs one`);
  assert.equal(api.waiting(), 12 - peak, 'the rest wait their turn');
  while (release.length) { release.shift()(); await new Promise(r => setTimeout(r, 0)); }
  assert.ok(peak <= 4, 'and the queue never exceeds the cap as it drains');
  // Re-asking for an address already in flight must not queue it twice.
  const before = api.waiting();
  api.probeIperfSoon('h0:5201');
  assert.equal(api.waiting(), before, 'a re-render does not re-queue what is already being checked');

  const apply = extract('function applySettings');
  assert.doesNotMatch(apply, /iperfHealth=\{\};/,
    'fresh truth must keep what it already knows about addresses that did not change, or the drawer probes everything twice');
  assert.match(script, /iperfServers\.forEach\(s=>\{ if\(iperfAddrValid\(s\.addr\) && iperfHealth\[s\.addr\]===undefined\) probeIperfSoon\(s\.addr\); \}\)/,
    'and the render queues rather than firing them all');
});

// --- keeping the keyboard where it was ---
test('focusMark names the control, not just the row it sits in', () => {
  const el = (o) => Object.assign({ tagName: 'BUTTON', className: '', id: '', attrs: {},
    closest(sel){ const a = sel.replace(/[[\]]/g, '');
      if (a === 'id') { for (let x = this; x; x = x.parent) if (x.id) return x; return null; }
      return this.attrs[a] !== undefined ? this : (this.parent && this.parent.attrs[a] !== undefined ? this.parent : null); },
    getAttribute(a){ return this.attrs[a]; } }, o);
  const run = (active) => new Function('document', 'window',
    extract('function focusMark') + '\nreturn focusMark;')({ activeElement: active, body: 'BODY' }, {})();

  assert.equal(run('BODY'), null, 'nothing focused, nothing to restore');
  assert.equal(run(el({ id: 'powerBtn' })), '#powerBtn', 'an id is the whole answer');
  // The runs table stamps data-ts on the row AND its delete button; a bare
  // attribute selector resolves to the row, which cannot take focus.
  assert.equal(run(el({ className: 'run-del', attrs: { 'data-ts': '17' } })), '[data-ts="17"].run-del',
    'the button, not the row it shares its key with');
  assert.equal(run(el({ tagName: 'TR', attrs: { 'data-ts': '17' } })), '[data-ts="17"]', 'the row itself when the row is what had focus');
  assert.equal(run(el({ className: 'cell ev', attrs: { 'data-day': '2026-08-26' } })), '[data-day="2026-08-26"].cell');
  // The runs table and the outages table BOTH stamp data-ts on a .run-del
  // button. Unscoped, a locator built in one can resolve inside the other - and
  // the next Enter would delete the wrong thing.
  assert.equal(run(el({ className: 'run-del', attrs: { 'data-ts': '17' }, parent: el({ id: 'runsBody' }) })),
    '#runsBody [data-ts="17"].run-del', 'scoped to the list it came from');
  assert.equal(run(el({ className: 'run-del', attrs: { 'data-ts': '17' }, parent: el({ id: 'events' }) })),
    '#events [data-ts="17"].run-del', 'and the other table gets its own');
  // The picker is the exception: starring a server moves its row from the
  // browse pane to the saved one, so a pane-scoped locator would find nothing.
  assert.equal(run(el({ className: 'fp-star', attrs: { 'data-star': '1993' }, parent: el({ id: 'fpAll' }) })),
    '[data-star="1993"].fp-star', 'the picker\u2019s rows change panes - they stay pane-free');
  // A control inside a keyed row: named by its own class, scoped to the row.
  const row = el({ attrs: { 'data-pick': '1993' } });
  assert.equal(run(el({ className: 'fp-btn on', parent: row })), '[data-pick="1993"] .fp-btn');
  assert.equal(run(el({ className: '', tagName: 'INPUT', parent: row })), '[data-pick="1993"] input');
  assert.equal(run(el({ className: 'loose' })), null, 'nothing to address it by');
});

test('restoring focus never takes it from somewhere the reader moved to', () => {
  const mk = (active) => {
    const found = { focus(){ found.got = true; } };
    const fn = new Function('document', extract('function refocus') + '\nreturn refocus;')(
      { activeElement: active, body: 'BODY', querySelector: () => found });
    return { fn, found };
  };
  let m = mk('BODY'); m.fn('[data-ts="1"].run-del');
  assert.equal(m.found.got, true, 'the rebuild dropped focus, so put it back');
  m = mk(null); m.fn('[data-ts="1"].run-del');
  assert.equal(m.found.got, true, 'nothing focused counts as lost too');
  m = mk({ id: 'somewhereElse' }); m.fn('[data-ts="1"].run-del');
  assert.notEqual(m.found.got, true, 'the reader moved on during the reload - leave them alone');
  m = mk('BODY'); m.fn(null);
  assert.notEqual(m.found.got, true, 'nothing was marked');
});

test('every redraw and every self-disabling control hands the keyboard back', () => {
  // Each of these dropped focus to <body>, so an action taken ON a thing ejected
  // the user to the top of the document - and the runs table, the heatmap and
  // the outages list did it to them on a poll they never asked for.

  // ONE mark across BOTH panes, in fpDraw. Marking inside fpFill looked right
  // and was not: starring a server MOVES its row between the two panes, the
  // pane losing the row is filled first, and its restore then ran while the
  // other pane still held its previous render - so the selector found nothing.
  assert.match(extract('function fpDraw'), /const mark=\(inFav\|\|inAll\) \? focusMark\(\) : null;[\s\S]*fpFill\(f[\s\S]*fpFill\(a[\s\S]*refocus\(mark, /,
    'the picker marks once, fills both panes, then restores - a star crosses panes');
  assert.doesNotMatch(extract('function fpFill'), /focusMark\(\)|refocus\(/,
    'and the per-pane fill must not do it again, or the first pane restores against the second pane\u2019s stale rows');

  assert.match(extract('function runsFollowLive'), /focusMark\(\)[\s\S]*loadRuns\(\)\.then/,
    'the runs table: a landing run rebuilds the tbody');
  assert.match(extract('function runsFollowLive'), /indexOf\(document\.activeElement\)[\s\S]*Math\.min\(idx, now\.length-1\)/,
    'and keeps the POSITION as well: the run that just landed can push the marked row off the page entirely');

  // Inside the redraw, not at the one call site that happened to be a click:
  // both of these repaint on a 60s timer, which ejected a reader who had
  // touched nothing at all.
  assert.match(extract('function drawHeatmap'), /const mark=el\.contains\(document\.activeElement\)[\s\S]*refocus\(mark\)/,
    'the heatmap marks inside the redraw, so the poll is covered as well as the click');
  assert.match(extract('async function loadOutages'), /const evMark=[\s\S]*refocus\(evMark\)/,
    'the outages list likewise - its own 60s poll rebuilds every row');
  const heat = script.slice(script.indexOf("$('heatmap').addEventListener('click'"), script.indexOf("$('heatmap').addEventListener('click'") + 900);
  assert.doesNotMatch(heat, /focusMark\(\)/,
    'and the click site no longer needs its own pair');

  const power = script.slice(script.indexOf("$('powerBtn').addEventListener"), script.indexOf("const _drawer="));
  assert.match(power, /const hadFocus=document\.activeElement===btn/, 'the power button disables itself, which blurs it');
  assert.match(power, /if\(hadFocus\) refocus\('#powerBtn'\)/,
    'and hands it back through refocus, not focus: the request can take seconds, and by then the reader may have tabbed on');
  assert.match(extract('function qsClose'), /gear\.focus/, 'Quick Setup is the first thing a new install sees; hiding it must not strand the keyboard');
  // Save disables its button before closeDrawer could see where focus was, so
  // it tells closeDrawer instead - Discard and Escape already do the right thing.
  assert.match(script, /const drawerHadFocus=_drawer\.contains\(document\.activeElement\);/);
  assert.match(script, /closeDrawer\(drawerHadFocus\)/);
  assert.match(extract('function closeDrawer'), /if\(!told\) hadFocus=_drawer\.contains\(document\.activeElement\)/,
    'and closeDrawer still works out its own answer for every other caller');
  // A told answer is seconds old (a save waits on a server search and two
  // POSTs) and the header is never inert, so the reader can be somewhere real
  // by the time it closes.
  assert.match(extract('function closeDrawer'), /if\(hadFocus && !\(told && at && at!==document\.body && !_drawer\.contains\(at\)\)\) \$\('gearBtn'\)\.focus\(\)/,
    'a save that took seconds must not pull the keyboard off whatever the reader moved to');
  // A REFUSED save re-enables the button and leaves the drawer open - but the
  // disable had already blurred it, so the retry the message asks for started a
  // screenful of tabs away.
  assert.match(script, /saveInFlight=false; \$\('saveSettings'\)\.disabled=false;[\s\S]{0,400}?if\(_drawer\.classList\.contains\('open'\)\) refocus\('#saveSettings'\)/,
    'a save that was refused puts the keyboard back on the button the message is about');
});

test('a control that comes back disabled keeps its claim until it is live again', () => {
  // The picker\u2019s ping refresh redraws the list with its own button DISABLED
  // while it measures. focus() on a disabled element is a silent no-op, so the
  // restore was thrown away and the reader was left on <body> for the whole
  // measurement - the one case where the redraw takes the longest.
  const mk = () => {
    const btn = { disabled: true, isConnected: true, getClientRects: () => [1], focus(){ btn.got = true; } };
    const doc = { activeElement: 'BODY', body: 'BODY', querySelector: () => btn };
    const fn = new Function('document', extract('var focusPending=null;\nfunction refocus') + '\nreturn refocus;')(doc);
    return { fn, btn, doc };
  };
  let m = mk();
  m.fn('#fpRefreshPings');
  assert.notEqual(m.btn.got, true, 'still measuring: nothing to focus yet');
  m.btn.disabled = false;
  m.fn(null);                       // the redraw that follows, with no mark of its own
  assert.equal(m.btn.got, true, 'the button is live again, so the held claim is taken');
  m.btn.got = false; m.fn(null);
  assert.notEqual(m.btn.got, true, 'and taken once - a held mark is not sticky');

  // A held mark is taken by whatever redraw comes next - which may be a poll on
  // the other side of the page, long after the drawer holding the control was
  // closed. Off screen is not a place to put the keyboard.
  m = mk();
  m.fn('#fpRefreshPings');
  m.btn.disabled = false; m.btn.getClientRects = () => [];
  m.fn(null);
  assert.notEqual(m.btn.got, true, 'the control is no longer on screen - drop the claim');

  // Held only while the reader has not moved on themselves.
  m = mk();
  m.fn('#fpRefreshPings');
  m.doc.activeElement = { id: 'elsewhere' };
  m.btn.disabled = false;
  m.fn(null);
  assert.notEqual(m.btn.got, true, 'they tabbed away while it measured - drop the claim, do not yank them back');
});

test('Quick Setup\u2019s update-check consent survives a phone screen', () => {
  // Nine theme swatches and the consent control shared one unwrapped row, 386px
  // wide inside a 356px dialog - so on a fresh install at 390px the toggle
  // measured 2px at x=451, entirely off screen, while the dialog posted
  // update_check:true regardless. It is the only screen that asks.
  assert.match(html, /@media \(max-width:620px\)\{\s*\.qs-two\{flex-wrap:wrap;gap:12px;\}\s*\.qs-two>div:last-child\{flex:1 0 100%;\}/,
    'the row wraps below the breakpoint, giving the consent its own line');
  assert.match(html, /\.qs-them\{display:flex;gap:10px;flex-wrap:wrap;\}/,
    'and the swatch strip wraps rather than clipping its last theme');
});

// --- batch C: wrong-state and dead controls -------------------------------
test('a list that could not be loaded says so, and its pager stops offering pages', () => {
  const fake = () => {
    const el = (id) => ({ id, innerHTML: '', textContent: '', disabled: false,
      querySelector: () => null });
    const nodes = { runsBody: el('runsBody'), runsPageInfo: el('runsPageInfo'),
      runsPrev: el('runsPrev'), runsNext: el('runsNext') };
    const fn = new Function('$', extract('function listLoadFailed') + '\nreturn listLoadFailed;')(id => nodes[id]);
    return { fn, nodes };
  };
  let f = fake();
  f.fn('runsBody', 'runsPageInfo', ['runsPrev', 'runsNext'], 24, 'runs');
  assert.match(f.nodes.runsBody.innerHTML, /Couldn’t load the runs/,
    'an empty table reads as "there is nothing here", which is a different claim from "I could not ask"');
  assert.equal(f.nodes.runsPageInfo.textContent, 'Not loaded');
  assert.ok(f.nodes.runsPrev.disabled && f.nodes.runsNext.disabled, 'a pager that cannot page must not offer to');

  // Good rows already on screen are left alone: stale beats empty, and the
  // toast already reports the failure.
  f = fake();
  f.nodes.runsBody.querySelector = () => ({});
  f.nodes.runsBody.innerHTML = '<tr data-ts="1">real row</tr>';
  f.fn('runsBody', 'runsPageInfo', ['runsPrev', 'runsNext'], 24, 'runs');
  assert.match(f.nodes.runsBody.innerHTML, /real row/, 'a failed refresh over good data must not wipe it');
});

test('a pin is dropped only when the run it names has actually gone', () => {
  const mk = (data, pin) => {
    const calls = [];
    const api = new Function('spdData', 'pinnedRunTs', 'clearSelection',
      extract('function pinPlotted') + '\n' + extract('function dropGhostPin') +
      '\nreturn { pinPlotted, dropGhostPin };')(data, pin, () => calls.push(1));
    return Object.assign(api, { calls });
  };
  // It was on the chart and now it is not: a round member cascade-deleted with
  // its winner, or a row pruned by retention.
  let m = mk([{ ts: 10 }, { ts: 30 }], 20);
  m.dropGhostPin(true);
  assert.equal(m.calls.length, 1, 'the cursor would keep being drawn over a hole with no row to explain it');
  // The deleted run was the NEWEST, so the pin sits beyond the last surviving
  // point rather than inside a gap - guessing from the range missed this.
  m = mk([{ ts: 10 }, { ts: 20 }], 30);
  m.dropGhostPin(true);
  assert.equal(m.calls.length, 1);
  // Still there: nothing to do.
  m = mk([{ ts: 10 }, { ts: 20 }], 20);
  m.dropGhostPin(true);
  assert.equal(m.calls.length, 0);
  // Never plotted in the first place (the window moved away from it): leave it.
  m = mk([{ ts: 10 }, { ts: 20 }], 99);
  m.dropGhostPin(false);
  assert.equal(m.calls.length, 0, 'a window change must not throw away a still-valid pin');
});

// --- what counts as clicking AWAY from a pinned run --------------------------
// The document handler drops the pin for any click outside the charts and the runs
// section. The panel's own chrome is outside both: the runs bar holds the Show/Hide
// runs button, the average pills, the chart toggles and the save button, and the
// window picker and its Live button live up in the heading. So opening the table,
// hiding a chart or changing the window used to clear the highlight on the way past -
// and on touch, where a tap pins the point and "Show all runs" is the follow-on
// action the chart-click comment names, that button opened the table on nothing.
test('the speed panel\'s own controls are not "clicking away" from a pinned run', () => {
  // The real handler, driven over a synthetic ancestor chain: each entry lists the
  // selectors that element carries in index.html, innermost first.
  const line = script.match(/document\.addEventListener\('click', e=>\{ if\(pinnedRunTs==null\)[^\n]*\n/);
  assert.ok(line, 'the click-away handler moved; this test no longer guards anything');
  const sel = line[0].match(/closest\('([^']*)'\)/);
  assert.ok(sel, 'the handler no longer exempts anything by selector');
  // Every exemption has to be readable off the clicked element ALONE. The Live
  // button's own handler goes back to the rolling window, and syncSpeedPanel then
  // removes a button that no longer applies - so by the time this listener runs the
  // target is already off the page, with no ancestors left to match against.
  // "The Live button inside the speed panel" is a true description of that button
  // and still matches nothing, which is why the exemption names an id instead.
  for (const part of sel[1].split(','))
    assert.ok(!/[\s>~+]/.test(part.trim()),
      'this exemption names an ancestor (' + part.trim() + '), and the element it has to match has ' +
      'already taken itself off the page by then, so it matches nothing');
  let handler = null, cleared = 0;
  new Function('document', 'pinnedRunTs', 'clearSelection', line[0])(
    { addEventListener: (t, f) => { if (t === 'click') handler = f; } },
    1788006365, () => cleared++);
  assert.ok(handler, 'no click listener was registered');
  const click = (...chain) => {
    cleared = 0;
    handler({ target: { closest: s => {
      const want = s.split(',');
      return chain.some(node => node.some(t => want.includes(t))) ? {} : null;
    } } });
    return cleared;
  };
  const panel = ['.panel'], bar = ['.runs-bar'], h2 = ['h2'];
  assert.equal(click(['#runsToggle', '.btn', '.ghost'], bar, panel), 0, '"Show all runs"');
  assert.equal(click(['.chart-toggle'], ['.chart-toggles'], bar, panel), 0, 'a chart show/hide toggle');
  assert.equal(click(['.chart-save'], bar, panel), 0, 'the save-as-image button');
  assert.equal(click(['.stat-val'], ['.chart-stat'], ['.chart-stats'], bar, panel), 0, 'an average pill');
  assert.equal(click(['.chart-win'], ['#speedWindow', '.win-dd'], h2, panel), 0, 'the window picker');
  assert.equal(click(['#speedLive', '.live-btn', '.btn', '.ghost'], h2, panel), 0, 'the Live button');
  // The charts and the table keep managing the selection themselves...
  assert.equal(click(['#speedChart']), 0);
  assert.equal(click(['tr'], ['#runsBody'], ['#runsSection'], panel), 0);
  // ...and a click genuinely elsewhere still clears it.
  assert.equal(click(['#heatmap'], ['.panel']), 1, 'another panel must still count as away');
  assert.equal(click(['#runSpeed', '.btn'], h2, panel), 1, 'starting a run is not reading one');
  // The latency panel builds a Live button of its own, class for class the same
  // one. It is a control in ANOTHER panel - away by any reading - and clicking it
  // has always dropped the speed panel's pin. An exemption written as a bare
  // .live-btn matches it too, and the highlighted row and the dotted cursor then
  // survive a click nowhere near them.
  assert.equal(click(['.live-btn', '.btn', '.ghost'], h2, panel), 1,
    'the latency panel\'s Live button stopped counting as away');
  assert.equal((script.match(/live\.className='btn ghost live-btn';/g) || []).length, 2,
    'the two panels no longer build the same Live button, so this test is comparing nothing');
  assert.equal((script.match(/live\.id='speedLive';/g) || []).length, 1,
    'exactly one of them may carry the id the exemption names');

  // The structural half: those controls really do sit outside #runsSection, which
  // is the whole reason the four original selectors did not reach them.
  const barAt = html.indexOf('<div class="runs-bar">'), secAt = html.indexOf('<div id="runsSection"');
  assert.ok(barAt > 0 && secAt > barAt, 'the runs bar no longer precedes the runs section');
  const markup = html.slice(barAt, secAt);
  for (const needle of ['id="runsToggle"', 'class="chart-stats"', 'class="chart-toggles"', 'class="chart-save"'])
    assert.ok(markup.includes(needle), `${needle} left the runs bar; the click-away exemption must follow it`);
});

// Saving the chart and exporting the CSV each build a throwaway <a download>, put
// it on the body and click it. That is a real click event on document.body, so it
// reached every click-away listener on the page: the pin the reader had set
// vanished a moment after the file was written, from a click nobody made. The
// button itself is exempt (above), which is exactly why this one was invisible.
test('a download trigger does not read as a click on the page', () => {
  const anchors = [...script.matchAll(/a\.href=u; a\.download=name;([\s\S]*?)document\.body\.appendChild\(a\); a\.click\(\);/g)];
  assert.equal(anchors.length, 2, 'the two download anchors (chart image, CSV/backup) moved or multiplied');
  for (const [, between] of anchors)
    assert.match(between, /a\.addEventListener\('click', ev=>ev\.stopPropagation\(\)\);/,
      'a download anchor whose click bubbles will close popovers and drop the pinned run');
});

test('the runs table behaves like its sibling: gated when hidden, polled while shown', () => {
  assert.match(extract('async function loadRuns'), /if\(tileIdle\('speed', force\)\) return false;/,
    'it rebuilt itself behind a hidden tile, which the outages table has always refused to do');
  assert.match(script, /setInterval\(\(\)=>\{ if\(!document\.hidden[^)]*\) runsFollowLive\(\); \}, 60000\);/,
    'following the newest run catches every insert and no delete - a run removed elsewhere sat there as a ghost');
  const del = script.slice(script.indexOf("$('runsBody').addEventListener('click'"), script.indexOf("$('runsToggle').addEventListener"));
  assert.match(del, /sel && !sel\.isCollapsed/,
    'a mouseup that ended a text selection is not a row click - copying a value pinned the run and replaced the chart window');
  assert.match(del, /gone===0 \? 'That run was already gone'/,
    'deleting nothing must not report that something went');
});

test('a row queued for removal is not a server you can still collide with', () => {
  assert.match(extract('function iperfAddrError'), /o!==s && !o\._del && o\.addr===v/,
    'the ordinary "retire this box, add its replacement at the same address" edit was hard-blocked by the row it replaces');
  assert.match(script, /iperfServers\.some\(o=>o!==s && !o\._del && o\.addr===next\)/, 'and the same check as you type');
  assert.match(script, /const need = \$\('setSpeedEngine'\)\.checked && !iperfServers\.some\(s=>!s\._del\)/,
    'with every row marked for removal the list is empty as far as Save is concerned, so the hint has to appear');
  assert.match(script, /s\._delWasTarget = \(iperfActiveId===s\._id\)/,
    'Undo has to give back the test target Remove moved, not just the row');
});

test('controls that cannot act say so instead of doing nothing', () => {
  assert.match(extract('function syncWinRm'), /add\.disabled = rows\.length>=MAX_WINDOWS/,
    '"+ Add window" silently did nothing at the cap');
  assert.match(script, /function syncDiscardLosersDep\(\)\{\s*setDep\('setSpeedDiscardLosers', \(intOf\(\$\('setSpeedBestOf'\)\.value\)\|\|1\) > 1\);/,
    'Discard losers stayed live at Best of 1, where its own tooltip says it does nothing');
  assert.match(html, /\.chart-save\[hidden\]\{display:none;\}/,
    'display:inline-flex outranks the UA [hidden] rule, so the hidden save-image button stayed clickable');
  assert.match(script, /capped \? \('Keep '\+label\+' - keeping '\+FP_MAX\+' servers already'\)/,
    'aria-label outranks title, so at the cap the star told assistive tech it does something it will not do');
});

test('Save refuses a blank schedule time rather than saving midnight', () => {
  const save = script.slice(script.indexOf("$('saveSettings').addEventListener"), script.indexOf("msg.textContent='Saving…'"));
  assert.match(save, /querySelectorAll\('\.win-from,\.win-to'\)\]\.find\(i=>!i\.value\)/,
    "timeToMin('') is 0, so clearing the end time turned 09:00-17:00 into 09:00-00:00 and Save reported success");
  assert.match(save, /activateTab\('schedule'\); blank\.focus\(\);/, 'and points at the field, as its neighbours do');
});

// --- batch D: text that told the reader something untrue -------------------
test('the loss-probe warning names a tab that exists, and the right one', () => {
  assert.doesNotMatch(html, /Turn the probe back on in the <b>Server<\/b> tab/,
    'the Server tab split into Ookla and iperf3 - the warning kept sending people to a tab that is gone');
  assert.match(extract('function updateLossProbeWarn'), /t\.textContent = iperf \? 'iperf3' : 'Ookla'/,
    'and it already knows which engine it is warning about, so it can name the tab that holds the toggle');
  const tabs = [...html.matchAll(/data-tab="([a-z0-9]+)"/g)].map(m => m[1]);
  assert.ok(tabs.includes('ookla') && tabs.includes('iperf'), 'both named tabs are real');
  assert.ok(!tabs.includes('server'), 'and the one it used to name is not');
});

test('an import that committed nothing does not claim a mixed state', () => {
  const src = script.slice(script.indexOf("let m='Import failed: '"), script.indexOf("let m='Import failed: '") + 500);
  assert.match(src, /c2\.length \? \(' — partially applied/,
    'with every count zero this sent an operator to audit a database the import never touched');
  assert.match(src, /: ' — nothing was applied\.'/);
});

test('an empty window says the window is empty, not the install', () => {
  assert.match(extract('function speedEmptyMsg'), /lastSpeedTs\s*\?\s*'No speedtests in the last '\+fmtWin\(speedRange\.mins\)/,
    '"run one or turn on automatic" appeared beside a caption naming the last run and a table listing thousands');
  assert.match(extract('function speedEmptyMsg'), /'No speedtests yet, run one or turn on automatic/,
    'and a genuinely empty install still gets the advice that is true for it');
});

test('the data pill names the window its number is for', () => {
  assert.match(script, /aria-label="Speedtest data used \$\{bytesStr\(dataBarValue\(s\)\)\} over \$\{dataWindowLabel\(\)\}/,
    '930 MB over 12h and 930 MB all-time read identically once the popover closed - the uptime pill beside it already says "over 7d"');
  const f = new Function('dataWindow', 'dataCustomMins', 'fmtWin',
    extract('function dataWindowLabel') + '\nreturn dataWindowLabel;');
  assert.equal(f('all', 0, () => '')(), 'all time');
  assert.equal(f('24h', 0, () => '')(), '1d');
  assert.equal(f('7d', 0, () => '')(), '7d');
  assert.equal(f('custom', 720, m => m + 'm')(), '720m');
});

// Opening the data popover takes a round trip, and the status poll rebuilds the
// pill row through innerHTML every few seconds. When a poll lands during that
// round trip the pill the reader pressed is no longer in the document, and a
// detached node measures as a rectangle of zeros: anchored to it, the popover
// opened at top 6px with its right edge at x=0 - entirely off-screen, yet
// flagged open, so the next press closed what nobody could see and a third was
// needed. Once the answer lands it has to anchor to whichever pill is live.
test('data popover: anchors to the live pill when a poll rebuilt the row mid-fetch', async () => {
  const pillAt = (left, right, bottom) => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; },
    getBoundingClientRect: () => ({ left, right, top: bottom - 28, bottom, width: right - left, height: 28 }) });
  const input = { value: '', addEventListener() {}, select() {} };
  const pop = { hidden: true, innerHTML: '', style: {}, querySelector: () => input, insertAdjacentHTML() {} };
  let live = pillAt(942, 1134, 34);
  const els = { dataPop: pop, families: { querySelector: s => (s === '.stat-data' ? live : null) } };
  let answer;
  const SD = new Function('$', 'fetch', 'window', 'fmtWin', 'bytesStr', 'parseDur', 'chooseDataCustom', 'hideUptimePop',
    'let dataPopOpening=false, dataCustomMins=0, dataCustomBytes=0, lastDataUsage=null, dataWindow="all";\n'
    + extract('async function showDataPop') + '\nreturn { showDataPop };')(
    id => els[id], () => new Promise(r => { answer = r; }), { innerWidth: 1400 }, m => m + 'm', String, () => 0, () => {}, () => {});
  const usage = { json: async () => ({ '24h': 1, '7d': 2, all: 3 }) };

  const pressed = live;
  const opening = SD.showDataPop(pressed);
  // The poll lands while the answer is out: the row is rebuilt, the pressed node
  // leaves the document and measures as zeros, a fresh pill stands in its place.
  pressed.getBoundingClientRect = () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 });
  live = pillAt(942, 1134, 34);
  answer(usage);
  await opening;
  assert.equal(pop.hidden, false, 'the popover never opened');
  assert.equal(pop.style.right, '266px', 'anchored to the detached pill: right edge at the viewport width, off-screen');
  assert.equal(pop.style.top, '40px', 'anchored to the detached pill: top 6px instead of under the pill');
  assert.equal(live.attrs['aria-expanded'], 'true', 'the pill on screen never said it was expanded');

  // No poll in the window: the pressed pill is still the live one, and the
  // popover sits under wherever it is - here a pill that wrapped onto a second row.
  pop.hidden = true;
  live = pillAt(200, 380, 60);
  const quiet = SD.showDataPop(live);
  answer(usage);
  await quiet;
  assert.equal(pop.style.right, '1020px');
  assert.equal(pop.style.top, '66px');
  assert.equal(live.attrs['aria-expanded'], 'true');
});

test('number inputs never declare a step coarser than the daemon accepts', () => {
  // The daemon stores these as plain integers (settings atoi + clamp), so any
  // integer in range is a legal STORED value - including one saved by an old
  // build or the API. A step above 1 makes the BROWSER judge such a value
  // invalid (validity.stepMismatch), and the save gate (invalidNumberField ->
  // checkValidity) then refuses to save the whole drawer over a field the
  // user never touched: iperf window 1000 KB, stored legal, blocked every
  // Save with an out-of-range message until it was retyped as a multiple of
  // the step. The spinner nicety is not worth an unsavable drawer.
  // Matched by attribute PRESENCE, not by attribute order: keyed to
  // `type="number"` coming first, the same step="64" defect walks back in
  // behind a reordered tag with this test still green.
  // Quoted or not: HTML allows step=64, and a pin that only sees step="64"
  // lets the exact defect back in behind an unquoted attribute.
  const steps = [...html.matchAll(/<input\b[^>]*\bstep=("[^"]*"|'[^']*'|[^\s>]+)[^>]*>/g)]
    .filter(m => /\btype="number"/.test(m[0])).map(m => m[1].replace(/^["']|["']$/g, ''));
  assert.ok(steps.length >= 10, `expected the drawer's number inputs, found ${steps.length}`);
  for (const s of steps) {
    assert.ok(s === '1' || s === 'any', `step="${s}" declares a contract the daemon does not have`);
  }
});

test('an int field typed in scientific notation saves its value, not its mantissa', () => {
  // "1e3" is valid floating-point syntax, so a number input accepts it and -
  // with step=1, since 1000 is a whole number in range - checkValidity passes.
  // parseInt("1e3") is 1: an iperf window typed as 1e3 KB saved as 1 KB. Under
  // the old step=64 it was blocked by stepMismatch purely by accident.
  els.win = { value: '1e3' };
  assert.equal(SF.getField('win', 'int', 4), 1000);
  els.win.value = '';                              // blank still falls back
  assert.equal(SF.getField('win', 'int', 4), 4);
  els.win.value = 'garbage';
  assert.equal(SF.getField('win', 'int', 4), 4);
  els.win.value = '0';                             // 0 is a legal value, not a fallback
  assert.equal(SF.getField('win', 'int', 4), 0);
  // Every whole-number kind shares the rule: a retention typed as 1e2 days
  // saving 1 day would prune almost the whole history.
  els.ret = { value: '1e2' };
  assert.equal(SF.getField('ret', 'day'), 100 * 86400);
  els.spd = { value: '1e1' };
  assert.equal(SF.getField('spd', 'min', 60), 10 * 60);
  els.spd.value = 'garbage';                       // still falls back
  assert.equal(SF.getField('spd', 'min', 60), 60 * 60);
});

test('every settings control carries a name a screen reader can announce', () => {
  // Measured in a browser: seven controls announced as a bare "spin button" or
  // "slider" with nothing to say WHICH one - the three Stored-data "Keep for"
  // boxes (announced identically, and one of them empties your history), the
  // two Appearance sliders, and the two chart-customization ones. Their labels
  // sat BESIDE them rather than wrapping them, which reads fine and ties
  // nothing. The schedule window's From/To times were nameless too, and are
  // built by JS rather than written in the markup - which is why this checks
  // the script's own templates as well as the static drawer.
  //
  // A control is named if a <label> wraps it, or aria-label/aria-labelledby
  // says so - or, weakly, if a placeholder stands in: the browser falls back
  // to it, so those fields do announce something, even though the text
  // vanishes the moment you type. That weaker bar is what this test enforces;
  // WHAT the name says is checked by the two tests below - the credential and
  // URL boxes now carry their own aria-label rather than leaning on an example
  // value, and the drawer rows are named from their caption instead of folding
  // the whole help paragraph in.
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const open = html.indexOf('<div class="drawer"'), close = html.indexOf('<div class="wrap">');
  assert.ok(open > 0 && close > open,
    'the drawer/wrap anchors moved: this test would silently check nothing');
  const regions = [
    ['drawer', html.slice(open, close)],
    // Controls the drawer builds at runtime (schedule windows, iperf3 rows,
    // the server picker): they never appear in the static markup, so scanning
    // it alone left them unguarded - and two of them were nameless.
    ['script', script],
  ];
  const unnamed = [];
  for (const [region, text] of regions) {
    for (const m of text.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
      const tag = m[0];
      // Real markup here always quotes its attributes; an unquoted match is
      // prose inside a comment ("<input type=color>", explaining the picker).
      if (!tag.includes('"')) continue;
      const type = (tag.match(/type="([a-z]+)"/) || [, 'text'])[1];
      if (type === 'hidden') continue;
      // #setServer is display:none and driven by the picker - it is where
      // speed_server_id lives for settingsBody/formSnapshot, not something a
      // user operates (see the comment above it in index.html). Naming it
      // would advertise a control that is not there.
      if (/id="setServer"/.test(tag)) continue;
      const named = [/aria-label="([^"]+)"/, /aria-labelledby="([^"]+)"/, /placeholder="([^"]+)"/]
        .map(re => (tag.match(re) || [])[1]).filter(v => v && v.trim());
      // A referenced id has to EXIST: dropping the id off a label leaves the
      // attribute behind and the control silently nameless, which is the half
      // of this fix most likely to be lost to a later edit.
      const ref = (tag.match(/aria-labelledby="([^"]+)"/) || [])[1];
      if (ref && !ref.trim().split(/\s+/).every(t => ids.has(t))) {
        unnamed.push(`${(tag.match(/id="([^"]+)"/) || [, tag.slice(0, 40)])[1]} (aria-labelledby points at a missing id: ${ref})`);
        continue;
      }
      if (named.length) continue;
      // Wrapped by a <label> that opened before it and has not closed yet?
      const before = text.slice(0, m.index);
      if ((before.match(/<label\b/g) || []).length > (before.match(/<\/label>/g) || []).length) continue;
      unnamed.push(`${(tag.match(/id="([^"]+)"|class="([^"]+)"/) || [, tag.slice(0, 40)]).slice(1).find(Boolean)} [${region}]`);
    }
  }
  assert.deepEqual(unnamed, [], `controls with no accessible name: ${unnamed.join(', ')}`);
});
// --- what those names actually SAY ------------------------------------------
//
// A settings row is one <label> around the caption, the (i) help icon and the
// control, and the icon carries its whole tooltip as an accessible name - so the
// name a browser computed for the control was the caption, then several
// sentences of help, then the pill's "Off On" pseudo-text. Measured in Chrome
// before this: "Latency probing" announced as 448 characters, "Check every" as
// "Check every How often to run a probe round. sec". Rows whose caption sits
// beside the control point at it with aria-labelledby and folded the same
// paragraph in that way. nameControlsFromCaptions runs once at startup and gives
// each control the short name its row shows; the help keeps its own place on the
// bubble, which is focusable and announces it on its own.
//
// This drives the real function against a DOM small enough to build here and
// real enough to exercise what matters: the selectors that find the rows, the
// clone-and-strip that drops the bubble out of the caption, and the attributes
// it writes.
function tinyDom(rows) {
  const mk = spec => {
    const node = {
      tag: spec.tag || 'span', classes: (spec.cls || '').split(/\s+/).filter(Boolean),
      own: spec.text || '', kids: (spec.kids || []).map(mk), attrs: Object.assign({}, spec.attrs),
      get textContent() { return this.own + this.kids.map(k => k.textContent).join(''); },
      hasAttribute(n) { return n in this.attrs; },
      getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; },
      setAttribute(n, v) { this.attrs[n] = String(v); },
      removeAttribute(n) { delete this.attrs[n]; },
      remove() { const p = this.parent; if (p) p.kids.splice(p.kids.indexOf(this), 1); },
      cloneNode() { const c = mk(spec); wire(c, null); return c; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) { const out = []; for (const k of this.kids) { if (hit(k, sel)) out.push(k); out.push(...k.querySelectorAll(sel)); } return out; },
    };
    return node;
  };
  // Only the shapes the function uses: "tag", ".class", "tag.class", "tag[attr]",
  // and comma lists of those.
  const hit = (n, sel) => sel.split(',').map(s => s.trim()).some(one => {
    const m = /^([a-z]*)((?:\.[\w-]+)*)(?:\[([\w-]+)\])?$/.exec(one);
    if (!m) throw new Error('selector not supported by this stub: ' + one);
    if (m[1] && n.tag !== m[1]) return false;
    for (const c of m[2].split('.').filter(Boolean)) if (!n.classes.includes(c)) return false;
    return !m[3] || m[3] in n.attrs;
  });
  const wire = (n, parent) => { n.parent = n.parentElement = parent; n.kids.forEach(k => wire(k, n)); return n; };
  const roots = rows.map(r => wire(mk(r), null));
  const walk = n => [n, ...n.kids.flatMap(walk)];
  const all = roots.flatMap(walk);
  return {
    roots,
    document: {
      querySelectorAll: sel => all.filter(n => hit(n, sel)),
      getElementById: id => all.find(n => n.attrs.id === id) || null,
    },
    byId: id => all.find(n => n.attrs.id === id),
  };
}

test('settings rows are named by their caption, not by the whole help bubble', () => {
  const info = tip => ({ cls: 'info', text: 'i', attrs: { 'aria-label': tip, role: 'img' } });
  const d = tinyDom([
    // A toggle: caption + bubble + an empty unit.
    { tag: 'label', cls: 'srow', kids: [
      { cls: 'lbl', text: 'Latency probing', kids: [info('Run the probe round: several sentences of help.')] },
      { cls: 'ctl', kids: [{ tag: 'input', attrs: { id: 'setLatEnabled', type: 'checkbox' } }, { cls: 'unit' }] }] },
    // A number box: the unit beside it is part of what the row reads.
    { tag: 'label', cls: 'srow', kids: [
      { cls: 'lbl', text: 'Check every', kids: [info('How often to run a probe round.')] },
      { cls: 'ctl', kids: [{ tag: 'input', attrs: { id: 'setLatency', type: 'number' } }, { cls: 'unit', text: 'sec' }] }] },
    // A credential field whose caption sits above it, and whose only name was
    // the example value in its placeholder.
    { cls: 'afield', kids: [
      { cls: 'lbl', text: 'Password ', kids: [{ cls: 'muted', attrs: { id: 'pwState' } }, info('Set or change the login password.')] },
      { tag: 'input', attrs: { id: 'authPass', type: 'password', placeholder: 'Set a password' } }] },
    // A caption that points at its control from beside it.
    { cls: 'drow', kids: [
      { cls: 'dname', text: 'Latency', attrs: { id: 'dnameLatency' }, kids: [info('Connectivity, latency and DNS samples.')] },
      { cls: 'ctl', kids: [{ tag: 'input', attrs: { id: 'setRetention', type: 'number', 'aria-labelledby': 'dnameLatency' } }, { cls: 'unit', text: 'days' }] }] },
    // A caption with no bubble in it names its control correctly already.
    { cls: 'bright-row', kids: [
      { cls: 'lbl', text: 'Line thickness', attrs: { id: 'lblVizLw' } },
      { tag: 'input', attrs: { id: 'vizLw', type: 'range', 'aria-labelledby': 'lblVizLw' } }] },
    // The Appearance pane's toggles are the same row in a different wrapper.
    { tag: 'label', cls: 'viz-toggle', kids: [
      { cls: 'lbl', text: 'Full-width layout', kids: [info('Let the page fill the browser window.')] },
      { cls: 'ctl', kids: [{ tag: 'input', attrs: { id: 'setWide', type: 'checkbox' } }, { cls: 'unit' }] }] },
    // A name written by hand is never overruled.
    { cls: 'srow-inline', kids: [
      { cls: 'lbl', text: 'Webhook URL', kids: [info('Where alerts are POSTed as JSON.')] },
      { tag: 'input', attrs: { id: 'setWebhook', 'aria-label': 'Alert webhook' } }] },
    // The iperf3 server editor is the same row under its own class names, and it
    // held the longest names on the page - #setIperfPKCS1 announced as 462
    // characters, #setIperfBind as 304.
    { tag: 'label', cls: 'ie-field', kids: [
      { cls: 'ie-lbl', text: 'Legacy RSA padding', kids: [info('Forces the legacy RSA padding on for this server. Four more sentences follow.')] },
      { cls: 'ctl', kids: [{ tag: 'input', attrs: { id: 'setIperfPKCS1', type: 'checkbox' } }, { cls: 'unit' }] }] },
    { tag: 'label', cls: 'ie-rsa', kids: [
      { cls: 'ie-lbl', text: 'Server RSA public key', kids: [info('Paste the server\'s RSA public key (PEM).')] },
      { tag: 'textarea', attrs: { id: 'setIperfRSAKey' } }] },
  ]);
  new Function('document', extract('function nameControlsFromCaptions') + '\nreturn nameControlsFromCaptions;')(d.document)();

  assert.equal(d.byId('setLatEnabled').getAttribute('aria-label'), 'Latency probing',
    'the toggle still announces its whole help paragraph');
  assert.equal(d.byId('setLatency').getAttribute('aria-label'), 'Check every sec',
    'the unit beside the box belongs in the name; the help paragraph does not');
  assert.equal(d.byId('authPass').getAttribute('aria-label'), 'Password',
    'the credential box is named by its caption, not by the example in its placeholder');
  assert.equal(d.byId('setRetention').getAttribute('aria-label'), 'Latency days');
  assert.equal(d.byId('setWide').getAttribute('aria-label'), 'Full-width layout',
    'the Appearance toggles still read their help paragraph, and the pill\'s "Off On" after it');
  assert.equal(d.byId('setRetention').getAttribute('aria-labelledby'), null,
    'aria-labelledby outranks aria-label, so the reference into the bubble has to go');
  assert.equal(d.byId('vizLw').getAttribute('aria-label'), null,
    'a caption with no bubble already names its control - leave it alone');
  assert.equal(d.byId('vizLw').getAttribute('aria-labelledby'), 'lblVizLw');
  assert.equal(d.byId('setWebhook').getAttribute('aria-label'), 'Alert webhook',
    'a hand-written name was overwritten');
  assert.equal(d.byId('setIperfPKCS1').getAttribute('aria-label'), 'Legacy RSA padding',
    'the iperf3 server editor is skipped: its rows are .ie-field/.ie-rsa around an .ie-lbl');
  assert.equal(d.byId('setIperfRSAKey').getAttribute('aria-label'), 'Server RSA public key',
    'the RSA key box still reads its whole help paragraph');

  // And it is wired up: the startup pass runs it, right after the one that gives
  // the bubbles the names this one keeps out of the controls.
  const init = extract('(function initA11y');
  const bubbles = init.indexOf('labelInfoBubbles()'), names = init.indexOf('nameControlsFromCaptions()');
  assert.ok(bubbles >= 0 && names > bubbles, 'startup no longer names the controls after the bubbles');

  // The sweep finds its rows by class name, so the classes it names have to be
  // the ones the page writes. The server editor is the one pane that stays
  // closed until an iperf3 server is added, which is how it was missed.
  const sweep = extract('function nameControlsFromCaptions');
  assert.match(sweep, /querySelectorAll\('label\.srow, label\.viz-toggle, \.afield, \.srow-inline, \.ie-field, \.ie-rsa'\)/,
    'the sweep stopped looking at one of the row shapes');
  assert.match(sweep, /querySelector\('\.lbl,\.ie-lbl'\)/,
    'the caption lookup no longer covers both caption classes');
  assert.match(html, /<label class="ie-field"><span class="ie-lbl">/,
    'the server editor rows changed shape - the sweep would walk past them again');
  assert.match(html, /<label class="ie-rsa"><span class="ie-lbl">/);
});

test('the boxes with no caption of their own carry a name that is not their placeholder', () => {
  // Their accessible name was whatever the placeholder said - measured in
  // Chrome: #authUser announced as "admin", #authPass as "Set a password",
  // #setHeartbeat as "https://hc-ping.com/your-uuid". Those are example values,
  // not field names, and a placeholder is a last-resort fallback that some
  // assistive software does not expose at all. The five boxes with no visible
  // caption to be named from say so themselves.
  for (const [id, name] of [['serverCity', 'Place or Ookla server ID'], ['loginUser', 'Username'],
                            ['loginPass', 'Password'], ['qsUser', 'Username'], ['qsPass', 'Password']]) {
    const tag = html.match(new RegExp('<input[^>]*id="' + id + '"[^>]*>'));
    assert.ok(tag, `${id} is gone from the markup`);
    assert.match(tag[0], new RegExp('aria-label="' + name + '"'), `${id} is back to being named by its placeholder`);
  }
});


// --- what gets announced, and what does not ---------------------------------
//
// The drawer's own outcomes were silent. A refused or failed Save writes "your
// changes were NOT saved" into #settingsMsg, the alert tests report into the
// same span, export and import write theirs, and the iperf3 pane its warnings -
// all into plain spans with no live-region semantics, so a screen-reader user
// pressed Save and heard nothing at all. Meanwhile the log viewer WAS a polite
// live region while lines are appended to it on every poll (measured: 39
// insertions in 10 seconds with logging on), which reads the whole console
// aloud for as long as the About tab is open. The two are the same mistake in
// opposite directions.
test('the drawer says its outcomes out loud, and the log viewer does not', () => {
  for (const id of ['settingsMsg', 'exportMsg', 'importMsg', 'iperfMsg', 'speedWhen']) {
    const tag = html.match(new RegExp('<span[^>]*id="' + id + '"[^>]*>'));
    assert.ok(tag, `${id} is gone from the markup`);
    assert.match(tag[0], /role="status"/, `${id} went back to being an unannounced span`);
  }
  const log = html.match(/<pre class="log-window" id="logWindow"[^>]*>/);
  assert.ok(log, 'the log viewer is gone from the markup');
  assert.doesNotMatch(log[0], /aria-live|role="(status|log|alert)"/,
    'the log viewer is a live region again: it announces every line the poll appends');
  // The two notes beside it are the things worth interrupting for, and they stay
  // live - this is a move, not a removal.
  assert.match(html, /id="logTrunc" role="status"/);
  assert.match(html, /id="logStall" role="status"/);
});

// The run caption is the one live region a poller rewrites. refreshStatus and
// syncSpeedPanel repaint it every round with the very same words - measured in a
// browser: four writes in twelve idle seconds, zero of them a change - so
// announcing on every write would read the last run's timestamp aloud all day.
// setSpeedWhen compares first, leaving only the transitions: a run starting,
// failing, finishing.
test('the run caption is written only when it actually changes', () => {
  const el = { textContent: '', writes: 0 };
  Object.defineProperty(el, 'textContent', {
    get() { return this._t || ''; }, set(v) { this._t = v; this.writes++; },
  });
  el.textContent = 'Fibrestream, Toronto · last 3:20 PM';
  const set = new Function('$', extract('function setSpeedWhen') + '\nreturn setSpeedWhen;')(() => el);
  const before = el.writes;
  for (let i = 0; i < 5; i++) set('Fibrestream, Toronto · last 3:20 PM');
  assert.equal(el.writes, before, 'five polls of the same caption were five announcements');
  set('Speedtest failed: could not reach the daemon.');
  assert.equal(el.writes, before + 1, 'a caption that really changed was not written');
  assert.equal(el.textContent, 'Speedtest failed: could not reach the daemon.');
  set('');
  assert.equal(el.writes, before + 2, 'clearing the caption was skipped');

  // Every writer of the plain caption goes through it, or the region starts
  // announcing on the poll again.
  const direct = script.match(/\$\('speedWhen'\)\.textContent\s*=/g) || [];
  assert.deepEqual(direct, [], 'something writes the caption without comparing first');
});

// setSpeedtestRunning is the other writer: it paints the caption as MARKUP (the
// server name is escaped into it), so setSpeedWhen's comparison cannot cover it
// and it needs its own. refreshStatus calls it on every three-second poll for as
// long as the run lasts, so without one the live region reads "Running speedtest
// on <server>…" aloud every three seconds - the very thing taking aria-live off
// the log viewer was about.
test('the running caption is written only when it actually changes', () => {
  const when = { classList: { remove() {} }, writes: 0 };
  Object.defineProperty(when, 'innerHTML', {
    get() { return this._h || ''; }, set(v) { this._h = v; this.writes++; },
  });
  const btn = { title: '', classList: { toggle() {} }, setAttribute() {} };
  const els = { runSpeed: btn, speedWhen: when };
  const defs = extract('function speedtestRunText') + '\n'
    + extract('function speedtestBusy') + '\n'
    + extract('function speedtestAbortable') + '\n'
    + extract('function setSpeedtestRunning');
  const set = new Function('$', 'esc', 'speedtestPending',
    'let speedtestRunningNow=false, speedtestRunId=0;\n' + defs + '\nreturn setSpeedtestRunning;')(
    id => els[id], s => String(s), false);
  set(true, 'Fibrestream, Toronto', false, 7);
  assert.equal(when.writes, 1, 'the first paint of a run never reached the caption');
  for (let i = 0; i < 5; i++) set(true, 'Fibrestream, Toronto', false, 7);
  assert.equal(when.writes, 1, 'five polls of the same run were five announcements');
  set(true, '', true, 7);
  assert.equal(when.writes, 2, 'a caption that really changed was not written');
  assert.match(when.innerHTML, /Finding the nearest/);

  // And that is the only place the caption is written as markup: an unguarded
  // one would slip past the textContent check above.
  const raw = script.match(/\$\('speedWhen'\)\.innerHTML\s*=/g) || [];
  assert.equal(raw.length, 1, 'the caption has a second markup writer, which will not be comparing');
  assert.match(script, /if\(\$\('speedWhen'\)\.innerHTML!==h\) \$\('speedWhen'\)\.innerHTML=h;/,
    'the one markup write of the caption stopped comparing first');
});

// --- the coverage strip has a role that is allowed to carry its label --------
//
// The strip's tracks are aria-hidden pixels and its only spoken description is
// the summary renderCov hangs on the container. The container was a plain <div>,
// which computes as the generic role - ARIA forbids a name there, and screen
// readers skip the name of a generic container nobody can focus, so the strip
// read as nothing at all. role=img is what makes the label reachable. Confirmed
// in Chrome: the node went from role "generic" to "image" with the same name.
test('the coverage strip is announced as an image with its summary as the name', () => {
  const el = { attrs: {}, innerHTML: '', setAttribute(n, v) { this.attrs[n] = v; } };
  const deps = [extract('function covGrid'), extract('function covStats'), extract('function renderCov')].join('\n');
  const render = new Function('$', 'SCHED_COV', 'collectWindows', 'schedServerSkewMs', 'DAYN', 'DOW1',
    'minToTime', 'fmtMins', deps + '\nreturn renderCov;')(
    () => el, { lat: 'schedLatCov' }, () => [{ days: '1111111', from: '09:00', to: '17:00' }], 0,
    ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    m => String(m), m => m + 'm');
  render('lat');
  assert.equal(el.attrs.role, 'img', 'the strip is a generic <div> again, and its label is dropped');
  assert.match(el.attrs['aria-label'], /^Coverage: on \d+% of the week/,
    'the summary that rides on that role is gone');
  assert.match(el.innerHTML, /aria-hidden="true"/, 'the tracks below it are still hidden from readers');
});

// --- the popovers are no longer listboxes with a heading and a textbox in them
//
// role=listbox owns options and nothing else. All three popovers put more than
// options inside: the chart pickers a custom-window <input> and the line that
// echoes back how the typed text was read, the stats ones a heading and an input
// too - and the two chart pickers had no name at all, so they announced as a
// bare "list box". The options now sit in their own named listbox inside the
// popover, and the popover is the dialog around it - a named floating box that
// takes focus and hands it back on Escape. Dialog rather than group because the
// trigger says what it opens with aria-haspopup, and a group is no kind of popup:
// "has popup list box" landing a reader in a group was a promise not kept.
test('each popover is a dialog around a named listbox of options', () => {
  for (const id of ['dataPop', 'uptimePop']) {
    const tag = html.match(new RegExp('<div class="data-pop" id="' + id + '"[^>]*>'));
    assert.ok(tag, `${id} is gone from the markup`);
    assert.match(tag[0], /role="dialog"/, `${id} claims to be a listbox or a group again`);
    assert.match(tag[0], /aria-label="[^"]+"/, `${id} lost its name`);
  }
  // And the pills that open them promise exactly that - one each - and nothing
  // on the page still promises a listbox that is no longer what opens.
  assert.equal((script.match(/class="pill stat-up"[^`]*?aria-haspopup="dialog"/g) || []).length, 1, 'the uptime pill promises something other than the dialog it opens');
  assert.equal((script.match(/class="pill stat-data"[^`]*?aria-haspopup="dialog"/g) || []).length, 1, 'the data pill promises something other than the dialog it opens');
  assert.doesNotMatch(script, /aria-haspopup="listbox"|aria-haspopup','listbox'/, 'a trigger still promises a listbox');
  // The rows, and only the rows, are wrapped by the listbox each popover builds.
  for (const [fn, label] of [['async function showDataPop', 'Data window'], ['function showUptimePop', 'Uptime window']]) {
    const body = extract(fn);
    const open = body.indexOf('<div role="listbox" aria-label="' + label + '">');
    const close = body.indexOf("'</div>'");
    const rows = body.indexOf('role="option"');
    const input = body.indexOf('class="win-custom"');
    assert.ok(open >= 0, `${fn} no longer wraps its rows in a named listbox`);
    assert.ok(rows > open && close > rows, `${fn} builds its option rows outside the listbox`);
    assert.ok(input > close, `${fn} puts the custom-window box inside the listbox again`);
  }
  // And the chart pickers build theirs the same way.
  const drop = extract('function winDropdown');
  assert.doesNotMatch(drop, /pop\.setAttribute\('role','listbox'\)/,
    'the chart popover claims to be the listbox again');
  assert.match(drop, /list\.setAttribute\('role','listbox'\); list\.setAttribute\('aria-label',/,
    'the chart popover has no named listbox in it');
  assert.match(drop, /pop\.setAttribute\('role','dialog'\); pop\.setAttribute\('aria-label','Change the chart window'\)/,
    'the chart popover is a roleless box again, which is not what its button promises');
  assert.match(drop, /btn\.setAttribute\('aria-haspopup','dialog'\)/, 'the chart window button promises something other than the dialog it opens');
  // Both of them: the pinned-range option and the presets loop. Asserting the
  // pattern merely EXISTS let either site go back to the popover unnoticed,
  // which orphans its options outside the listbox.
  assert.equal((drop.match(/list\.appendChild\(o\)/g) || []).length, 2,
    'an option is appended somewhere other than the named list');
  assert.doesNotMatch(drop, /pop\.appendChild\(o\)/,
    'an option is a child of the popover again, outside the listbox');
  assert.match(drop, /row\.appendChild\(inp\); pop\.appendChild\(row\)/,
    'the custom-window row went back inside the list');
  // The column layout the popover used to give the options directly moved with them.
  assert.match(html, /\.win-opts\{display:flex;flex-direction:column;gap:2px;\}/,
    'the option list lost the layout the popover used to apply');
});

// --- the optimistic RUN caption -------------------------------------------
//
// Pressing RUN paints a caption straight away, before the first status poll can
// say anything, and it said "Finding the nearest responsive server near you…"
// whenever no Ookla server was pinned. iperf3 connects to the server the
// operator configured: it has no candidate pool and selects nothing, which is
// exactly why the daemon reports speedtest_auto as false for it. So an iperf3
// user was told about a search that never happens, for up to one poll interval.
// This is the daemon's own rule, on the page.
test('speedtestPicksServer: only a run that will actually go looking says so', () => {
  assert.equal(F.speedtestPicksServer('', false, false), true, 'Ookla with no pin picks a server');
  assert.equal(F.speedtestPicksServer('', false, true), true, 'the iperf3 binary being present is not the engine');
  assert.equal(F.speedtestPicksServer('50679', false, true), false, 'a pinned Ookla server is the choice');
  assert.equal(F.speedtestPicksServer('', true, true), false,
    'iperf3 connects to the configured server - there is nothing to find');
  assert.equal(F.speedtestPicksServer('', true, false), true,
    'iperf3 wanted but missing falls back to Ookla, which does pick');
  assert.equal(F.speedtestPicksServer('50679', true, true), false);

  // And the click path asks it, rather than reading the Ookla pin alone.
  assert.match(script, /setSpeedtestRunning\(true, '', speedtestPicksServer\(pendingServer, iperfWanted, iperfAvailable\)\)/,
    'the RUN button decides "auto" from the pinned server alone again');
});


// --- Quick Setup says which theme is selected -------------------------------
//
// The nine swatches carried an aria-label and nothing else: the ring around the
// chosen one is the only thing that said which theme was picked, so a screen
// reader heard nine identical buttons. The drawer's own theme buttons have
// always reported it with aria-pressed; the wizard was the one place that did
// not.
test('the Quick Setup theme swatches report which one is chosen', () => {
  const swatches = [...html.matchAll(/<button class="qs-sw[^"]*"[^>]*>/g)].map(m => m[0]);
  assert.equal(swatches.length, 9, 'the swatch row changed shape - this test would check nothing');
  for (const b of swatches) assert.match(b, /aria-pressed="(true|false)"/, 'a swatch with no selected state');
  assert.equal(swatches.filter(b => /aria-pressed="true"/.test(b)).length, 1,
    'exactly one swatch is the selected one');

  // And the click keeps it in step, the same way it keeps the ring in step.
  const src = extract("document.querySelectorAll('#qsTheme .qs-sw').forEach(b=>b.addEventListener('click'");
  const mk = sw => ({ dataset: { sw }, classes: new Set(sw === 'dark' ? ['on'] : []), attrs: { 'aria-pressed': String(sw === 'dark') },
    classList: { add(c) { this.owner.classes.add(c); }, remove(c) { this.owner.classes.delete(c); },
      toggle(c, on) { if (on) this.owner.classes.add(c); else this.owner.classes.delete(c); } },
    setAttribute(n, v) { this.attrs[n] = v; }, addEventListener(_t, fn) { this.fn = fn; } });
  const swatchEls = ['dark', 'retro', 'cyber'].map(mk);
  for (const el of swatchEls) el.classList.owner = el;
  const themed = [];
  new Function('document', 'applyTheme', src + '));')(
    { querySelectorAll: () => swatchEls }, t => themed.push(t));
  swatchEls[1].fn();
  assert.deepEqual(swatchEls.map(e => e.attrs['aria-pressed']), ['false', 'true', 'false'],
    'clicking a swatch moved the ring but not the announced selection');
  assert.deepEqual(swatchEls.map(e => e.classes.has('on')), [false, true, false],
    'the ring and the announced selection disagree');
  assert.deepEqual(themed, ['retro'], 'the click stopped previewing the theme');

  // And opening the dialog moves both onto the theme already applied. The one
  // pressed swatch in the markup is just the default: over any other saved theme
  // it would name the wrong one, which is worse than saying nothing.
  const open = extract("document.querySelectorAll('#qsTheme .qs-sw').forEach(b=>{ const on=");
  const onOpen = ['dark', 'retro', 'cyber'].map(mk);
  for (const el of onOpen) el.classList.owner = el;
  new Function('document', 'cur', open + ');')({ querySelectorAll: () => onOpen }, 'retro');
  assert.deepEqual(onOpen.map(e => e.attrs['aria-pressed']), ['false', 'true', 'false'],
    'the dialog opened over a saved theme and announced a different swatch as chosen');
  assert.deepEqual(onOpen.map(e => e.classes.has('on')), [false, true, false],
    'the ring and the announced selection disagree when the dialog opens');
});

// The default theme is a plain word in every place that needs it, so changing it
// means changing them all. Miss one and the page flashes another theme on load, or
// Discard, Quick Setup or "Reset to defaults" lands on a theme nobody picked.
test('every place that names the default theme names Dark', () => {
  const places = [
    ['the resting theme in the <html> tag', html, /<html lang="en" data-theme="(\w+)">/g, 1],
    ['the fallbacks when no theme was saved', script, /lsGet\('theme'\)\|\|'(\w+)'/g, 4],
    ['setTheme, given a theme it does not know', extract('function setTheme'), /\.includes\(t\)\) t='(\w+)';/g, 1],
    ['the swatch Quick Setup rings when the page names no theme', script, /dataset\.theme\|\|'(\w+)'/g, 1],
    ['"Reset to defaults"', script, /applyTheme\('(\w+)'\)/g, 1],
    ['the ringed swatch in the markup', html, /<button class="qs-sw on" data-sw="(\w+)"/g, 1],
    ['the pressed swatch in the markup', html, /<button class="qs-sw[^"]*" data-sw="(\w+)"[^>]*aria-pressed="true"/g, 1],
  ];
  for (const [what, src, re, count] of places)
    assert.deepEqual([...src.matchAll(re)].map(m => m[1]), Array(count).fill('dark'), what);
});

// --- the backup file picker is reachable without a mouse ---------------------
//
// The real <input type=file> is display:none (.filebtn input), which takes it
// out of the tab order, and a <label> is not focusable - so tabbing from the
// Import button went straight past the picker to Save, in both directions, and
// there was no other way in: the Import handler with no file just writes "Choose
// an export file first." So Backup & restore's Import half could not be used
// from the keyboard at all. The label is the button here, so it says so and
// forwards Enter and Space to the input the same way a click already does.
test('the import file picker can be reached and opened from the keyboard', () => {
  const tag = html.match(/<label class="filebtn" id="importFileBtn"[^>]*>/);
  assert.ok(tag, 'the picker label is gone from the markup');
  assert.match(tag[0], /tabindex="0"/, 'the label is out of the tab order again');
  assert.match(tag[0], /role="button"/, 'the label announces as something other than a button');

  const src = extract("$('importFileBtn').addEventListener('keydown'");
  let clicks = 0, prevented = 0, handler = null;
  const els = {
    importFileBtn: { addEventListener(_t, fn) { handler = fn; } },
    importFile: { click() { clicks++; } },
  };
  new Function('$', src + ');')(id => els[id]);
  const press = k => handler({ key: k, preventDefault() { prevented++; } });

  press('Enter');
  assert.equal(clicks, 1, 'Enter on the picker did not open the file chooser');
  press(' ');
  assert.equal(clicks, 2, 'Space on the picker did not open the file chooser');
  assert.equal(prevented, 2, 'Space has to be swallowed, or it scrolls the drawer out from under you');
  press('a'); press('Tab'); press('Escape');
  assert.equal(clicks, 2, 'a key that is not Enter or Space opened the chooser');
  assert.equal(prevented, 2, 'a key the picker does not handle was swallowed anyway');
});

// --- the 3s status timer stands down while a poll is in the air -------------
//
// The timer used to start a status poll whether or not the previous one had
// come back, and the sequence guard in refreshStatus then threw every poll
// slower than 3s away as superseded - the timed-out ones included. A hung link
// (the very case fget's deadline exists for) therefore never counted a single
// failure and the stale bar never showed, and a server answering in 4s had
// every answer discarded while the header sat frozen, reading as live. Only the
// timer waits: a direct call - the power button after its POST, a window
// picker - still goes out at once and supersedes the poll in the air, whose
// answer predates the action and must not paint over it.
//
// The driver runs the real refreshStatus and the real timer callback, both cut
// from the source. Only the fetch and the bookkeeping it lands in are driven:
// the parsed status refuses to be read, so an answer that is applied stops the
// poll - with STOP - at the first field the header paints from. That leans on
// the ORDER of the source after the fetch: the stale-recovery burst and
// `staleFails=0; lastStatusAt=Date.now(); setStale(false);` must come before
// the first read of `s.`, which the driver checks so a reorder fails in words
// rather than as an answer that looks discarded.
const STOP = new Error('the header is not built here');
const STATUS_TIMER = /^setInterval\(vis\(([\s\S]*?)\), 3000\);$/m;
function statusDriver() {
  const state = { fetches: 0, urls: [], pending: [], stale: [], burst: 0, painted: [], drained: 0 };
  const src = extract('async function refreshStatus');
  const tail = src.slice(src.indexOf('catch(e)'));
  const burstAt = tail.indexOf('if(staleFails>=2)'), bookAt = tail.indexOf('staleFails=0; lastStatusAt=Date.now(); setStale(false);'), readAt = tail.search(/\bs\.\w/);
  assert.ok(burstAt >= 0 && burstAt < bookAt && bookAt < readAt,
    'this driver stops an applied poll at its first read of the parsed status, which has to come after the stale-recovery burst and the bookkeeping');
  const timer = script.match(STATUS_TIMER);
  assert.ok(timer, 'the status timer is no longer a `setInterval(vis(...), 3000)` at column 0');
  // `then` has to read as absent, or awaiting the body would trip the trap
  // inside the poll's own try and count as a failed fetch. The tag is the
  // fetch's ordinal, so `painted` says which answer reached the header.
  const body = tag => new Proxy({}, { get: (_, k) => { if (k === 'then') return undefined; state.painted.push(tag); throw STOP; } });
  const api = new Function('fget', '$', 'setStale', 'refreshChart', 'refreshSpeedChart', 'refreshHeatmap',
    'refreshNetinfo', 'loadOutages', 'loadRuns', 'state',
    // The poller's own state, from the source, so a counter declared beside
    // statusSeq is declared here too.
    script.match(/^let staleFails=[^\n]*;/m)[0]
    + '\nlet speedSeq = 0, dataWindow = "", dataCustomMins = 0, uptimeCustomMins = 0;\n'
    + extract('function isAuthRequired') + '\n'
    + src
    // The timer's callback names refreshStatus, so the binding is wrapped to
    // keep the promise of every poll started; tick() then hands back the poll
    // its firing started, or undefined when the timer stood down.
    + '\nconst polls = []; const real = refreshStatus;'
    + '\nrefreshStatus = () => { const p = real(); polls.push(p); return p; };'
    + '\nconst fire = ' + timer[1] + ';'
    + '\nconst tick = () => { const n = polls.length; fire(); return polls[n]; };'
    + '\nreturn { refreshStatus, tick, fails: () => staleFails, at: () => lastStatusAt, upMins: m => { uptimeCustomMins = m; } };')(
    // Every fetch waits to be told how it ended: 'ok' answers with the tagged
    // body, 'fail' is fget's deadline. The test settles them in the order the
    // scenario calls for.
    async url => {
      const tag = ++state.fetches; state.urls.push(url);
      const d = deferred(); state.pending.push(d);
      const how = await d.p;
      if (how === 'fail') throw new Error('timed out');
      // '401' is the daemon answering that it wants a session: a text/plain body,
      // so reading it as JSON throws - which is the only way a 401 ever reached
      // the failure counter. text() counts, because somebody has to read this body.
      if (how === '401') return { status: 401,
        json: async () => { throw new SyntaxError('Unexpected token a in JSON at position 0'); },
        text: async () => { state.drained++; return 'authentication required'; } };
      return { json: async () => body(tag) };
    },
    () => ({ style: { display: 'none' } }),
    on => { state.stale.push(on); },
    () => {}, () => {}, () => { state.burst++; }, () => {}, () => {}, () => {}, state);
  return Object.assign(api, { state });
}
// A poll whose answer is applied runs into STOP; one that is superseded or
// fails returns quietly. Either way the promise settles.
const settle = p => p.then(() => 'done', e => { if (e !== STOP) throw e; return 'applied'; });

test('a status poll that outlives the timer is neither doubled up nor thrown away', async () => {
  const c = statusDriver();
  const slow = c.tick();                                   // the timer's poll, and it will take longer than 3s
  const later = [c.tick(), c.tick()];                      // 3s and 6s in, the timer fires again
  assert.equal(c.state.fetches, 1,
    'the timer started another status request behind one still in the air - and the sequence ' +
    'guard then throws the earlier one away, so a server that answers in 4s never gets a word in');
  assert.deepEqual(later, [undefined, undefined], 'a tick under a poll in the air starts nothing');
  c.state.pending.shift().go('ok');
  assert.equal(await settle(slow), 'applied', 'the slow answer must land: it is the newest there is');
  assert.ok(c.at() > 0, 'lastStatusAt was never written, so the slow answer was discarded');
  // Not a latch: the tick after the answer lands polls again.
  const next = c.tick();
  assert.equal(c.state.fetches, 2, 'the timer must poll again once the answer is back');
  c.state.pending.shift().go('ok'); await settle(next);
});

test('timed-out status polls count toward the stale bar, whatever the timer did meanwhile', async () => {
  const c = statusDriver();
  for (let i = 1; i <= 2; i++) {
    const hung = c.tick();
    c.tick(); c.tick();                                    // 3s and 6s in, the timer fires again
    c.state.pending.shift().go('fail');                    // 8s in, fget's deadline aborts the poll
    await settle(hung);
    assert.equal(c.fails(), i, 'a timed-out poll was not counted: with two newer polls already ' +
      'started, every deadline abort read as superseded, so a hung link never showed the stale bar');
  }
  assert.deepEqual(c.state.stale, [true], 'the bar shows on the second consecutive failure');
  // The link returns: the next answer clears the bar and catches every panel up.
  const back = c.tick();
  c.state.pending.shift().go('ok'); await settle(back);
  assert.deepEqual([c.fails(), c.state.stale.at(-1), c.state.burst], [0, false, 1],
    'recovery must clear the count, hide the bar and fire the catch-up burst');
});

test('a direct refresh goes out under the timer\'s poll, and its answer is the one painted', async () => {
  const c = statusDriver();
  c.upMins(90);  const poll = c.tick();                    // the timer's poll leaves for the 90 min window
  c.upMins(120); const pick = c.refreshStatus();           // 300ms in, the user picks 2h: the picker's own refresh
  assert.deepEqual(c.state.urls, ['api/status?upMins=90', 'api/status?upMins=120'],
    'the pick\'s refresh must go out at once, under the poll in the air: a gate on the function ' +
    'itself swallows it, and the older poll - which left before the user acted - then paints ' +
    'the 90 min figure under the 2h label until the next tick');
  assert.equal(c.tick(), undefined, 'the timer stands down while the two are in the air');
  // The older poll lands first, as it left first.
  c.state.pending.shift().go('ok');
  assert.equal(await settle(poll), 'done', 'a poll that left before the pick must not paint over it');
  assert.equal(c.tick(), undefined, 'and still while the pick\'s own poll is in the air: a flag the first ' +
    'to land cleared would let the timer start a third poll behind it');
  c.state.pending.shift().go('ok');
  assert.equal(await settle(pick), 'applied', 'the pick\'s own answer is the one painted');
  assert.deepEqual(c.state.painted, [2], 'only the second answer (upMins=120) reached the header');
  const next = c.tick();
  assert.equal(c.state.fetches, 3, 'the timer polls again once both are back');
  c.state.pending.shift().go('ok'); await settle(next);
});

// --- signing in, session expiry, and getting back in ------------------------
//
// A 401 means the daemon answered and wants a session; the fetch wrapper raises
// the sign-in overlay over the whole page. Everything below is about the page
// not making that mean something else: the daemon is not unreachable, the charts
// did not fail to load, the drawer's unsaved edits are not stale, and a login
// the daemon has since been told to forget must not leave the page asking for it
// forever.

// The one string a Save refused by an expired session leaves behind, taken from
// the page so the two halves - who writes it, who clears it - cannot drift.
const AUTH_EXPIRED_MSG = (script.match(/const AUTH_EXPIRED_MSG='([^']*)'/) || [])[1];

test('a Save the session outlived says the session expired, not "authentication required"', async () => {
  assert.ok(AUTH_EXPIRED_MSG, 'the page no longer has a single expired-session message to clear');
  const post = (status, text) => {
    const els = { settingsMsg: { textContent: '' } };
    const fn = new Function('$', 'fetch', 'flashStatus', 'AUTH_EXPIRED_MSG',
      extract('async function postAccess') + '\nreturn postAccess;')(
      id => els[id], async () => ({ ok: status === 200, status, text: async () => text, json: async () => ({}) }),
      () => {}, AUTH_EXPIRED_MSG);
    return fn({}).then(ok => ({ ok, msg: els.settingsMsg.textContent }));
  };
  assert.deepEqual(await post(401, 'authentication required'), { ok: false, msg: AUTH_EXPIRED_MSG },
    'the daemon’s "authentication required" reads as a refusal of the settings, not of the session, ' +
    'and nothing could then tell that message apart from a real one to clear it after the sign-in');
  assert.deepEqual(await post(400, 'password too short'), { ok: false, msg: 'password too short' },
    'a real refusal must still be quoted as the daemon put it');
});

// resumeAfterAuth is what the page does the moment the daemon will take it again.
function driveResume({ dirty, msg }) {
  const calls = [];
  const classes = new Set(['err']);
  const els = { settingsMsg: { textContent: msg },
    saveSettings: { classList: { add: c => classes.add(c), remove: c => classes.delete(c) } } };
  new Function('$', 'AUTH_EXPIRED_MSG', 'savedBody', 'formSnapshot', 'loadAccess', 'loadSettings', 'tick',
    extract('function resumeAfterAuth') + '\nreturn resumeAfterAuth;')(
    id => els[id], AUTH_EXPIRED_MSG, 'BASELINE', () => (dirty ? 'EDITED' : 'BASELINE'),
    () => calls.push('loadAccess'), () => calls.push('loadSettings'), () => calls.push('tick'))();
  return { calls, msg: els.settingsMsg.textContent, err: classes.has('err') };
}

test('signing back in does not throw away what was typed while the session lapsed', () => {
  const dirty = driveResume({ dirty: true, msg: '' });
  assert.deepEqual(dirty.calls, ['tick'],
    'the re-login refetched the settings over an open drawer with unsaved edits - the session can ' +
    'expire mid-edit, and openDrawer refuses this exact wipe while requestCloseDrawer asks first');
  const clean = driveResume({ dirty: false, msg: '' });
  assert.deepEqual(clean.calls, ['loadAccess', 'loadSettings', 'tick'],
    'with nothing typed the page must still pull server truth - it may have been signed out for hours');
});

test('the Save an expired session refused can be clicked again as typed', () => {
  const after = driveResume({ dirty: true, msg: AUTH_EXPIRED_MSG });
  assert.equal(after.msg, '',
    'a signed-in page went on showing the expired-session error over a Save that would now work');
  assert.equal(after.err, false, 'and the Save button stayed red under it');
  const other = driveResume({ dirty: true, msg: 'Probe timeout is outside the range it allows' });
  assert.equal(other.msg, 'Probe timeout is outside the range it allows',
    'only the expired-session message is the sign-in’s to clear');
  assert.equal(other.err, true, 'and the button it reddened stays red');
});

test('a successful sign-in resumes through resumeAfterAuth, and a refused one says why', async () => {
  const drive = status => {
    let handler = null, calls = [];
    const els = { loginForm: { addEventListener: (_e, fn) => { handler = fn; } },
      loginErr: { textContent: '' }, loginUser: { value: ' bob ' }, loginPass: { value: 'pw' } };
    new Function('$', '_fetch', 'hideLogin', 'resumeAfterAuth', 'loadAccess', 'loadSettings', 'tick',
      extract("$('loginForm').addEventListener('submit'") + ');')(
      id => els[id], async () => ({ ok: status === 200, status }),
      () => calls.push('hideLogin'), () => calls.push('resumeAfterAuth'),
      () => calls.push('loadAccess'), () => calls.push('loadSettings'), () => calls.push('tick'));
    return handler({ preventDefault() {} }).then(() => ({ calls, err: els.loginErr.textContent, pass: els.loginPass.value }));
  };
  const ok = await drive(200);
  assert.deepEqual(ok.calls, ['hideLogin', 'resumeAfterAuth'],
    'the sign-in reloaded the settings form itself, which is the path that discarded unsaved edits');
  assert.equal(ok.pass, '', 'the typed password must not stay in the box');
  assert.equal((await drive(401)).err, 'Invalid username or password');
  assert.equal((await drive(429)).err, 'Too many attempts - wait a moment and try again',
    'the rate limiter refuses the RIGHT password too, so it must not be called invalid');
});

test('isAuthRequired: a 401 and nothing else', () => {
  // Compiled here rather than through DEFS so its absence fails this test alone
  // instead of taking the whole file down with it.
  const isAuthRequired = new Function(extract('function isAuthRequired') + '\nreturn isAuthRequired;')();
  assert.equal(isAuthRequired({ status: 401 }), true);
  assert.equal(isAuthRequired({ status: 403 }), false); // local-only refusing the peer is not a login
  assert.equal(isAuthRequired({ status: 503 }), false); // the reconcile pause has its own reader
  assert.equal(isAuthRequired({ status: 200 }), false);
  assert.equal(isAuthRequired(null), false);
  assert.equal(isAuthRequired(undefined), false);
});

test('a 401 status poll is not a daemon that cannot be reached', async () => {
  const c = statusDriver();
  for (let i = 0; i < 4; i++) {
    const p = c.tick();
    c.state.pending.shift().go('401');
    await settle(p);
  }
  assert.equal(c.fails(), 0,
    'a 401 was counted as a failed poll: two of them put "Pingularity isn’t answering" up ' +
    'behind the sign-in overlay, about a daemon that had just answered');
  assert.deepEqual(c.state.stale, [], 'the stale bar must not be raised by a login');
  // The counter still has to work: a link that really has gone is what it exists for.
  const dead = c.tick(); c.state.pending.shift().go('fail'); await settle(dead);
  const dead2 = c.tick(); c.state.pending.shift().go('fail'); await settle(dead2);
  assert.deepEqual([c.fails(), c.state.stale], [2, [true]],
    'swallowing the 401 must not swallow a genuine outage - the bar is the only sign a frozen ' +
    'dashboard gives that it is frozen');
});

// The 401 arm returns without touching the body. Nothing else ever reads it, so
// the response stream stays open until fget's own deadline aborts it: the browser
// logs a canceled request and holds a connection for the whole eight seconds,
// every time a session expires. The two chart pollers read their text before the
// same check (they need it to tell a reconcile 503 apart) and so never showed it.
test('a 401 status poll does not leave its response hanging open', async () => {
  const c = statusDriver();
  const poll = c.tick();
  c.state.pending.shift().go('401');
  assert.equal(await settle(poll), 'done', 'test set-up: the 401 arm returns without painting');
  assert.equal(c.state.drained, 1,
    'the 401 body was never read, so it stays open until the 8s deadline aborts it - one canceled ' +
    'request per session expiry, and browser_smoke fails any page that produces one');
});

// The chart pollers say "Couldn't load the … chart" in a toast. Behind the
// sign-in overlay that blamed the data for a login, once per poll. Both charts
// take the same shape, so both are driven.
function driveChartPoll(which, resp) {
  const toasts = [];
  const isLat = which === 'latency';
  const name = isLat ? 'async function refreshChart' : 'async function refreshSpeedChart';
  const src = 'let ' + (isLat ? 'latLoadedFor="", latLoadedLive=false, chartSeq=0, latBackoffMs=0, latPoints=[], latSpansStale=true, latSpansFor=""'
                              : 'speedLoadedFor="", speedLoadedLive=false, speedSeq=0, speedBackoffMs=0, speedPoints=[]') + ';\n'
    + extract('function isReconcile503') + '\n' + extract('function retryAfterMs') + '\n'
    + extract('function isAuthRequired') + '\n' + extract(name) + '\n'
    + 'return ' + (isLat ? 'refreshChart' : 'refreshSpeedChart') + ';';
  const names = ['fget', 'tileIdle', 'chartLoadFailed', 'drawChart', 'syncLatPanel',
    'latWindowQuery', 'speedWindowQuery', 'drawSpeed', 'syncSpeedPanel', 'spdSampled',
    'renderSpeedTiles', 'drawQuality', 'drawBloat', '$', 'refreshLatSpans'];
  const impls = [async () => resp, () => false, what => toasts.push(what), () => {}, () => {},
    () => ({ q: 'mins=60', live: true, base: 'mins=60' }), () => ({ q: 'mins=60', live: true }), () => {}, () => {},
    () => {}, () => {}, () => {}, () => {}, () => ({ style: {}, classList: { toggle() {} } }), () => {}];
  return new Function(...names, src)(...impls)(true).then(() => toasts);
}
const failResp = { ok: false, status: 500, headers: { get: () => null }, text: async () => 'boom' };
const authResp = { ok: false, status: 401, headers: { get: () => null }, text: async () => 'authentication required' };

test('a 401 chart poll raises no "couldn’t load" toast', async () => {
  for (const which of ['latency', 'speed']) {
    assert.deepEqual(await driveChartPoll(which, authResp), [],
      'the ' + which + ' poll toasted a load failure over a 401 - the sign-in overlay is what ' +
      'answers a missing session, and the toast blamed the data for it');
    assert.equal((await driveChartPoll(which, failResp)).length, 1,
      'a real failure on the ' + which + ' poll must still say so, or a chart frozen on old rows ' +
      'reads as current');
  }
});

// The schedulers: while the overlay is up there is nothing on the page that can
// be read or acted on, and every request they make is answered 401 forever.
test('the poll gate stands down while the sign-in overlay is up', () => {
  const drive = (hidden, overlayHidden) => {
    let ran = 0;
    const vis = new Function('document', 'loginOverlay', extract('const vis =') + '\nreturn vis;')(
      { hidden }, { hidden: overlayHidden });
    vis(() => { ran++; })();
    return ran;
  };
  assert.equal(drive(false, true), 1, 'a visible page with no overlay must poll');
  assert.equal(drive(true, true), 0, 'a hidden tab must not poll');
  assert.equal(drive(false, false), 0,
    'the pollers kept firing behind the sign-in overlay - every one of those requests is a 401, ' +
    'and the sign-in’s own tick() is what catches the page up');
  assert.equal(drive(true, false), 0);
});

// The two catch-up hooks - the tab coming back to the front, the browser's own
// network coming back - fire tick() outside the timers, so they need the same
// gate or a page sitting at the sign-in screen answers each of them with a burst
// of 401s.
test('a tab or a network coming back does not poll into a sign-in overlay', () => {
  const grab = re => {
    const m = script.match(re);
    assert.ok(m, 'the catch-up hook this test drives is gone: ' + re);
    return m[0];
  };
  const drive = (src, hidden, overlayHidden) => {
    let ticks = 0, cb = null;
    const reg = { addEventListener: (_e, f) => { cb = f; }, hidden };
    new Function('document', 'window', 'loginOverlay', 'tick', src)(reg, reg, { hidden: overlayHidden }, () => ticks++);
    cb();
    return ticks;
  };
  const backToTab = grab(/document\.addEventListener\('visibilitychange'[^\n]*/);
  assert.equal(drive(backToTab, false, true), 1, 'coming back to a signed-in tab must catch it up');
  assert.equal(drive(backToTab, false, false), 0,
    'coming back to a tab held at the sign-in overlay refetched every panel, and every one of ' +
    'those requests is answered 401');
  const backOnline = grab(/window\.addEventListener\('online'[^\n]*/);
  assert.equal(drive(backOnline, false, true), 1, 'a link that returns must catch the dashboard up');
  assert.equal(drive(backOnline, false, false), 0,
    'the same burst of 401s, fired by the browser saying the network is back');
});

// Mechanical, so a timer added later cannot quietly reintroduce the flood: every
// place that asks whether it is worth polling has to ask about the overlay too.
test('every visibility-gated timer asks about the sign-in overlay as well', () => {
  const sites = script.split('\n').filter(l => /document\.hidden/.test(l));
  assert.ok(sites.length >= 5, 'the visibility gates moved - this enumeration is reading nothing');
  for (const l of sites) {
    assert.match(l, /loginOverlay\.hidden/,
      'this poll gate does not consult the sign-in overlay, so it keeps issuing requests that ' +
      '401 while the overlay is up: ' + l.trim());
  }
});

// The documented way out of being locked out is `pingularity reset-auth`, which
// clears the password and turns the login off on the daemon - and the overlay's
// own hint promises the page then lets you straight in. Nothing re-read the
// access state once the overlay was up, so it never did.
function driveAuthRecovery(access, { overlayHidden = false, docHidden = false, signInLands = false } = {}) {
  const src = script.match(/setInterval\(async \(\)=>\{[\s\S]*?\n\}, \d+\);/);
  assert.ok(src, 'the sign-in overlay no longer re-reads the access state, so a login removed on ' +
    'the daemon leaves the page asking for a password that no longer exists');
  const calls = [];
  const overlay = { hidden: overlayHidden };
  let cb = null;
  new Function('setInterval', 'document', 'loginOverlay', 'fetch', 'hideLogin', 'resumeAfterAuth', src[0])(
    f => { cb = f; }, { hidden: docHidden }, overlay,
    // signInLands is the race: the operator types the password into the overlay and
    // is let in WHILE this poll's fetch is still in the air, so by the time the
    // answer arrives the page has already come back on its own.
    async url => { calls.push('GET ' + url);
      return { json: async () => { if (signInLands) { overlay.hidden = true; calls.push('signed in meanwhile'); } return access; } }; },
    () => { overlay.hidden = true; calls.push('hideLogin'); },
    () => calls.push('resumeAfterAuth'));
  return cb().then(() => calls);
}

test('the sign-in overlay comes down when the daemon stops asking for a login', async () => {
  assert.deepEqual(await driveAuthRecovery({ auth_active: true, authed: false }), ['GET api/access'],
    'the overlay must stay up while a session is still required');
  assert.deepEqual(await driveAuthRecovery({ auth_active: false, authed: true }),
    ['GET api/access', 'hideLogin', 'resumeAfterAuth'],
    'after `pingularity reset-auth` the daemon wants no login at all, and the page went on ' +
    'refusing every sign-in against a password it no longer has - only a reload got in');
  assert.deepEqual(await driveAuthRecovery({ auth_active: true, authed: true }),
    ['GET api/access', 'hideLogin', 'resumeAfterAuth'],
    'a session signed in in another tab is this tab’s session too - the cookie is shared');
  assert.deepEqual(await driveAuthRecovery({ auth_active: false }, { overlayHidden: true }), [],
    'with no overlay up there is nothing to recover from, and this must not poll');
  assert.deepEqual(await driveAuthRecovery({ auth_active: false }, { docHidden: true }), [],
    'nor while the tab is in the background');
  // The overlay is read again AFTER the await, not just before it: a sign-in that
  // lands mid-fetch has already taken the overlay down and resumed the page, and
  // doing it a second time refetches the access state, the settings and the whole
  // status tick on top of the burst that just ran.
  assert.deepEqual(await driveAuthRecovery({ auth_active: true, authed: true }, { signInLands: true }),
    ['GET api/access', 'signed in meanwhile'],
    'the poll resumed a page that had already resumed itself while its fetch was in the air');
});

// The locked-out operator is the one person who cannot reach /api/settings, and
// the container flag was only ever on that payload - so the overlay's recovery
// advice named the host, which in a container is the wrong machine, and the
// right wording appeared only after signing in, when it no longer helps.
function driveLoadAccess(payload, { inContainer = false } = {}) {
  const seen = [];
  const els = {
    pwInfo: { dataset: { tip: pagePwTip }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
    loginResetInfo: { dataset: { tip: pageLoginTip }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
  };
  const el = () => ({ checked: false, value: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false } });
  const src = 'let iperfInContainer=' + (inContainer ? 'true' : 'false')
    + ', accessSavedLocalOnly=false, accessLanUrls=[], accessPort="9000", accessHasPassword=false;\n'
    + extract('function resetAuthText') + '\n' + extract('function updateResetAuthHint') + '\n'
    + extract('async function loadAccess') + '\n'
    + 'return () => loadAccess().then(() => iperfInContainer);';
  const run = new Function('$', 'fetch', 'renderAccessUrls', 'updateAuthFields', 'updateNetNoAuthWarn',
    'updateQsNoAuthWarn', 'showLogin', 'hideLogin', src)(
    id => els[id] || (els[id] = el()), async () => ({ json: async () => payload }),
    () => {}, () => {}, () => {}, () => {},
    () => seen.push('showLogin'), () => seen.push('hideLogin'));
  return run().then(flag => ({ flag, seen, login: els.loginResetInfo, pw: els.pwInfo }));
}

test('a locked-out page gets the recovery advice for the machine it is actually on', async () => {
  const locked = { auth_active: true, authed: false, local_only: true, auth_enabled: true, has_password: true };
  const inContainer = await driveLoadAccess({ ...locked, containerized: true });
  assert.deepEqual(inContainer.seen, ['showLogin'], 'test set-up: this is the locked-out page');
  assert.equal(inContainer.flag, true, 'the access payload’s container flag was not read');
  assert.match(inContainer.login.dataset.tip, /one-off container sharing the volume/,
    'the sign-in overlay still tells a container operator to run reset-auth on the host - the one ' +
    'copy of the advice they can reach, and the wrong machine: it opens some other database, ' +
    'reports success, and leaves them locked out');
  assert.match(inContainer.login.attrs['aria-label'] || '', /one-off container sharing the volume/,
    'and a screen reader is still being read the host-only wording');

  const native = await driveLoadAccess({ ...locked, containerized: false });
  assert.equal(native.login.dataset.tip, pageLoginTip, 'a native host must see the shipped wording untouched');
  const older = await driveLoadAccess(locked);
  assert.equal(older.flag, false, 'an older daemon sends no flag, and a guess must not send a native operator into a container');
  assert.equal(older.login.dataset.tip, pageLoginTip);

  // The strict check reads both ways, and this is the half that costs something:
  // /api/settings sets the same flag (`s.containerized === true`), so by the time
  // this endpoint answers the page may already KNOW it is in a container. A
  // payload with no field at all is silence, not a denial - taking it as false
  // would go back to telling a container operator to run reset-auth on the host.
  const carried = await driveLoadAccess(locked, { inContainer: true });
  assert.equal(carried.flag, true,
    'an access payload that says nothing about containers overwrote what the settings payload ' +
    'had already established');
  assert.match(carried.login.dataset.tip, /one-off container sharing the volume/,
    'and the advice went back to naming the host, the one machine where reset-auth does nothing');
  // A payload that does say false is a denial, and must still be believed.
  assert.equal((await driveLoadAccess({ ...locked, containerized: false }, { inContainer: true })).flag, false,
    'an explicit false must still be able to correct the flag');
});

// --- keyboard reach in the panels --------------------------------------------
//
// The panels were built pointer-first, and each of these is a place where the
// keyboard was left without a route: a popup only a mouse could put away, a
// layout only a drag could change, a reading only a hover could produce, or a
// control that disabled itself under the very finger holding it and dropped focus
// to <body>, where the next Tab starts the whole page again. The tests below
// drive the shipped handlers rather than reading the markup for attributes: an
// aria-label proves nothing about what a key does.

test('the chart-window list closes when the keyboard walks out of it', () => {
  const src = extract("root.addEventListener('focusout'");
  const root = { on: {}, addEventListener(t, fn) { this.on[t] = fn; }, contains: el => !!el && el.inside };
  const pop = { hidden: false };
  let closed = 0;
  new Function('root', 'pop', 'close', src + ');')(root, pop, () => { closed++; pop.hidden = true; });
  root.on.focusout({ relatedTarget: { inside: true } });
  assert.equal(closed, 0, 'moving between the button, the options and the custom input closed the list');
  root.on.focusout({ relatedTarget: null });
  assert.equal(closed, 0, 'focus going nowhere at all closed a list nobody had walked out of');
  root.on.focusout({ relatedTarget: { inside: false } });
  assert.equal(closed, 1,
    'Tabbing past the custom row left the list hanging over the chart with the button still ' +
    'announcing aria-expanded="true", and no key anywhere else could put it away');
  root.on.focusout({ relatedTarget: { inside: false } });
  assert.equal(closed, 1, 'a list already closed was closed again');
});

const TILE = new Function(extract('function tileMoveIdx') + '\nreturn { tileMoveIdx };')();

test('a dashboard tile can be moved and hidden from the keyboard', () => {
  assert.equal(TILE.tileMoveIdx('ArrowUp', 2, 4), 1);
  assert.equal(TILE.tileMoveIdx('ArrowDown', 2, 4), 3);
  assert.equal(TILE.tileMoveIdx('ArrowLeft', 2, 4), 1, 'side by side in wide mode, the same move');
  assert.equal(TILE.tileMoveIdx('Home', 2, 4), 0);
  assert.equal(TILE.tileMoveIdx('End', 1, 4), 3);
  assert.equal(TILE.tileMoveIdx('ArrowUp', 0, 4), -1, 'the top tile must not wrap round to the bottom');
  assert.equal(TILE.tileMoveIdx('ArrowDown', 3, 4), -1, 'nor the bottom one to the top');
  assert.equal(TILE.tileMoveIdx('Home', 0, 4), -1, 'a move to where it already is is not a move');
  assert.equal(TILE.tileMoveIdx('Enter', 1, 4), -1, 'every other key belongs to whatever else is listening');
  assert.equal(TILE.tileMoveIdx('ArrowUp', -1, 4), -1, 'a tile that is not among the visible ones moves nothing');

  // The grip is the only thing that reorders a tile, so it has to be reachable and
  // announced: it shipped as an aria-hidden span with no tabindex, which is
  // invisible to a screen reader and unreachable by Tab.
  const handles = html.match(/<span class="drag-handle"[^>]*>/g);
  assert.equal(handles.length, 4, 'test set-up: one grip per panel');
  for (const h of handles) {
    assert.ok(!/aria-hidden/.test(h), `a grip is still hidden from assistive software: ${h}`);
    assert.match(h, /tabindex="0"/, `a grip cannot be tabbed to: ${h}`);
    assert.match(h, /role="button"/, `a grip is not announced as a control: ${h}`);
    assert.match(h, /aria-label="Move the \w+ tile"/, `a grip does not name its tile: ${h}`);
    // A name identifies a control; instructions belong in the description, which is
    // what the tooltip becomes. Spelling the keys out in the name meant every panel
    // heading that held a grip read the instructions out before its own title.
    assert.match(h, /title="Drag to reorder - or focus it: the arrow keys move it, Delete hides it"/,
      `a grip does not say what its keys do anywhere: ${h}`);
    assert.match(h, /aria-pressed="false"/, `a grip that can be picked up must say whether it is: ${h}`);
  }
  // The page's own markup, so a <h2> written inside a CSS comment is not mistaken
  // for a heading.
  const body = html.slice(html.indexOf('</style>'), html.indexOf('<script>'));
  for (const heading of body.match(/<h2[^>]*>[\s\S]*?<\/h2>/g)) {
    assert.ok(!/drag-handle/.test(heading),
      'a grip inside a heading is folded into that heading\'s name: "Downtime - past year" was ' +
      'announced as "Move the Downtime tile: the arrow keys reorder it, Delete hides it DOWNTIME - ' +
      'PAST YEAR", and heading-by-heading is how a screen reader user moves around this page');
  }
  const keys = script.slice(script.indexOf("h.addEventListener('keydown'"), script.indexOf("h.addEventListener('mousedown'"));
  assert.match(keys, /e\.key==='Delete'\|\|e\.key==='Backspace'/, 'Delete must take the tile off the dashboard');
  // Enter and Space are what the grip's own role promises. Unclaimed, Space is Page
  // Down: it scrolled the tile being moved off the screen and reordered nothing.
  assert.match(keys, /if\(e\.key==='Enter'\|\|e\.key===' '\)\{ e\.preventDefault\(\);/,
    'Space on the grip still falls through to the browser and pages the tile away');
  assert.match(keys, /tileGrab\(h, h\.getAttribute\('aria-pressed'\)!=='true'\)/,
    'Enter and Space have to pick the tile up and put it down again');
  assert.match(keys, /e\.key==='Escape'/, 'and Escape has to put a held tile back');
  assert.match(keys, /tileDropBack\(h\)/, 'through the revert, not just by clearing the flag');
  assert.match(script, /h\.addEventListener\('blur', \(\)=>tileLetGo\(h\)\)/,
    'tabbing away from a held tile has to put it down, or it stays "pressed" for ever');
  assert.match(html, /\.drag-handle\[aria-pressed="true"\]\{/,
    'a picked-up tile looks exactly like a tile nobody is holding');

  // Picking up and putting down, run for real.
  const held = new WeakMap();
  const secs = () => [{ dataset: { section: 'connection' } }, { dataset: { section: 'speed' } }];
  const grip = () => ({ a: {}, focused: 0, setAttribute(k, v) { this.a[k] = v; }, getAttribute(k) { return this.a[k]; }, focus() { this.focused++; } });
  const grab = new Function('heldOrder', 'panels', extract('function tileGrab') + '\nreturn tileGrab;')(held, secs);
  let g = grip();
  grab(g, true);
  assert.equal(g.a['aria-pressed'], 'true');
  assert.deepEqual(held.get(g), ['connection', 'speed'], 'picking a tile up remembers the order to go back to');
  grab(g, false);
  assert.equal(g.a['aria-pressed'], 'false');
  assert.equal(held.has(g), false, 'putting it down forgets it, so a later Escape cannot resurrect an old order');
  const applied = [];
  let saved = 0;
  const dropBack = new Function('heldOrder', 'panels', 'applyOrder', 'saveOrder',
    extract('function tileGrab') + extract('function tileDropBack') + '\nreturn tileDropBack;')(held, secs, o => applied.push(o), () => saved++);
  g = grip();
  grab(g, true);
  dropBack(g);
  assert.deepEqual(applied, [['connection', 'speed']], 'Escape must put the tiles back in the order they were picked up from');
  assert.equal(saved, 1, 'and save it, or a reload brings the mis-aimed arrow back');
  assert.equal(g.focused, 1, 'and hand the grip its focus back, since moving the panels takes it away');
  assert.equal(g.a['aria-pressed'], 'false');
  applied.length = 0;
  dropBack(grip());
  assert.deepEqual(applied, [], 'Escape with nothing held rearranges nothing');

  // Every arrow blurs the grip on its way to being refocused, so a blur only means
  // the reader left if the grip is still not focused a tick later.
  const letGo = doc => new Function('heldOrder', 'panels', 'document', 'setTimeout',
    extract('function tileGrab') + extract('function tileLetGo') + '\nreturn tileLetGo;')(held, secs, doc, fn => fn());
  g = grip();
  grab(g, true);
  letGo({ activeElement: g })(g);
  assert.equal(g.a['aria-pressed'], 'true',
    'moving a tile dropped it again straight away: the move blurs the grip for an instant, and taking ' +
    'that for the reader walking off left Escape with nothing to put back');
  letGo({ activeElement: { somewhere: 'else' } })(g);
  assert.equal(g.a['aria-pressed'], 'false', 'but a reader who really did tab away puts the tile down');
  assert.match(keys, /hideSection\(p\)/, 'and through the same hide the edge-drag uses, undo toast and all');
  assert.match(keys, /moveTile\(p, h, e\.key\)/, 'the arrows must move the tile');
  assert.match(extract('function moveTile'), /saveOrder\(\)/, 'a keyboard move must persist like a dragged one');
  assert.match(extract('function moveTile'), /h\.focus\(\)/,
    'Chrome drops focus when a node is moved, so the grip has to be given it back or the next arrow goes nowhere');
  // The grip is half-transparent until hovered; a keyboard user gets no hover, so
  // the focus ring needs the same brightening or it lands on something invisible.
  assert.match(html, /\.drag-handle:hover,\.drag-handle:focus-visible\{/,
    'a focused grip is still drawn at hover-less opacity');
  // The grip is painted in the panel's bottom-right corner and Tab follows the
  // markup, so as the panel's first child it was the first stop in every panel:
  // the corner, then a jump back up to the heading, four times down the page.
  // Last child puts it where it is painted.
  for (const sec of ['connection', 'speed', 'latency', 'downtime']) {
    const open = body.indexOf(`<div class="panel" data-section="${sec}">`);
    assert.ok(open >= 0, `test set-up: the ${sec} panel`);
    const panel = body.slice(open, body.indexOf('\n  </div>\n', open));
    const grip = panel.indexOf('<span class="drag-handle"');
    assert.ok(grip > 0, `${sec}: no grip in the panel`);
    assert.equal(panel.slice(grip).split('</svg></span>')[1].trim(), '',
      `${sec}: the grip is not the last thing in its panel, so Tab reaches the bottom-right corner before the content above it`);
    assert.ok(panel.indexOf('<h2') < grip || panel.indexOf('<h2') < 0, `${sec}: the grip comes before the heading`);
  }
});

// Hiding the last visible tile from its grip sends the keyboard to the Undo link,
// and the toast around it hid itself six seconds later, dropping focus on <body>.
// A toast holding the keyboard waits; it goes when the keyboard leaves. And Undo,
// which hides it too, must hand the keyboard on to what it brought back.
test('the undo toast waits while it holds the keyboard, and Undo hands it on', () => {
  const src = extract('function showUndoToast');
  const doc = { activeElement: null, getElementById: id => ({ undoToast: toast, undoHide: link, gearBtn: gear }[id]) };
  const link = { on: {}, addEventListener(t, fn) { this.on[t] = fn; }, focus() { doc.activeElement = link; } };
  const toast = { hidden: true, _t: null, onfocusout: null, contains: el => el === link };
  const gear = { focus() { doc.activeElement = gear; } };
  const grip = { focus() { doc.activeElement = grip; } };
  const timers = [];
  const show = new Function('document', 'setTimeout', 'clearTimeout', src + '\nreturn showUndoToast;')(
    doc, (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, () => {});
  const last = () => timers[timers.length - 1];
  // A. the keyboard is on Undo when the toast's time is up: it stays, until the keyboard leaves
  show('Tile hidden', () => grip); link.focus();
  assert.equal(last().ms, 6000, 'test set-up: the toast is on its usual timer');
  last().fn();
  assert.equal(toast.hidden, false, 'the toast hid itself from under the keyboard, and focus fell to <body>');
  assert.equal(typeof toast.onfocusout, 'function', 'and then nothing would ever take it down when focus left');
  doc.activeElement = null; toast.onfocusout(); last().fn();   // the re-check is a tick after focusout
  assert.equal(toast.hidden, true, 'once the keyboard has left, a toast whose time was up must go');
  assert.equal(toast.onfocusout, null);
  // B. Undo from the keyboard, after the toast has already chosen to wait: the
  // keyboard goes to what came back, and the wait is called off
  show('Tile hidden', () => grip); link.focus(); last().fn();
  link.on.click({ preventDefault() {} });
  assert.equal(toast.hidden, true);
  assert.equal(doc.activeElement, grip, 'Undo hid the toast under the keyboard and focused nothing');
  assert.equal(toast.onfocusout, null, 'a toast Undo put away is still waiting for the keyboard to leave');
  // C. what came back cannot take focus (Reset tiles undone with the drawer shut): Settings, where Reset lives
  const shut = { focus() {} };
  show('Tiles reset', () => shut); link.focus();
  link.on.click({ preventDefault() {} });
  assert.equal(doc.activeElement, gear);
  // D. Undo by mouse, keyboard elsewhere: nothing is moved
  const elsewhere = {};
  show('Tile hidden', () => grip); doc.activeElement = elsewhere;
  link.on.click({ preventDefault() {} });
  assert.equal(doc.activeElement, elsewhere, 'a mouse Undo must not yank focus about');
  // E. keyboard elsewhere: the timer still hides it, as it always did
  show('Tile hidden', () => grip); doc.activeElement = elsewhere;
  last().fn();
  assert.equal(toast.hidden, true);
  assert.equal(toast.onfocusout, null, 'a toast that went on time must not leave a focusout hook behind');
  // and the two restores say what they brought back
  assert.match(extract('function hideSection'), /return p\.querySelector\('\.drag-handle'\)/, 'undoing a hidden tile must hand the keyboard to that tile');
  assert.match(script, /applyHidden\(\); loadOrder\(\); redrawCharts\(\); return rb; \}\); \}\);/, 'undoing a reset must hand it to the Reset button');
});

test('any key puts the first-run coach mark away', () => {
  const coach = extract('function showCoach');
  assert.match(coach, /addEventListener\('pointerdown', dismissCoach, \{once:true, capture:true\}\)/,
    'test set-up: the pointer dismissal is the one that shipped');
  assert.match(coach, /addEventListener\('keydown', dismissCoach, \{once:true, capture:true\}\)/,
    'no key dismissed the card, so a keyboard user had to open Settings to get rid of it - and ' +
    'until they did it sat over the Connection panel’s refresh button, swallowing its focus ring');
});

test('a failed Quick Setup save hands the button back', () => {
  const save = extract('async function qsSave');
  const fail = save.slice(save.indexOf('}catch(e){'));
  assert.match(fail, /go\.disabled=false/, 'test set-up: the failure path re-enables the button');
  assert.match(fail, /go\.focus\(\)/,
    'disabling the button dropped focus to <body>, outside the dialog’s own Tab trap, so the first ' +
    'Tab left the page for the browser’s chrome');
});

test('Escape cancels a data popover that has not arrived yet', () => {
  const src = extract("document.addEventListener('keydown', e=>{");
  const els = { qsDlg: { hidden: true }, dataPop: { hidden: true }, uptimePop: { hidden: true },
    hmTip: { hidden: true }, families: { querySelector: () => null } };
  let hidden = 0, closed = 0;
  const doc = { activeElement: null, addEventListener(_t, fn) { this.fn = fn; } };
  new Function('document', '$', 'loginOverlay', 'qsDecline', 'hideDataPop', 'hideUptimePop',
    '_drawer', 'requestCloseDrawer', 'dataPopOpening', 'winPickers', src + ');')(
    doc, id => els[id], { hidden: true }, () => {}, () => { hidden++; }, () => {},
    { classList: { contains: () => true } }, () => { closed++; }, true, []);
  doc.fn({ key: 'Escape' });
  assert.equal(hidden, 1,
    'the popover is still hidden while its round trip is in the air, so Escape did nothing and the ' +
    'answer opened what had just been dismissed');
  assert.equal(closed, 0, 'and the same press went on to close the settings drawer behind it');
});

// A chart window picker's own Escape is bound to the picker, and the focusout
// that closes it only sees the keyboard leave if the keyboard was ever in it. A
// picker opened by a tap, or by a click in a browser that does not focus a
// pressed button, was left with no key that could close it from anywhere else.
test('Escape closes a chart window picker from anywhere on the page', () => {
  const src = extract("document.addEventListener('keydown', e=>{");
  const els = { qsDlg: { hidden: true }, dataPop: { hidden: true }, uptimePop: { hidden: true },
    hmTip: { hidden: true }, families: { querySelector: () => null } };
  let closed = 0, drawer = 0;
  const btn = { focused: 0, focus() { this.focused++; } };
  const picker = { pop: { hidden: false }, btn, close() { closed++; this.pop.hidden = true; } };
  const shut = { pop: { hidden: true }, btn: {}, close() { throw new Error('closed a picker that was not open'); } };
  const doc = { activeElement: null, addEventListener(_t, fn) { this.fn = fn; } };
  new Function('document', '$', 'loginOverlay', 'qsDecline', 'hideDataPop', 'hideUptimePop',
    '_drawer', 'requestCloseDrawer', 'dataPopOpening', 'winPickers', src + ');')(
    doc, id => els[id], { hidden: true }, () => {}, () => {}, () => {},
    { classList: { contains: () => true } }, () => { drawer++; }, false, [shut, picker]);
  doc.fn({ key: 'Escape' });
  assert.equal(closed, 1, 'a press outside the picker left it open');
  assert.equal(btn.focused, 1, 'and the keyboard has to come back to the button, as from the picker\'s own Escape');
  assert.equal(drawer, 0, 'the same press must not also close the drawer behind it');
  doc.fn({ key: 'Escape' });
  assert.equal(closed, 1, 'a closed picker was closed again');
  assert.equal(drawer, 1, 'with no picker open the press has to reach the drawer as before');
  // The pickers have to make themselves known, or there is nothing here to close.
  assert.match(extract('function winDropdown'), /winPickers\.push\(\{pop, btn, close\}\)/,
    'a picker the page-wide Escape does not know about cannot be closed by it');
  assert.match(script, /const winPickers=\[\];/);
});

test('the stats popovers close when the keyboard leaves them', () => {
  const src = extract("document.addEventListener('focusin', e=>{");
  const els = { dataPop: { hidden: false }, uptimePop: { hidden: false } };
  let seen = [];
  const doc = { addEventListener(_t, fn) { this.fn = fn; } };
  new Function('document', '$', 'dataPopOpening', 'hideDataPop', 'hideUptimePop', src + ');')(
    doc, id => els[id], false, () => seen.push('data'), () => seen.push('uptime'));
  const at = (...sels) => ({ target: { closest: s => (sels.includes(s) ? {} : null) } });

  doc.fn(at('#dataPop'));
  assert.deepEqual(seen, ['uptime'], 'an option inside the data popover closed it');
  seen = [];
  doc.fn(at('.stat-up'));
  assert.deepEqual(seen, ['data'], 'the pill that opens a popover is part of it');
  seen = [];
  doc.fn(at('#netinfoRefresh'));
  assert.deepEqual(seen, ['data', 'uptime'],
    'Tabbing off an option walked into the Connection panel with the list still hanging under the ' +
    'header and the pill still saying aria-expanded="true"');
  seen = [];
  doc.fn({ target: {} });
  assert.deepEqual(seen, [], 'a focusin from something with no closest() threw');
});

const CHARTKEYS = new Function(extract('function chartKeyIdx') + '\n' + extract('function chartTipText')
  + '\nreturn { chartKeyIdx, chartTipText };')();

test('the charts step through their points from the keyboard', () => {
  const k = CHARTKEYS.chartKeyIdx;
  assert.equal(k('ArrowRight', -1, 50), 0, 'stepping onto an untouched chart starts at the first point');
  assert.equal(k('ArrowLeft', -1, 50), 49, 'and from the other direction at the last');
  assert.equal(k('ArrowRight', 49, 50), 49, 'the cursor stops at the end rather than wrapping round');
  assert.equal(k('ArrowLeft', 0, 50), 0);
  assert.equal(k('Home', 20, 50), 0);
  assert.equal(k('End', 20, 50), 49);
  assert.equal(k('ArrowRight', 0, 0), -1, 'an empty chart has nothing to step to');
  assert.equal(k('Tab', 3, 50), -1, 'Tab still leaves the chart');
  // A canvas is a picture to a screen reader and the tooltip is markup nothing
  // announces, so the reading goes to a live region - and into the canvas's name,
  // where it stays for whoever arrives afterwards.
  assert.equal(CHARTKEYS.chartTipText('<div class="tt-time">9:00</div>12.5 ms<div>DNS 35 ms</div>'),
    '9:00 12.5 ms DNS 35 ms');
  assert.match(html, /<div class="sr-live" id="chartRead" role="status" aria-live="polite"><\/div>/,
    'the stepped-to reading went nowhere a screen reader listens: rewriting the name of the ' +
    'element that already has focus fires no event, so the step was silent');
  assert.match(html, /\.sr-live\{position:absolute;[^}]*clip-path:inset\(50%\);/,
    'the region has to be off screen rather than hidden - display:none is never announced');
  const canvas = { id: 'chart', a: {}, setAttribute(k, v) { this.a[k] = v; } };
  const live = { textContent: 'stale' };
  const $stub = id => (id === 'chartRead' ? live : { hidden: false });
  new Function('$', 'CHART_LABEL', extract('function chartTipText') + extract('function chartSay') + '\nreturn chartSay;')(
    $stub, { chart: 'Latency to the anchors over time' })(canvas, { points: [1, 2, 3] }, 1, '<b>9:00</b> 12.5 ms');
  assert.equal(live.textContent, 'Point 2 of 3: 9:00 12.5 ms', 'the step has to be spoken');
  assert.equal(canvas.a['aria-label'], 'Latency to the anchors over time. Point 2 of 3: 9:00 12.5 ms',
    'and the name still has to carry it for anyone who arrives at the chart later');
  new Function('$', 'CHART_LABEL', 'latHover', 'redrawLat', 'linkHover',
    'let chartKeyed=null, chartKeyTip=false;' + extract('function chartKeyOff') + '\nreturn chartKeyOff;')($stub, { chart: 'Latency' }, -1, () => {}, () => {})(canvas);
  assert.equal(live.textContent, '', 'and putting the readout away must leave nothing behind to be re-read');
  for (const id of ['chart', 'speedChart', 'qualityChart', 'bloatChart']) {
    const tag = html.match(new RegExp(`<canvas id="${id}"[^>]*>`))[0];
    assert.match(tag, /tabindex="0"/, `${id} takes no focus, so no key can reach it: ${tag}`);
  }
  assert.match(extract('function chartSay'), /setAttribute\('aria-label'/, 'the stepped-to point must go into the canvas name');
  assert.match(extract('function chartKeyOff'), /\$\('chartTip'\)\.hidden=true/, 'Escape must put the readout away');
  assert.match(script, /CHART_LABEL\['chart'\]=\$\('chart'\)\.getAttribute\('aria-label'\)/,
    'the shipped name has to be kept, or the stepped one is built on "undefined"');
  assert.match(script, /CHART_LABEL\[id\]=\$\(id\)\.getAttribute\('aria-label'\)/, 'the same for the three speedtest charts');
  // The tooltip hangs off the point, since keyboard navigation moves no cursor.
  const XY = new Function(extract('function chartPointXY') + '\nreturn { chartPointXY };')();
  assert.deepEqual(XY.chartPointXY({ getBoundingClientRect: () => ({ left: 100, top: 50, height: 200 }) },
    { points: [{ ts: 7 }], X: t => t * 3 }, 0), { clientX: 121, clientY: 150 });
  const lat = script.slice(script.indexOf("CHART_LABEL['chart']="), script.indexOf("$('chart').addEventListener('blur'"));
  assert.match(lat, /latHover=i; redrawLat\(\)/, 'stepping must move the latency chart’s own cursor');
  assert.match(lat, /showChartTip\(html, chartPointXY\(/, 'and put the tooltip on the point');
  assert.match(lat, /chartSay\(\$\('chart'\)/, 'and say it');
  const spd = script.slice(script.indexOf('for(const [id, plotOf] of'), script.indexOf("$(id).addEventListener('blur'"));
  assert.match(spd, /focusRun\(spdData\[/, 'Enter on a stepped point must open the same run a click opens');
  assert.match(spd, /showChartTip\(html, chartPointXY\(/, 'the three speedtest charts anchor theirs the same way');
  assert.match(spd, /chartSay\(\$\(id\)/, 'and say theirs too');
  assert.equal((script.match(/addEventListener\('blur', \(\)=>chartBlur\(/g) || []).length, 2,
    'tabbing off a chart must take its readout down with it');
  // The pointer and the keyboard show the same latency reading, from one place.
  const LT = new Function('fmtTime', 'dnsShown', extract('function latTip') + '\nreturn { latTip };');
  assert.equal(LT(() => '9:00', true).latTip({ t: 1, lat: 12.5, dns: 35 }),
    '<div class="tt-time">9:00</div>12.5 ms<div>DNS 35 ms</div>');
  assert.equal(LT(() => '9:00', false).latTip({ t: 1, lat: 12.5, dns: 35 }),
    '<div class="tt-time">9:00</div>12.5 ms', 'a hidden DNS line stays hidden');
  assert.match(extract('function latHoverAt'), /showChartTip\(latTip\(/, 'the hover tooltip must be the same one');
});

// Blur is not only the keyboard leaving. A mouse press on one chart focuses it and
// blurs the chart an earlier click left focused, and that chart's blur put the
// whole readout away - including the tooltip the pointer had just drawn on the
// chart it is actually over. On the latency chart, where a click does nothing
// else, pressing to steady a reading threw it away. Blur may take back only what
// the keyboard drew; the pointer's own mouseleave cleans up after the pointer.
test('a chart losing focus takes back only the readout the keyboard drew', () => {
  const src = 'let chartKeyed=null, chartKeyTip=false;' + extract('function chartPtrDrew') + extract('function chartBlur') +
    extract('function chartKeyOff') + '\nreturn { blur: chartBlur, ptr: chartPtrDrew, off: chartKeyOff, ' +
    'key(id){ chartKeyed=id; chartKeyTip=true; }, at(){ return [chartKeyed, chartKeyTip]; } };';
  const run = (steps, latHover = 5) => {
    const tip = { hidden: false }, live = { textContent: 'Point 3 of 9' }, calls = [];
    const H = new Function('$', 'CHART_LABEL', 'latHover', 'redrawLat', 'linkHover', src)(
      id => (id === 'chartTip' ? tip : live), { chart: 'Latency', speedChart: 'Speed', qualityChart: 'Quality' }, latHover,
      () => calls.push('redrawLat'), i => calls.push('linkHover(' + i + ')'));
    const canvases = {};
    const cv = id => canvases[id] || (canvases[id] = { id, a: { 'aria-label': 'stepped' }, setAttribute(k, v) { this.a[k] = v; } });
    steps(H, cv);
    return { tip: tip.hidden ? 'hidden' : 'shown', live: live.textContent, calls, label: id => cv(id).a['aria-label'], at: H.at() };
  };
  // Mouse only: the pointer drew the tooltip and the cursor, a press on another chart blurs this one.
  let r = run((H, cv) => H.blur(cv('chart')));
  assert.equal(r.tip, 'shown', 'blur hid the tooltip the pointer had just drawn on the chart it is over');
  assert.deepEqual(r.calls, [], 'and cleared a cursor the pointer drew');
  assert.equal(r.label('chart'), 'Latency', 'the shipped name comes back regardless');
  assert.equal(r.live, '', 'the announcement is always the keyboard\'s to take back');
  // Keyboard only: a step, then Tab away - everything the step drew must go.
  r = run((H, cv) => { H.key('chart'); H.blur(cv('chart')); });
  assert.equal(r.tip, 'hidden', 'tabbing off a chart left the stepped-to tooltip up');
  assert.deepEqual(r.calls, ['redrawLat'], 'and left its cursor drawn');
  assert.deepEqual(r.at, [null, false]);
  r = run((H, cv) => { H.key('speedChart'); H.blur(cv('speedChart')); });
  assert.equal(r.tip, 'hidden');
  assert.deepEqual(r.calls, ['linkHover(-1)'], 'the speedtest charts share one cursor, and it must go too');
  // A step on the latency chart, then the pointer over a speedtest chart and a press there:
  // the tooltip is the pointer's now and stays; the latency cursor was the keyboard's and goes.
  r = run((H, cv) => { H.key('chart'); H.ptr('speedChart'); H.blur(cv('chart')); });
  assert.equal(r.tip, 'shown', 'the pointer\'s tooltip over the other chart was torn down');
  assert.deepEqual(r.calls, ['redrawLat'], 'the keyboard\'s own cursor stayed behind');
  assert.deepEqual(r.at, [null, false]);
  // A step on a speedtest chart, then the pointer over another of the three: same cursor, so
  // the pointer owns it all and blur touches nothing but the name.
  r = run((H, cv) => { H.key('speedChart'); H.ptr('qualityChart'); H.blur(cv('speedChart')); });
  assert.equal(r.tip, 'shown');
  assert.deepEqual(r.calls, [], 'blur cleared the cursor the pointer had just drawn on the linked chart');
  assert.equal(r.label('speedChart'), 'Speed');
  r = run((H, cv) => { H.key('chart'); H.ptr('chart'); H.blur(cv('chart')); });
  assert.deepEqual([r.tip, r.calls], ['shown', []], 'the pointer drawing over the stepped chart takes the readout over');
  // Blur of some other chart leaves a keyboard readout that is not its own alone.
  r = run((H, cv) => { H.key('chart'); H.blur(cv('speedChart')); });
  assert.deepEqual([r.tip, r.calls, r.at], ['shown', [], ['chart', true]]);
  // Escape still puts away whatever is showing, and forgets the step.
  r = run((H, cv) => { H.key('chart'); H.off(cv('chart')); });
  assert.deepEqual([r.tip, r.calls, r.at], ['hidden', ['redrawLat'], [null, false]]);
  // Wired: the pointer takes over as it draws, the steps note what they drew, blur is the guarded one.
  for (const [fn, id] of [['latHoverAt', 'chart'], ['spdHoverAt', 'speedChart'], ['qHoverAt', 'qualityChart'], ['bloatHoverAt', 'bloatChart']]) {
    assert.match(extract('function ' + fn), new RegExp('^function ' + fn + '\\(e\\)\\{\\s*chartPtrDrew\\(\'' + id + '\'\\)'),
      fn + ' draws without taking the readout over, so the next blur would tear it down');
  }
  const lat = script.slice(script.indexOf("CHART_LABEL['chart']="), script.indexOf("$('chart').addEventListener('blur'"));
  assert.match(lat, /chartSay\(\$\('chart'\), latPlot, i, html\);\s*chartKeyed='chart'; chartKeyTip=true;/, 'a latency step must note what it drew');
  const spd = script.slice(script.indexOf('for(const [id, plotOf] of'), script.indexOf("$(id).addEventListener('blur'"));
  assert.match(spd, /chartSay\(\$\(id\), plot, i, html\);\s*chartKeyed=id; chartKeyTip=true;/, 'so must a speedtest step');
  assert.equal((script.match(/addEventListener\('blur', \(\)=>chartKeyOff\(/g) || []).length, 0,
    'a blur bound straight to chartKeyOff tears down the pointer\'s readout again');
});

test('a runs-table row offers the keyboard the run its click pins', async () => {
  const rows = await renderRuns([{ ts: 1788290400 }]);
  assert.match(rows, /<button class="run-pick" type="button" title="Show this run on the chart">/,
    'the row that pins a run on the chart had nothing in it the keyboard could reach - rows take no ' +
    'focus, and only the delete button was in the tab order');
  const handler = script.slice(script.indexOf("$('runsBody').addEventListener('click'"), script.indexOf("$('runsToggle').addEventListener"));
  assert.match(handler, /focusRunOnChart\(\+row\.dataset\.ts\)/,
    'the button rides the row click, so the mouse and the keyboard cannot pin different runs');
  // It has to look like the cell text it replaced, or the table grows a column of
  // little grey buttons.
  assert.match(html, /\.runs-table td \.run-pick\{background:none;border:0;padding:0;font:inherit;color:inherit/,
    'the timestamp button is drawn as a button, not as the cell text');
});

test('the pagers keep the keyboard when a button goes dead at the end of the list', () => {
  for (const which of ['runs', 'outages']) {
    const isRuns = which === 'runs';
    const els = {}, focused = [];
    const $ = id => (els[id] = els[id] || { id, textContent: '', disabled: false, focus() { focused.push(this.id); } });
    const prev = $(isRuns ? 'runsPrev' : 'outagesPrev'), next = $(isRuns ? 'runsNext' : 'outagesNext');
    const toggle = $(isRuns ? 'runsToggle' : 'outagesToggle');
    const doc = { activeElement: null };
    const name = isRuns ? 'updateRunsPager' : 'updateOutagesPager';
    const mk = (page, perPage, total) => new Function('$', 'document',
      (isRuns ? `let runsPage=${page}, runsPerPage=${perPage}, runsTotal=${total};\n`
              : `let outagesPage=${page}, outagesPerPage=${perPage}, outagesTotal=${total};\n`)
      + extract(`function ${name}`) + `\nreturn ${name};`)($, doc);

    doc.activeElement = prev;
    mk(1, 10, 152)();
    assert.deepEqual(focused, [next.id],
      `${which}: paging back to the first page disabled the button under the reader’s finger and ` +
      'dropped focus to <body>, so the next Tab restarted from the top of the page');
    focused.length = 0;
    doc.activeElement = next;
    mk(16, 10, 152)();
    assert.deepEqual(focused, [prev.id], `${which}: same at the far end of the list`);
    focused.length = 0;
    doc.activeElement = next;
    mk(1, 10, 5)();
    assert.deepEqual(focused, [toggle.id],
      `${which}: with a single page neither button is live, so the keyboard belongs to the toggle above the table`);
    focused.length = 0;
    doc.activeElement = { id: 'somewhereElse', disabled: false };
    mk(1, 10, 152)();
    assert.deepEqual(focused, [], `${which}: a reader who was reading elsewhere must not be pulled into the pager`);
    prev.disabled = next.disabled = false;
  }
});

test('a failed delete gives the keyboard back to the button that failed', () => {
  const mk = overlay => new Function('loginOverlay',
    extract('function refocusDeleteBtn') + '\nreturn { refocusDeleteBtn };')(overlay);
  const btn = () => ({ isConnected: true, disabled: false, n: 0, focus() { this.n++; } });
  let b = btn();
  mk({ hidden: true }).refocusDeleteBtn(b);
  assert.equal(b.n, 1,
    'a refused delete left focus on <body>: no focus ring anywhere, and the button to try again was ' +
    'the one Tab skipped over in both directions');
  b = btn(); b.disabled = true;
  mk({ hidden: true }).refocusDeleteBtn(b);
  assert.equal(b.n, 0, 'focusing a still-disabled button is a silent no-op');
  b = btn(); b.isConnected = false;
  mk({ hidden: true }).refocusDeleteBtn(b);
  assert.equal(b.n, 0, 'a button whose table was rebuilt under it is gone');
  b = btn();
  mk({ hidden: false }).refocusDeleteBtn(b);
  assert.equal(b.n, 0, 'a 401 puts the reader in the password field - do not pull them back out of it');

  // Handing the keyboard back is only half of it: the button painted its focus by
  // recolouring the glyph and killing the page's ring, and that recolour is a hue
  // swap of nearly the same brightness (about 1.2:1) - nothing at all in forced
  // colours - so the button that got focus back still looked like it had not.
  const ring = html.match(/\n  \.run-del:focus-visible\{[^}]*\}/)[0];
  assert.ok(!/outline:none/.test(ring), `a focused delete button paints no ring: ${ring}`);
  assert.match(html, /\n  \.run-del:hover\{[^}]*\}/, 'and hover keeps its own recolour, ringless');

  for (const [from, to] of [["$('runsBody').addEventListener('click'", "$('runsToggle').addEventListener"],
    ["$('events').addEventListener('click'", 'function updateOutagesPager']]) {
    const h = script.slice(script.indexOf(from), script.indexOf(to));
    assert.equal((h.match(/refocusDeleteBtn\(btn\)/g) || []).length, 2,
      'both the refused answer and the network error have to hand the keyboard back');
  }
});

test('a focus-raised heatmap tooltip follows the page when it scrolls', () => {
  const { hm, tip, doc, scroll } = heatmapTip();
  let rect = { left: 40, top: 284, bottom: 300, width: 16, height: 16 };
  const cell = { dataset: { tip: '2026-02-03: 1 outage(s), 1h 10m down' },
    getBoundingClientRect: () => rect, closest: s => ((s === '.cell' || s === '#heatmap') ? cell : null) };
  (hm.on.focusin || []).forEach(fn => fn({ target: cell }));
  assert.equal(tip.hidden, false, 'test set-up: focusing a day raises its tooltip');
  assert.equal(tip.style.top, '314px', 'test set-up: anchored under the cell');

  doc.activeElement = cell;
  rect = { ...rect, top: 100, bottom: 116 };   // activating the day scrolled the outage row into view
  scroll();
  assert.equal(tip.style.top, '130px',
    'the tooltip stayed at its old viewport spot - .hm-tip is position:fixed and focus never leaves ' +
    'the cell, so it sat on top of the outage rows the activation had just gone to find');

  // A tip the POINTER raised has a pointer to move it, and mousemove does; nothing
  // focused in the grid means this is not ours to re-place. The focused thing can
  // still carry a dataset.tip of its own - every info glyph on the page does - so
  // it is the grid that decides, not the presence of a tooltip string.
  doc.activeElement = { dataset: { tip: 'an info bubble somewhere else' },
    getBoundingClientRect: () => ({ left: 900, top: 700, bottom: 716 }), closest: () => null };
  rect = { ...rect, top: 10, bottom: 26 };
  scroll();
  assert.equal(tip.style.top, '130px', 'a scroll with the keyboard somewhere else dragged the heatmap tooltip to it');
  doc.activeElement = null;
  scroll();
  assert.equal(tip.style.top, '130px', 'a wheel scroll under a still pointer moved a tooltip the pointer owns');
});

// --- speedtest times in the latency tooltip -----------------------------------
//
// A speedtest fills the line on purpose, so the probe rounds taken meanwhile read
// slow or fail. Hovering a point taken in one of those stretches adds "During a
// speedtest" to the tooltip (the times come from api/speed/spans), so a spike or
// a red band explains itself. Nothing is drawn for them: the chart looks the
// same with or without a test in the window. Only a test that produced a result
// has a stored time, and the test running now is left out: it may still end
// without a result.

const DURING = new Function(extract('function latDuringAt') + '\nreturn { latDuringAt };')();

test('latDuringAt: a point overlaps a speedtest when a span covers any of its own stretch', () => {
  const pts = [{ t: 100 }, { t: 110 }, { t: 120 }];
  const at = (i, spans) => DURING.latDuringAt(pts, i, spans);
  assert.equal(at(0, [{ start: 105, end: 108 }]), true, 'inside [t, next.t)');
  assert.equal(at(1, [{ start: 105, end: 108 }]), false);
  assert.equal(at(0, [{ start: 110, end: 115 }]), false, 'a span starting where the next point does is the next point\'s');
  assert.equal(at(1, [{ start: 110, end: 115 }]), true);
  assert.equal(at(0, [{ start: 95, end: 100 }]), false, 'a span ending as the point starts does not touch it');
  assert.equal(at(2, [{ start: 120, end: 125 }]), true, 'the last point stands for its own second');
  assert.equal(at(2, [{ start: 121, end: 125 }]), false);
  assert.equal(at(0, [{ start: 90, end: 130 }]), true, 'a long span covers every point inside it');
  assert.equal(at(2, [{ start: 90, end: 130 }]), true);
  assert.equal(at(1, []), false, 'no stored times, no note');
});

test('the latency tooltip says when a point was taken during a speedtest', () => {
  const LT = new Function('fmtTime', 'dnsShown', extract('function latTip') + '\nreturn { latTip };')(() => '9:00', true);
  assert.equal(LT.latTip({ t: 1, lat: 80, dns: 35 }, true),
    '<div class="tt-time">9:00</div>80.0 ms<div style="color:var(--muted)">During a speedtest</div><div>DNS 35 ms</div>');
  assert.equal(LT.latTip({ t: 1, lat: 80, dns: 35 }), '<div class="tt-time">9:00</div>80.0 ms<div>DNS 35 ms</div>',
    'a point outside every span reads as it always did');
  for (const fn of ['function latHoverAt']) {
    assert.match(extract(fn), /latTip\(latPlot\.points\[bi\], latDuringAt\(latPlot\.points, bi, latSpans\)\)/);
  }
  const keys = script.slice(script.indexOf("CHART_LABEL['chart']="), script.indexOf("$('chart').addEventListener('blur'"));
  assert.match(keys, /latTip\(latPlot\.points\[i\], latDuringAt\(latPlot\.points, i, latSpans\)\)/,
    'the keyboard reads the same line the pointer does');
});

// The two pieces together, the way latHoverAt and the chart's keydown call them:
// a point inside a stored test's time gets the note, its neighbours do not.
test('hovering a point inside a stored speedtest shows the note, and one outside does not', () => {
  const T = new Function('fmtTime', 'dnsShown', extract('function latTip') + '\n' + extract('function latDuringAt')
    + '\nreturn { latTip, latDuringAt };')(() => '9:00', false);
  const pts = [{ t: 100, lat: 20 }, { t: 110, lat: 80 }, { t: 120, lat: null }, { t: 130, lat: 21 }];
  const spans = [{ start: 111, end: 125 }];
  const tip = i => T.latTip(pts[i], T.latDuringAt(pts, i, spans));
  assert.doesNotMatch(tip(0), /During a speedtest/, 'before the test');
  assert.match(tip(1), /80\.0 ms<div style="color:var\(--muted\)">During a speedtest<\/div>$/, 'a high reading taken during it');
  assert.match(tip(2), /down<\/span><div style="color:var\(--muted\)">During a speedtest<\/div>$/, 'a failed round taken during it');
  assert.doesNotMatch(tip(3), /During a speedtest/, 'after the test');
});

// The user's call: the chart looks exactly as it did before speedtest times were
// stored. No stripes, no ticks, nothing drawn for a test; the tooltip is the one
// place a test shows. And a test that fails is on no chart, so neither is the
// test running now (it may still fail).
test('the latency chart draws nothing for speedtests, only the tooltip mentions them', () => {
  assert.doesNotMatch(script, /drawTestSpans/, 'the stripe drawing is gone');
  // Every reader of the stored times, whatever it is called: the declaration,
  // the fetch that fills them, and the two tooltip paths (mouse and keyboard).
  // A fifth one is new code reading them, and the tooltip is the only place a
  // test may show.
  const code = script.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.equal(code.match(/\blatSpans\b/g).length, 4,
    'only the declaration, refreshLatSpans and the two tooltips may touch latSpans');
  assert.equal((code.match(/latDuringAt\(latPlot\.points, (bi|i), latSpans\)/g) || []).length, 2,
    'both tooltips pass the stored times to latDuringAt');
  assert.doesNotMatch(extract('function drawChart'), /latSpans|TestSpans|createPattern/,
    'drawChart must not read the speedtest times or draw anything for them');
  assert.doesNotMatch(extract('function redrawLat'), /latSpans/);
  assert.doesNotMatch(extract('async function refreshLatSpans'), /redrawLat|drawChart/,
    'a new set of times changes nothing on the canvas, so it redraws nothing');
  assert.match(html, /<canvas id="chart" role="img" aria-label="Latency to the anchors over time, with DNS lookup time" tabindex="0"><\/canvas>/,
    'the label names only what the chart shows');
  assert.doesNotMatch(script, /speedtest_started_ts|speedtestSince|latSpanList/, 'nothing tracks the test running now');
});

// noteSpeedActivity and refreshLatSpans, from the page, around stubbed fetches.
function spanDriver({ frozen = false } = {}) {
  const state = { base: 'mins=5', fetched: [], pending: [], redraws: 0, hidden: false };
  const api = new Function('fget', 'latFrozen', 'latWindowQuery', 'redrawLat', 'document', 'state',
    TILE_GATE + '\nlet latSpans=[], latSpansFor="", latSpansKey=null, latSpansStale=true, latSpansReq=0;\n'
    + extract('async function refreshLatSpans') + '\n' + extract('function noteSpeedActivity')
    + '\nreturn { refreshLatSpans, noteSpeedActivity, get: () => ({ latSpans, latSpansFor, latSpansStale, latSpansReq }) };')(
    url => { state.fetched.push(url); return new Promise(go => state.pending.push(go)); },
    () => frozen, () => ({ base: state.base }), () => { state.redraws++; },
    { querySelector: sel => sel === '.panel[data-section="latency"]' ? { classList: { contains: c => c === 'section-hidden' && state.hidden } } : null },
    state);
  return Object.assign(api, { state });
}
const spansOK = spans => ({ ok: true, json: async () => spans });

test('noteSpeedActivity marks the speedtest times stale when a test finishes, and not on a repeat', async () => {
  const d = spanDriver();
  const poll = (activity, runID) => d.noteSpeedActivity({ speedtest_activity: activity, speedtest_run_id: runID });
  const land = async spans => { const f = d.refreshLatSpans(); d.state.pending.shift()(spansOK(spans)); await f; };
  assert.equal(poll(4, 0), true, 'the first poll is news');
  await land([]); // the fetch it asks for
  assert.equal(d.get().latSpansStale, false);
  const req = d.get().latSpansReq;
  assert.equal(poll(4, 0), false, 'nothing moved');
  assert.equal(d.get().latSpansStale, false);
  assert.equal(poll(5, 7), true, 'a test started');
  assert.equal(d.get().latSpansStale, true);
  assert.ok(d.get().latSpansReq > req, 'a fetch already in flight must be retired: it left before this test\'s time could exist');
  await land([]);
  assert.deepEqual(d.get().latSpans, [], 'the test running now has no stored time');
  assert.equal(poll(6, 7), true, 'the engine stopped');
  // The result and its time are still being stored: this fetch finds neither.
  await land([]);
  assert.deepEqual(d.get().latSpans, []);
  assert.equal(poll(6, 7), false, 'no edge while the run stores its result');
  assert.equal(poll(6, 0), true, 'the run let go of its claim: its time is stored by now');
  assert.equal(d.get().latSpansStale, true, 'so the times are fetched again');
  await land([{ start: 1790000000, end: 1790000031 }]);
  assert.deepEqual(d.get().latSpans, [{ start: 1790000000, end: 1790000031 }], 'and the finished test\'s time is there for the tooltip');
  assert.equal(d.state.redraws, 0, 'nothing is drawn for it, so nothing is redrawn');
});

test('noteSpeedActivity leaves an ended pinned window alone', () => {
  const d = spanDriver({ frozen: true });
  d.state.base = 'from=1000&to=2000';
  d.noteSpeedActivity({ speedtest_activity: 0, speedtest_run_id: 0 });
  d.refreshLatSpans(); d.state.pending.shift()(spansOK([{ start: 1100, end: 1200 }]));
  return new Promise(r => setTimeout(r, 0)).then(() => {
    const req = d.get().latSpansReq;
    assert.equal(d.noteSpeedActivity({ speedtest_activity: 1, speedtest_run_id: 3 }), true);
    assert.equal(d.get().latSpansStale, false, 'a span that has ended cannot gain new speedtest times');
    assert.equal(d.get().latSpansReq, req);
  });
});

test('refreshLatSpans lands only the newest answer, keeps what it has on a failure, and waits while hidden', async () => {
  const d = spanDriver();
  d.state.hidden = true;
  await d.refreshLatSpans();
  assert.deepEqual(d.state.fetched, [], 'a hidden tile fetches nothing');
  assert.equal(d.get().latSpansStale, true, 'and stays stale, so the next load fetches');
  d.state.hidden = false;

  const first = d.refreshLatSpans();
  assert.deepEqual(d.state.fetched, ['api/speed/spans?mins=5'], 'the window alone, without the anchor excludes');
  const second = d.refreshLatSpans();
  d.state.pending[1](spansOK([{ start: 1, end: 2 }]));
  await second;
  d.state.pending[0](spansOK([{ start: 9, end: 10 }]));
  await first;
  assert.deepEqual(d.get().latSpans, [{ start: 1, end: 2 }], 'an older answer landing late must not replace a newer one');
  assert.equal(d.get().latSpansFor, 'mins=5');

  let drained = 0;
  const failed = d.refreshLatSpans();
  d.state.pending[2]({ ok: false, status: 500, text: async () => { drained++; return 'boom'; } });
  await failed;
  assert.deepEqual(d.get().latSpans, [{ start: 1, end: 2 }], 'a failed fetch keeps the times the tooltip already has');
  assert.equal(drained, 1, 'and reads the body, so the request does not hang open');
  const thrown = d.refreshLatSpans();
  d.state.pending[3](Promise.reject(new Error('gone')));
  await thrown;
  assert.deepEqual(d.get().latSpans, [{ start: 1, end: 2 }]);
  assert.doesNotMatch(extract('async function refreshLatSpans'), /chartLoadFailed|toast/,
    'the times only add a tooltip line: a failed fetch raises nothing');

  // Retired by a finishing test while in flight: it must not mark the times fresh.
  const inFlight = d.refreshLatSpans();
  d.noteSpeedActivity({ speedtest_activity: 9, speedtest_run_id: 0 });
  d.state.pending[4](spansOK([]));
  await inFlight;
  assert.equal(d.get().latSpansStale, true);
  assert.deepEqual(d.get().latSpans, [{ start: 1, end: 2 }]);
  assert.equal(d.state.redraws, 0, 'no fetch, landed or not, redraws the chart');
});

// refreshChart fetches the speedtest times when the chart loads and when its
// window moves - never on the ordinary latency poll, whose cost perfmatrix measures.
test('refreshChart refetches the speedtest times on a forced load or a new window, never on a poll', async () => {
  const state = { base: 'mins=5', spanFetches: 0 };
  const api = new Function('latWindowQuery', 'fget', 'isReconcile503', 'retryAfterMs', 'chartLoadFailed',
    'drawChart', 'syncLatPanel', 'document', 'state',
    TILE_GATE + '\nlet chartSeq = 0, latLoadedFor = "", latLoadedLive = false, latPoints = [], latBackoffMs = 0,'
    + ' latSpansStale = true, latSpansFor = "";\n'
    + 'function refreshLatSpans(){ state.spanFetches++; latSpansStale = false; latSpansFor = state.base; }\n'
    + extract('async function refreshChart') + '\nreturn { refreshChart };')(
    () => ({ q: state.base + '&exclude=x', live: true, base: state.base }),
    async () => ({ ok: true, json: async () => [{ t: 1 }] }), () => false, () => 0, () => {},
    () => {}, () => {}, gateDoc('latency', false), state);
  await api.refreshChart(true);
  assert.equal(state.spanFetches, 1, 'the first load brings its speedtest times');
  await api.refreshChart();
  await api.refreshChart();
  assert.equal(state.spanFetches, 1, 'the latency poll must not fetch them');
  await api.refreshChart(true);
  assert.equal(state.spanFetches, 2, 'a forced load (a delete, a clear) refetches them');
  state.base = 'mins=60';
  await api.refreshChart();
  assert.equal(state.spanFetches, 3, 'a new window needs its own speedtest times');
});

test('the status poll keeps the speedtest times current', () => {
  assert.match(extract('async function refreshStatus'), /if\(noteSpeedActivity\(s\) && latSpansStale\) refreshLatSpans\(\);/);
});

test('the Data card says the file does not shrink', () => {
  const card = html.slice(html.indexOf('<h3>Stored data</h3>'), html.indexOf('<h3>Backup &amp; restore</h3>'));
  assert.match(card, /<p class="card-foot muted">Deleting data or shortening a window does not make the database file smaller\. The freed space stays in the file, and new data fills it before the file grows again\.<\/p>/);
  assert.match(card, /<p class="card-foot muted">How long each dataset is kept/, 'the retention note stays beside it');
  assert.doesNotMatch(card, /\u2014/, 'no em-dashes in new text');
});

test('the tips say what a test does to the checks, and describe no stripes', () => {
  const chartTip = html.slice(html.indexOf('data-tip="What\'s on this chart:'), html.indexOf('<span class="win-dd" id="latencyWindow"'));
  assert.match(chartTip, /• Shaded bands - rounds where the link failed its checks\. Failed checks during a speedtest start an outage only if they last over 2 minutes or outlast the test\.\n/);
  const dataTip = html.slice(html.indexOf('<span class="dname" id="dnameLatency">'), html.indexOf('id="setRetention"'));
  assert.match(dataTip, /and the record of when speedtests ran, used for the latency chart's 'During a speedtest' hover note\.\nDelete now clears them all\./);
  for (const tip of [chartTip, dataTip]) {
    assert.doesNotMatch(tip, /stripe|striped|solid band/i, 'the chart draws no stripes, so no tip may describe them');
    assert.doesNotMatch(tip, /\u2014/, 'no em-dashes in new text');
  }
  const downTip = html.slice(html.indexOf('Failed rounds in a row before the link is marked DOWN'));
  assert.match(downTip.slice(0, 600), /Rounds taken while a speedtest runs don't count, for at least 2 minutes and at least one round/);
  const degTip = html.slice(html.indexOf('Latency that counts as degraded'));
  assert.match(degTip.slice(0, 400), /Rounds taken while a speedtest runs are skipped: the test itself raises latency\./);
});

// Latency readings wait in memory and are written in batches. The setting for
// how long is an ordinary number field, with one thing the others beside it do
// not have: 0 is one of its values.
test('Save to disk every: 300 by default, 0 is a value, and the bounds are the daemon\'s', () => {
  const entry = html.match(/\['setSaveEvery','save_every_seconds','int',(\d+)\]/);
  assert.ok(entry, 'the FIELDS entry is there');
  assert.equal(entry[1], '300', 'a blank box falls back to the shipping default (defaultSettings in main.go)');
  assert.match(html, /<input type="number" id="setSaveEvery" step="1" min="0" max="3600">/,
    'the box takes 0 and stops at the maximum the store holds to');
  assert.match(script, /if\(s\.max_save_every_seconds\)\{ \$\('setSaveEvery'\)\.max=s\.max_save_every_seconds; \}/,
    'and the maximum comes from the daemon when it sends one');

  const D = driveDeps();
  D.$('setSaveEvery').min = '0'; D.$('setSaveEvery').max = '3600';
  D.setFields({ latency_enabled: true, save_every_seconds: 30 });
  assert.equal(D.settingsBody().save_every_seconds, 30);
  D.$('setSaveEvery').value = '0';
  assert.equal(D.settingsBody().save_every_seconds, 0, 'a typed 0 is posted as 0: it means every round is written at once');
  D.$('setSaveEvery').value = '';
  assert.equal(D.settingsBody().save_every_seconds, 300, 'a blank box posts the default');
  // A daemon that saved 0 sends 0, and the box shows it.
  D.setFields({ latency_enabled: true, save_every_seconds: 0 });
  assert.equal(String(D.$('setSaveEvery').value), '0');
  assert.equal(D.settingsBody().save_every_seconds, 0);
  // Greyed, a number the box refuses is replaced by what it was loaded with.
  D.setFields({ latency_enabled: false, save_every_seconds: 45 });
  D.$('setSaveEvery').value = '9999'; D.$('setSaveEvery').disabled = true;
  assert.equal(D.settingsBody().save_every_seconds, 45);
});

// Labels on the Latency tab stay on one line, and this one is wider than any
// of them. On one line the row needs more room than a column has in a window
// of 901 to 977px, or 601 to 683px, and its box stood out of line with the
// others and ran past the window's edge. The Ookla tab's labels wrap for the
// same reason.
test('Save to disk every wraps where its column is too narrow for it', () => {
  assert.match(html, /\.tabpane\[data-tab="latency"\] \.lbl\{white-space:nowrap;\}/,
    'the labels of the Latency tab stay on one line');
  assert.match(html, /\.tabpane\[data-tab="latency"\] \.srow:has\(#setSaveEvery\) \.lbl\{white-space:normal;\}/,
    'and the widest of them wraps, or its box is pushed out of line');
  const row = html.slice(html.indexOf('<label class="srow"><span class="lbl">Save to disk every'));
  assert.match(row.slice(0, row.indexOf('</label>')), /id="setSaveEvery"/,
    'the rule finds the row by the box inside it');
});

test('Save to disk every greys with latency probing, like the rest of the round\'s settings', () => {
  assert.match(extract('function syncLatencyDeps'),
    /\['setLatency','setDown','setUp','setTimeout','setSaveEvery','setIPv6','setDNSProbe'\]\.forEach/);
});

test('the Save to disk every tip says what a crash costs and what it never costs', () => {
  const row = html.slice(html.indexOf('Save to disk every'), html.indexOf('id="setSaveEvery"'));
  const tip = (row.match(/data-tip="([^"]*)"/) || [, ''])[1];
  assert.match(tip, /A crash or a power cut can lose up to this many seconds of latency readings\./);
  assert.match(tip, /Outage records are never delayed\./);
  assert.match(tip, /A normal stop or restart writes what is waiting\./);
  assert.match(tip, /• 0 = write every round at once\./);
  assert.match(tip, /• 300 \(5 minutes\) by default, 3600 \(an hour\) at most\./);
  assert.doesNotMatch(tip, /—/, 'no em-dashes in new text');
});

// --- the Data tab's Keep for boxes --------------------------------------------
// The three boxes count days and the daemon keeps seconds. They used to round
// the stored seconds to whole days, so a window under 12 hours - from a
// -retain* flag, a POST in seconds or a restored config - showed as 0, the
// figure the card says means keep forever, and a 36h window showed as 2. And
// the reader handed back the stored seconds whenever the typed number matched
// the one on screen, so typing 0 over that 0 saved the old window instead of
// forever: 3600s showed 0, a typed 0 sent 3600, and only a typed 1 got through.
test('a retention window is shown as it is, and a typed 0 always means keep forever', () => {
  // [stored seconds, what the box shows, the line under it]
  const cases = [
    [0, 0, ''],
    [3600, 0.04167, '= 1h'],
    [43200, 0.5, '= 12h'],
    [86400, 1, ''],
    [129600, 1.5, '= 1d 12h'],
    [2592000, 30, ''],
    [315360000, 3650, ''],
  ];
  // What Save sends first - the reported half of it - then what the page shows.
  for (const [sec, shown] of cases) {
    const id = 'keep' + sec;
    SF.setField(id, 'day', sec);
    assert.equal(SF.getField(id, 'day'), sec, `${sec}s: an untouched box saves exactly what is stored`);
    els[id].value = '0';
    assert.equal(SF.getField(id, 'day'), 0, `${sec}s: a typed 0 is keep forever`);
    els[id].value = '1';
    assert.equal(SF.getField(id, 'day'), 86400, `${sec}s: a typed 1 is one day`);
    SF.setField(id, 'day', sec);
    assert.equal(els[id].value, shown, `${sec}s shows as ${shown}`);
  }
  for (const [sec, , line] of cases) {
    const note = els['keep' + sec + 'Exact'] || {};
    assert.equal(note.textContent, line, `${sec}s: the line under the box`);
    assert.equal(note.hidden, line === '', `${sec}s: the line shows only with something to say`);
  }
});

// The same through the whole form: what Save posts is settingsBody, read off
// every FIELDS entry, and that is also what the unsaved-changes check compares.
test('Save posts the stored seconds for an untouched Keep for box, and 0 for a typed 0', () => {
  const D = driveDeps();
  D.setFields({ retention_seconds: 3600, speed_retention_seconds: 129600, downtime_retention_seconds: 0 });
  let b = D.settingsBody();
  assert.equal(b.retention_seconds, 3600);
  assert.equal(b.speed_retention_seconds, 129600);
  assert.equal(b.downtime_retention_seconds, 0);
  const shown = ['setRetention', 'setSpeedRet', 'setDowntime'].map(id => String(D.$(id).value));
  D.$('setRetention').value = '0';
  b = D.settingsBody();
  assert.equal(b.retention_seconds, 0, 'forever, as the card says - the 3600 used to go back instead');
  assert.equal(b.speed_retention_seconds, 129600, 'and the untouched box beside it is left alone');
  assert.deepEqual(shown, ['0.04167', '1.5', '0'], 'and the boxes showed the hour, the day and a half, and forever');
});

// Five decimals are enough for any whole number of seconds (a hundred-thousandth
// of a day is 0.864s), so the figure in the box IS the stored window: typing it
// back means the same thing, and no two windows share a figure. That is the
// property the old display lacked - 0 stood for everything under 12 hours and
// for forever at once.
test('every whole second survives the Keep for box, and only forever reads as 0', () => {
  const check = s => {
    const shown = String(SF.daysShown(s)), back = Math.round(Number(shown) * 86400);
    if (back !== s) assert.fail(`${s}s shows as ${shown}, which saves as ${back}s`);
    if (s > 0 && Number(shown) === 0) assert.fail(`${s}s shows as 0, which the card says is keep forever`);
    if (!/^\d+(\.\d{1,5})?$/.test(shown)) assert.fail(`${s}s shows as "${shown}": five decimals at most, no exponent`);
  };
  for (let s = 0; s <= 2 * 86400; s++) check(s);                   // every second of the first two days
  for (let s = 0; s <= 315360000; s += 9973) check(s);             // across the whole ten years
  for (let s = 315360000 - 86400; s <= 315360000; s++) check(s);   // and every second of the last day
  // The fewest decimals that do it, so a plain window reads plainly.
  assert.equal(SF.daysShown(21600), 0.25);
  assert.equal(SF.daysShown(10800), 0.125);
  assert.equal(SF.daysShown(365 * 86400 + 21600), 365.25);
  assert.equal(SF.daysShown(1), 0.00001);
});

test('a typed fraction of a day saves to the second, and a number above 0 never rounds to forever', () => {
  SF.setField('frac', 'day', 30 * 86400);
  const typed = v => { els.frac.value = v; return SF.getField('frac', 'day'); };
  assert.equal(typed('0.5'), 43200);
  assert.equal(typed('1.5'), 129600);
  assert.equal(typed('0.04167'), 3600, 'the five-place figure for an hour is an hour');
  assert.equal(typed('0.0417'), 3603, 'a coarser one is what it says, to the second - and the line under the box shows it');
  assert.equal(typed('1e2'), 100 * 86400, 'scientific notation is a value, not its mantissa');
  assert.equal(typed('0.000001'), 1,
    'a tenth of a second is kept as one second: 0 is keep forever, and nobody typed 0');
  assert.equal(typed('0'), 0);
  assert.equal(typed('30'), 30 * 86400, 'the figure on screen, typed again');
  assert.equal(typed(''), 0, 'still 0 - which is why an empty box is refused before Save reads it');
});

test('the line under a retention box says the exact length Save would keep, as it is typed', () => {
  SF.setField('live', 'day', 3600);
  const note = els.liveExact;
  assert.equal(note.textContent, '= 1h');
  const type = v => { els.live.value = v; SF.syncDayBox('live'); return note.hidden ? '' : note.textContent; };
  assert.equal(type('1.5'), '= 1d 12h');
  assert.equal(type('2'), '', 'whole days need no gloss');
  assert.equal(note.textContent, '', 'and the text goes with the line: the box names it as its description');
  assert.equal(type('0'), '', 'nor does forever');
  assert.equal(type('0.04167'), '= 1h', 'back to the figure it loaded with, and so to the stored hour');
  assert.equal(type('0.0417'), '= 1h 3s', 'a figure that is not quite an hour says so');
  assert.equal(type('-1'), '', 'a negative window is the box’s to refuse, not the line’s to describe');
  // Past the max the browser calls the box invalid (rangeOverflow) and Save
  // stops on it with its own message; the stub box judges nothing until told.
  els.live.validity = { valid: false };
  assert.equal(type('3650.5'), '', 'nor is a window above the ten years the box stops at');
  delete els.live.validity;
  assert.equal(type('3650.5'), '= 3650d 12h', 'the same figure described, once the box accepts it');
  // fmtExact drops nothing and stops at days, to agree with a box that counts
  // them: fmtDur keeps two units and would call 30.5 days "1mo 0d".
  for (const [s, want] of [[0, '0s'], [1, '1s'], [60, '1m'], [3600, '1h'], [90061, '1d 1h 1m 1s'],
    [129600, '1d 12h'], [2635200, '30d 12h'], [315359999, '3649d 23h 59m 59s']])
    assert.equal(SF.fmtExact(s), want, `fmtExact(${s})`);
});

// The stock box holds five characters; 0.04167 showed as 0.0416 in it, the
// last digit cut off.
test('a retention box grows to show a long figure whole, and the card makes room for it', () => {
  SF.setField('wide', 'day', 3600);
  assert.equal(els.wide.style.width, 'calc(7ch + 13px)', '0.04167');
  SF.setField('wide', 'day', 315359999);
  assert.equal(els.wide.style.width, 'calc(10ch + 13px)', '3649.99999');
  SF.setField('wide', 'day', 365 * 86400);
  assert.equal(els.wide.style.width, '', 'back to the stylesheet’s width');
  els.wide.value = '1.00000000000001'; SF.syncDayBox('wide');
  assert.equal(els.wide.style.width, 'calc(10ch + 13px)', 'no wider than the longest figure the page writes itself');
  // On wide screens the Stored data card is capped at 320px and the stock table
  // fills it; a wider box has to widen the card, not overlap the Delete buttons.
  // The box clips its own overflow, which would otherwise let the table count
  // it as zero wide.
  const wide = html.slice(html.indexOf('@media(min-width:980px){'));
  const block = wide.slice(0, wide.indexOf('\n  }'));
  assert.match(block, /fit-content\(320px\)/, 'the block that caps the card');
  assert.match(block, /\.dtable \.ctl:has\(>input\[type=number\]\)\{min-width:max-content;\}/);
  assert.match(block, /\.dtable \.btn\.danger\{white-space:nowrap;\}/);
});

// A phone has no room for a widened box and its Delete button on one line. At a
// 320px screen 3649.99999 ran 37px under the button, 49px in a touch screen's
// 16px text, where a stock box leaves it 9px, and in touch text it still did at
// 360px. So a widened box marks its row, and from 600px down the marked row puts
// the button on the line under the box, beside the exact line where subgrid is
// supported and above it where it is not. How that lays
// out was measured in Chromium; this holds the two halves together - the mark,
// and the rules it switches on. The two rules that move the button sit outside
// the @supports for subgrid: an engine with :has() and no subgrid (Safari 15.4
// to 15.8, Chrome 105 to 116) draws the widened box all the same, and while
// every rule was behind that @supports it kept the one-line row: with the
// subgrid rules turned off, Chromium ran 3649.99999 under the button by the
// same 37px (49px) at 320px.
test('on a phone a widened retention box moves its Delete button to the line under it', () => {
  const on = new Set();
  const row = { classList: { toggle: (c, yes) => { if (yes) on.add(c); else on.delete(c); } } };
  els.phone = { style: {}, closest: sel => (sel === '.drow' ? row : null) };
  SF.setField('phone', 'day', 3600);
  assert.ok(on.has('long'), '0.04167 widens its box, and marks the row');
  SF.setField('phone', 'day', 315359999);
  assert.ok(on.has('long'), '3649.99999');
  SF.setField('phone', 'day', 43200);
  assert.ok(!on.has('long'), '0.5 fits the stock box, and its row keeps one line');
  SF.setField('phone', 'day', 315360000);
  assert.ok(!on.has('long'), 'a whole number of days never marks a row: 3650 is four characters');
  els.phone.value = '0.0416'; SF.syncDayBox('phone');
  assert.ok(on.has('long'), 'the mark follows the typing');
  els.phone.value = '0.041'; SF.syncDayBox('phone');
  assert.ok(!on.has('long'), 'both ways');
  // Each real box sits in the row the mark goes on.
  for (const id of ['setRetention', 'setSpeedRet', 'setDowntime']) {
    const at = html.indexOf('<input type="number" id="' + id + '"');
    const rowAt = html.lastIndexOf('<div class="drow">', at);
    assert.ok(rowAt > 0 && !html.slice(rowAt, at).includes('</div>'), id + ' is inside a .drow');
  }
  const at = html.lastIndexOf('@media (max-width:600px){', html.indexOf('.dtable .drow.long{display:grid;'));
  assert.ok(at > 0, 'a phone-width block for the marked row');
  const block = html.slice(at, html.indexOf('\n  }', at));
  const sub = block.indexOf('@supports (grid-template-columns:subgrid){');
  assert.ok(sub > 0, 'with the subgrid rules in it');
  // What every engine gets: the rules ahead of any @supports.
  const every = block.slice(0, sub);
  assert.doesNotMatch(every, /@supports/, 'nothing ahead of the subgrid rules waits on a feature');
  assert.match(every, /\.dtable \.drow\.long>\.ctl\{grid-column:2\/-1;\}/,
    'the box gets the button’s column as well, subgrid or not');
  assert.match(every, /\.dtable \.drow\.long>\.btn\.danger\{grid-column:3;\}/,
    'and the button keeps to its own, so it drops to the line under the box, subgrid or not');
  const subgrid = block.slice(sub);
  assert.match(subgrid, /\.dtable \.drow\.long\{display:grid;grid-column:1\/-1;grid-template-columns:subgrid;/,
    'with subgrid the row lays out on the table’s own three columns');
  assert.match(subgrid, /\.dtable \.drow\.long>\.dexact\{grid-area:2\/2;/, 'the exact line stays under the box');
  assert.match(subgrid, /\.dtable \.drow\.long>\.btn\.danger\{grid-area:2\/3;/, 'and the button moves down beside it');
});

test('the Keep for boxes take fractions, stop at the daemon’s ten years, and name their exact line', () => {
  for (const id of ['setRetention', 'setSpeedRet', 'setDowntime']) {
    const tag = (html.match(new RegExp('<input type="number" id="' + id + '"[^>]*>')) || [''])[0];
    assert.ok(tag, id);
    // A step of 1 would make the browser call an untouched 0.04167 a
    // stepMismatch, and the save gate would refuse the whole drawer over it.
    assert.match(tag, /\sstep="any"[\s>]/, id + ': a stored window that is not whole days must pass the box’s own step');
    assert.match(tag, /\smin="0"[\s>]/, id);
    // settings.MaxDuration, ten years of 365 days; the Go side holds the two
    // together (TestRetentionBoxesStopWhereTheDaemonClamps).
    assert.match(tag, /\smax="3650"[\s>]/, id + ': refused at Save, not cut by the daemon without a word');
    assert.match(tag, new RegExp('\\saria-describedby="' + id + 'Exact"[\\s>]'), id);
    assert.ok(html.includes('<span class="dexact" id="' + id + 'Exact" hidden></span>'),
      id + ': its exact line is there, hidden until it has something to say');
  }
  assert.match(script, /FIELDS\.forEach\(\(\[id,,kind\]\)=>\{ if\(kind==='day'\) \$\(id\)\.addEventListener\('input', \(\)=>syncDayBox\(id\)\); \}\);/,
    'the line follows the typing');
  const foot = html.slice(html.indexOf('<p class="card-foot muted">How long each dataset is kept'));
  assert.match(foot.slice(0, foot.indexOf('</p>')),
    /pruned, in days: 0\.5 is 12 hours, and 3650 \(10 years\) is the most\. <b>0 = keep forever\.<\/b>/,
    'the card says what the boxes take');
  assert.doesNotMatch(foot.slice(0, foot.indexOf('</p>')), /—/, 'no em-dashes in new text');
});
