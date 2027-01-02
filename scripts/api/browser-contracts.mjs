import { readFile, writeFile } from "node:fs/promises";
import { format } from "prettier";
import { z } from "zod";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { operations } from "./operations.mjs";

const supported = new Set([
  "$schema",
  "type",
  "properties",
  "minLength",
  "maxLength",
  "enum",
  "format",
  "pattern",
  "required",
  "additionalProperties",
  "const",
  "anyOf",
  "minimum",
  "maximum",
  "minItems",
  "maxItems",
  "items",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "propertyNames",
]);
const patterns = new Map();
function compile(schema, value = "value", depth = 0) {
  if (Array.isArray(schema.type))
    return `(${schema.type.map((type) => compile({ ...schema, type }, value, depth)).join(" || ")})`;
  for (const key of Object.keys(schema))
    if (!supported.has(key))
      throw Error(`Unsupported browser schema keyword: ${key}`);
  if (schema.format && !schema.pattern)
    throw Error("A format must have its shared schema's pattern");
  const terms = [];
  if (schema.anyOf)
    terms.push(
      `(${schema.anyOf.map((s) => compile(s, value, depth)).join(" || ")})`,
    );
  if (Object.hasOwn(schema, "const"))
    terms.push(`${value} === ${JSON.stringify(schema.const)}`);
  if (schema.enum)
    terms.push(`${JSON.stringify(schema.enum)}.includes(${value})`);
  if (schema.type === "object") {
    terms.push(`isObject(${value})`);
    for (const [key, child] of Object.entries(schema.properties || {})) {
      const access = `${value}[${JSON.stringify(key)}]`;
      const check = compile(child, access, depth + 1);
      terms.push(
        schema.required?.includes(key)
          ? check
          : `(!Object.hasOwn(${value}, ${JSON.stringify(key)}) || ${check})`,
      );
    }
    if (schema.additionalProperties && Object.keys(schema.additionalProperties).length) {
      const name = `key${depth}`;
      const entry = `entry${depth}`;
      const nameCheck = schema.propertyNames
        ? compile(schema.propertyNames, name, depth + 1)
        : "true";
      const entryCheck = compile(schema.additionalProperties, entry, depth + 1);
      terms.push(`Object.entries(${value}).every(([${name}, ${entry}]) => ${nameCheck} && ${entryCheck})`);
    }
  } else if (schema.type === "array") {
    terms.push(`Array.isArray(${value})`);
    if (schema.minItems !== undefined)
      terms.push(`${value}.length >= ${schema.minItems}`);
    if (schema.maxItems !== undefined)
      terms.push(`${value}.length <= ${schema.maxItems}`);
    if (schema.items)
      terms.push(
        `${value}.every(item${depth} => ${compile(schema.items, `item${depth}`, depth + 1)})`,
      );
  } else if (schema.type === "string") {
    // Membership in a string-only enum already enforces the primitive type.
    if (!schema.enum?.every((entry) => typeof entry === "string"))
      terms.push(`typeof ${value} === "string"`);
    if (schema.minLength !== undefined)
      terms.push(`${value}.length >= ${schema.minLength}`);
    if (schema.maxLength !== undefined)
      terms.push(`${value}.length <= ${schema.maxLength}`);
    if (schema.pattern) {
      if (!patterns.has(schema.pattern))
        patterns.set(schema.pattern, `pattern${patterns.size}`);
      terms.push(`${patterns.get(schema.pattern)}.test(${value})`);
    }
  } else if (["number", "integer"].includes(schema.type)) {
    terms.push(
      `${schema.type === "integer" ? "Number.isSafeInteger" : "Number.isFinite"}(${value})`,
    );
    for (const [key, operator] of [
      ["minimum", ">="],
      ["maximum", "<="],
      ["exclusiveMinimum", ">"],
      ["exclusiveMaximum", "<"],
    ])
      if (schema[key] !== undefined)
        terms.push(`${value} ${operator} ${schema[key]}`);
  } else if (schema.type === "boolean")
    terms.push(`typeof ${value} === "boolean"`);
  else if (schema.type === "null") terms.push(`${value} === null`);
  else if (schema.type !== undefined)
    throw Error(`Unsupported schema type: ${schema.type}`);
  return terms.length ? `(${terms.join(" && ")})` : "true";
}
for (const admin of [false, true]) {
  patterns.clear();
  const selected = operations.filter(
    ([path]) => path.startsWith("/admin/") === admin,
  );
  const outputs = new Set(selected.map(([, , , , output]) => output));
  const validators = Object.entries(responseSchemas)
    .filter(([name]) => outputs.has(name))
    .map(
      ([name, schema]) =>
        `${name}: value => ${compile(z.toJSONSchema(schema, { io: "output" }))}`,
    );
  const routes = selected.map(([path, method, , , output]) => {
    const pattern = ("/api" + path)
      .split("/")
      .map((part) =>
        part === "{id}"
          ? "[a-zA-Z0-9-]{1,80}"
          : part === "{part}"
            ? admin
              ? "(?:0|[1-9][0-9]{0,2})"
              : "[0-9]"
            : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      )
      .join("/");
    const check = path.includes("{")
      ? `new RegExp(${JSON.stringify("^" + pattern + "$")}).test(path)`
      : `path === ${JSON.stringify("/api" + path)}`;
    return `if (method === ${JSON.stringify(method.toUpperCase())} && ${check}) return validators.${output}(data);`;
  });
  const output = await format(
    `// Generated from shared response schemas. Run npm run api:browser:write.
${[...patterns].map(([pattern, name]) => `const ${name} = new RegExp(${JSON.stringify(pattern)});`).join("\n")}
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const validators = {${validators.join(",\n")}};
export function validateAPIResponse(path, method, data) {
 path = new URL(path, "https://first-party.invalid").pathname;
 ${routes.join("\n")}
 return false;
}
`,
    { parser: "babel", printWidth: 80 },
  );
  const target = `src/lib/browser/${admin ? "admin-" : ""}api-contracts.generated.js`;
  if (process.argv.includes("--write")) await writeFile(target, output);
  else if ((await readFile(target, "utf8")) !== output)
    throw Error(
      "Browser API contracts are stale; run npm run api:browser:write",
    );
  console.log(
    `Browser contracts verified: ${selected.length} operations; ${Buffer.byteLength(output)} bytes before minification.`,
  );
}
