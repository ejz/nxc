import Type from './types/Type.js';

export default class VariableDictionary {
    constructor() {
        this.dictionary = Object.create(null);
    }

    all() {
        return this.dictionary;
    }

    names() {
        return Object.keys(this.dictionary);
    }

    get(name) {
        let ref = this.dictionary[name];
        return ref;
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
        ref.tokens = ref.tokens.map((token) => {
            let newToken = token.grammar.tokenizeIdentifier(newName);
            token.replace(newToken);
            return newToken;
        });
    }

    mergeWith(varDict) {
        let dictionary = varDict.all();
        for (let name in dictionary) {
            this.dictionary[name] = dictionary[name];
        }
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
