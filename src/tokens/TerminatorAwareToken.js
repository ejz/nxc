import Token from './Token.js';
import InternalError from '../errors/InternalError.js';

export default class TerminatorAwareToken extends Token {
    normalizeAfterClone() {
        this.normalizeTerminator();
    }

    normalizeTerminator() {
        let terminator = this.findOne('Terminator');
        if (terminator === null) {
            throw new InternalError;
        }
        let newTerminator = this.grammar.tokenize('Terminator', ';');
        terminator.replace(newTerminator);
    }
}
