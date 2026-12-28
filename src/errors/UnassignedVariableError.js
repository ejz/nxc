import AppError from './AppError.js';

export default class UnassignedVariableError extends AppError {
    constructor(name) {
        super('variable %q is unassigned', name);
    }
}
