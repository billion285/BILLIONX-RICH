import { lazy, ComponentType, LazyExoticComponent } from 'react';

export const lazyWithRetry = (
    componentImport: () => Promise<{ default: ComponentType<any> }>
): LazyExoticComponent<ComponentType<any>> =>
    lazy(async () => {
        let retryCount = 0;
        try {
            retryCount = parseInt(
                window.sessionStorage.getItem('lazy-retry-count') || '0',
                10
            );
        } catch (e) {
            console.warn("sessionStorage is restricted, lazy retry count may not persist.");
        }

        try {
            const component = await componentImport();
            // Reset retry count on success
            try {
                window.sessionStorage.setItem('lazy-retry-count', '0');
            } catch (e) {
                // Ignore storage errors on success reset
            }
            return component;
        } catch (error) {
            if (retryCount < 2) {
                // Increment retry counter
                try {
                    window.sessionStorage.setItem('lazy-retry-count', String(retryCount + 1));
                } catch (e) {
                    console.warn("sessionStorage is restricted, lazy retry count may not be incremented.");
                }

                // Cache-busting reload: add timestamp to URL so CDN/Cloudflare can't serve stale chunks
                const url = new URL(window.location.href);
                url.searchParams.set('_r', String(Date.now()));
                window.location.href = url.toString();

                // Return a never-resolving promise while the page reloads
                return new Promise(() => { });
            }

            // All retries exhausted — reset counter and throw to show ErrorBoundary
            try {
                window.sessionStorage.setItem('lazy-retry-count', '0');
            } catch (e) {
                // Ignore
            }
            throw error;
        }
    });
