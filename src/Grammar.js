import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import Lexer from './Lexer.js';
import Token from './tokens/Token.js';
import {
    KeywordToken,
    StringToken,
    RegexToken,
    GreedyToken,
} from './tokens/ValueToken.js';
import {
    default as GrammarToken,
    SequenceToken,
    ChoiceToken,
    GroupToken,
    OptionalToken,
    RepeatToken,
    LookupToken,
} from './tokens/GrammarToken.js';
import {SingleQuotedLiteralBody, DoubleQuotedLiteralBody} from './tokens/QuotedLiteralBody.js';
import Program from './tokens/Program.js';
import RegularBlock from './tokens/RegularBlock.js';
import InlineSep from './tokens/InlineSep.js';
import AssemblerBlock from './tokens/AssemblerBlock.js';
import AssemblerStatement from './tokens/AssemblerStatement.js';
import VariableDeclaration from './tokens/VariableDeclaration.js';
import ExpressionStatement from './tokens/ExpressionStatement.js';
import InternalError from './errors/InternalError.js';

const thisDirectory = fileURLToPath(new URL('.', import.meta.url));
const grammarFile = path.join(thisDirectory, '.nx.g');
const tokenCtors = {
    Program,
    RegularBlock,
    InlineSep,
    AssemblerBlock,
    AssemblerStatement,
    VariableDeclaration,
    SingleQuotedLiteralBody,
    DoubleQuotedLiteralBody,
    ExpressionStatement,
};
const operators = {
    '=': {
        precedence: 1,
        rank: 2,
    },
};

export default class Grammar {
    constructor({
        grammarFileContent = fs.readFileSync(grammarFile).toString(),
        defaultTokenContructor = Token,
        tokenConstructors = tokenCtors,
    } = {}) {
        this.grammarFileContent = grammarFileContent;
        this.defaultTokenContructor = defaultTokenContructor;
        this.tokenConstructors = tokenConstructors;
        this.tokenMetas = {};
        this.prepareTokenMetas();
    }

    prepareTokenMetas() {
        let content = this.grammarFileContent
            .split(/\n/g)
            .map((s) => s.trim())
            .filter((s) => s !== '' && !s.startsWith('#'))
            .join('\n');
        let pairs = content.split(/(\w+)\s*->\s*/).slice(1);
        for (let i = 0; i < pairs.length; i += 2) {
            let [name, rule] = pairs.slice(i);
            rule = rule.trim().replace(/\s+/g, ' ');
            let ref = this.tokenMetas[name] = {originalRule: rule};
            let ctor = this.tokenConstructors[name] ?? null;
            ref.ctor = ctor ?? this.defaultTokenContructor;
            [ref.rule, ref.innerList] = this.prepareRule(ref.originalRule);
        }
    }

    getTokenResolver(rule, innerList, ...globalParents) {
        let getTokenResolver = (name, ...localParents) => {
            if (isFinite(name)) {
                return innerList[name](...globalParents, ...localParents);
            }
            let {rule: newRule, innerList: newInnerList, ctor} = this.tokenMetas[name];
            return (lexer) => {
                let token = new ctor(name, lexer, this);
                let value;
                if (newRule === '!') {
                    value = token.eat();
                } else {
                    let resolver = this.getTokenResolver(
                        newRule,
                        newInnerList,
                        ...globalParents,
                        ...localParents,
                        token,
                    );
                    value = resolver(lexer);
                }
                let parents = [].concat(globalParents, localParents);
                return token.finalize(value, parents);
            };
        };
        if (rule.includes('|')) {
            return (lexer) => {
                let token = new ChoiceToken(lexer, this);
                let child = null;
                rule.split(' | ').some((rule) => {
                    let resolver = getTokenResolver(rule, token);
                    child = resolver(lexer);
                    return child !== null;
                });
                return token.finalize(child, globalParents);
            };
        }
        let parts = rule.split(' ');
        if (parts.length === 1) {
            return getTokenResolver(rule);
        }
        return (lexer) => {
            let token = new SequenceToken(lexer, this);
            let children = [];
            let assertion = false;
            let isResolved = parts.every((rule, i) => {
                if (rule === '^') {
                    assertion = true;
                    return true;
                }
                if (rule === '*') {
                    let rule = parts[i + 1];
                    if (rule === undefined) {
                        throw new InternalError;
                    }
                    let nextResolver = getTokenResolver(rule, token);
                    let greedy = new GreedyToken('*', lexer, this);
                    let got, value = '';
                    while (true) {
                        got = nextResolver(lexer);
                        if (got !== null) {
                            got.reset();
                            break;
                        }
                        let char = greedy.eat();
                        if (char === null) {
                            break;
                        }
                        value += char;
                    }
                    value = got !== null ? value : null;
                    children.push(greedy);
                    return greedy.finalize(value, globalParents) !== null;
                }
                let resolver = getTokenResolver(rule, token);
                let child = resolver(lexer);
                children.push(child);
                return child !== null;
            });
            if (!isResolved && assertion) {
                throw lexer.error();
            }
            children = isResolved ? children : null;
            return token.finalize(children, globalParents);
        };
    }

