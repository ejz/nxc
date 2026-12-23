import Token from './Token.js';
import InternalError from '../errors/InternalError.js';

export default class TerminatorAwareToken extends Token {
    clone() {
        let token = super.clone();
        let [terminator = null] = token.filter('Terminator');
        if (terminator === null) {
            throw new InternalError;
        }
        let newTerminator = this.grammar.tokenize('Terminator', ';');
        terminator.replace(newTerminator);
        return token;
    }
}
