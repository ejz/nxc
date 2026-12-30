import RegularBlock from './RegularBlock.js';
import Executable from '../Executable.js';
import InternalError from '../errors/InternalError.js';
import AlreadyDeclaredVariableError from '../errors/AlreadyDeclaredVariableError.js';
import InvalidLeftSideExpression from '../errors/InvalidLeftSideExpression.js';
import NotDeclaredVariableError from '../errors/NotDeclaredVariableError.js';
import {Walk} from './Token.js';
import Type from '../types/Type.js';
import TypeSystem from '../TypeSystem.js';

const newAsm = (s) => `asm{${s}}`;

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
        moveAssemblerLabelToSeparateStatement = all,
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
        if (moveAssemblerLabelToSeparateStatement) {
            this.moveAssemblerLabelToSeparateStatement();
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

    moveAssemblerLabelToSeparateStatement() {
        this.find('AssemblerLabel').forEach((assemblerLabel) => {
            if (assemblerLabel.parent.is('AssemblerLabelStatement')) {
                return;
            }
            let [block, [idx]] = assemblerLabel.closest('AssemblerBlock');
            block.newAssemblerStatement(assemblerLabel.toRawString(), idx);
            assemblerLabel.remove();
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
            declaration.parent.remove();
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
            let container = declaration.getContainer(false);
            let ident = declaration.findOne('Identifier');
            let name = ident.toString();
            if (!toBeDeclaredMap.has(container)) {
                toBeDeclaredMap.set(container, []);
            }
            let toBeDeclared = toBeDeclaredMap.get(container);
            toBeDeclared.push(name);
        });
        let statements = this.find('ExpressionStatement,VariableDeclaration');
        statements.forEach((statement) => {
            if (statement.is('VariableDeclaration')) {
                let container = statement.getContainer(false);
                let ident = statement.findOne('Identifier');
                let name = ident.toString();
                let varDict = container.getVariableDictionary();
                if (varDict.exists(name)) {
                    throw new AlreadyDeclaredVariableError(name);
                }
                varDict.add(name, ident);
                return;
            }
            if (statement.is('ExpressionStatement')) {
                let expression = statement.getChild();
                this.normalizeExpressionWithBindVariableBackend(expression, toBeDeclaredMap);
                return;
            }
            throw new InternalError;
        });
    }

    normalizeExpressionWithBindVariableBackend(expression, toBeDeclaredMap) {
        let [container, [idx]] = expression.getContainer();
        let toBeDeclared = toBeDeclaredMap.get(container);
        [toBeDeclared = []] = [toBeDeclared];
        let varDict = container.getVariableDictionary();
        let varDictChain = container.getVariableDictionaryChain();
        let findVariableDictionary = (name) => {
            let vd = varDictChain.findVariableDictionary(name);
            if (vd === null) {
                throw new NotDeclaredVariableError(name);
            }
            if (vd !== varDict && toBeDeclared.includes(name)) {
                throw new NotDeclaredVariableError(name);
            }
            return vd;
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
        let isAlone = postfix.length === 1;
        let t0 = this.grammar.resolvePostfix(postfix, (operator, terms) => {
            if (operator !== '=') {
                throw new InternalError;
            }
            let [t1, t2] = terms;
            let [term1, term2] = [termDict[t1], termDict[t2]];
            if (!term1.token.is('Identifier') || term1.isCalculated) {
                throw new InvalidLeftSideExpression;
            }
            let code = [term1.token.toString(), term2.token.toString()].join(operator);
            let statement = container.newStatement(code, idx++);
            [term1.token] = statement.find('Identifier').map((ident) => {
                let name = ident.toString();
                let vd = findVariableDictionary(name);
                vd.bind(name, ident);
                return ident;
            });
            term1.isCalculated = true;
            return t1;
        });
        container.moveStatement(idx);
        let term = termDict[t0];
        if (term.token.is('Literal')) {
            return;
        }
        if (term.token.is('Identifier')) {
            if (isAlone) {
                let name = term.token.toString();
                findVariableDictionary(name);
            }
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
        containerVarDict.mergeWith(blockVarDict);
        block.unwrap(1);
    }

    toExecutable(arch) {
        let executable = new Executable(arch);
        let globalOffset = 0;
        this.find('Statement').map((statement) => {
            if (statement.parent !== this) {
                throw new InternalError;
            }
            if (statement.getChild().is('VariableDeclaration')) {
                statement = this.handleVariableDeclaration(statement.getChild(), executable);
            } else if (statement.getChild().is('ExpressionStatement')) {
                statement = this.handleExpressionStatement(statement.getChild(), executable);
            }
            if (statement === null) {
                return [];
            }
            let child = statement.getChild();
            if (!child.is('AssemblerBlock')) {
                throw new InternalError;
            }
            return child.getBuffers(executable).map(({buffer, onFinish}) => {
                executable.addCodeBuffer(buffer);
                let globalOffsetFix = globalOffset;
                globalOffset += buffer.length;
                return (opts) => onFinish({
                    ...opts,
                    bufferLength: buffer.length,
                    globalOffset: globalOffsetFix,
                });
            });
        }).flat().forEach((onFinish) => {
            onFinish();
        });
        return executable;
    }

    handleVariableDeclaration(variableDeclaration) {
        let statement = variableDeclaration.parent;
        let token = statement.grammar.tokenizeStatement(newAsm('sub esp, 4'));
        return statement.replace(token);
    }

    handleExpressionStatement(expressionStatement, executable) {
        let statement = expressionStatement.parent;
        let container = statement.getContainer(false);
        let varDict = container.getVariableDictionary();
        let op = expressionStatement.findOne('AssignmentOperator');
        if (op === null || op.toString() !== '=') {
            throw new InternalError;
        }
        let ident = op.prevSibling();
        let identName = ident.toString();
        let identRef = varDict.get(identName);
        let argum = op.nextSibling().findOne('Identifier,Literal');
        let inputType;
        if (argum.is('Identifier')) {
            let argumName = argum.toString();
            let argumRef = varDict.get(argumName);
            inputType = argumRef;
        } else if (argum.is('Literal')) {
            inputType = {type: Type.StaticString, token: argum};
        } else {
            throw new InternalError;
        }
        TypeSystem.resolve(inputType, identRef, executable);
        return null;
    }
}
