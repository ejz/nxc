import Token from './Token.js';
import InvalidLabelNameError from '../errors/InvalidLabelNameError.js';

export default class AssemblerBlock extends Token {
    getBuffers(executable, offset) {
        let labels = Object.create(null);
        return this.getChildren().map((statement) => {
            let child = statement.getChild();
            if (child.is('AssemblerLabelStatement')) {
                let label = child.findOne('AssemblerLabelName');
                let name = label.toString();
                if (labels[name] !== undefined) {
                    throw new InvalidLabelNameError;
                }
                labels[name] = offset;
                return [];
            }
            return statement.getBuffers(executable).map((ref) => {
                let onFinish = ref.onFinish;
                ref.onFinish = (opts) => onFinish({...opts, labels});
                offset += ref.buffer.length;
                return ref;
            });
        }).flat();
    }

    newAssemblerStatement(code, idx) {
        code = code instanceof Token ? code.toString() : code;
        let token = this.grammar.tokenizeAssemblerStatement(code);
        token.parent = this;
        this.children.splice(idx, 0, token);
        return token;
    }
}
