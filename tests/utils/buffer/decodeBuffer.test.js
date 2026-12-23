import tape from 'tape';
import tapePromise from 'tape-promise';

import decodeBuffer from '../../../src/utils/buffer/decodeBuffer.js';
import NonAsciiCharError from '../../../src/errors/NonAsciiCharError.js';

const test = tapePromise.default(tape);

test('decodeBuffer / 1', (t) => {
    t.same(decodeBuffer(Buffer.from('')), [null, '']);
    t.same(decodeBuffer(Buffer.from('foo')), [null, 'foo']);
    t.end();
});

test('decodeBuffer / 2', (t) => {
    t.ok(decodeBuffer(Buffer.from('ё')).shift() instanceof NonAsciiCharError);
    t.ok(decodeBuffer(Buffer.from('ё')).pop() === '');
    t.ok(decodeBuffer(Buffer.from('fooё')).shift() instanceof NonAsciiCharError);
    t.ok(decodeBuffer(Buffer.from('fooё')).pop() === 'foo');
    t.end();
});
