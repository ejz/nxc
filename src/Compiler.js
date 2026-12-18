// import Program from './tokens/Program.js';
// import AssemblerBlock from './tokens/AssemblerBlock.js';
// import RegularBlock from './tokens/RegularBlock.js';
// import EmptyStatement from './tokens/EmptyStatement.js';
import Lexer from './Lexer.js';
import VariableDictionary from './VariableDictionary.js';
import x86 from './arch/x86.js';
import Elf from './Elf.js';
import Grammar from './Grammar.js';
import decodeBuffer from './utils/decodeBuffer.js';
import InternalError from './errors/InternalError.js';

export default class Compiler {
    constructor({logger}) {
        this.logger = logger;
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

    getGrammar() {
        return new Grammar();
    }

    #getProgram(lexer, {
        treeShake = true,
        doAll = false,
        doRemoveEmptyStatement = doAll,
        doRemoveAssemblerEmptyStatement = doAll,
        doUnwrapRegularBlock = doAll,
        doVariableDeclaration = doAll,
    }) {
        let grammar = this.getGrammar();
        let programAst = grammar.tokenize('Program', lexer);
        if (programAst === null || !lexer.isEof()) {
            throw lexer.error();
        }
        if (treeShake) {
            programAst = grammar.treeShake(programAst);
        }
        if (doRemoveEmptyStatement) {
            programAst.filter('EmptyStatement').forEach((token) => {
                token.parent.remove();
            });
        }
        if (doRemoveAssemblerEmptyStatement) {
            programAst.filter('AssemblerEmptyStatement').forEach((token) => {
                token.parent.remove();
            });
        }
        if (doVariableDeclaration) {
            let declarations = programAst.filter('VariableDeclaration');
            for (let declaration of declarations.slice()) {
                let declarators = declaration.filter('VariableDeclarator').slice(1);
                for (let declarator of declarators) {
                    let newDeclaration = declaration.clone();
                    declaration.insertAfter(newDeclaration);
                }

                // for (let declarator of declarators) {
                //     declarator.remove();
                //     let newDeclaration = declaration.clone();
                // }
                // declaration.filter('VariableDeclarator').forEach((declarator) => {
                //     let variable = declarator.toString();
                //     console.log(variable);
                // });
            }
            // .forEach((declaration) => {
            //     let parent = declaration.closest('Program,RegularBlock');
            //     if (parent === null) {
            //         throw new InternalError;
            //     }
            // });
        }
        if (doUnwrapRegularBlock) {
            programAst.filter('RegularBlock').forEach((token) => {
                token.children = token.children.slice(1, -1);
                token.unwrap();
            });
        }
        return {programAst};
    }

    lint(buffer, normalizeOpts = {}) {
        let lexer = this.getLexer(buffer);
        let {programAst} = this.#getProgram(lexer, normalizeOpts);
        return programAst.toString();
    }

    compile(buffer, {doAll = true, ...rest} = {}) {
        let lexer = this.getLexer(buffer);
        let {programAst} = this.#getProgram(lexer, {doAll, ...rest});
        this.appendFinalExit(programAst, x86);
        let elf = new Elf(x86);
        let statements = programAst.filter('Statement');
        for (let statement of statements) {
            if (statement.parent !== programAst) {
                throw new InternalError;
            }
            let [assemblerBlock = null] = statement.children;
            if (assemblerBlock === null || !assemblerBlock.is('AssemblerBlock')) {
                throw new InternalError;
            }
            elf.push(assemblerBlock.toBuffer(x86));
        }
        return elf.toBuffer();
    }

    appendFinalExit(programAst, {finalExit}) {
        let code = `asm{${finalExit}}`;
        let statement = programAst.tokenize(code, 'Statement');
        programAst.addChild(statement);
    }
}
