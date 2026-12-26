import Token from './Token.js';
import VariableDictionary from '../VariableDictionary.js';

export default class RegularBlock extends Token {
    constructor(...args) {
        super(...args);
        this.variableDictionary = new VariableDictionary;
    }

    newStatement(token, idx) {
        let code = token.toString();
        token = this.grammar.tokenizeStatement(code);
        token.parent = this;
        this.children.splice(idx, 0, token);
        return token;
    }
}
