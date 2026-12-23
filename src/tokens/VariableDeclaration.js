import TerminatorAwareToken from './TerminatorAwareToken.js';

export default class VariableDeclaration extends TerminatorAwareToken {
    onlyDeclarator(n) {
        let declarators = this.find('VariableDeclarator');
        declarators.forEach((declarator, i) => {
            if (i !== n) {
                declarator.remove();
            }
        });
        this.find('Comma').forEach((comma) => {
            comma.remove();
        });
    }
}
