# Program

Program -> ~Sep* (Statement ~Sep*)*

# Global

Sep -> Space | Newline+ | Comment
InlineSep -> Sep
Space -> /^[ \t]+/
Newline -> '\r\n' | '\r' | '\n'
Comment -> SinglelineComment | MultilineComment
SinglelineComment -> '//' ^ * (Newline | Eof)
MultilineComment -> '/*' ^ * '*/'
DecNum -> '0' | /^[1-9][0-9]*/
Comma -> ~Sep* ',' ~Sep*
Eof -> /^$/
HexNum -> /^0[xX][0-9a-fA-F]+/
BinNum -> /^0[bB][0-1]+/
OctNum -> /^0[oO][0-7]+/
Num -> BinNum | OctNum | HexNum | DecNum
Int -> Sign? Num
Sign -> '+' | '-'
Terminator -> InlineSep* (';' | Eof | ?(Sep | '}'))
Identifier -> /^[_a-zA-Z][_a-zA-Z0-9]*/
Literal -> SingleQuotedLiteral | DoubleQuotedLiteral
SingleQuotedLiteral -> "'" SingleQuotedLiteralBody "'"
DoubleQuotedLiteral -> '"' DoubleQuotedLiteralBody '"'
SingleQuotedLiteralBody -> /^(([^'\\]+|\\r|\\n|\\t|\\'|\\\\|\\)*)(?=')/
DoubleQuotedLiteralBody -> /^(([^"\\]+|\\r|\\n|\\t|\\"|\\\\|\\)*)(?=")/

# Statement

Statement ->
    EmptyStatement
    | ExpressionStatement
    | Declaration
    | RegularBlock
    | AssemblerBlock
EmptyStatement -> ';'
RegularBlock -> '{' ^ ~Sep* (Statement ~Sep*)* '}'

# ExpressionStatement

ExpressionStatement -> Expression Terminator
Expression ->
    AssignmentExpression
    | Identifier
    | Literal
    | ParenthesizedExpression
ParenthesizedExpression -> '(' ~Sep* Expression ~Sep* ')'
AssignmentExpression -> Identifier ~Sep* AssignmentOperator ~Sep* ^ Expression
AssignmentOperator -> '='

# Declaration

Declaration -> VariableDeclaration
VariableDeclaration ->
    `let` Sep+
    VariableDeclarator
    (Comma VariableDeclarator)* Terminator
VariableDeclarator -> Identifier VariableInit?
VariableInit -> ~Sep* '=' ~Sep* Expression

# AssemblerBlock

AssemblerBlock -> `asm` ~Sep* '{' ^ ~Sep* (AssemblerStatement ~Sep*)* '}'
AssemblerStatement ->
    AssemblerEmptyStatement
    | AssemblerLabelStatement
    | AssemblerOperation
    | AssemblerInstruction
AssemblerLabelStatement -> AssemblerLabel Terminator
AssemblerEmptyStatement -> ';'
AssemblerInstruction ->
    (AssemblerLabel InlineSep+)?
    AssemblerInstructionName
    AssemblerInstructionOperandSize?
    (InlineSep+ AssemblerArguments)?
    Terminator
AssemblerInstructionName ->
    AssemblerInstructionNamePart
    ('.' AssemblerInstructionNamePart)*
AssemblerInstructionNamePart -> /^[a-zA-Z][a-zA-Z0-9]*/
AssemblerInstructionOperandSize -> '.' DecNum
AssemblerArguments -> AssemblerArgument (Comma AssemblerArgument)*
AssemblerArgument ->
    AssemblerReference
    | AssemblerAddress
    | AssemblerRegister
    | AssemblerLabelName
    | AssemblerInteger
    | AssemblerSib
AssemblerReference -> '$' DecNum
AssemblerRegister -> /^[a-z][a-z0-9]*/
AssemblerAddress -> AssemblerAddressSegment? ':' Int
AssemblerAddressSegment -> AssemblerRegister | Num
AssemblerInteger -> Int
AssemblerSib -> '['
    ^
    ~Sep* AssemblerSibOperand
    (
        ~Sep* AssemblerSibOperation ~Sep*
        AssemblerSibOperand
    )*
    ~Sep*
']'
AssemblerSibOperation -> '+' | '-' | '*'
AssemblerSibOperand -> AssemblerRegister | Int
AssemblerOperation ->
    (AssemblerLabel InlineSep+)?
    AssemblerArgument
    ~Sep* AssemblerOperationName ~Sep*
    ^
    AssemblerArguments
    Terminator
AssemblerOperationName -> '=' | '++' | '--' | '!='
AssemblerLabel -> AssemblerLabelName ':'
AssemblerLabelName -> Identifier
