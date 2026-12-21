import path from 'node:path';

import parseArgv from '../../src/utils/bin/parseArgv.js';
import InvalidArgumentError from '../../src/errors/InvalidArgumentError.js';
import NoInputFileError from '../../src/errors/NoInputFileError.js';
import InvalidInputFileError from '../../src/errors/InvalidInputFileError.js';
import NoOutputFileError from '../../src/errors/NoOutputFileError.js';
import readFile from '../../src/utils/fs/readFile.js';
import readStream from '../../src/utils/fs/readStream.js';
import ReadFileError from '../../src/errors/ReadFileError.js';
import Compiler from '../../src/Compiler.js';
import writeFile from '../../src/utils/fs/writeFile.js';
import makeFileExecutable from '../../src/utils/fs/makeFileExecutable.js';
import WriteFileError from '../../src/errors/WriteFileError.js';

const EXT = '.nx';
const STD = '-';

export default async function compile({
    positionals,
    currentDirectory,
    logger,
    isStdinStreamTerminal,
    stdinStream,
}) {
    let [
        [inputFile = null, arg = null],
        {output: outputFile = null},
    ] = parseArgv(positionals, {'o|output': true});
    if (arg !== null) {
        throw new InvalidArgumentError(arg);
    }
    if (inputFile === null) {
        if (isStdinStreamTerminal) {
            throw new NoInputFileError;
        }
        inputFile = STD;
    }
    if (
        (inputFile === STD && isStdinStreamTerminal)
        || (inputFile !== STD && !isStdinStreamTerminal)
    ) {
        throw new InvalidInputFileError;
    }
    if (outputFile === null) {
        let ext = path.extname(inputFile);
        if (ext !== EXT) {
            throw new NoOutputFileError;
        }
        outputFile = inputFile.slice(0, -ext.length);
        logger.log('output file %q', outputFile);
    }
    let inputFileBackup = inputFile;
    inputFile = inputFile !== STD ? path.resolve(currentDirectory, inputFile) : inputFile;
    if (inputFileBackup !== inputFile) {
        logger.log('resolve %q -> %q', inputFileBackup, inputFile);
    }
    let outputFileBackup = outputFile;
    outputFile = path.resolve(currentDirectory, outputFile);
    if (outputFileBackup !== outputFile) {
        logger.log('resolve %q -> %q', outputFileBackup, outputFile);
    }
    let inputBuffer;
    if (inputFile === STD) {
        inputBuffer = await readStream(stdinStream, true);
    } else {
        inputBuffer = readFile(inputFile);
        if (inputBuffer === null) {
            throw new ReadFileError(inputFile);
        }
    }
    logger = logger.prefix('%bold', '(Compiler)');
    let compiler = new Compiler({logger});
    let outputBuffer = compiler.compile(inputBuffer);
    if (
        !writeFile(outputFile, outputBuffer)
        || !makeFileExecutable(outputFile)
    ) {
        throw new WriteFileError(outputFile);
    }
    logger.log('written to %q successfully', outputFile);
}
