import AppError from './AppError.js';

export default class LexerError extends AppError {
    constructor(/*childError*/) {
        super();
    }
}