    prepareRule(rule, innerList = null) {
        let changed = innerList === null;
        innerList ??= [];
        while (changed) {
            changed = false;
            rule = rule.replace(/\( ?([^()]+?) ?\)/g, (m, rule) => {
                changed = true;
                [rule] = this.prepareRule(rule, innerList);
                let elem = (...parents) => (lexer) => {
                    let token = new GroupToken(lexer, this);
                    let resolver = this.getTokenResolver(rule, innerList, ...parents, token);
                    let child = resolver(lexer);
                    return token.finalize(child, parents);
                };
                return innerList.push(elem) - 1;
            });
        }
        rule = rule.replace(/`.*?`|'.*?'|".*?"|\/.*?\/\w*/g, (name) => {
            let [char] = name;
            let idx = "`'\"/".indexOf(char);
            let ctor = [KeywordToken, StringToken, StringToken, RegexToken][idx];
            let elem = (...parents) => (lexer) => {
                let token = new ctor(name, lexer, this);
                let value = token.eat();
                return token.finalize(value, parents);
            };
            return innerList.push(elem) - 1;
        });
        rule = rule.replace(/\?(\w+)/g, (m, rule) => {
            let elem = (...parents) => (lexer) => {
                let token = new LookupToken(lexer, this);
                let resolver = this.getTokenResolver(rule, innerList, ...parents, token);
                let child = resolver(lexer);
                if (child !== null) {
                    child.reset();
                }
                return token.finalize(child !== null ? [] : null, parents);
            };
            return innerList.push(elem) - 1;
        });
        rule = rule.replace(/(\w+)([*+?])/g, (m, rule, p2) => {
            if (p2 === '?') {
                let elem = (...parents) => (lexer) => {
                    let token = new OptionalToken(lexer, this);
                    let resolver = this.getTokenResolver(rule, innerList, ...parents, token);
                    let child = resolver(lexer);
                    return token.finalize(child ?? [], parents);
                };
                return innerList.push(elem) - 1;
            }
            let min1 = p2 === '+';
            let elem = (...parents) => (lexer) => {
                let token = new RepeatToken(lexer, this);
                let resolver = this.getTokenResolver(rule, innerList, ...parents, token);
                let child, children = [];
                while (child !== null) {
                    child = resolver(lexer);
                    children.push(child);
                }
                children.pop();
                children = min1 && children.length === 0 ? null : children;
                return token.finalize(children, parents);
            };
            return innerList.push(elem) - 1;
        });
        return [rule, innerList];
    }

    tokenizeBackend(smth, lexer) {
        let [rule, innerList] = this.prepareRule(smth);
        let tokenResolver = this.getTokenResolver(rule, innerList);
        return tokenResolver(lexer);
    }

    tokenize(smth, lexerOrCode) {
        let isInternal = !(lexerOrCode instanceof Lexer);
        let lexer = isInternal ? new Lexer(lexerOrCode) : lexerOrCode;
        let token = this.tokenizeBackend(smth, lexer);
        if (token === null || !lexer.isEof()) {
            if (isInternal) {
                throw new InternalError;
            }
            throw lexer.error();
        }
        return this.treeShake(token);
    }

    tokenizeProgram(arg) {
        return this.tokenize('Program', arg);
    }

    tokenizeIdentifier(arg) {
        return this.tokenize('Identifier', arg);
    }

    tokenizeExpression(arg) {
        return this.tokenize('Expression', arg);
    }

    tokenizeStatement(arg) {
        return this.tokenize('Statement', arg);
    }

    treeShake(token) {
        let filter = (token) => token instanceof GrammarToken;
        let tokens = token.find(filter);
        tokens.forEach((token) => {
            token.unwrap();
        });
        return token;
    }

    toPostfix(infix) {
        let output = [];
        let stack = [];
        for (let part of infix) {
            if (part === '(') {
                stack.push(part);
                continue;
            }
            if (part === ')') {
                while (stack[stack.length - 1] !== '(') {
                    output.push(stack.pop());
                }
                stack.pop();
                continue;
            }
            if (typeof part === 'number') {
                output.push(part);
                continue;
            }
            let o1 = part;
            let o2 = stack[stack.length - 1];
            while (
                operators[o2] !== undefined
                && operators[o1].precedence <= operators[o2].precedence
            ) {
                output.push(stack.pop());
                o2 = stack[stack.length - 1];
            }
            stack.push(o1);
        }
        while (stack.length !== 0) {
            output.push(stack.pop());
        }
        return output;
    }

    resolvePostfix(postfix, resolve) {
        while (true) {
            let idx = postfix.findIndex((o) => typeof o !== 'number');
            if (idx === -1) {
                break;
            }
            let operator = postfix[idx];
            let ref = operators[operator];
            if (ref === undefined) {
                throw new InternalError;
            }
            let part = postfix.slice(idx - ref.rank, idx);
            if (part.length !== ref.rank) {
                throw new InternalError;
            }
            postfix.splice(idx - ref.rank, ref.rank + 1, resolve(operator, part));
        }
        if (postfix.length !== 1) {
            throw new InternalError;
        }
        return postfix.shift();
    }
}
