import AppError from './AppError.js';

export default class AlreadyDeclaredVariableError extends AppError {
    constructor(name) {
        super('variable %q already declared', name);
    }
}
