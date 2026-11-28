<script lang="ts">
    import { bookColor } from "$lib/cover";
    import type { PageProps } from "./$types";
    import type { Book } from "$lib/types";
    import BookCover from "$lib/BookCover.svelte";
    import Toast from "$lib/Toast.svelte";
    import { replaceState, invalidateAll } from "$app/navigation";
    import { page } from "$app/state";

    // The whole library: filter by list, search by title or author. On a
    // phone, everything shows as the year's reads and the books to read; on a
    // wide window, as one grid.
    let { data }: PageProps = $props();

    type Filter = "all" | "reading" | "planned" | "read";
    let filter = $state<Filter>("all");
    let q = $state("");
    let search: HTMLInputElement;

    const hits = (b: Book) =>
        !q || b.title.toLowerCase().includes(q.toLowerCase()) || b.author.toLowerCase().includes(q.toLowerCase());

    const all = $derived([...data.reading, ...data.allRead, ...data.planned]);
    const total = $derived(data.reading.length + data.allRead.length + data.planned.length);
    const CHIPS = $derived([
        { key: "all" as const, label: "All", n: total },
        { key: "reading" as const, label: "Reading", n: data.reading.length },
        { key: "planned" as const, label: "To read", n: data.planned.length },
        { key: "read" as const, label: "Read", n: data.allRead.length },
    ]);
    const shown = $derived(
        (filter === "all" ? all : filter === "reading" ? data.reading : filter === "planned" ? data.planned : data.allRead).filter(hits),
    );
    const readThisYear = $derived(data.read.filter(hits));
    const toRead = $derived(data.planned.filter(hits));

    const at = $derived(data.years.indexOf(data.year));
    const prevYear = $derived(at > 0 ? data.years[at - 1] : null);
    const nextYear = $derived(at < data.years.length - 1 ? data.years[at + 1] : null);

    const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

    // The top bar's search opens the shelf with ?search, ready to type.
    $effect(() => {
        if (page.url.searchParams.has("search")) search.focus();
    });

    // Drop the import's counts from the address once the toast has gone, so a
    // reload doesn't show it again.
    function toastDone() {
        const url = new URL(page.url);
        url.searchParams.delete("added");
        url.searchParams.delete("updated");
        replaceState(url, page.state);
    }

    // While the app looks covers up, each one shows as it arrives.
    $effect(() => {
        if (!data.findingCovers) return;
        const timer = setTimeout(() => invalidateAll(), 2000);
        return () => clearTimeout(timer);
    });
</script>

