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
    } = {}) {
        if (removeEmptyStatement) {
            this.filter('EmptyStatement').forEach((token) => {
                token.parent.remove();
            });
        }
        if (removeAssemblerEmptyStatement) {
            this.filter('AssemblerEmptyStatement').forEach((token) => {
                token.parent.remove();
            });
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
}
