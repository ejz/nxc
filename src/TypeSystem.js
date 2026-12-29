import Type from './types/Type.js';
import UnassignedVariableError from './errors/UnassignedVariableError.js';
import InternalError from './errors/InternalError.js';

export default class TypeSystem {
    static resolve(input, output, executable) {
        if (input.type === Type.Unassigned) {
            throw new UnassignedVariableError(input.name);
        }
        if (input.type !== Type.StaticString) {
            throw new InternalError;
        }
        if (![Type.StaticString, Type.Unassigned].includes(output.type)) {
            throw new InternalError;
        }
        output.type = Type.StaticString;
        output.value = eval(input.token.toString());
    }
    // if ( === ) {
    // }
    // let resolve = TypeSystem.resolve(argumRef, identRef);
    // console.log({ident,argum});
    // let [term1, op, term2] = statement.getChild().getChild().getChildren();
    // if (op.toString() !== '=') {
    //     throw new InternalError;
    // }
    // console.log(term1, term2);
    // let token = statement.grammar.tokenizeStatement(newAsm('nop'));
    // statement = statement.replace(token);
}
