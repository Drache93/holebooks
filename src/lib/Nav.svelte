<script lang="ts">
    import { page } from "$app/state";

    // The app's sections. On a wide window they sit in a bar across the top
    // (under the Mac's traffic lights, which keep the strip above it); on a
    // phone, in a bar along the bottom within reach of a thumb.
    const TABS = [
        { href: "/", label: "Reading" },
        { href: "/shelf", label: "Shelf" },
        { href: "/year", label: "Year" }
    ];

    const here = (href: string) => page.url.pathname === href;
</script>

<header class="topbar">
    <div class="topbar-row">
        <a href="/" class="brand">Holebooks</a>
        <nav class="tabs" aria-label="Sections">
            {#each TABS as tab}
                <a href={tab.href} aria-current={here(tab.href) ? "page" : undefined}>{tab.label}</a>
            {/each}
        </nav>
        <div class="actions">
            <a href="/add" class="add">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path d="M6 1v10M1 6h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                </svg>
                Add a book
            </a>
            <a href="/settings" class="icon" aria-label="Settings" aria-current={here("/settings") ? "page" : undefined}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
                </svg>
            </a>
        </div>
    </div>
</header>

<nav class="tabbar" aria-label="Sections">
    <a href="/" aria-current={here("/") ? "page" : undefined}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
        Reading
    </a>
    <a href="/shelf" aria-current={here("/shelf") ? "page" : undefined}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 4v16M9 4v16M14 5l4 15M3 20h18" /></svg>
        Shelf
    </a>
    <a href="/add" class="tab-add" aria-label="Add a book">
        <span>
            <svg width="16" height="16" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M6 1v10M1 6h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
        </span>
    </a>
    <a href="/year" aria-current={here("/year") ? "page" : undefined}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 8 8h-8z" /></svg>
        Year
    </a>
    <a href="/settings" aria-current={here("/settings") ? "page" : undefined}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></svg>
        Settings
    </a>
</nav>

<style>
    /* ── Wide: a bar across the top ── */
    .topbar {
        position: sticky;
        top: 0;
        z-index: 100;
        padding-top: var(--titlebar);
        background: color-mix(in srgb, var(--bg) 88%, transparent);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border-bottom: 1px solid var(--border);
    }

    .topbar-row {
        max-width: var(--page-max);
        margin-inline: auto;
        padding-inline: var(--page-pad);
        height: 56px;
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 16px;
    }

    .brand {
        font-family: var(--font-serif);
        font-size: 1.15rem;
        font-weight: 500;
        color: var(--text);
        justify-self: start;
    }

    .tabs {
        display: flex;
        gap: 2px;
        padding: 3px;
        border-radius: 99px;
        background: var(--surface-2);
    }

    .tabs a {
        padding: 6px 18px;
        border-radius: 99px;
        font-size: 0.9rem;
        font-weight: 500;
        color: var(--text-2);
        transition: background 0.15s, color 0.15s;
    }

    .tabs a:hover {
        color: var(--text);
    }

    .tabs a[aria-current="page"] {
        background: var(--surface);
        color: var(--text);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
    }

    .actions {
        justify-self: end;
        display: flex;
        align-items: center;
        gap: 10px;
    }

    .add {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 16px;
        border-radius: 99px;
        background: var(--text);
        color: var(--bg);
        font-size: 0.875rem;
        font-weight: 600;
        white-space: nowrap;
    }

    .add:hover {
        opacity: 0.88;
    }

    .icon {
        width: 36px;
        height: 36px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        border: 1px solid var(--rule);
        color: var(--text-2);
    }

    .icon[aria-current="page"] {
        border-color: var(--accent);
        color: var(--accent);
    }

    /* ── Phone: a bar along the bottom ── */
    .tabbar {
        display: none;
    }

    @media (max-width: 719px) {
        .topbar {
            display: none;
        }

        .tabbar {
            position: fixed;
            left: 0;
            right: 0;
            bottom: 0;
            z-index: 100;
            display: flex;
            align-items: stretch;
            padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
            background: color-mix(in srgb, var(--bg) 92%, transparent);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            border-top: 1px solid var(--border);
        }

        .tabbar a {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 2px;
            padding: 4px 0;
            font-size: 0.7rem;
            font-weight: 500;
            color: var(--text-3);
        }

        .tabbar a svg {
            width: 22px;
            height: 22px;
        }

        .tabbar a[aria-current="page"] {
            color: var(--accent);
        }

        .tab-add {
            justify-content: center;
        }

        .tab-add span {
            width: 44px;
            height: 44px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--text);
            color: var(--bg);
        }
    }
</style>
