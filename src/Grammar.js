import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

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
import InlineSepToken from './tokens/InlineSepToken.js';
import InternalError from './errors/InternalError.js';

const thisDirectory = fileURLToPath(new URL('.', import.meta.url));
const grammarFile = path.join(thisDirectory, '.nx.g');
const tokenCtors = {
    InlineSep: InlineSepToken,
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
                let resolver = this.getTokenResolver(newRule, newInnerList, ...globalParents, ...localParents, token);
                let child = resolver(lexer);
                return token.finalize(child, [].concat(globalParents, localParents));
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
        rule = rule.replace(/`.*?`|'.*?'|\/.*?\/\w*/g, (name) => {
            let [char] = name;
            let idx = "`'/".indexOf(char);
            let ctor = [KeywordToken, StringToken, RegexToken][idx];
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

    tokenize(smth, lexer) {
        let [rule, innerList] = this.prepareRule(smth);
        let tokenResolver = this.getTokenResolver(rule, innerList);
        return tokenResolver(lexer);
    }

    treeShake(ast) {
        let filter = (token) => token instanceof GrammarToken;
        ast.filter(filter).forEach((token) => {
            token.unwrap();
        });
        return ast;
    }
}

// function toPredicate(predicate) {
//     let parts = predicate.split(',');
//     let predicates = parts.map(toPredicatePart);
//     return (token) => predicates.every((predicate) => predicate(token));
// }
// function toPredicatePart(part) {
//     let negate = part.startsWith('!');
//     part = negate ? part.slice(1) : part;
//     let fn, arg = null;
//     let idx = part.indexOf('=');
//     if (idx !== -1) {
//         arg = part.slice(idx + 1);
//         part = part.slice(0, idx + 1);
//     }
//     switch (part) {
//         case 'isEmpty': {
//             fn = isEmpty;
//             break;
//         }
//         case 'isPrimary': {
//             fn = isPrimary;
//             break;
//         }
//         case 'hasPrimary': {
//             fn = hasPrimary;
//             break;
//         }
//         case 'parent=': {
//             fn = withParent(arg);
//             break;
//         }
//         case 'parent.parent=': {
//             fn = withParentParent(arg);
//             break;
//         }
//         default: throw new InternalError;
//     }
//     return (token) => {
//         let res = fn(token);
//         return (!negate && res) || (negate && !res);
//     };
// }
// ConditionalToken: 'ConditionalToken',
// const isPrimary = (token) => token.is('StringToken', 'KeywordToken', 'Sep');
// const isEmpty = (token) => token.children.length === 0;
// const hasPrimary = (token) => token.children.filter(isPrimary).length !== 0;
// const withParent = (arg) => (token) => token.parent.is(arg);
// const withParentParent = (arg) => (token) => token.parent.parent.is(arg);
//     rule,
// }
// let ruleDictionary = {};
// let modifiedRule = originalRule.replace(/`.*?`|'.*?'|\/.*?\/\w*/g, (m) => {
//     let [char] = m;
//     if (char === '`') {
//         let keyword = m.slice(1, -1);
//         ruleDictionary
//         // let resolver = (lexer) => lexer.eat(keyword);
//         // return ret(name, resolver);
//         return 'KeywordToken';
//     }
//     switch (char) {
//         case '`': {
//         }
//         case '\'': {
//             let string = eval(m);
//             let resolver = (lexer) => lexer.eat(string);
//             let name = 'StringToken';
//             return ret(name, resolver); 
//         }
//         case '/': {
//             let regex = eval(m);
//             let resolver = (lexer) => lexer.eatRegex(regex);
//             let name = 'RegexToken';
//             return ret(name, resolver); 
//         }
//     let ret = (name, resolver) => {
//         let factory = this.factoryGetter(name);
//         return ref.add(factory, resolver, m);
//     };
//         default: {
//             let name = m;
//             let factory = this.factoryGetter(name, true);
//             return ref.add(factory, (lexer) => {
//             });
//             //     (ctx) => {
//             //     return this.getTokenResolver(name, ctx);
//             //     let getter = (ctx) => {
//             //         ctx = withCtxGetter(ctx)(m);
//             //     };
//             // });
//             // resolver = this.getTokenResolver(m);
//         }
//     }
// ref.readyRule = ref.rule.replace(/\w+|`.*?`|'.*?'|\/.*?\/\w*/g, (m) => {
// // });
// this.tokenResolvers[name] = ref;
// let ref = {
//     rule,
//     self: this,
//     originalRule,
//     resolvers: [],
//     add(factory, resolver) {
//         let key = this.resolvers.length;
//         this.resolvers.push([factory, resolver]);
//         return key;
//     },
//     get(key) {
//         return this.resolvers[key];
//         // return (parentCtx) => {
//         //     let childCtx = getCtx(parentCtx, ctx);
//         //     return this.self.wrapResolver(factory, resolver);
//         // };
//     },
// };