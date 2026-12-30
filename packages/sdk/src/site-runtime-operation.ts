import { siteRuntimeOperations } from 'src/site-runtime-operations.generated.js';

type Field =
	| { const: string }
	| { type: 'string'; minLength?: number; maxLength?: number }
	| { type: 'integer'; minimum?: number }
	| { type: 'object'; fields?: Fields }
	| { type: 'array'; items: 'object'; maxItems: number };
type Fields = Readonly<Record<string, Field>>;
type Operation = {
	pluginKey: string;
	operationKey: string;
	method: 'POST';
	path: string;
	effect: 'read';
	input: Fields;
	result: Fields;
	countMatches?: { count: string; array: string };
};

type Value<F extends Field> = F extends { const: infer Text extends string }
	? Text
	: F extends { type: 'string' }
		? string
		: F extends { type: 'integer' }
			? number
			: F extends { type: 'object'; fields: infer Nested extends Fields }
				? Values<Nested>
				: F extends { type: 'array' }
					? Record<string, unknown>[]
					: Record<string, unknown>;
type Values<Schema extends Fields> = { -readonly [Key in keyof Schema]: Value<Schema[Key]> };
type Declaration = (typeof siteRuntimeOperations)[number];
type RunArgs<D extends Declaration = Declaration> = D extends Declaration
	? [
			pluginKey: D['pluginKey'],
			operationKey: D['operationKey'],
			input: Values<D['input']>,
			options?: { signal?: AbortSignal },
		]
	: never;
type Result<Args extends RunArgs> = Values<
	Extract<Declaration, { pluginKey: Args[0]; operationKey: Args[1] }>['result']
> & { requestId: string };

export type SiteRuntimeRun = <Args extends RunArgs>(...args: Args) => Promise<Result<Args>>;

function record(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function matches(value: unknown, field: Field): boolean {
	if ('const' in field) return value === field.const;
	switch (field.type) {
		case 'string':
			return (
				typeof value === 'string' &&
				value.trim().length >= (field.minLength ?? 0) &&
				value.trim().length <= (field.maxLength ?? Infinity)
			);
		case 'integer':
			return typeof value === 'number' && Number.isSafeInteger(value) && value >= (field.minimum ?? -Infinity);
		case 'object':
			return record(value) && (!field.fields || matchesFields(value, field.fields));
		case 'array':
			return Array.isArray(value) && value.length <= field.maxItems && value.every(record);
	}
}

function matchesFields(data: Record<string, unknown>, fields: Fields) {
	return Object.entries(fields).every(([key, field]) => Object.hasOwn(data, key) && matches(data[key], field));
}

const operations: readonly Operation[] = siteRuntimeOperations;

function checkedInput(input: unknown, fields: Fields) {
	if (!record(input) || Object.keys(input).some(key => !Object.hasOwn(fields, key)))
		throw new TypeError('Invalid Site runtime operation input.');
	const body = Object.fromEntries(Object.entries(input));
	if (!matchesFields(body, fields)) throw new TypeError('Invalid Site runtime operation input.');
	return Object.fromEntries(
		Object.entries(body).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
	);
}

export function siteRuntimeInvocation(args: RunArgs) {
	const [pluginKey, operationKey, input, options] = args;
	const operation = operations.find(entry => entry.pluginKey === pluginKey && entry.operationKey === operationKey);
	if (
		!operation ||
		operation.effect !== 'read' ||
		operation.method !== 'POST' ||
		!/^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\/[a-z0-9]+(?:[-_][a-z0-9]+)*)+$/.test(operation.path)
	)
		throw new TypeError('Unsupported Site runtime operation.');
	if (options && (!record(options) || Object.keys(options).some(key => key !== 'signal')))
		throw new TypeError('Invalid Site runtime operation options.');
	return { operation, input: checkedInput(input, operation.input), signal: options?.signal };
}

export function checkSiteRuntimeResult(data: unknown, { result, countMatches }: Operation) {
	if (!record(data) || !matchesFields(data, result)) return false;
	if (!countMatches) return true;
	const array = data[countMatches.array];
	return Array.isArray(array) && data[countMatches.count] === array.length;
}
