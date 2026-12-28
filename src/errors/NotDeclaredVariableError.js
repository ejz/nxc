import AppError from './AppError.js';

export default class NotDeclaredVariableError extends AppError {
    constructor(name) {
        super('variable %q is not declared', name);
    }
}
