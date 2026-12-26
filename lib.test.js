import assert from 'node:assert/strict';
import { cleanCode, cleanUrl, DEFAULTS, dropIndex, findJs, hostOf, metaOf, move, newer, parseConfig, tabFor } from './lib.js';

assert.equal(cleanUrl(' iidx.in '), 'https://iidx.in');
assert.equal(cleanUrl('https://a.com/b?c=1#d'), 'https://a.com/b?c=1#d');
for (const bad of ['', 'abc', 'http://a.com', 'javascript:alert(1)', 'file:///a.b', 'https://a .com']) assert.equal(cleanUrl(bad), null, bad);

assert.equal(cleanCode('javascript:alert(%22a%20b%22)'), 'alert("a b")');
assert.equal(cleanCode('javascript:x=5%2'), 'x=5%2');
assert.equal(cleanCode(' a("%20") '), 'a("%20")');

assert.equal(hostOf('https://IIDX.in?x'), 'iidx.in');
assert.equal(metaOf('https://iidx.in/howto').selfInset, true);
assert.deepEqual(metaOf('https://example.com'), {});
assert.equal(hostOf('https://www.a.com/x'), hostOf('https://a.com'));

assert.equal(tabFor('p.eagate.573.jp', DEFAULTS.sites, 's1', 'https://iidx.in/'), 's4');
assert.equal(tabFor('p.eagate.573.jp', DEFAULTS.sites, 's1', 'https://p.eagate.573.jp/x'), 's1');
assert.equal(tabFor('a.com', DEFAULTS.sites, 's1', 'https://iidx.in/'), undefined);

assert.equal(parseConfig(null), DEFAULTS);
assert.equal(parseConfig('{깨짐'), DEFAULTS);
assert.equal(parseConfig('{"sites":[],"scripts":[]}'), DEFAULTS);
assert.deepEqual(parseConfig(JSON.stringify(DEFAULTS)), DEFAULTS);
const old = (url) => parseConfig(JSON.stringify({ ...DEFAULTS, sites: [{ id: 's4', name: '내 eagate', url }] })).sites[0];
assert.deepEqual(old('https://p.eagate.573.jp/game/2dx/34/index.html'), { id: 's4', name: '내 eagate', url: 'https://p.eagate.573.jp/' });
assert.equal(old('https://p.eagate.573.jp/game/sdvx/vii/index.html').url, 'https://p.eagate.573.jp/game/sdvx/vii/index.html');
assert.equal(parseConfig(JSON.stringify({ ...DEFAULTS, scripts: [] })).scripts.length, 0);

assert.deepEqual(move([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
assert.deepEqual(move([1, 2, 3, 4], 3, 0), [4, 1, 2, 3]);
assert.equal(dropIndex(1, 95, 64, 4), 2);
assert.equal(dropIndex(1, -999, 64, 4), 0);
assert.equal(dropIndex(1, 999, 64, 4), 3);

assert.ok(newer('v1.10.0', '1.9.9') && newer('v2', '1.9.9'));
assert.ok(!newer('v1.0', '1.0.0') && !newer('v1.0.0', '1.0.1'));

for (const q of ['', '"', "it's", 'a\\b', '(★12)', '${x}`']) new Function(findJs(q, 1));
console.log('ok');
