import AppError from './AppError.js';

export default class InvalidLeftSideExpression extends AppError {
    constructor() {
        super('invalid left side expression');
    }
}
