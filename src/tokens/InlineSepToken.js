import Token from './Token.js';

const isInline = (v) => !v.includes('\r') && !v.includes('\n');

export default class InlineSepToken extends Token {
    validate() {
        return isInline(this.toString());
    }
}
