import Token from './Token.js';
import InternalError from '../errors/InternalError.js';
import NotDeclaredVariableError from '../errors/NotDeclaredVariableError.js';

const isArray = Array.isArray;
const toArray = (a) => isArray(a) ? a : [a];

export default class AssemblerStatement extends Token {
    handleExecutable(executable) {
        let localOffset = 0;
        return this.getBuffers(executable).map(({buffer, onFinishBlock}) => {
            executable.addCodeBuffer(buffer);
            let localSize = buffer.length;
            let localOffsetFix = localOffset;
            localOffset += localSize;
            return (opts) => onFinishBlock?.({
                ...opts,
                localSize,
                localOffset: localOffsetFix,
            });
        });
    }

    getBuffers(executable) {
        let child = this.getChild();
        let asmArgs = child.find('AssemblerArgument');
        let varDictChain = null;
        asmArgs = asmArgs.map((asmArg) => {
            let child = asmArg.getChild();
            if (!child.is('AssemblerExternalReference')) {
                return asmArg;
            }
            let key, name = child.toString().slice(1);
            [name, key = null] = name.split('.');
            varDictChain ??= this.getContainer(false).getVariableDictionaryChain();
            let varRef = varDictChain.get(name);
            if (varRef === null) {
                throw new NotDeclaredVariableError(name);
            }
            return this.resolveAssemblerExternalReference(executable, varRef, key);
        });
        let getAlias = (...args) => this.getAlias(executable, ...args);
        let searchScheme = (scheme) => this.searchScheme(executable, asmArgs, scheme);
        let getBuffers = (scheme, args) => executable.arch.getBuffers(scheme, args, asmArgs);
        if (child.is('AssemblerOperation')) {
            let operationName = child.findOne('AssemblerOperationName');
            operationName = operationName.toString();
            let result = searchScheme(operationName);
            let [scheme = null, args] = result ?? [];
            if (scheme === null || scheme.alias === undefined) {
                throw new InternalError;
            }
            return getAlias(scheme.alias, args);
        }
        if (!child.is('AssemblerInstruction')) {
            throw new InternalError;
        }
        let instructionName = child.findOne('AssemblerInstructionName');
        instructionName = instructionName.toRawString();
        let operandSize = child.findOne('AssemblerInstructionOperandSize');
        operandSize = operandSize === null ? null : operandSize.toRawString().slice(1);
        if (operandSize === null) {
            let result = searchScheme(instructionName);
            let [scheme = null, args] = result ?? [];
            if (scheme !== null) {
                if (scheme.alias !== undefined) {
                    return getAlias(scheme.alias, args);
                }
                return getBuffers(scheme, args);
            }
        }
        let operandSizes = executable.arch.opsizes;
        operandSizes = toArray(operandSize ?? operandSizes);
        let possible = operandSizes.map((operandSize) => [instructionName, operandSize].join('.'));
        let found = possible.map((instruction) => {
            return searchScheme(instruction);
        });
        found = found.filter((scheme) => scheme !== null);
        if (found.length !== 1) {
            throw new InternalError;
        }
        let [[scheme, args]] = found;
        return getBuffers(scheme, args);
    }

    searchScheme(executable, asmArgs, searchKey) {
        let len = asmArgs.length;
        let schemes = executable.arch.isa[searchKey];
        let everyClosure = (resolveResults) => (schemeArg, i) => {
            let resolver = executable.arch.resolver[schemeArg];
            if (resolver === undefined) {
                throw new InternalError;
            }
            [resolver] = resolver;
            let resolveResult = resolver(asmArgs[i]);
            if (resolveResult === null) {
                return false;
            }
            resolveResults.push(resolveResult);
            return true;
        };
        for (let scheme of toArray(schemes ?? [])) {
            let schemeArgs = scheme.args;
            if (!isArray(schemeArgs)) {
                if (schemeArgs === len) {
                    return [scheme, asmArgs];
                }
                continue;
            }
            if (schemeArgs.length !== len) {
                continue;
            }
            let resolveResults = [];
            if (!schemeArgs.every(everyClosure(resolveResults))) {
                continue;
            }
            return [scheme, resolveResults];
        }
        return null;
    }

    getAlias(executable, ins, myArgs) {
        ins = typeof ins === 'function' ? ins(myArgs) : ins;
        return [].concat(...toArray(ins).map((ins) => {
            let asmStatement = this.grammar.tokenizeAssemblerStatement(ins);
            asmStatement.find('AssemblerReference').forEach((ref) => {
                let i = ref.toString().slice(1);
                let arg = myArgs[i];
                if (arg === undefined) {
                    throw new InternalError;
                }
                arg = arg.clone();
                ref.parent.replace(arg);
            });
            return asmStatement.getBuffers(executable);
        }));
    }

    resolveAssemblerExternalReference(executable, varRef, key) {
        if (varRef.type !== Type.StaticString) {
            throw new ResolveExternalReferenceError;
        }
        if (['len', 'length'].includes(key)) {
            return this.grammar.tokenizeAssemblerArgument(varRef.value.length.toString());
        }
        if (['ref', 'reference'].includes(key)) {
            // varRef.value.length.toString()
            // let code = this.grammar.tokenizeAssemblerArgument();
            let asmArg = this.grammar.tokenizeAssemblerArgument('0');
            asmArg.onFinalizeExecutable = 
            asmArg.registerCallback();
            // executable.addDataBuffer(Buffer.from(varRef.value));
            return asmArg;
        }
        throw new ResolveExternalReferenceError;
    }
}