{#snippet tile(book: Book, under: "author" | "stars")}
    {@const c = bookColor(book.id)}
    <li class="tile">
        <a href="/book/{book.id}">
            <span class="cover" style="background:{c.bg}">
                <BookCover title={book.title} color={c} coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
            </span>
            <span class="ttl">{book.title}</span>
            {#if under === "stars" && book.rating}
                <span class="stars" aria-label="{book.rating} stars">{stars(book.rating)}</span>
            {:else}
                <span class="by">{book.author}</span>
            {/if}
        </a>
    </li>
{/snippet}

<main class="wrap screen shelf">
    <div class="head">
        <h1 class="page-h">Shelf</h1>
        <label class="search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
            <input bind:this={search} type="search" aria-label="Search your shelf" placeholder="Search your shelf…" bind:value={q} />
        </label>
    </div>

    <div class="chips" role="group" aria-label="Show">
        {#each CHIPS as chip}
            <button type="button" class="act chip" aria-pressed={filter === chip.key} onclick={() => (filter = chip.key)}>
                {chip.label} <span>{chip.n}</span>
            </button>
        {/each}
    </div>

    {#if total === 0}
        <p class="empty by">Your shelf is empty. Add what you're reading now, what you've finished, or what you'd like to read next.</p>
    {:else if shown.length === 0}
        <p class="empty by" role="status">No books match “{q}”.</p>
    {/if}

    <!-- Wide: one grid of what the filter shows. -->
    <ul class="tiles grid wide-only" aria-label="Books">
        {#each shown as book (book.id)}
            {@render tile(book, filter === "read" ? "stars" : "author")}
        {/each}
    </ul>

    <!-- Phone: All is the year's reads and what's to read; a filter or a
         search, its books. -->
    <div class="phone-only">
        {#if filter === "all" && !q}
            {#if readThisYear.length || prevYear}
                <div class="hd">
                    <h2>Read in {data.year}</h2>
                    <span class="years">
                        {#if prevYear}<a href="?year={prevYear}" aria-label="Read in {prevYear}">‹ {prevYear}</a>{/if}
                        {#if nextYear}<a href="?year={nextYear}" aria-label="Read in {nextYear}">{nextYear} ›</a>{/if}
                    </span>
                </div>
                <ul class="tiles">
                    {#each readThisYear as book (book.id)}
                        {@render tile(book, "stars")}
                    {/each}
                </ul>
            {/if}
            {#if toRead.length}
                <div class="hd"><h2>To read</h2><span>{toRead.length}</span></div>
                <ul class="tiles">
                    {#each toRead as book (book.id)}
                        {@render tile(book, "author")}
                    {/each}
                </ul>
            {/if}
        {:else}
            <ul class="tiles filtered">
                {#each shown as book (book.id)}
                    {@render tile(book, filter === "read" ? "stars" : "author")}
                {/each}
            </ul>
        {/if}
    </div>

    {#if data.toast}
        <Toast message={data.toast} ondone={toastDone} />
    {/if}
</main>

<style>
    .wide-only {
        display: none !important;
    }

    @media (min-width: 720px) {
        .wide-only {
            display: grid !important;
        }

        .phone-only {
            display: none !important;
        }
    }

    .page-h {
        margin: 0;
        font-size: 1.6rem;
    }

    .head {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .search {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 14px;
        border: 1px solid var(--border);
        border-radius: 99px;
        background: var(--surface);
        color: var(--text-3);
    }

    .search:focus-within {
        border-color: var(--accent);
    }

    .search svg {
        width: 16px;
        height: 16px;
        flex: none;
    }

    .search input {
        flex: 1;
        min-width: 0;
        min-height: 38px;
        border: none;
        outline: none;
        background: none;
        color: var(--text);
        font: inherit;
        font-size: 0.85rem;
    }

    .chips {
        display: flex;
        gap: 18px;
        margin: 6px 0 0;
        padding-bottom: 4px;
        overflow-x: auto;
        scrollbar-width: none;
    }

    .chip {
        flex: none;
    }

    .chip span {
        display: inline-block;
        margin-left: 2px;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .chip[aria-pressed="true"] span {
        color: inherit;
    }

    .empty {
        margin: 20px 0;
    }

    .by {
        color: var(--text-3);
        font-size: 0.7rem;
    }

    .empty.by {
        font-size: 0.9rem;
    }

    .hd {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        margin: 18px 0 10px;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--border);
    }

    .hd h2 {
        margin: 0;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.15rem;
    }

    .hd span,
    .hd a {
        color: var(--text-3);
        font-size: 0.8rem;
    }

    .years {
        display: flex;
        gap: 12px;
    }

    .tiles {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px 12px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .tiles.filtered {
        margin-top: 14px;
    }

    .tile {
        min-width: 0;
    }

    .tile a {
        display: flex;
        flex-direction: column;
        color: var(--text);
    }

    .cover {
        position: relative;
        width: 100%;
        aspect-ratio: 2 / 3;
        border-radius: 2px 4px 4px 2px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
    }

    .ttl {
        margin-top: 6px;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 0.8rem;
        line-height: 1.2;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

    .tile .by {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .stars {
        color: var(--accent);
        letter-spacing: 0.06em;
        font-size: 0.75rem;
    }

    @media (min-width: 720px) {
        .shelf {
            padding-top: 26px;
        }

        .page-h {
            font-size: 2rem;
        }

        .head {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
        }

        .search {
            width: 280px;
        }

        .chips {
            margin: 14px 0;
        }

        .grid {
            grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
            gap: 18px 14px;
        }
    }
</style>
