/** The expression uses something this evaluator does not know, so its answer is not known either. */
export class UnknownJq extends Error {}

/** The expression is one jq itself refuses for this value. */
export class JqError extends Error {}

/** Marks an object that holds only some of the fields GitHub sends; reading another one is unknown, not null. */
export const PARTIAL: unique symbol = Symbol("partial");

type Filter = (value: unknown) => unknown[];

const TOKEN = /\s*(==|!=|\/\/|\.\.|@\w+|\.?[A-Za-z_]\w*|\d+(?:\.\d+)?|[.[\](){}|,:;<>+\-?])/y;

function kind(value: unknown): string {
    return value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
}

function truthy(value: unknown): boolean {
    return value !== null && value !== false;
}

function same(a: unknown, b: unknown): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

function text(value: unknown): string {
    return typeof value === "string" ? value : JSON.stringify(value);
}

function field(value: unknown, name: string): unknown {
    if (value === null) {
        return null;
    }
    if (kind(value) !== "object") {
        throw new JqError(`expected an object but got: ${kind(value)}`);
    }
    const held = value as Record<string | symbol, unknown>;
    if (held[name] === undefined && held[PARTIAL] === true) {
        throw new UnknownJq(name);
    }
    return held[name] ?? null;
}

function items(value: unknown): unknown[] {
    if (Array.isArray(value)) {
        return value;
    }
    if (kind(value) === "object") {
        return Object.values(value as object);
    }
    throw new JqError(`cannot iterate over: ${kind(value)}`);
}

function list(value: unknown): unknown[] {
    if (!Array.isArray(value)) {
        throw new JqError(`expected an array but got: ${kind(value)}`);
    }
    return value;
}

function string(value: unknown): string {
    if (typeof value !== "string") {
        throw new JqError(`expected a string but got: ${kind(value)}`);
    }
    return value;
}

function compare(a: unknown, b: unknown): number {
    if (kind(a) !== kind(b) || !["number", "string"].includes(kind(a))) {
        throw new UnknownJq("an ordering of values that are not two numbers or two strings");
    }
    return (a as string) < (b as string) ? -1 : (a as string) > (b as string) ? 1 : 0;
}

function length(value: unknown): number {
    if (value === null) {
        return 0;
    }
    if (typeof value === "boolean") {
        throw new JqError("a boolean has no length");
    }
    return typeof value === "number" ? Math.abs(value) : typeof value === "string" ? [...value].length : items(value).length;
}

function contains(value: unknown, part: unknown): boolean {
    if (Array.isArray(value) && Array.isArray(part)) {
        return part.every((p: unknown) => value.some((v: unknown) => kind(v) === kind(p) && contains(v, p)));
    }
    if (kind(value) === "object" && kind(part) === "object") {
        throw new UnknownJq("contains of an object");
    }
    return typeof value === "string" ? value.includes(string(part)) : same(value, part);
}

/** The value as jq encodes it, keys in order. An object held only in part has no such text. */
function encodable(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(encodable);
    }
    if (kind(value) !== "object") {
        return value;
    }
    if ((value as Record<symbol, unknown>)[PARTIAL] === true) {
        throw new UnknownJq("the text of an object held only in part");
    }
    const held = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(held).sort().map((name: string) => [name, encodable(held[name])]));
}

function sorted(values: unknown[], by: Filter): unknown[] {
    return [...values].sort((a: unknown, b: unknown) => compare(by(a)[0], by(b)[0]));
}

