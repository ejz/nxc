import Token from './Token.js';
import InternalError from '../errors/InternalError.js';
import NotDeclaredVariableError from '../errors/NotDeclaredVariableError.js';

const isArray = Array.isArray;
const toArray = (a) => isArray(a) ? a : [a];

export default class AssemblerStatement extends Token {
    toBuffer(arch) {
        let child = this.getChild();
        let varDictChain = null;
        let assemblerArguments = child.find('AssemblerArgument');
        assemblerArguments = assemblerArguments.map((assemblerArgument) => {
            let child = assemblerArgument.getChild();
            if (!child.is('AssemblerExternalReference')) {
                return assemblerArgument;
            }
            let key, name = child.toString().slice(1);
            [name, key] = name.split('.');
            varDictChain ??= this.getContainer(false).getVariableDictionaryChain();
            let ref = varDictChain.get(name);
            if (ref === null) {
                throw new NotDeclaredVariableError(name);
            }
            
            output.offset = executable.dataSegment.reduce((a, c) => a + c.length, 0);
            executable.dataSegment.push(Buffer.from(output.value));
            return this.grammar.tokenizeAssemblerArgument('0x800000a5');
        });
        let toBufferChild = (ins) => {
            return this.toBufferChild(arch, ins, assemblerArguments);
        };
        let getScheme = (ins) => {
            return this.getScheme(arch, ins, assemblerArguments);
        };
        if (child.is('AssemblerOperation')) {
            let operationName = child.findOne('AssemblerOperationName');
            operationName = operationName.toString();
            let scheme = getScheme(operationName);
            if (scheme === undefined) {
                throw new InternalError;
            }
            return toBufferChild(scheme.alias);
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
                    return toBufferChild(scheme.alias);
                }
                return arch.toBuffer(scheme, assemblerArguments);
            }
        }
        let operandSizes = arch.opsizes;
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
        return arch.toBuffer(scheme, assemblerArguments);
    }

    getScheme(arch, searchKey, asmArgs) {
        let schemes = arch.isa[searchKey];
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
                let resolver = arch.resolver[schemeArg];
                if (resolver === undefined) {
                    return false;
                }
                [resolver] = resolver;
                return resolver(asmArgs[i]);
            });
        });
    }

    toBufferChild(arch, ins, myArguments) {
        ins = typeof ins === 'function' ? ins(myArguments) : ins;
        return [].concat(...toArray(ins).map((ins) => {
            let asmStatement = this.grammar.tokenize(this.name, ins);
            asmStatement.find('AssemblerReference').forEach((ref) => {
                let i = ref.toString().slice(1);
                let arg = myArguments[i];
                if (arg === undefined) {
                    throw new InternalError;
                }
                arg = arg.clone();
                ref.parent.replace(arg);
            });
            return asmStatement.toBuffer(arch);
        }));
    }
}
