import Token from './Token.js';
import VariableDictionary from '../VariableDictionary.js';

export default class RegularBlock extends Token {
    constructor(...args) {
        super(...args);
        this.variableDictionary = new VariableDictionary;
    }

    newVariableDeclaration(name) {
        let isRegularBlock = this.is('RegularBlock');
        let statement = this.grammar.tokenizeStatement(['let', name].join(' '));
        statement.findOne('VariableDeclaration').normalizeTerminator();
        this.children.splice(isRegularBlock ? 1 : 0, 0, statement);
    }
}
