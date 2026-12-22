import Lexer from './Lexer.js';
import x86 from './arch/x86.js';
import Elf from './Elf.js';
import Grammar from './Grammar.js';
import decodeBuffer from './utils/buffer/decodeBuffer.js';
import InternalError from './errors/InternalError.js';

export default class Compiler {
    constructor({logger, grammar = new Grammar()}) {
        this.logger = logger;
        this.grammar = grammar;
    }

    getLexer(buffer) {
        let [error, content] = decodeBuffer(buffer);
        let lexer = new Lexer(content);
        if (error !== null) {
            lexer.eatAll();
            throw lexer.error(error);
        }
        return lexer;
    }

    compile(buffer) {
        let lexer = this.getLexer(buffer);
        let programToken = this.grammar.tokenize('Program', lexer);
        this.appendFinalExit(program, x86);
        let elf = new Elf(x86);
        // let statements = programAst.filter('Statement');
        // for (let statement of statements) {
        //     if (statement.parent !== programAst) {
        //         throw new InternalError;
        //     }
        //     let [assemblerBlock = null] = statement.children;
        //     if (assemblerBlock === null || !assemblerBlock.is('AssemblerBlock')) {
        //         throw new InternalError;
        //     }
        //     elf.push(assemblerBlock.toBuffer(x86));
        // }
        return elf.toBuffer();
    }

    appendFinalExit(program, {finalExit}) {
        let code = `asm{${finalExit}}`;
        let statement = this.grammar.tokenize('Statement', code);
        program.addChild(statement);
    }
}
