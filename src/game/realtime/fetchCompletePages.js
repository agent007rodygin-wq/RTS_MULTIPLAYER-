/** Fetch a complete initial result in page order, with bounded parallel reads. */
export async function fetchCompletePages(fetchPage, concurrency = 3) {
    const first = await fetchPage(1);
    if (!first || !Array.isArray(first.items)) throw new Error('Invalid page items');
    const results = [first.items];
    const totalPages = first.totalPages;
    const totalItems = first.totalItems;
    if (!Number.isSafeInteger(totalItems) || totalItems < 0) throw new Error('Invalid pagination total');
    if (!Number.isSafeInteger(totalPages) || totalPages < 0) throw new Error('Missing complete pagination metadata');
    const complete = () => {
        const unique = new Map();
        for (const record of results.flat()) {
            if (!record || typeof record.id !== 'string' || !record.id) throw new Error('Invalid record identity');
            unique.set(record.id, record);
        }
        if (totalItems > 0 && unique.size === 0) throw new Error('Incomplete page result');
        return [...unique.values()];
    };
    if (totalPages <= 1) return complete();
    let nextPage = 2;
    let failed = false;
    const worker = async () => {
        while (!failed && nextPage <= totalPages) {
            const page = nextPage++;
            try {
                const result = await fetchPage(page);
                if (!result || !Array.isArray(result.items)) throw new Error('Invalid page items');
                results[page - 1] = result.items;
            } catch (error) { failed = true; throw error; }
        }
    };
    const workers = Number.isSafeInteger(concurrency) ? Math.min(3, Math.max(1, concurrency)) : 1;
    await Promise.all(Array.from({ length: Math.min(workers, totalPages - 1) }, worker));
    return complete();
}
