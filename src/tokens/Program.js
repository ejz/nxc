import RegularBlock from './RegularBlock.js';
import Elf from '../Elf.js';
import InternalError from '../errors/InternalError.js';
import AlreadyDeclaredVariableError from '../errors/AlreadyDeclaredVariableError.js';
import InvalidLeftSideExpression from '../errors/InvalidLeftSideExpression.js';
import {Walk} from './Token.js';

const Container = 'Program,RegularBlock';

export default class Program extends RegularBlock {
    appendFinalExit(arch) {
        let code = `asm{${arch.finalExit}}`;
        let statement = this.grammar.tokenizeStatement(code);
        this.addChild(statement);
    }

    modifyProgram({
        all = true,
        removeEmptyStatement = all,
        removeAssemblerEmptyStatement = all,
        splitVariableDeclaration = all,
        moveVariableInitToSeparateExpression = all,
        moveToTopVariableDeclaration = all,
        normalizeExpressionWithBindVariable = all,
    } = {}) {
        if (removeEmptyStatement) {
            this.removeEmptyStatement();
        }
        if (removeAssemblerEmptyStatement) {
            this.removeAssemblerEmptyStatement();
        }
        if (splitVariableDeclaration) {
            this.splitVariableDeclaration();
        }
        if (moveVariableInitToSeparateExpression) {
            this.moveVariableInitToSeparateExpression();
        }
        if (moveToTopVariableDeclaration) {
            this.moveToTopVariableDeclaration();
        }
        if (normalizeExpressionWithBindVariable) {
            this.normalizeExpressionWithBindVariable();
        }
        // if (unwrapRegularBlock) {
        //     this.unwrapRegularBlock();
        // }
    }

    removeEmptyStatement() {
        this.findRemove('EmptyStatement');
    }

    removeAssemblerEmptyStatement() {
        this.findRemove('AssemblerEmptyStatement');
    }

    splitVariableDeclaration() {
        let declarations = this.find('VariableDeclaration');
        declarations.forEach((declaration) => {
            let [container, [idx]] = declaration.closest(Container);
            let declarators = declaration.find('VariableDeclarator');
            declarators.forEach((_, n) => {
                let newDeclaration = declaration.clone();
                let declarators = newDeclaration.find('VariableDeclarator');
                declarators.forEach((declarator, i) => {
                    if (i !== n) {
                        declarator.remove();
                    }
                });
                newDeclaration.findRemove('Comma');
                container.newStatement(newDeclaration, idx + n);
            });
            declaration.remove();
        });
    }

    moveVariableInitToSeparateExpression() {
        let declarations = this.find('VariableDeclaration');
        declarations.forEach((declaration) => {
            let varInit = declaration.findOne('VariableInit');
            if (varInit === null) {
                return;
            }
            let [container, [idx]] = declaration.closest(Container);
            let ident = declaration.findOne('Identifier');
            container.newStatement(
                ident.toString() + varInit.toString(),
                idx + 1,
            );
            varInit.remove();
        });
    }

    moveToTopVariableDeclaration() {
        let declarations = this.find('VariableDeclaration');
        declarations.forEach((declaration, i) => {
            let ident = declaration.findOne('Identifier');
            let name = ident.toString();
            let [container, [idx]] = declaration.closest(Container);
            let varDict = container.variableDictionary;
            if (varDict.exists(name)) {
                throw new AlreadyDeclaredVariableError(name);
            }
            varDict.add(name);
            container.moveStatement(idx, i);
        });
    }

    normalizeExpressionWithBindVariable() {
        let statements = this.find((token) => {
            if (!token.is('ExpressionStatement')) {
                return false;
            }
            return [Walk.Ignore, true];
        });
        statements.forEach((statement) => {
            let expression = statement.getChild();
            this.normalizeExpressionWithBindVariableBackend(expression);
        });
    }

    normalizeExpressionWithBindVariableBackend(expression) {
        let [container, [idx]] = expression.closest(Container);
        let varDict = container.variableDictionary;
        let termDict = [];
        let pushDict = (smth) => termDict.push({token: smth, isCalculated: false}) - 1;
        let infix = [];
        let toInfix = (expression, directChild = false) => {
            let child = directChild ? expression : expression.getChild();
            if (child.is('Identifier', 'Literal')) {
                infix.push(pushDict(child));
                return;
            }
            if (child.is('ParenthesizedExpression')) {
                let [, expr] = child.getChildren();
                infix.push('(');
                toInfix(expr);
                infix.push(')');
                return;
            }
            if (child.is('AssignmentExpression')) {
                let [ter1, op, exp2] = child.getChildren();
                toInfix(ter1, true);
                infix.push(op.toString());
                toInfix(exp2);
                return;
            }
            console.log(child);
            throw new InternalError;
        };
        toInfix(expression);
        let postfix = this.grammar.toPostfix(infix);
        let t0 = this.grammar.resolvePostfix(postfix, (operator, terms) => {
            if (operator !== '=') {
                throw new InternalError;
            }
            let [t1, t2] = terms;
            let [term1, term2] = [termDict[t1], termDict[t2]];
            if (!term1.token.is('Identifier') || term1.isCalculated) {
                throw new InvalidLeftSideExpression;
            }
            container.newStatement(
                [term1.token.toString(), term2.token.toString()].join(operator),
                idx++,
            );
            term1.isCalculated = true;
            return t1;
        });
        container.moveStatement(idx);
        let term = termDict[t0];
        if (term.token.is('Literal')) {
            return;
        }
        if (term.token.is('Identifier')) {
            // container.newStatement(term.token.toString(), idx);
            return;
        }
        throw new InternalError;
    }

    toExecutable(arch) {
        let elf = new Elf(arch);
        let codeSegment = [];
        let dataSegment = [];
        let statements = this.find('Statement');
        for (let statement of statements) {
            if (statement.parent !== this) {
                throw new InternalError;
            }
            let child = statement.getChild();
            if (child.is('AssemblerBlock')) {
                codeSegment.push(child.toBuffer(arch));
                continue;
            }
            throw new InternalError;
        }
        elf.setCodeSegmentBuffer(Buffer.concat(codeSegment));
        elf.setDataSegmentBuffer(Buffer.concat(dataSegment));
        return elf;
    }

    // registerAllVariableDeclaration() {
    // }

    // unwrapRegularBlock() {
    //     this.find('RegularBlock').forEach((token) => {
    //         token.children = token.children.slice(1, -1);
    //         token.unwrap();
    //     });
    // }
}
