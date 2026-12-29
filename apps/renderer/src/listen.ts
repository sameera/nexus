/**
 * The thin local listener: a separate entry point whose only job is to call the handler. It
 * is what the renderer is demonstrated against, and it is not on the handler artifact's
 * required path.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

import { DEFAULT_ADDRESS, addressFromEnvironment, type ListenerAddress } from "./config.js";
import { defaultFetch, dependenciesFromEnvironment } from "./environment.js";
import { answerAny, type HandlerDependencies } from "./handler.js";

export interface Listener {
    readonly url: string;
    close(): Promise<void>;
}

export interface ListenerOptions extends HandlerDependencies {
    /** Where to bind. Omitted, the listener starts at the stated default. */
    readonly address?: ListenerAddress;
}

export async function startListener(options: ListenerOptions): Promise<Listener> {
    const { host, port } = options.address ?? DEFAULT_ADDRESS;
    const server = createServer((request, response) => {
        // A reader who went away mid-answer must not end the process that serves the others.
        answer(request, response, options).catch(() => response.destroy());
    });

    await new Promise<void>((resolve) => server.listen(port, host, resolve));
    return { url: boundUrl(server, host), close: () => closed(server) };
}

async function answer(
    request: IncomingMessage,
    response: ServerResponse,
    dependencies: HandlerDependencies,
): Promise<void> {
    // The listener names the handler's request; the handler reads no hostname of its own
    // out of it, so this placeholder host is never part of an answer.
    const answered = await answerAny(
        () => new Request(new URL(request.url ?? "/", "http://renderer.invalid"), {
            method: "GET",
            headers: new Headers(request.headers as Record<string, string>),
        }),
        dependencies,
    );

    const headers: Record<string, string | string[]> = Object.fromEntries(answered.headers);
    const cookies = answered.headers.getSetCookie();
    if (cookies.length > 0) headers["set-cookie"] = cookies;

    response.writeHead(answered.status, headers);
    response.end(Buffer.from(await answered.arrayBuffer()));
}

function boundUrl(server: Server, host: string): string {
    const bound = server.address();
    const port = typeof bound === "object" && bound !== null ? bound.port : 0;
    return `http://${host}:${port}/`;
}

function closed(server: Server): Promise<void> {
    return new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
    );
}

/** Starts the listener from the environment alone: the whole of what running it takes. */
export async function startFromEnvironment(
    env: Record<string, string | undefined>,
    fetcher: HandlerDependencies["fetch"] = defaultFetch,
): Promise<Listener> {
    return await startListener({
        address: addressFromEnvironment(env),
        ...dependenciesFromEnvironment(env, fetcher),
    });
}
