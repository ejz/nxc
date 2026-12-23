import Lexer from './Lexer.js';
import x86 from './arch/x86.js';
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
        let program = this.grammar.tokenizeProgram(lexer);
        program.modifyProgram();
        program.appendFinalExit(x86);
        let elf = program.toExecutable(x86);
        return elf.toBuffer();
    }

    lint(buffer, lintOptions = null, modifyProgramOptions = null) {
        let lexer = this.getLexer(buffer);
        let program = this.grammar.tokenizeProgram(lexer);
        if (modifyProgramOptions !== null) {
            program.modifyProgram(modifyProgramOptions);
        }
        return program.toString(lintOptions);
    }
}
