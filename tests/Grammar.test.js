import tape from 'tape';
import tapePromise from 'tape-promise';

import Lexer from '../src/Lexer.js';
import Grammar from '../src/Grammar.js';

const test = tapePromise.default(tape);

test('Grammar / 1', (t) => {
    let grammar = new Grammar({
        grammarFileContent: [
            'A -> `a`',
            'AA -> A',
            'AAA -> AA',
            'B -> `b`',
            'BB -> B',
            'BBB -> BB',
            'AB -> A B',
            'AAABBB -> AAA BBB',
            'AORB -> A | B',
            'AAAORBBB -> AAA | BBB',
            'A1 -> `a` | `b`',
            'A2 -> `a` `b`',
            'S1 -> \'string\'',
            'R1 -> /a|b|c/i /1|2|3/',
            'P1 -> ((`a`) (`b`) (`c`))',
            'P2 -> ((`a`) | (`b`) | (`c`))',
            'O1 -> `a`? `b`? `c`',
            'O2 -> (`a`)? (`b`)? (`c`)',
            'M1 -> `a`* `b`+ `c`',
            'M2 -> (`a`)* (`b`)+ (`c`)',
            'G1 -> `a` * `b`',
            'ASSERT -> (`a` ^ `b`) | (`a` `c`) | (`b` `c`)',
            'PLUS -> `a` `b`+',
            'LOOKUP -> `a` * (/./ ?`a`) /./',
        ].join('\n'),
    });
    let cases = [
        ['`a`', 'a'],
        ['A', 'a'],
        ['AAA', 'a'],
        ['AB', 'ab'],
        ['AAABBB', 'ab'],
        ['AORB', 'a'],
        ['AORB', 'b'],
        ['AAAORBBB', 'a'],
        ['AAAORBBB', 'b'],
        ['A1', 'a'],
        ['A1', 'b'],
        ['A2', 'ab'],
        ['S1', 'string'],
        ['R1', 'a1'],
        ['R1', 'B2'],
        ['R1', 'c3'],
        ['P1', 'abc'],
        ['P2', 'a'],
        ['P2', 'b'],
        ['P2', 'c'],
        ['O1', 'c'],
        ['O1', 'ac'],
        ['O1', 'bc'],
        ['O1', 'abc'],
        ['O2', 'c'],
        ['O2', 'ac'],
        ['O2', 'bc'],
        ['O2', 'abc'],
        ['M1', 'bc'],
        ['M1', 'bbc'],
        ['M1', 'abc'],
        ['M1', 'abbc'],
        ['M2', 'bc'],
        ['M2', 'bbc'],
        ['M2', 'abc'],
        ['M2', 'abbc'],
        ['G1', 'ab'],
        ['G1', 'a1b'],
        ['G1', 'a11b'],
        ['G1', `a${'1'.repeat(100)}b`],
        ['G1', `aaa`, true],
        ['ASSERT', `ab`],
        ['ASSERT', `bc`],
        ['ASSERT', `ac`, true, true],
        ['PLUS', `ab`],
        ['PLUS', `a`, true],
        ['LOOKUP', 'a1111a'],
    ];
    for (let [tt, input, isNull = false, gotError = false] of cases) {
        let lexer = new Lexer(input);
        let token, error = false;
        try {
            token = grammar.tokenizeBackend(tt, lexer);
        } catch {
            error = true;
            token = null;
        }
        if (gotError) {
            t.ok(error);
        } else {
            t.ok(!error);
        }
        if (isNull) {
            t.ok(token === null);
            continue;
        }
        t.ok(token !== null);
        t.equals(token.toString(), input);
        t.equals(lexer.isEof(), true);
    }
    t.end();
});

