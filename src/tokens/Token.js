import Lexer from '../Lexer.js';
import InternalError from '../errors/InternalError.js';

export const Walk = {
    Continue: 1,
    Ignore: 0,
    Stop: -1,
};

const isArray = Array.isArray;
const toArray = (a) => isArray(a) ? a : [a];
const toPredicate = (filter) => {
    if (typeof filter === 'string') {
        let names = filter.split(/\s*,\s*/);
        filter = (token) => token.is(...names);
    }
    return filter;
};

export default class Token {
    constructor(name, lexer, grammar) {
        this.name = name;
        this.lexer = lexer;
        this.grammar = grammar;
        this.start = this.position;
        this.end = null;
        this.parent = null;
        this.children = [];
        this.meta = {
            terminator: false,
            keyword: '',
            wrapper: '',
            sep: false,
            ignored: false,
        };
    }

    get position() {
        return this.lexer !== null ? this.lexer.position : null;
    }

    set position(position) {
        if (this.lexer !== null) {
            this.lexer.position = position;
        }
    }

    toStringBackend() {
        return ;
    }

    toString() {
        let content = this.children.map((token) => {
            return token.toString();
        }).join('');
        return this.wrapString(content);
    }

    wrapString(content) {
        // console.log({content});
        // if (this.withWrapper !== null) {
        //     let [left, right] = this.withWrapper;
        //     content = left.toString() + content + right.toString();
        // }
        content = this.meta.keyword + content;
        if (this.meta.sep) {
            content += ' ';
        }
        if (this.meta.terminator) {
            content += ';';
        }
        return content;
    }

    reset() {
        this.position = this.start;
        this.end = null;
    }

    fix() {
        this.end = this.position;
    }

    validate() {
        return true;
    }

    finalize(children, parents) {
        if (children === null) {
            this.reset();
            this.onToken(false, parents);
            return null;
        }
        this.fix();
        this.setChildren(children);
        if (!this.validate()) {
            this.reset();
            this.onToken(false, parents);
            return null;
        }
        this.onToken(true, parents);
        return this;
    }

    setChildren(children) {
        this.children = toArray(children);
        this.children.forEach((child) => {
            child.parent = this;
        });
    }

    addChild(child) {
        child.parent = this;
        this.children.push(child);
    }

    onToken(isResolved, parents) {
        // let map = (t) => t.name;
        // let delim = ' <- ';
        // console.log(
        //     '(%s) (%s:%s) %s %s%s',
        //     parents.length,
        //     this.start,
        //     this.end ?? '',
        //     isResolved ? '[v]' : '[x]',
        //     parents.map(map).join(delim),
        //     (parents.length === 0 ? '' : delim) + this.name,
        // );
    }

    toTree(pad = ' ') {
        let lines = [];
        lines.push(this.name);
        this.children.forEach((token) => {
            lines.push(...token.toTree(pad).map((line) => {
                return pad + line;
            }));
        });
        return lines;
    }

    find(filter, justOne = false) {
        filter = toPredicate(filter);
        let collector = [];
        this.walk((token) => {
            let res = filter(token) ?? [];
            res = typeof res === 'boolean' ? [undefined, res] : res;
            res = typeof res === 'number' ? [res] : res;
            let [walk = Walk.Continue, filt = false] = res;
            if (filt) {
                collector.push(token);
                if (justOne) {
                    return Walk.Stop;
                }
            }
            return walk;
        });
        return collector;
    }

    findOne(filter) {
        let [token = null] = this.find(filter, true);
        return token;
    }

    findRemove(filter) {
        let initialFilter = toPredicate(filter);
        filter = (token) => {
            let res = initialFilter(token) ?? [];
            res = typeof res === 'boolean' ? [undefined, res] : res;
            res = typeof res === 'number' ? [res] : res;
            let [walk = null, filt = false] = res;
            if (filt && walk === null) {
                return [Walk.Ignore, true];
            }
            walk ??= undefined;
            return [walk, filt];
        };
        return this.find(filter).map((token) => {
            token.remove();
            return token;
        });
    }

    walk(callback) {
        let res = callback(this);
        if ([Walk.Ignore, Walk.Stop].includes(res)) {
            return res;
        }
        for (let child of this.children) {
            let res = child.walk(callback);
            if (res === Walk.Stop) {
                return res;
            }
        }
        return Walk.Continue;
    }

    unwrap() {
        let parent = this.parent;
        if (parent === null) {
            throw new InternalError;
        }
        let plist = parent.children;
        let list = this.children;
        list.forEach((child) => {
            child.parent = parent;
            child.meta.ignored ||= this.meta.ignored;
        });
        let idx = plist.indexOf(this);
        if (idx === -1) {
            throw new InternalError;
        }
        plist.splice(idx, 1, ...list);
    }

    remove() {
        let parent = this.parent;
        if (parent === null) {
            throw new InternalError;
        }
        let list = parent.children;
        let idx = list.indexOf(this);
        if (idx === -1) {
            throw new InternalError;
        }
        list.splice(idx, 1);
    }

    isEmpty() {
        return this.children.length === 0;
    }

    getChild(n = 0) {
        let idx = n < 0 ? this.children.length + n : n;
        let child = this.children[idx];
        if (child === undefined) {
            throw new InternalError;
        }
        return child;
    }

    is(...names) {
        return names.includes(this.name);
    }

    clone() {
        let ctor = this.constructor;
        let token = new ctor(this.name, null, this.grammar);
        let children = this.children.map((child) => child.clone());
        token.setChildren(children);
        token.meta = {...this.meta};
        return token;
    }

    closest(filter) {
        filter = toPredicate(filter);
        if (filter(this)) {
            return this;
        }
        if (this.parent === null) {
            return null;
        }
        return this.parent.closest(filter);
    }

    replace(token) {
        return this.insertAfter(token, null);
    }
    
    insertAfter(token, shift = 1) {
        let parent = this.parent;
        if (parent === null) {
            throw new InternalError;
        }
        token.parent = parent;
        let list = parent.children;
        let idx = list.indexOf(this);
        if (idx === -1) {
            throw new InternalError;
        }
        if (shift === null) { // replace
            list.splice(idx, 1, token);
            this.parent = null;
        } else {
            list.splice(idx + shift, 0, token);
        }
    }

    insertBefore(token) {
        return this.insertAfter(token, 0);
    }

    nextSibling() {
        return this.sibling(1);
    }

    prevSibling() {
        return this.sibling(-1);
    }

    sibling(n) {
        let parent = this.parent;
        if (parent === null) {
            throw new InternalError;
        }
        let list = parent.children;
        let idx = list.indexOf(this);
        if (idx === -1) {
            throw new InternalError;
        }
        return list[idx + n] ?? null;
    }
}