const PLAIN: Record<string, (value: unknown) => unknown> = {
    length,
    not: (v) => !truthy(v),
    tostring: text,
    ascii_downcase: (v) => string(v).toLowerCase(),
    "@json": (v) => JSON.stringify(encodable(v)),
    "@tsv": (v) => list(v).map((x: unknown) => (x === null ? "" : text(x).replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r"))).join("\t"),
};

/** Functions of one argument, given the input and each value of the argument. */
const WITH_VALUE: Record<string, (value: unknown, arg: unknown) => unknown> = {
    join: (v, sep) => list(v).map((x: unknown) => (x === null ? "" : text(x))).join(string(sep)),
    contains,
    startswith: (v, s) => string(v).startsWith(string(s)),
    endswith: (v, s) => string(v).endsWith(string(s)),
    split: (v, by) => (string(v) === "" ? [] : string(v).split(string(by))),
    index: (v, s) => {
        const at: number = Array.isArray(v) ? v.findIndex((x: unknown) => same(x, s)) : string(v).indexOf(string(s));
        return at < 0 ? null : at;
    },
};

/** Functions whose argument is run on each value they look at. */
const WITH_FILTER: Record<string, (value: unknown, filter: Filter) => unknown[]> = {
    select: (v, f) => f(v).filter(truthy).map(() => v),
    map: (v, f) => [items(v).flatMap(f)],
    any: (v, f) => [items(v).some((x: unknown) => f(x).some(truthy))],
    sort_by: (v, f) => [sorted(list(v), f)],
};

class Parser {
    private at = 0;

    constructor(private readonly source: string) {}

    whole(): Filter {
        const filter: Filter = this.pipe();
        if (this.source.slice(this.at).trim() !== "") {
            throw new UnknownJq(this.source.slice(this.at));
        }
        return filter;
    }

    private peek(): string | undefined {
        TOKEN.lastIndex = this.at;
        return TOKEN.exec(this.source)?.[1];
    }

    private take(token: string): boolean {
        if (this.peek() !== token) {
            return false;
        }
        this.at = TOKEN.lastIndex;
        return true;
    }

    private expect(token: string): void {
        if (!this.take(token)) {
            throw new UnknownJq(`expected ${token} at: ${this.source.slice(this.at)}`);
        }
    }

    private pipe(): Filter {
        const left: Filter = this.comma();
        if (!this.take("|")) {
            return left;
        }
        const right: Filter = this.pipe();
        return (v) => left(v).flatMap(right);
    }

    private comma(): Filter {
        const parts: Filter[] = [this.alternative()];
        while (this.take(",")) {
            parts.push(this.alternative());
        }
        return parts.length === 1 ? parts[0] : (v) => parts.flatMap((p: Filter) => p(v));
    }

    private alternative(): Filter {
        const left: Filter = this.either();
        if (!this.take("//")) {
            return left;
        }
        const right: Filter = this.alternative();
        return (v) => {
            const found: unknown[] = left(v).filter(truthy);
            return found.length > 0 ? found : right(v);
        };
    }

    private either(): Filter {
        let left: Filter = this.both();
        while (this.take("or")) {
            left = this.combine(left, this.both(), (a, b) => truthy(a) || truthy(b));
        }
        return left;
    }

    private both(): Filter {
        let left: Filter = this.comparison();
        while (this.take("and")) {
            left = this.combine(left, this.comparison(), (a, b) => truthy(a) && truthy(b));
        }
        return left;
    }

    private comparison(): Filter {
        const left: Filter = this.postfixed();
        const operators: Record<string, (a: unknown, b: unknown) => boolean> = {
            "==": same,
            "!=": (a, b) => !same(a, b),
        };
        const operator: string = this.peek() ?? "";
        if (!Object.hasOwn(operators, operator)) {
            return left;
        }
        this.take(operator);
        return this.combine(left, this.postfixed(), operators[operator]);
    }

    private combine(left: Filter, right: Filter, join: (a: unknown, b: unknown) => unknown): Filter {
        return (v) => right(v).flatMap((b: unknown) => left(v).map((a: unknown) => join(a, b)));
    }

    private postfixed(): Filter {
        let filter: Filter = this.primary();
        for (;;) {
            const token: string = this.peek() ?? "";
            if (/^\.\w+$/.test(token)) {
                this.take(token);
                filter = this.then(filter, (v) => [field(v, token.slice(1))]);
            } else if (token === "[") {
                filter = this.then(filter, this.brackets());
            } else if (token === "." && /^\s*\.\[/.test(this.source.slice(this.at))) {
                this.take(".");
            } else {
                return filter;
            }
        }
    }

    private then(first: Filter, next: Filter): Filter {
        return (v) => first(v).flatMap(next);
    }

    /** `[]`, `[n]` or `[from:to]` after a value. */
    private brackets(): Filter {
        const inside: RegExpExecArray | null = /^\s*\[\s*(?:(-?\d+)?\s*(:)?\s*(-?\d+)?)\s*\]/.exec(this.source.slice(this.at));
        if (inside === null) {
            throw new UnknownJq(this.source.slice(this.at));
        }
        this.at += inside[0].length;
        const [from, colon, to]: Array<string | undefined> = inside.slice(1);
        if (colon !== undefined) {
            const slice = (v: unknown): unknown => (typeof v === "string" ? [...v].slice(Number(from ?? 0), to === undefined ? undefined : Number(to)).join("") : list(v).slice(Number(from ?? 0), to === undefined ? undefined : Number(to)));
            return (v) => [v === null ? null : slice(v)];
        }
        return from === undefined ? items : (v) => [v === null ? null : (list(v).at(Number(from)) ?? null)];
    }

    private primary(): Filter {
        if (/^\s*"/.test(this.source.slice(this.at))) {
            return this.quoted();
        }
        const token: string = this.peek() ?? "";
        if (/^\.\w+$/.test(token) || token === ".") {
            // The path itself is read by the caller, which starts from the input.
            this.take(".");
            return (v) => [v];
        }
        this.take(token);
        if (/^\d/.test(token)) {
            return () => [Number(token)];
        }
        if (token === "(") {
            const inner: Filter = this.pipe();
            this.expect(")");
            return inner;
        }
        if (token === "[") {
            if (this.take("]")) {
                return () => [[]];
            }
            const inner: Filter = this.pipe();
            this.expect("]");
            return (v) => [inner(v)];
        }
        if (token === "{") {
            return this.object();
        }
        if (token === "if") {
            return this.conditional();
        }
        return this.named(token);
    }

    private named(name: string): Filter {
        const constants: Record<string, unknown> = { true: true, false: false, null: null };
        if (Object.hasOwn(constants, name)) {
            return () => [constants[name]];
        }
        if (Object.hasOwn(PLAIN, name)) {
            return (v) => [PLAIN[name](v)];
        }
        if (name === "empty") {
            return () => [];
        }
        if (!this.take("(")) {
            throw new UnknownJq(name);
        }
        const args: Filter[] = [this.pipe()];
        while (this.take(";")) {
            args.push(this.pipe());
        }
        this.expect(")");
        if (args.length === 1 && Object.hasOwn(WITH_FILTER, name)) {
            return (v) => WITH_FILTER[name](v, args[0]);
        }
        if (args.length === 1 && Object.hasOwn(WITH_VALUE, name)) {
            return (v) => args[0](v).map((arg: unknown) => WITH_VALUE[name](v, arg));
        }
        if (args.length === 2 && name === "any") {
            return (v) => WITH_FILTER[name](args[0](v), args[1]);
        }
        throw new UnknownJq(name);
    }

    /** What follows `if` or `elif`, up to `end`; without an `else` the input passes through. */
    private conditional(): Filter {
        const condition: Filter = this.pipe();
        this.expect("then");
        const yes: Filter = this.pipe();
        let no: Filter = (v) => [v];
        if (this.take("elif")) {
            no = this.conditional();
        } else {
            if (this.take("else")) {
                no = this.pipe();
            }
            this.expect("end");
        }
        return (v) => condition(v).flatMap((c: unknown) => (truthy(c) ? yes(v) : no(v)));
    }

    /** `{name}`, `{name: value}` and `{"name": value}`; a value that holds a comma or a pipe needs brackets, as in jq. */
    private object(): Filter {
        const entries: Array<[string, Filter]> = [];
        while (!this.take("}")) {
            const key: RegExpExecArray | null = /^\s*(?:"(\w+)"|(\w+))/.exec(this.source.slice(this.at));
            if (key === null) {
                throw new UnknownJq(this.source.slice(this.at));
            }
            this.at += key[0].length;
            const name: string = key[1] ?? key[2];
            entries.push([name, this.take(":") ? this.alternative() : (v) => [field(v, name)]]);
            if (!this.take(",") && this.peek() !== "}") {
                throw new UnknownJq(this.source.slice(this.at));
            }
        }
        return (v) =>
            entries.reduce(
                (made: Array<Record<string, unknown>>, [name, value]: [string, Filter]) => made.flatMap((o) => value(v).map((x: unknown) => ({ ...o, [name]: x }))),
                [{}],
            );
    }

    /** A string, with each `\(...)` in it evaluated against the input. */
    private quoted(): Filter {
        this.at = this.source.indexOf('"', this.at) + 1;
        const parts: Filter[] = [];
        let literal = "";
        for (;;) {
            const c: string | undefined = this.source[this.at++];
            if (c === undefined) {
                throw new UnknownJq("an unclosed string");
            }
            if (c !== "\\" && c !== '"') {
                literal += c;
                continue;
            }
            if (c === "\\" && this.source[this.at] !== "(") {
                const escape: string = /^(u[0-9a-fA-F]{4}|["\\/bfnrt])/.exec(this.source.slice(this.at))?.[0] ?? "";
                if (escape === "") {
                    throw new UnknownJq("an unknown escape");
                }
                literal += JSON.parse(`"\\${escape}"`) as string;
                this.at += escape.length;
                continue;
            }
            const held: string = literal;
            literal = "";
            parts.push(() => [held]);
            if (c === '"') {
                return parts.reduce((left: Filter, right: Filter) => this.combine(left, right, (a, b) => text(a) + text(b)));
            }
            this.at++;
            parts.push(this.pipe());
            this.expect(")");
        }
    }
}

/**
 * Evaluate the part of jq that reads of an issue use: paths, slices, pipes, string interpolation,
 * array and object construction, comparisons and a few functions. Anything else throws `UnknownJq`,
 * so that a caller never takes a guess for the answer.
 */
export function evaluateJq(expression: string, value: unknown): unknown[] {
    return new Parser(expression).whole()(value);
}