test('Grammar / 2', (t) => {
    let grammar = new Grammar({
        grammarFileContent: [
            'B -> `b`',
            'A -> \'a\'',
            'C -> /^c/',
            'AA -> A',
            'AAA -> AA',
            'BN -> `b`*',
            'AB -> `a` | `b`',
            'ABN -> `a` | `b`*',
            'PQ -> `p` `q`',
            'PQN -> `p` `q`*',
            'PQO -> `p` `q`?',
            'Para1PQN -> (`p`) (`q`*)',
            'Para1PQO -> (`p`) (`q`?)',
            'Para2PQN -> (`p`) (`q`)*',
            'Para2PQO -> (`p`) (`q`)?',
            'test1 -> `a` (`b` `c`)? `d`',
            'test2 -> `a` (`b` `c`)? `b`',
            'test3 -> `a` (`b` | `c`) `d`',
            'l11 -> `11`',
            'l12 -> `12`',
            'l21 -> `21`',
            'l22 -> `22`',
            'l1 -> l11 | l12',
            'l2 -> l21 | l22',
            'alt1 -> (l11 | l12) | (l21 | l22)',
            'alt2 -> (l1) | (l2)',
            'alt3 -> l11 | (l12 | l21) | l22',
            'rec1 -> (l11 | (l12 | (l21 | l22)))',
            'rec2 -> (((l11)) | ((l12) | ((l21) | ((l22)))))',
            'gr1 -> * (`a` `a` `b`)',
        ].join('\n'),
    });
    let cases = [
        ['`b`', 'b'],
        ['B', 'b'],
        ['C', 'c'],
        ['AAA', 'a'],
        ['AB', 'a'],
        ['AB', 'b'],
        ['BN', ''],
        ['BN', 'b'],
        ['BN', 'bb'],
        ['ABN', 'a'],
        ['ABN', ''],
        ['ABN', 'b'],
        ['ABN', 'bb'],
        ['PQ', 'pq'],
        ['PQN', 'p'],
        ['PQN', 'pq'],
        ['PQN', 'pqq'],
        ['PQO', 'p'],
        ['PQO', 'pq'],
        ['Para1PQN', 'p'],
        ['Para1PQN', 'pq'],
        ['Para1PQN', 'pqq'],
        ['Para1PQO', 'p'],
        ['Para1PQO', 'pq'],
        ['Para2PQN', 'p'],
        ['Para2PQN', 'pq'],
        ['Para2PQN', 'pqq'],
        ['Para2PQO', 'p'],
        ['Para2PQO', 'pq'],
        ['test1', 'abcd'],
        ['test1', 'ad'],
        ['test2', 'abcb'],
        ['test2', 'ab'],
        ['test3', 'abd'],
        ['test3', 'acd'],
        ['alt1', '11'],
        ['alt1', '12'],
        ['alt1', '21'],
        ['alt1', '22'],
        ['alt2', '11'],
        ['alt2', '12'],
        ['alt2', '21'],
        ['alt2', '22'],
        ['alt3', '11'],
        ['alt3', '12'],
        ['alt3', '21'],
        ['alt3', '22'],
        ['rec1', '11'],
        ['rec1', '12'],
        ['rec1', '21'],
        ['rec1', '22'],
        ['rec2', '11'],
        ['rec2', '12'],
        ['rec2', '21'],
        ['rec2', '22'],
        ['gr1', 'aab'],
        ['gr1', 'aaab'],
    ];
    for (let [tt, input] of cases) {
        let lexer = new Lexer(input);
        let token = grammar.tokenizeBackend(tt, lexer);
        t.equals(token.toString(), input);
        t.equals(lexer.isEof(), true);
    }
    t.end();
});

