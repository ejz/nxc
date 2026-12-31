import Token from './Token.js';

export default class AssemblerArgument extends Token {
    constructor(...args) {
        super(...args);
        this.onFinish = null;
    }
}
