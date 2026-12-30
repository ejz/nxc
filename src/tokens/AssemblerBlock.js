import Token from './Token.js';
import InvalidLabelNameError from '../errors/InvalidLabelNameError.js';

export default class AssemblerBlock extends Token {
    handleExecutable(executable) {
        let labels = Object.create(null);
        let blockOffset = executable.codeOffset;
        let statementOffset = 0;
        let callbacks = [];
        this.getChildren().forEach((statement) => {
            let child = statement.getChild();
            if (child.is('AssemblerLabelStatement')) {
                let label = child.findOne('AssemblerLabelName');
                let name = label.toString();
                if (labels[name] !== undefined) {
                    throw new InvalidLabelNameError;
                }
                labels[name] = {blockOffset, statementOffset};
                return;
            }
            let statementOffsetFix = statementOffset;
            statement.handleExecutable(executable).forEach((onFinishBlock) => {
                callbacks.push(() => onFinishBlock({executable, labels, blockOffset, statementOffset: statementOffsetFix}));
            });
            statementOffset = executable.codeOffset - blockOffset;
        });
        callbacks.forEach((callback) => {
            callback();
        });
    }

    newAssemblerStatement(code, idx) {
        code = code instanceof Token ? code.toString() : code;
        let token = this.grammar.tokenizeAssemblerStatement(code);
        token.parent = this;
        this.children.splice(idx, 0, token);
        return token;
    }
}
