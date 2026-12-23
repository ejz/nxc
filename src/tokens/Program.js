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
        splitAssignmentExpression = all,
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
        if (splitAssignmentExpression) {
            this.splitAssignmentExpression();
        }
    }

    toExecutable(arch) {
        let elf = new Elf(arch);
        let statements = this.find('Statement');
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
        this.find('EmptyStatement').forEach((token) => {
            token.parent.remove();
        });
    }

    removeAssemblerEmptyStatement() {
        this.find('AssemblerEmptyStatement').forEach((token) => {
            token.parent.remove();
        });
    }

    unwrapRegularBlock() {
        this.find('RegularBlock').forEach((token) => {
            token.children = token.children.slice(1, -1);
            token.unwrap();
        });
    }

    splitVariableDeclaration() {
        let declarations = this.find('VariableDeclaration');
        for (let declaration of declarations) {
            let ref = declaration;
            let declarators = declaration.find('VariableDeclarator');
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
        declarations = this.find('VariableDeclaration');
        declarations.forEach((declaration) => {
            let varInit = declaration.findOne('VariableInit');
            if (varInit === null) {
                return;
            }
            let ident = declaration.findOne('Identifier');
            let exp = this.grammar.tokenize(
                'ExpressionStatement',
                ident.toString() + varInit.toString(),
            );
            exp.normalizeTerminator();
            declaration.insertAfter(exp);
            varInit.remove();
        });
    }

    splitAssignmentExpression() {
        this.find('ExpressionStatement').forEach((statement) => {
            let expression = statement.getChild().getChild();
            if (!expression.is('AssignmentExpression')) {
                return;
            }
            let [ident, oper, expr] = expression.children.filter((t) => !t.is('Sep'));
            if (expr.getChild().is('AssignmentExpression')) {
                
            }
            // console.log({ident: ident.toTree(), oper: oper.toTree(), expr: expr.toTree()});
        });
        // (token) => {
        //     if (!token.is()) {
        //         return false;
        //     }
        //     return true;
        //     // 'AssignmentExpression'
        // });
        // AssignmentExpression
    }
}
