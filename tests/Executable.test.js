import tape from 'tape';
import tapePromise from 'tape-promise';

import Executable from '../src/Executable.js';

const test = tapePromise.default(tape);

test('Executable / 1', (t) => {
    let executable = new Executable;
    executable.addCodeBuffer(Buffer.from('foo'));
    let buffer = executable.toBuffer();
    t.equal(buffer.slice(1, 4).toString(), 'ELF');
    t.equal(buffer.slice(0x80).toString(), 'foo');
    t.end();
});
