import Token from './Token.js';

export default class ValueToken extends Token {
    constructor(...args) {
        super(...args);
        this.value = '';
    }

    finalize(value, ...rest) {
        if (value === null) {
            return super.finalize(null, ...rest);
        }
        this.value = value;
        return super.finalize([], ...rest);
    }

    clone() {
        let token = super.clone();
        token.value = this.value;
        return token;
    }

    toString() {
        let content = this.value;
        return this.wrapString(content);
    }
}

export class StringToken extends ValueToken {
    eat() {
        return this.lexer.eat(this.string);
    }

    get string() {
        return eval(this.name);
    }
}

export class KeywordToken extends ValueToken {
    eat() {
        return this.lexer.eat(this.keyword);
    }

    get keyword() {
        return this.name.slice(1, -1);
    }
}

export class RegexToken extends ValueToken {
    eat() {
        return this.lexer.eatRegex(this.regex);
    }

    get regex() {
        return eval(this.name);
    }
}

export class GreedyToken extends ValueToken {
    eat() {
        return this.lexer.eatCharacter();
    }
}