test.only('Grammar / 3', (t) => {
    let grammar = new Grammar({
        grammarFileContent: [
            'Single -> `single`',
            'Opt -> `opt`?',
            'Rpt -> `r`*',
            'Chc -> `a` | `b`',
            'Seq -> `a` `b`',
            'Ref -> (`a`)',
            'Gr1 -> * `a`',
            'L1 -> `b`* ?`a` `a`',
            'Ign -> `a` ~`b`+ `c`',
            'IgnB -> `b`',
            'IgnTe -> `a` ~IgnB+ `c`',
        ].join('\n'),
    });
    let cases1 = [
        ['Single', 'single', ['Single', ' `single`']],
        ['Opt', 'opt', ['Opt', ' Optional', '  `opt`']],
        ['Opt', '', ['Opt', ' Optional']],
        ['Rpt', 'rr', ['Rpt', ' Repeat', '  `r`', '  `r`']],
        ['Chc', 'a', ['Chc', ' Choice', '  `a`']],
        ['Seq', 'ab', ['Seq', ' Sequence', '  `a`', '  `b`']],
        ['Ref', 'a', ['Ref', ' Group', '  `a`']],
        ['Gr1', 'a', ['Gr1', ' Sequence', '  *', '  `a`']],
        ['Gr1', 'bbba', ['Gr1', ' Sequence', '  *', '  `a`']],
        ['L1', 'bbba', ['L1', ' Sequence', '  Repeat', '   `b`', '   `b`', '   `b`', '  Lookup', '  `a`']],
        ['Ign', 'abc', ['Ign', ' Sequence', '  `a`', '  Ignore', '   Repeat', '    `b`', '  `c`']],
    ];
    let cases2 = [
        ['Single', 'single', ['Single', ' `single`']],
        ['Opt', 'opt', ['Opt', ' `opt`']],
        ['Opt', '', ['Opt']],
        ['Rpt', 'rr', ['Rpt', ' `r`', ' `r`']],
        ['Chc', 'a', ['Chc', ' `a`']],
        ['Seq', 'ab', ['Seq', ' `a`', ' `b`']],
        ['Ref', 'a', ['Ref', ' `a`']],
        ['Gr1', 'a', ['Gr1', ' *', ' `a`']],
        ['Gr1', 'bbba', ['Gr1', ' *', ' `a`']],
        ['L1', 'bbba', ['L1', ' `b`', ' `b`', ' `b`', ' `a`']],
        ['Ign', 'abc', ['Ign', ' `a`', ' `c`']],
        ['IgnTe', 'abc', ['IgnTe', ' `a`', ' `c`']],
    ];
    for (let [tt, input, tree] of cases1) {
        let lexer = new Lexer(input);
        let token = grammar.tokenizeBackend(tt, lexer);
        t.equals(lexer.isEof(), true);
        t.deepEqual(token.toTree(' '), tree);
    }
    for (let [tt, input, tree] of cases2) {
        let lexer = new Lexer(input);
        let token = grammar.tokenizeBackend(tt, lexer);
        t.equals(lexer.isEof(), true);
        grammar.treeShake(token);
        t.deepEqual(token.toTree(' '), tree);
    }
    t.end();
});

test('Grammar / 4', (t) => {
    let grammar = new Grammar({
        grammarFileContent: [
            'lk1 -> `a`* ?`l`',
            'lk2 -> `a`* ?(`a` | `l`)',
        ].join('\n'),
    });
    let cases = [
        ['lk1', 'aaaal', 'l'],
        ['lk2', 'aaaal', 'l'],
    ];
    for (let [tt, input, tail = ''] of cases) {
        let lexer = new Lexer(input);
        let token = grammar.tokenizeBackend(tt, lexer);
        t.equals(token.toString(), input.slice(0, tail.length === 0 ? undefined : -tail.length));
        t.equals(lexer.tail, tail);
    }
    t.end();
});

test('Grammar / 5', (t) => {
    let grammar = new Grammar({
        grammarFileContent: [
            'term -> term1 term2 ^ term3',
            'term1 -> `kw`',
            'term2 -> \'{\'',
            'term3 -> \';\'',
            'final -> term | `kw{a` | `kw`',
        ].join('\n'),
    });
    let cases = [
        ['final', 'kw'],
        ['final', 'kw{;'],
        ['final', 'kw{', true],
        ['final', 'kw{a', true],
    ];
    for (let [tt, input, error = false] of cases) {
        let lexer = new Lexer(input);
        let fn = () => grammar.tokenizeBackend(tt, lexer);
        if (error) {
            t.throws(fn);
            continue;
        }
        let token = fn();
        t.equals(token.toString(), input);
        t.equals(lexer.isEof(), true);
    }
    t.end();
});

