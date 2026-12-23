import RegularBlock from './RegularBlock.js';
import Elf from '../Elf.js';

export default class Program extends RegularBlock {
    appendFinalExit(arch) {
        let code = `asm{${arch.finalExit}}`;
        let statement = this.grammar.tokenize('Statement', code);
        this.addChild(statement);
    }

    modifyProgram({
        all = true,
        removeEmptyStatement = all,
        removeAssemblerEmptyStatement = all,
        unwrapRegularBlock = all,
        splitVariableDeclaration = all,
    } = {}) {
        if (removeEmptyStatement) {
            this.removeEmptyStatement();
        }
        if (removeAssemblerEmptyStatement) {
            this.removeAssemblerEmptyStatement();
        }
        if (unwrapRegularBlock) {
            this.unwrapRegularBlock();
        }
        if (splitVariableDeclaration) {
            this.splitVariableDeclaration();
        }
    }

    toExecutable(arch) {
        let elf = new Elf(arch);
        let statements = this.filter('Statement');
        for (let statement of statements) {
            if (statement.parent !== this) {
                throw new InternalError;
            }
            let assemblerBlock = statement.getChild();
            if (!assemblerBlock.is('AssemblerBlock')) {
                throw new InternalError;
            }
            elf.push(assemblerBlock.toBuffer(arch));
        }
        return elf;
    }

    removeEmptyStatement() {
        this.filter('EmptyStatement').forEach((token) => {
            token.parent.remove();
        });
    }

    removeAssemblerEmptyStatement() {
        this.filter('AssemblerEmptyStatement').forEach((token) => {
            token.parent.remove();
        });
    }

    unwrapRegularBlock() {
        this.filter('RegularBlock').forEach((token) => {
            token.children = token.children.slice(1, -1);
            token.unwrap();
        });
    }

    splitVariableDeclaration() {
        let declarations = this.filter('VariableDeclaration');
        for (let declaration of declarations) {
            let ref = declaration;
            let declarators = declaration.filter('VariableDeclarator');
            declarators.forEach((_, i) => {
                let newDeclaration = declaration.clone();
                newDeclaration.onlyDeclarator(i);
                ref.insertAfter(newDeclaration);
                ref = newDeclaration;
            });
        }
        declarations.forEach((declaration) => {
            declaration.remove();
        });
    }
}
