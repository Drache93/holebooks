<script lang="ts">
    import { page } from "$app/state";

    // The app's sections. On a wide window they sit in a bar across the top,
    // with what each holds beside its name (on the Mac the bar is the window's
    // title bar, with the traffic lights at its left). On a phone they sit in
    // a bar along the bottom, with Add in the middle of it.
    let {
        counts,
        firstRun = false,
        onadd,
    }: {
        counts: { reading: number; shelf: number; read: number; goal: number };
        // The first screen of an empty library has no tab bar on a phone.
        firstRun?: boolean;
        onadd: () => void;
    } = $props();

    const TABS = $derived([
        { href: "/", label: "Reading", count: String(counts.reading) },
        { href: "/shelf", label: "Shelf", count: String(counts.shelf) },
        { href: "/year", label: "Year", count: `${counts.read}/${counts.goal}` },
    ]);

    const here = (href: string) => page.url.pathname === href;

    function add(e: MouseEvent) {
        e.preventDefault();
        onadd();
    }
</script>

{#snippet gear()}
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3h3.4l.5 2.4a7 7 0 0 1 1.7 1l2.3-.8 1.7 2.9-1.8 1.6a7 7 0 0 1 0 2l1.8 1.6-1.7 2.9-2.3-.8a7 7 0 0 1-1.7 1l-.5 2.4h-3.4l-.5-2.4a7 7 0 0 1-1.7-1l-2.3.8-1.7-2.9 1.8-1.6a7 7 0 0 1 0-2L4.1 8.5l1.7-2.9 2.3.8a7 7 0 0 1 1.7-1z" /><circle cx="12" cy="12" r="2.8" /></svg>
{/snippet}

<header class="topbar">
    <a href="/" class="brand">Holebooks</a>
    <nav class="seg" aria-label="Sections">
        {#each TABS as tab}
            <a href={tab.href} aria-current={here(tab.href) ? "page" : undefined}>{tab.label}<em>{tab.count}</em></a>
        {/each}
    </nav>
    <div class="tright">
        <a href="/shelf?search" class="ibtn" aria-label="Search your shelf">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
        </a>
        <a href="/add" class="act main" onclick={add}>+ Add</a>
        <a href="/settings" class="ibtn" class:on={here("/settings")} aria-label="Settings" aria-current={here("/settings") ? "page" : undefined}>
            {@render gear()}
        </a>
    </div>
</header>

{#if !firstRun}
    <nav class="tabbar" aria-label="Sections">
        <a href="/" aria-current={here("/") ? "page" : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
            Reading
        </a>
        <a href="/shelf" aria-current={here("/shelf") ? "page" : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 4v16M9 4v16M14 5l4 15M3 20h18" /></svg>
            Shelf
        </a>
        <a href="/add" class="add" aria-label="Add a book" onclick={add}>
            <span class="plus" aria-hidden="true">+</span>
            Add
        </a>
        <a href="/year" aria-current={here("/year") ? "page" : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 8 8h-8z" /></svg>
            Year
        </a>
        <a href="/settings" aria-current={here("/settings") ? "page" : undefined}>
            {@render gear()}
            Settings
        </a>
    </nav>
{/if}

<style>
    /* ── Wide: a bar across the top ── */
    .topbar {
        position: sticky;
        top: 0;
        z-index: 100;
        height: var(--bar);
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 0 16px 0 max(16px, var(--lights));
        border-bottom: 1px solid var(--border);
        background: var(--bg);
    }

    .brand {
        font-family: var(--font-serif);
        font-size: 1.05rem;
        margin-right: 6px;
        color: var(--text);
        white-space: nowrap;
    }

    .seg {
        display: flex;
        gap: 22px;
        margin: 0 auto;
    }

    /* The current section is underlined once, under its name and count. */
    .seg a {
        position: relative;
        display: inline-flex;
        min-height: 32px;
        align-items: center;
        font-family: var(--font-serif);
        font-size: 1rem;
        color: var(--text-2);
        white-space: nowrap;
    }

    .seg a::after {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        bottom: 2px;
        height: 1.5px;
        border-radius: 1px;
        background: transparent;
    }

    .seg em {
        margin-left: 5px;
        font-style: italic;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .seg a:hover::after {
        background: var(--rule);
    }

    .seg a[aria-current="page"] {
        color: var(--accent);
        font-weight: 500;
    }

    .seg a[aria-current="page"]::after {
        background: var(--accent);
    }

    .seg a[aria-current="page"] em {
        color: var(--accent);
    }

    .tright {
        display: flex;
        align-items: center;
        gap: 14px;
    }

    .ibtn {
        width: 32px;
        height: 32px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: var(--text-3);
    }

    .ibtn:hover,
    .ibtn.on {
        color: var(--accent);
    }

    .ibtn svg {
        width: 18px;
        height: 18px;
    }

    /* ── Phone: a bar along the bottom, Add in its middle ── */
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
            padding: 6px 6px calc(6px + env(safe-area-inset-bottom));
            border-top: 1px solid var(--border);
            background: var(--bg);
        }

        .tabbar a {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 2px;
            padding: 6px 0;
            font-size: 0.68rem;
            color: var(--text-3);
        }

        .tabbar a svg {
            width: 22px;
            height: 22px;
        }

        .tabbar a[aria-current="page"] {
            color: var(--accent);
        }

        .tabbar .plus {
            height: 22px;
            font-family: var(--font-serif);
            font-style: italic;
            font-size: 1.7rem;
            line-height: 22px;
            color: var(--accent);
        }

        .tabbar .add {
            color: var(--accent);
        }

        /* A narrow Mac window keeps its top bar: it is the title bar. */
        :global(:root[data-window="mac"]) .topbar {
            display: flex;
        }

        :global(:root[data-window="mac"]) .tabbar {
            display: none;
        }
    }
</style>
