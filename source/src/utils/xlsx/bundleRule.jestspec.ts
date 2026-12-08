// Apps that don't call the export functions must be able to drop this whole
// folder, so at module level the writer files hold only imports and
// exports, function declarations, classes without static members, `let`
// without a value, and `const` set to a literal, a regex literal, an arrow
// function or an object / array of literals. No calls, `new`, enums,
// spreads or template literals with substitutions.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';

function isLiteral(node: ts.Expression): boolean {
  if (
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node)
  ) {
    return isLiteral(node.expression);
  }
  if (
    ts.isStringLiteral(node) ||
    ts.isNumericLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isRegularExpressionLiteral(node) ||
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword
  ) {
    return true;
  }
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken
  ) {
    return ts.isNumericLiteral(node.operand);
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.every(
      (element) => !ts.isSpreadElement(element) && isLiteral(element),
    );
  }
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.every(
      (property) =>
        ts.isPropertyAssignment(property) &&
        !ts.isComputedPropertyName(property.name) &&
        isLiteral(property.initializer),
    );
  }
  return false;
}

function problemsOf(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const problems: string[] = [];
  const where = (node: ts.Node) =>
    file.split('/').pop() +
    ':' +
    (source.getLineAndCharacterOfPosition(node.getStart()).line + 1);
  for (const statement of source.statements) {
    if (
      ts.isImportDeclaration(statement) ||
      ts.isExportDeclaration(statement) ||
      ts.isFunctionDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement)
    ) {
      continue;
    }
    if (ts.isClassDeclaration(statement)) {
      for (const member of statement.members) {
        const modifiers = ts.canHaveModifiers(member)
          ? ts.getModifiers(member) || []
          : [];
        if (
          modifiers.some(
            (modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword,
          ) ||
          ts.isClassStaticBlockDeclaration(member)
        ) {
          problems.push(where(member) + ' static class member');
        }
      }
      continue;
    }
    if (ts.isVariableStatement(statement)) {
      const isConst =
        (statement.declarationList.flags & ts.NodeFlags.Const) !== 0;
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) {
          problems.push(where(declaration) + ' destructuring');
          continue;
        }
        const init = declaration.initializer;
        if (!isConst) {
          if (init) {
            problems.push(where(declaration) + ' let with a value');
          }
          continue;
        }
        if (!init || !(isLiteral(init) || ts.isArrowFunction(init))) {
          problems.push(
            where(declaration) +
              ' const ' +
              declaration.name.text +
              ' is not a literal or an arrow function',
          );
        }
      }
      continue;
    }
    problems.push(where(statement) + ' ' + ts.SyntaxKind[statement.kind]);
  }
  return problems;
}

test('the writer files have no module-level work', () => {
  const files = readdirSync(__dirname)
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.jestspec.ts'))
    .map((name) => join(__dirname, name));
  expect(files.length).toBeGreaterThan(10);
  expect(files.flatMap(problemsOf)).toEqual([]);
});

test('the check catches module-level work', () => {
  const sample = join(__dirname, 'testing', 'bundleRuleSample.txt');
  expect(problemsOf(sample)).toEqual([
    'bundleRuleSample.txt:1 const a is not a literal or an arrow function',
    'bundleRuleSample.txt:2 const b is not a literal or an arrow function',
    'bundleRuleSample.txt:3 const c is not a literal or an arrow function',
    'bundleRuleSample.txt:4 let with a value',
    'bundleRuleSample.txt:5 ExpressionStatement',
    'bundleRuleSample.txt:6 EnumDeclaration',
    'bundleRuleSample.txt:7 static class member',
    'bundleRuleSample.txt:8 const e is not a literal or an arrow function',
  ]);
});
