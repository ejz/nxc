export default class VariableDictionaryChain {
    constructor(chain) {
        this.chain = chain;
    }

    findVariableDictionary(name) {
        let found = this.chain.find((varDict) => {
            return varDict.exists(name);
        });
        return found ?? null;
    }
}
