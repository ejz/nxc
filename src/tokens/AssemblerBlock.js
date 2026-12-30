import Token from './Token.js';
import InvalidLabelNameError from '../errors/InvalidLabelNameError.js';

export default class AssemblerBlock extends Token {
    getBuffers(executable) {
        let labels = Object.create(null);
        let localOffset = 0;
        return this.getChildren().map((statement) => {
            let child = statement.getChild();
            if (child.is('AssemblerLabelStatement')) {
                let label = child.findOne('AssemblerLabelName');
                let name = label.toString();
                if (labels[name] !== undefined) {
                    throw new InvalidLabelNameError;
                }
                labels[name] = localOffset;
                return [];
            }
            return statement.getBuffers(executable).map((ref) => {
                let onFinish = ref.onFinish;
                let localOffsetFix = localOffset;
                ref.onFinish = (opts) => onFinish?.({
                    ...opts,
                    localOffset: localOffsetFix,
                    labels,
                });
                localOffset += ref.buffer.length;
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
