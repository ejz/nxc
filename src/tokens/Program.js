import RegularBlock from './RegularBlock.js';
import Elf from '../Elf.js';
import InternalError from '../errors/InternalError.js';
import AlreadyDeclaredVariableError from '../errors/AlreadyDeclaredVariableError.js';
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
        // this.sublimate();
        // if (moveToBlockTopVariableDeclaration) {
        //     this.moveToBlockTopVariableDeclaration();
        // }
        // if (registerAllVariableDeclaration) {
        //     this.registerAllVariableDeclaration();
        // }
        // if (normalizeExpressionWithBindVariable) {
        //     this.normalizeExpressionWithBindVariable();
        // }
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

    // newVariableDeclaration(name) {
    //     let statement = this.grammar.tokenizeStatement('let ' + name);
    //     this.children.unshift(statement);
    // }

    splitVariableDeclaration() {
        let declarations = this.find('VariableDeclaration');
        declarations.forEach((declaration) => {
            this.splitVariableDeclarationBackend(declaration);
        });
    }

    splitVariableDeclarationBackend(declaration) {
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
    }

    moveVariableInitToSeparateExpression() {
        // let declarations = this.find('VariableDeclaration');
        // declarations.forEach((declaration) => {
        //     let varInit = declaration.findOne('VariableInit');
        //     if (varInit === null) {
        //         return;
        //     }
        //     let ident = declaration.findOne('Identifier');
        //     let exp = this.grammar.tokenizeStatement(
        //         ident.toString() + varInit.toString()
        //     );
        //     // declaration.insertAfter(exp);
        //     varInit.remove();
        // });
    }

    sublimate() {
        // this.find(() => {
        //     this.original = this.children.slice();
        //     return false;
        // });
        
        // let tokens = this.find((token) => {
        //     return token instanceof TerminatorAwareToken;
        // });
        // tokens.forEach((token) => {
        //     token.normalizeTerminator();
        // });
        

        

        // if (normalizeTerminator) {
        //     this.normalizeTerminator();
        // }
        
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
            // console.log(child.name);
            // if (child.is())
            throw new InternalError;
        }
        elf.setCodeSegmentBuffer(Buffer.concat(codeSegment));
        elf.setDataSegmentBuffer(Buffer.concat(dataSegment));
        return elf;
    }

    moveToBlockTopVariableDeclaration() {
        let declarations = this.find('VariableDeclaration');
        declarations.forEach((declaration) => {
            let block = declaration.closest('Program', 'RegularBlock');
            //
        });
        // let name = ident.toString();
        // if (varDict.exists(name)) {
        //     throw new AlreadyDeclaredVariableError(name);
        // }
        // varDict.init(name);
    }

    registerAllVariableDeclaration() {

    }

    normalizeExpressionWithBindVariable() {
        let expressions = this.find((token) => {
            if (!token.is('Expression')) {
                return false;
            }
            return [Walk.Ignore, true];
        });
        expressions.forEach((expression) => {
            let statement = expression.parent;
            if (!statement.is('ExpressionStatement')) {
                throw new InternalError;
            }
            this.normalizeExpressionWithBindVariableBackend(statement, expression);
        });
    }

    normalizeExpressionWithBindVariableBackend(statement, expression) {
        let varDict = this.variableDictionary; // это может быть и RegularBlock
        let termDict = [];
        let pushDict = (smth) => termDict.push(smth) - 1;
        let infix = [];
        let toInfix = (expression) => {
            for (let child of expression.children) {
                if (child.is('Identifier', 'Literal')) {
                    infix.push(pushDict(child));
                    continue;
                }
                if (child.is('AssignmentExpression')) {
                    let ident = child.getChild(0);
                    let expr = child.getChild(-1);
                    let oper = child.findOne('AssignmentOperator');
                    infix.push(pushDict(ident));
                    infix.push(oper.toString());
                    infix.push('(');
                    toInfix(expr);
                    infix.push(')');
                    continue;
                }
                throw new InternalError;
            }
        };
        toInfix(expression);
        if (infix.length === 1) {
            let [first] = infix;
            if (!termDict[first].is('Identifier')) {
                let newName = varDict.generate();
                varDict.init(newName);
                this.newVariableDeclaration(newName);
                let ident = this.grammar.tokenizeIdentifier(newName);
                infix.unshift(pushDict(ident));
                infix.push('=');
            }
        }
        let postfix = this.grammar.toPostfix(infix);
        let finalTerm = this.grammar.resolvePostfix(postfix, (operator, terms) => {
            if (operator !== '=') {
                throw new InternalError;
            }
            let [term1, term2] = terms;
            let insertToken = this.grammar.tokenize(
                'ExpressionStatement',
                [
                    termDict[term1].toString(),
                    '=',
                    termDict[term2].toString(),
                    ';',
                ].join(''),
            );
            // statement.insertBefore(insertToken);
            return term1;
        });
        let newExpression = this.grammar.tokenizeExpression(termDict[finalTerm].toString());
        expression.replace(newExpression);
    }

    unwrapRegularBlock() {
        this.find('RegularBlock').forEach((token) => {
            token.children = token.children.slice(1, -1);
            token.unwrap();
        });
    }
}
