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
const Container = 'Program,RegularBlock';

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

    toString() {
        let rawString = this.toRawString();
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

    find(filter, defWalk = Walk.Ignore) {
        filter = toPredicate(filter);
        let collector = [];
        this.walk((token) => {
            let res = filter(token);
            let [walk, filt] = filterReturnCast(res, defWalk);
            if (filt) {
                collector.push(token);
            }
            return walk;
        });
        return collector;
    }

    findOne(filter) {
        return this.find(filter, Walk.Stop).shift() ?? null;
    }

    findRemove(filter) {
        return this.find(filter).map((tok) => tok.remove());
    }

    findNested(filter) {
        return this.find(filter, Walk.Continue);
    }

    walk(callback) {
        let res = callback(this);
        [res = Walk.Continue] = [res];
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

    unwrap(up = 0) {
        let children = this.children;
        let ref = this;
        while (up !== 0) {
            ref = ref.parent;
            up--;
        }
        let idx = ref.index;
        let parent = ref.parent;
        ref.parent = null;
        parent.children.splice(idx, 1, ...children.map((child) => {
            child.parent = parent;
            return child;
        }));
    }

    remove() {
        let idx = this.index;
        let parent = this.parent;
        this.parent = null;
        parent.children.splice(idx, 1);
        return this;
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

    closest(filter, trail = []) {
        filter = toPredicate(filter);
        if (filter(this)) {
            return [this, trail.reverse()];
        }
        if (this.parent === null) {
            return null;
        }
        trail.push(this.index);
        return this.parent.closest(filter, trail);
    }

    replace(token) {
        let idx = this.index;
        let parent = this.parent;
        this.parent = null;
        parent.children.splice(idx, 1, token);
        token.parent = parent;
        return token;
    }

    nextSibling() {
        return this.sibling(1);
    }

    prevSibling() {
        return this.sibling(-1);
    }

    sibling(n) {
        return this.parent.children[this.index + n] ?? null;
    }

    getContainer(withTrail = true) {
        let [container, trail] = this.closest(Container);
        return withTrail ? [container, trail] : container;
    }
}

function filterReturnCast(res = false, defWalk) {
    res = typeof res === 'boolean' ? [res ? defWalk : Walk.Continue, res] : res;
    res = typeof res === 'number' ? [res, false] : res;
    return res;
}