test('Grammar / 6', (t) => {
    let grammar = new Grammar();
    let cases = [
        ['SinglelineComment', '//'],
        ['SinglelineComment', '//1'],
        ['SinglelineComment', '//\n'],
        ['SinglelineComment', '//1\n'],
        ['SinglelineComment', '//\r\n'],
        ['SinglelineComment', '//\r\r', '//\r'],
        ['SinglelineComment', '// a\n1', '// a\n'],
        ['SinglelineComment', '// a\n'],
        ['MultilineComment', '/**/'],
        ['MultilineComment', '/* \n */'],
        ['MultilineComment', '/* b */'],
        ['Sep', ' '],
        ['Sep', ' \t '],
        ['Sep', '\r\n'],
        ['InlineSep', ' '],
        ['Program', '{}'],
        ['Program', ' {/* */} '],
        ['Program', ' {//\n} '],
        ['Program', ' ; '],
        ['Program', ' ; { ; }'],
        ['AssemblerBlock', 'asm{}'],
        ['AssemblerBlock', 'asm{/**/}'],
        ['AssemblerBlock', 'asm{;}'],
        ['AssemblerInstruction', 'ins'],
        ['AssemblerBlock', 'asm{ins}'],
        ['AssemblerInstruction', 'ins.32'],
        ['AssemblerBlock', 'asm{ins.32}'],
        ['AssemblerInstruction', 'ins.32 eax'],
        ['AssemblerBlock', 'asm{ins.32 eax}'],
        ['AssemblerInstruction', 'ins.32 eax,\nebx'],
        ['AssemblerBlock', 'asm{ins.32 eax,\nebx}'],
        ['DecNum', '0'],
        ['DecNum', '5'],
        ['AssemblerArgument', '$0'],
        ['AssemblerArgument', 'eax'],
        ['AssemblerArgument', ':1000'],
        ['AssemblerArgument', 'eax:1000'],
        ['AssemblerArgument', '-1'],
        ['AssemblerArgument', '[eax]'],
        ['AssemblerArgument', '[eax + 1]'],
        ['AssemblerArgument', '[1 + 4 *  eax]'],
        ['AssemblerArgument', '[1 + eax * 4]'],
        ['AssemblerArgument', '[eax + ebx * 4 + 0x1000]'],
        ['AssemblerBlock', 'asm{ins1;ins2}'],
        ['AssemblerInstruction', 'ins1'],
        ['AssemblerInstruction', 'ins1\nins2', 'ins1'],
        ['AssemblerBlock', 'asm{ins1\nins2}'],
        ['AssemblerStatement', 'ins1', 'ins1'],
        ['AssemblerStatement', 'ins1\nins2', 'ins1'],
        ['AssemblerStatement', 'ins1 arg1', 'ins1 arg1'],
        ['ExpressionStatement', 'a = b = c', 'a = b = c'],
        ['Literal', '""'],
        ['Literal', '\'\''],
        ['Literal', '"a"'],
        ['Literal', '\'a\''],
        ['Literal', '"\\""'],
        ['Literal', "'\\''"],
    ];
    for (let [tt, input, expected = input] of cases) {
        let lexer = new Lexer(input);
        let token = grammar.tokenizeBackend(tt, lexer);
        t.equals(token.toString(), expected);
    }
    t.end();
});

test('Grammar / 7', (t) => {
    let grammar = new Grammar();
    let cases = [
        ['VariableDeclaration', 'let a;'],
        ['VariableDeclaration', 'let\na'],
        ['VariableDeclaration', 'let a , b'],
    ];
    for (let [tt, input, expected = input] of cases) {
        let lexer = new Lexer(input);
        let token = grammar.tokenizeBackend(tt, lexer);
        t.equals(token.toString(), expected);
    }
    t.end();
});
