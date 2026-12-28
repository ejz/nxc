import Token from './Token.js';
import VariableDictionary from '../VariableDictionary.js';
import VariableDictionaryChain from '../VariableDictionaryChain.js';

export default class RegularBlock extends Token {
    constructor(...args) {
        super(...args);
        this.variableDictionary = new VariableDictionary;
    }

    getVariableDictionaryChain() {
        let chain = [this.getVariableDictionary()];
        let ref = this.parent;
        while (ref !== null) {
            let container = ref.getContainer(false);
            chain.push(container.getVariableDictionary());
            ref = container.parent;
        }
        return new VariableDictionaryChain(chain);
    }

    getVariableDictionary() {
        return this.variableDictionary;
    }

    newStatement(code, idx) {
        code = code instanceof Token ? code.toString() : code;
        let token = this.grammar.tokenizeStatement(code);
        token.parent = this;
        this.children.splice(idx, 0, token);
        return token;
    }

    moveStatement(idx, pos = null) {
        if (idx === pos) {
            return;
        }
        let move = this.children.splice(idx, 1, null);
        if (pos !== null) {
            this.children.splice(pos, 0, ...move);
        }
        let filter = (child) => child !== null;
        this.children = this.children.filter(filter);
    }
}
