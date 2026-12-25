import assert from 'node:assert/strict';
import { cleanCode, cleanUrl, DEFAULTS, dropIndex, findJs, hostOf, metaOf, move, newer, parseConfig } from './lib.js';

assert.equal(cleanUrl(' iidx.in '), 'https://iidx.in');
assert.equal(cleanUrl('https://a.com/b?c=1#d'), 'https://a.com/b?c=1#d');
for (const bad of ['', 'abc', 'http://a.com', 'javascript:alert(1)', 'file:///a.b', 'https://a .com']) assert.equal(cleanUrl(bad), null, bad);

assert.equal(cleanCode('javascript:alert(%22a%20b%22)'), 'alert("a b")');
assert.equal(cleanCode('javascript:x=5%2'), 'x=5%2');
assert.equal(cleanCode(' a("%20") '), 'a("%20")');

assert.equal(hostOf('https://IIDX.in?x'), 'iidx.in');
assert.equal(metaOf('https://iidx.in/howto').selfInset, true);
assert.deepEqual(metaOf('https://example.com'), {});

assert.equal(parseConfig(null), DEFAULTS);
assert.equal(parseConfig('{깨짐'), DEFAULTS);
assert.equal(parseConfig('{"sites":[],"scripts":[]}'), DEFAULTS);
assert.deepEqual(parseConfig(JSON.stringify(DEFAULTS)), DEFAULTS);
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
