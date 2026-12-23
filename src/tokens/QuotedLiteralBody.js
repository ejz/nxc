import ValueToken from './ValueToken.js';

export class SingleQuotedLiteralBody extends ValueToken {
    eat() {
        return this.lexer.eatRegex(/^(([^'\\]+|\\r|\\n|\\t|\\'|\\\\|\\)*)(?=')/);
    }
}

export class DoubleQuotedLiteralBody extends ValueToken {
    eat() {
        return this.lexer.eatRegex(/^(([^"\\]+|\\r|\\n|\\t|\\"|\\\\|\\)*)(?=")/);
    }
}
