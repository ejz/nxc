import RegularBlock from './RegularBlock.js';
import Elf from '../Elf.js';
import InternalError from '../errors/InternalError.js';
import AlreadyDeclaredVariableError from '../errors/AlreadyDeclaredVariableError.js';
import InvalidLeftSideExpression from '../errors/InvalidLeftSideExpression.js';
import NotDeclaredVariableError from '../errors/NotDeclaredVariableError.js';
import {Walk} from './Token.js';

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
        normalizeExpressionWithBindVariable = all,
        unwrapRegularBlock = all,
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
        if (normalizeExpressionWithBindVariable) {
            this.normalizeExpressionWithBindVariable();
        }
        if (unwrapRegularBlock) {
            this.unwrapRegularBlock();
        }
    }

    removeEmptyStatement() {
        this.find('EmptyStatement').forEach((empty) => {
            empty.parent.remove();
        });
    }

    removeAssemblerEmptyStatement() {
        this.find('AssemblerEmptyStatement').forEach((empty) => {
            empty.parent.remove();
        });
    }

    splitVariableDeclaration() {
        let declarations = this.find('VariableDeclaration');
        declarations.forEach((declaration) => {
            let [container, [idx]] = declaration.getContainer();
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
            let [container, [idx]] = declaration.getContainer();
            let ident = declaration.findOne('Identifier');
            container.newStatement(
                ident.toString() + varInit.toString(),
                idx + 1,
            );
            varInit.remove();
        });
    }

    normalizeExpressionWithBindVariable() {
        let declarations = this.find('VariableDeclaration');
        let toBeDeclaredMap = new Map;
        declarations.forEach((declaration) => {
            let ident = declaration.findOne('Identifier');
            let name = ident.toString();
            let container = declaration.getContainer(false);
            if (!toBeDeclaredMap.has(container)) {
                toBeDeclaredMap.set(container, []);
            }
            let toBeDeclared = toBeDeclaredMap.get(container);
            toBeDeclared.push(name);
        });
        let statements = this.find((token) => {
            if (!token.is('ExpressionStatement')) {
                return false;
            }
            return [Walk.Ignore, true];
        });

            // let varDict = container.getVariableDictionary();
            // if (varDict.exists(name)) {
            //     throw new AlreadyDeclaredVariableError(name);
            // }
            // varDict.add(name, ident);
            // let shift = shiftMap.get(container);
            // container.moveStatement(idx, shift);
            // shiftMap.set(container, shift + 1);
        // }

        // moveToTopVariableDeclaration() {
        //     
        //     let shiftMap = new Map;
        statements.forEach((statement) => {
            let expression = statement.getChild();
            this.normalizeExpressionWithBindVariableBackend(expression);
        });
    }

    normalizeExpressionWithBindVariableBackend(expression) {
        let [container, [idx]] = expression.getContainer();
        let varDictChain = container.getVariableDictionaryChain();
        let register = (ident, doBind = true) => {
            let name = ident.toString();
            let varDict = varDictChain.findVariableDictionary(name);
            if (varDict === null) {
                throw new NotDeclaredVariableError(name);
            }
            if (doBind) {
                varDict.bind(name, ident);
            }
        };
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
            throw new InternalError;
        };
        toInfix(expression);
        let postfix = this.grammar.toPostfix(infix);
        let t0 = this.grammar.resolvePostfix(postfix, (operator, terms) => {
            if (operator !== '=') {
                throw new InternalError;
            }
            terms.forEach((t0) => {
                let token = termDict[t0].token;
                if (token.is('Identifier')) {
                    register(token);
                }
            });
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
            register(term.token, false);
            return;
        }
        throw new InternalError;
    }

    unwrapRegularBlock() {
        this.findNested('RegularBlock').forEach((block) => {
            this.unwrapRegularBlockBackend(block);
        });
    }

    unwrapRegularBlockBackend(block) {
        let parent = block.parent;
        if (parent === null) {
            throw new InternalError;
        }
        let [container, [idx]] = parent.getContainer();
        let containerVarDict = container.getVariableDictionary();
        let parentNames = containerVarDict.names();
        let blockVarDict = block.getVariableDictionary();
        let conflictNames = blockVarDict.names().filter((name) => {
            return parentNames.includes(name);
        });
        conflictNames.forEach((conflictName) => {
            let newName = containerVarDict.generate(conflictName, (newName) => {
                return !blockVarDict.names().includes(newName);
            });
            blockVarDict.rename(conflictName, newName);
        });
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
}
