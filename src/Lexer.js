import LexerError from './errors/LexerError.js';

export default class Lexer {
    constructor(content, position = 0) {
        this.content = content;
        this.position = position;
    }

    get head() {
        return this.content.slice(0, this.position);
    }

    get tail() {
        return this.content.slice(this.position);
    }

    proceed(shift = 1) {
        this.position += shift;
    }

    isEof() {
        return this.content.length === this.position;
    }

    eat(str) {
        let tail = this.tail;
        if (!tail.startsWith(str)) {
            return null;
        }
        this.proceed(str.length);
        return str;
    }

    eatRegex(regex) {
        let tail = this.tail;
        let match = tail.match(regex);
        if (match === null) {
            return null;
        }
        let [m] = match;
        this.proceed(m.length);
        return m;
    }

    error(childError = null) {
        return new LexerError(childError);
    }

    eatCharacter() {
        if (this.isEof()) {
            return null;
        }
        let char = this.tail.slice(0, 1);
        this.proceed();
        return char;
    }

    eatAll() {
        let tail = this.tail;
        this.proceed(tail.length);
        return tail;
    }
}
