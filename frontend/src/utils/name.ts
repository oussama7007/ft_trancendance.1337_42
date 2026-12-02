import validator from 'validator';

export function isLettersOnlyName(name: string): boolean {
    const nameWithoutSpaces = name.replace(/\s/g, '');

    return (
        validator.isAlpha(nameWithoutSpaces) ||
        validator.isAlpha(nameWithoutSpaces, 'ar')
    );
}
