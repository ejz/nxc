import Lexer from '../Lexer.js';
import InternalError from '../errors/InternalError.js';

export const Walk = {
    Continue: 1,
    Ignore: 0,
    Stop: -1,
};

const deepClone = (j) => JSON.parse(JSON.stringify(j));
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
            prepend: [],
            append: [],
            wrapper: null,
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

    toRawString() {
        return this.children.map((token) => {
            return token.toString();
        }).join('');
    }

    toString(justRaw = false) {
        let rawString = this.toRawString();
        if (justRaw) {
            return rawString;
        }
        let {wrapper, terminator, append, prepend} = this.meta;
        let [left = '', right = ''] = wrapper ?? [];
        return [
            prepend.join(''),
            left,
            rawString,
            right,
            append.join(''),
            terminator ? ';' : '',
        ].join('');
    }

    getChildren() {
        return this.children;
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

    get index() {
        let parent = this.parent;
        if (parent === null) {
            throw new InternalError;
        }
        let idx = parent.children.indexOf(this);
        if (idx === -1) {
            throw new InternalError;
        }
        return idx;
    }

    unwrap() {
        let idx = this.index;
        this.parent.children.splice(idx, 1, ...this.children.map((child) => {
            child.parent = this.parent;
            child.meta.ignored ||= this.meta.ignored;
            return child;
        }));
    }

    remove() {
        let idx = this.index;
        this.parent.children.splice(idx, 1);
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
        token.meta = deepClone(this.meta);
        return token;
    }

    closest(filter, footprint = []) {
        filter = toPredicate(filter);
        if (filter(this)) {
            return [this, footprint.reverse()];
        }
        if (this.parent === null) {
            return null;
        }
        footprint.push(this.index);
        return this.parent.closest(filter, footprint);
    }

    replace(token) {
        let idx = this.index;
        this.parent.children.splice(idx, 1, token);
        token.parent = this.parent;
        this.parent = null;
    }

    // insertAfter(token, shift = 1) {
    //     let parent = this.parent;
    //     if (parent === null) {
    //         throw new InternalError;
    //     }
    //     token.parent = parent;
    //     let list = parent.children;
    //     let idx = list.indexOf(this);
    //     if (idx === -1) {
    //         throw new InternalError;
    //     }
    //     if (shift === null) { // replace
    
    //     } else {
    //         list.splice(idx + shift, 0, token);
    //     }
    // }

    // insertBefore(token) {
    //     return this.insertAfter(token, 0);
    // }

    nextSibling() {
        return this.sibling(1);
    }

    prevSibling() {
        return this.sibling(-1);
    }

    sibling(n) {
        return this.parent.children[this.index + n] ?? null;
    }
}
