import { parseSync } from 'rolldown/utils';

export function moduleStatements(path, source) {
  const { program, errors } = parseSync(path, source);
  if (errors.length) throw new SyntaxError(`${path}: ${errors[0].message}${errors[0].codeframe ?? ''}`);
  return program.body;
}

// Follow static imports and re-exports, including side effects. Type-only
// specifiers can occur inside an otherwise ordinary value declaration.
export function runtimeSpecifiers(path, source) {
  const dependencies = [];
  for (const node of moduleStatements(path, source)) {
    if (!node.source || !['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type)) continue;
    if (node.importKind === 'type' || node.exportKind === 'type') continue;
    if (node.specifiers?.length && node.specifiers.every(s => s.importKind === 'type' || s.exportKind === 'type')) continue;
    dependencies.push(node.source.value);
  }
  return dependencies;
}
