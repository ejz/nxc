import Token from './Token.js';
import VariableDictionary from '../VariableDictionary.js';

export default class RegularBlock extends Token {
    constructor(...args) {
        super(...args);
        this.variableDictionary = new VariableDictionary;
    }

    newVariableDeclaration(name) {
        let statement = this.grammar.tokenizeStatement('let ' + name);
        this.children.unshift(statement);
    }
}
