import NonAsciiCharError from '../../errors/NonAsciiCharError.js';

export default function decodeBuffer(buffer) {
    let length = 0;
    let error = null;
    for (let char of buffer) {
        let isAscii = char < 0x80;
        if (!isAscii) {
            error = new NonAsciiCharError;
            break;
        }
        length++;
    }
    let content = buffer.slice(0, length).toString();
    return [error, content];
}
