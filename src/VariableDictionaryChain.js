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

    get(name) {
        let varDict = this.findVariableDictionary(name);
        if (varDict === null){
            return null;
        }
        return varDict.get(name);
    }
}
