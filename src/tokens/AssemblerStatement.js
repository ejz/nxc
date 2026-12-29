import Token from './Token.js';
import InternalError from '../errors/InternalError.js';
import NotDeclaredVariableError from '../errors/NotDeclaredVariableError.js';

const isArray = Array.isArray;
const toArray = (a) => isArray(a) ? a : [a];

export default class AssemblerStatement extends Token {
    handleExecutable(executable) {
        let localOffset = 0;
        return this.getBuffers(executable).map((arg) => {
            let [buf, cb] = toArray(arg);
            executable.addCodeBuffer(buf);
            let localSize = buf.length;
            let localOffsetFix = localOffset;
            localOffset += localSize;
            return (opts) => cb?.({
                ...opts,
                localSize,
                localOffset: localOffsetFix,
            });
        });
    }

    getBuffers(executable) {
        let child = this.getChild();
        let asmArgs = child.find('AssemblerArgument');
        asmArgs = asmArgs.map((asmArg) => {
            let child = asmArg.getChild();
            if (!child.is('AssemblerExternalReference')) {
                return asmArg;
            }
            throw new InternalError;
            // let buffers = ;
            // let varDictChain = null;
            // 
            // 
            // // let key, name = child.toString().slice(1);
            // [name, key] = name.split('.');
            // varDictChain ??= this.getContainer(false).getVariableDictionaryChain();
            // let ref = varDictChain.get(name);
            // if (ref === null) {
            //     throw new NotDeclaredVariableError(name);
            // }
            // output.offset = executable.dataSegment.reduce((a, c) => a + c.length, 0);
            // executable.dataSegment.push(Buffer.from(output.value));
            // return this.grammar.tokenizeAssemblerArgument('0x800000a5');
        });
        let getScheme = (ins) => this.getScheme(executable, ins, asmArgs);
        let getAlias = (ins) => this.getAlias(executable, ins, asmArgs);
        if (child.is('AssemblerOperation')) {
            let operationName = child.findOne('AssemblerOperationName');
            operationName = operationName.toString();
            let scheme = getScheme(operationName);
            if (scheme === undefined || scheme.alias === undefined) {
                throw new InternalError;
            }
            return getAlias(scheme.alias);
        }
        if (!child.is('AssemblerInstruction')) {
            throw new InternalError;
        }
        let instructionName = child.findOne('AssemblerInstructionName');
        instructionName = instructionName.toRawString();
        let operandSize = child.findOne('AssemblerInstructionOperandSize');
        operandSize = operandSize === null ? null : operandSize.toRawString().slice(1);
        if (operandSize === null) {
            let scheme = getScheme(instructionName);
            if (scheme !== undefined) {
                if (scheme.alias !== undefined) {
                    return getAlias(scheme.alias);
                }
                return executable.arch.getBuffers(scheme, asmArgs);
            }
        }
        let operandSizes = executable.arch.opsizes;
        operandSizes = toArray(operandSize ?? operandSizes);
        let possible = operandSizes.map((operandSize) => [instructionName, operandSize].join('.'));
        let schemes = possible.map((instruction) => {
            return getScheme(instruction);
        });
        schemes = schemes.filter((scheme) => scheme !== undefined);
        if (schemes.length !== 1) {
            throw new InternalError;
        }
        let [scheme] = schemes;
        return executable.arch.getBuffers(scheme, asmArgs);
    }

    getScheme(executable, searchKey, asmArgs) {
        let schemes = executable.arch.isa[searchKey];
        return toArray(schemes ?? []).find((scheme) => {
            let schemeArgs = scheme.args;
            let len = asmArgs.length;
            if (!isArray(schemeArgs)) {
                return schemeArgs === len;
            }
            if (schemeArgs.length !== len) {
                return false;
            }
            return schemeArgs.every((schemeArg, i) => {
                let resolver = executable.arch.resolver[schemeArg];
                if (resolver === undefined) {
                    return false;
                }
                [resolver] = resolver;
                return resolver(asmArgs[i]);
            });
        });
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
}
