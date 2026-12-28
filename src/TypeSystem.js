import Type from './types/Type.js';
import UnassignedVariableError from './errors/UnassignedVariableError.js';
import InternalError from './errors/InternalError.js';

export default class TypeSystem {
    static resolve(input, output, executable) {
        console.log({input, output})
        if (input.type === Type.Unassigned) {
            throw new UnassignedVariableError(input.name);
        }
        if (input.type !== Type.LiteralString) {
            throw new InternalError;
        }
        if (![Type.LiteralString, Type.Unassigned].includes(output.type)) {
            throw new InternalError;
        }
        output.type = Type.LiteralString;
        output.value = eval(input.literal.toString());
        output.offset = executable.dataSegment.reduce((a, c) => a + c.length, 0);
        executable.dataSegment.push(Buffer.from(output.value));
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
