import Token from './Token.js';
import VariableDictionary from '../VariableDictionary.js';

export default class RegularBlock extends Token {
    constructor(...args) {
        super(...args);
        this.variableDictionary = new VariableDictionary;
    }

    newStatement(code, idx) {
        code = code instanceof Token ? code.toString() : code;
        let token = this.grammar.tokenizeStatement(code);
        token.parent = this;
        this.children.splice(idx, 0, token);
        return token;
    }

    moveStatement(idx, pos = null) {
        let move = this.children.splice(idx, 1, null);
        if (pos !== null) {
            this.children.splice(pos, 0, ...move);
        }
        let filter = (child) => child !== null;
        this.children = this.children.filter(filter);
    }
}
