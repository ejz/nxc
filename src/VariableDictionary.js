import Type from './types/Type.js';

export default class VariableDictionary {
    constructor() {
        this.dictionary = Object.create(null);
    }

    names() {
        return Object.keys(this.dictionary);
    }

    add(name, token) {
        let ref = this.dictionary[name] = {
            name,
            type: Type.Unassigned,
            tokens: [token],
        };
        return ref;
    }

    bind(name, token) {
        let ref = this.dictionary[name];
        ref.tokens.push(token);
    }

    exists(name) {
        return this.dictionary[name] !== undefined;
    }

    rename(oldName, newName) {
        let ref = this.dictionary[oldName];
        delete this.dictionary[oldName];
        this.dictionary[newName] = ref;
        ref.name = newName;
        console.log(ref.tokens);
        ref.tokens = ref.tokens.map((token) => {
            console.log({newName});
            let newToken = token.grammar.tokenizeIdentifier(newName);
            console.log(newToken.toString(), token.toString());
            console.log(token.parent.toString());
            token.replace(newToken);
            console.log(newToken.parent.toString());
            return newToken;
        });
    }

    generate(prefix = '', isOkay = null, i = 0, inc = 1) {
        while (true) {
            let name = [prefix, i].join('_');
            if (!this.exists(name) && (isOkay === null || isOkay(name))) {
                return name;
            }
            i += inc;
        }
    }
}
