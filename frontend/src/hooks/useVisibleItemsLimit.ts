import { useCallback, useRef } from 'react';

// Limits a list to its first `count` items and lets the user scroll to see the rest.
// The height is measured from the real items (not a fixed pixel value), so it stays
// correct when rows wrap on small screens or contain longer text.
// Usage: <ul ref={useVisibleItemsLimit(4)} className="overflow-y-auto">…</ul>
export function useVisibleItemsLimit<T extends HTMLElement>(count: number) {
    const cleanupRef = useRef<(() => void) | null>(null);

    return useCallback(
        (list: T | null) => {
            cleanupRef.current?.();
            cleanupRef.current = null;
            if (!list) return;

            const update = () => {
                const items = Array.from(list.children) as HTMLElement[];
                if (items.length <= count) {
                    list.style.maxHeight = '';
                    return;
                }
                const last = items[count - 1];
                const style = getComputedStyle(list);
                // Bottom of the last visible item, measured from the top of the list's content.
                const bottom =
                    last.getBoundingClientRect().bottom -
                    list.getBoundingClientRect().top +
                    list.scrollTop -
                    parseFloat(style.borderTopWidth);
                list.style.maxHeight = `${Math.ceil(bottom + parseFloat(style.paddingBottom))}px`;
            };

            const resizeObserver = new ResizeObserver(update);
            const watchItems = () => {
                resizeObserver.disconnect();
                resizeObserver.observe(list);
                for (const item of Array.from(list.children)) resizeObserver.observe(item);
            };
            // Items added or removed (new request, file removed): measure again.
            const mutationObserver = new MutationObserver(() => {
                watchItems();
                update();
            });

            watchItems();
            mutationObserver.observe(list, { childList: true });
            update();

            cleanupRef.current = () => {
                resizeObserver.disconnect();
                mutationObserver.disconnect();
                list.style.maxHeight = '';
            };
        },
        [count],
    );
}
