/** The last item that matches; the harness's target library has no `findLast`. */
export function findLast<T>(items: readonly T[], matches: (item: T) => boolean): T | undefined {
    for (let i = items.length - 1; i >= 0; i--) {
        if (matches(items[i])) {
            return items[i];
        }
    }
    return undefined;
}
