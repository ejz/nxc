import TerminatorAwareToken from './TerminatorAwareToken.js';

export default class VariableDeclaration extends TerminatorAwareToken {
    onlyDeclarator(n) {
        let declarators = this.filter('VariableDeclarator');
        declarators.forEach((declarator, i) => {
            if (i !== n) {
                declarator.remove();
            }
        });
        this.filter('Comma').forEach((comma) => {
            comma.remove();
        });
    }
}
