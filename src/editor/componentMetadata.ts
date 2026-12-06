import ts from 'typescript'

function optionsObject(expression: ts.Expression): ts.ObjectLiteralExpression | undefined {
  if (ts.isObjectLiteralExpression(expression)) return expression
  if (ts.isCallExpression(expression) && expression.arguments[0] && ts.isObjectLiteralExpression(expression.arguments[0])) {
    return expression.arguments[0]
  }
}

function optionValue(object: ts.ObjectLiteralExpression | undefined, key: string) {
  const prop = object?.properties.find(p => p.name && ts.isPropertyName(p.name) && p.name.getText().replace(/^['"]|['"]$/g, '') === key)
  return prop && ts.isPropertyAssignment(prop) ? prop.initializer : undefined
}

export function registeredComponents(tree: ts.SourceFile, parent: string, setup: boolean) {
  const imports = new Map<string, string>()
  let options: ts.ObjectLiteralExpression | undefined
  for (const statement of tree.statements) {
    if (ts.isExportAssignment(statement)) options = optionsObject(statement.expression)
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue
    const name = statement.importClause?.name?.text
    const spec = statement.moduleSpecifier.text
    if (name && /^(?:\.{1,2}\/|\/)[^?#]*\.vue$/.test(spec)) {
      imports.set(name, new URL(spec, 'https://project.invalid' + parent).pathname)
    }
  }
  if (setup) return imports
  const registered = new Map<string, string>()
  const components = optionValue(options, 'components')
  if (components && ts.isObjectLiteralExpression(components)) {
    for (const prop of components.properties) {
      if (!ts.isPropertyAssignment(prop) && !ts.isShorthandPropertyAssignment(prop)) continue
      const binding = ts.isShorthandPropertyAssignment(prop) ? prop.name : prop.initializer
      const path = ts.isIdentifier(binding) && imports.get(binding.text)
      if (path && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))) registered.set(prop.name.text, path)
    }
  }
  return registered
}

export function componentMembers(tree: ts.SourceFile, checker: ts.TypeChecker) {
  const props = new Set<string>()
  const events = new Set<string>()
  function collectRuntime(names: Set<string>, value?: ts.Expression) {
    if (!value) return
    if (ts.isArrayLiteralExpression(value)) {
      for (const element of value.elements) if (ts.isStringLiteralLike(element)) names.add(element.text)
    } else {
      const type = checker.getTypeAtLocation(value)
      if (!checker.isArrayLikeType(type)) {
        for (const property of type.getProperties()) names.add(property.name)
      }
    }
  }
  function collectMacro(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const macro = node.expression.text
      if (macro === 'defineProps' || macro === 'defineEmits') {
        const names = macro === 'defineProps' ? props : events
        const arg = node.typeArguments?.[0]
        if (arg) {
          const type = checker.getTypeFromTypeNode(arg)
          for (const prop of type.getProperties()) names.add(prop.name)
          if (macro === 'defineEmits') for (const sig of type.getCallSignatures()) {
            const event = sig.getParameters()[0]
            if (!event) continue
            const eventType = checker.getTypeOfSymbolAtLocation(event, node)
            for (const part of eventType.isUnion() ? eventType.types : [eventType]) {
              if (part.isStringLiteral()) events.add(part.value)
            }
          }
        } else collectRuntime(names, node.arguments[0])
      } else if (macro === 'defineModel') {
        const arg = node.arguments[0]
        const name = arg && ts.isStringLiteralLike(arg) ? arg.text : 'modelValue'
        props.add(name)
        events.add('update:' + name)
      }
    }
    ts.forEachChild(node, collectMacro)
  }
  for (const statement of tree.statements) {
    if (ts.isExportAssignment(statement)) {
      const object = optionsObject(statement.expression)
      collectRuntime(props, optionValue(object, 'props'))
      collectRuntime(events, optionValue(object, 'emits'))
    } else collectMacro(statement)
  }
  return { props, events }
}

export function kebab(name: string) {
  return name.replace(/\B([A-Z])/g, '-$1').toLowerCase()
}
