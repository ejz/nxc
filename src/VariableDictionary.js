import InternalError from './errors/InternalError.js';

export default class VariableDictionary {
    constructor() {
        this.dictionary = Object.create(null);
    }

    init(name) {
        if (this.exists(name)) {
            throw new InternalError;
        }
        let ref = this.dictionary[name] = {};
        return ref;
    }

    exists(name) {
        return this.dictionary[name] !== undefined;
    }

    generate(prefix = '', i = 0, inc = 1) {
        while (true) {
            let name = [prefix, i].join('_');
            if (!this.exists(name)) {
                return name;
            }
            i += inc;
        }
    }
}
