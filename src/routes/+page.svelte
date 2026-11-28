<script lang="ts">
    import { enhance } from "$app/forms";
    import { invalidateAll } from "$app/navigation";
    import type { PageProps } from "./$types";
    import type { Book } from "$lib/types";
    import BookCover from "$lib/BookCover.svelte";
    import GoalRing from "$lib/GoalRing.svelte";
    import FinishSheet from "$lib/FinishSheet.svelte";
    import Toast from "$lib/Toast.svelte";
    import { bookColor } from "$lib/cover";
    import { paceLabel } from "$lib/pace";

    // Reading: what's open now, with the page you're on a tap away, then what's
    // next and how the year is going.
    let { data }: PageProps = $props();

    const dateLine = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
    });

    let finishing = $state<Book | null>(null);
    let toast = $state("");
    // The page typed into each book's logger, by book id.
    let pages = $state<Record<string, number | undefined>>({});

    const pageOf = (b: Book) => pages[b.id] ?? b.pagesRead ?? 0;
    // What the book says until a page is typed, then what that page would make it.
    const pct = (b: Book) =>
        pages[b.id] !== undefined && b.totalPages
            ? Math.min(100, Math.round((pageOf(b) / b.totalPages) * 100))
            : b.progress;
    function jump(b: Book, n: number) {
        const next = pageOf(b) + n;
        pages[b.id] = b.totalPages ? Math.min(b.totalPages, next) : next;
    }

    // While the app looks covers up, each one shows as it arrives.
    $effect(() => {
        if (!data.findingCovers) return;
        const timer = setTimeout(() => invalidateAll(), 2000);
        return () => clearTimeout(timer);
    });
</script>

<main class="wrap screen home">
    <p class="it date">{dateLine}</p>
    <h1 class="page-h">Reading now</h1>

    {#if data.empty}
        <section class="first">
            <h2>Start your reading journal</h2>
            <p>
                Add the book you're reading now. Log the page you reach each
                day, and mark it finished when you're done.
            </p>
            <a href="/add" class="primary">Add a book</a>
            <p class="small">
                Have a backup? <a href="/library">Restore it</a>.
            </p>
        </section>
    {:else if data.reading.length === 0}
        <section class="idle">
            <p>You're not reading anything right now.</p>
            {#if data.upNext.length}
                <p class="it">Start one from your list:</p>
            {:else}
                <a href="/add" class="primary">Add a book</a>
            {/if}
        </section>
    {/if}

    <div class="now">
        {#each data.reading as book (book.id)}
            {@const c = bookColor(book.id)}
            <article class="card" aria-labelledby="t-{book.id}">
                <a href="/book/{book.id}" class="cover" style="background:{c.bg}" tabindex="-1" aria-hidden="true">
                    <BookCover title={book.title} color={c} coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
                </a>
                <div class="body">
                    <h2 id="t-{book.id}" class="title"><a href="/book/{book.id}">{book.title}</a></h2>
                    <p class="author">{book.author}</p>

                    <p class="where">
                        {#if book.totalPages}
                            <span class="big">{pageOf(book)}</span>
                            <span class="it">of {book.totalPages} · {pct(book)}%</span>
                        {:else}
                            <span class="big">{pct(book)}%</span>
                        {/if}
                    </p>
                    <div class="bar" aria-hidden="true"><div style="width:{pct(book)}%"></div></div>
                </div>

                <div class="act">
                    <form
                        class="logger"
                        method="POST"
                        action="/book/{book.id}?/updateProgress"
                        use:enhance={() => {
                            const at = pageOf(book);
                            return async ({ result, update }) => {
                                if (result.type === "success") {
                                    await update({ reset: false });
                                    delete pages[book.id];
                                    toast = `Saved: page ${at} of ${book.title}`;
                                } else {
                                    toast = "That didn't save. Try again.";
                                }
                            };
                        }}
                    >
                        <label class="on">
                            <span class="long">I'm on page</span><span class="short" aria-hidden="true">Page</span>
                            <input
                                type="number"
                                name="pagesRead"
                                inputmode="numeric"
                                min="0"
                                max={book.totalPages || undefined}
                                value={pageOf(book)}
                                oninput={(e) => (pages[book.id] = Number(e.currentTarget.value))}
                            />
                        </label>
                        <button type="button" class="chip" onclick={() => jump(book, 10)} aria-label="+10 pages">+10</button>
                        <button type="button" class="chip" onclick={() => jump(book, 25)} aria-label="+25 pages">+25</button>
                        <button class="save">Save</button>
                    </form>

                    <button type="button" class="finish" onclick={() => (finishing = book)}>Finished it</button>
                </div>
            </article>
        {/each}
    </div>

    {#if data.upNext.length}
        <section class="next">
            <div class="row-h">
                <h2>Up next</h2>
                <a href="/shelf" class="more">Whole shelf</a>
            </div>
            <ul class="covers">
                {#each data.upNext.slice(0, 8) as book (book.id)}
                    {@const c = bookColor(book.id)}
                    <li>
                        <a href="/book/{book.id}" class="mini" style="background:{c.bg}">
                            <span class="vh">{book.title} by {book.author}</span>
                            <BookCover title={book.title} color={c} small coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
                        </a>
                        <form method="POST" action="/book/{book.id}?/startReading" use:enhance>
                            <button class="start">Start</button>
                        </form>
                    </li>
                {/each}
            </ul>
        </section>
    {/if}

    {#if !data.empty}
        <a href="/year" class="year">
            <GoalRing read={data.stats.read} goal={data.stats.goal} size={84} />
            <div>
                <p class="y-h">{data.stats.year} so far</p>
                <p class="y-pace">{paceLabel(data.stats.read, data.stats.goal)}</p>
                <p class="it">{data.stats.pagesRead.toLocaleString()} pages read</p>
            </div>
            <span class="arrow" aria-hidden="true">›</span>
        </a>
    {/if}
</main>

{#if finishing}
    <FinishSheet
        book={finishing}
        count={data.stats.read + 1}
        goal={data.stats.goal}
        onclose={() => (finishing = null)}
        onfinished={(m) => (toast = m)}
    />
{/if}

{#if toast}
    {#key toast}
        <Toast message={toast} ondone={() => (toast = "")} />
    {/key}
{/if}

<style>
    .home {
        max-width: 760px;
    }

    .date {
        margin: 0 0 2px;
    }

    .first,
    .idle {
        margin-top: 20px;
        padding: 24px;
        border: 1px solid var(--border);
        border-radius: var(--r-xl);
        background: var(--surface);
    }

    .first h2 {
        margin: 0 0 8px;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.3rem;
    }

    .first p,
    .idle p {
        margin: 0 0 14px;
        color: var(--text-2);
    }

    .first .small {
        margin: 14px 0 0;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .first .small a {
        color: var(--accent);
    }

    .primary {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        padding: 0 18px;
        border-radius: var(--r);
        background: var(--accent);
        color: var(--on-accent);
        font-weight: 600;
        text-decoration: none;
    }

    .now {
        display: flex;
        flex-direction: column;
        gap: 16px;
        margin-top: 20px;
    }

    .card {
        display: grid;
        grid-template-columns: 96px 1fr;
        column-gap: 20px;
        padding: 20px;
        border: 1px solid var(--border);
        border-radius: var(--r-xl);
        background: var(--surface);
    }

    .cover {
        grid-row: span 2;
        position: relative;
        width: 96px;
        height: 144px;
        border-radius: 2px 4px 4px 2px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
    }

    .body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }

    .title {
        margin: 0;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.25rem;
        line-height: 1.25;
    }

    .title a {
        color: var(--text);
        text-decoration: none;
    }

    .author {
        margin: 2px 0 0;
        color: var(--text-3);
        font-size: 0.9rem;
    }

    .where {
        margin: 12px 0 6px;
        display: flex;
        align-items: baseline;
        gap: 8px;
    }

    .big {
        font-family: var(--font-serif);
        font-size: 1.9rem;
        font-weight: 500;
        line-height: 1;
        font-variant-numeric: lining-nums tabular-nums;
    }

    .bar {
        height: 4px;
        border-radius: 99px;
        background: var(--surface-2);
        overflow: hidden;
    }

    .bar div {
        height: 100%;
        background: var(--accent);
        border-radius: 99px;
    }

    .act {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 16px;
        margin-top: 14px;
    }

    .logger {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .on {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.9rem;
        color: var(--text-2);
    }

    .short {
        display: none;
    }

    .vh {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }

    .on input {
        width: 84px;
        min-height: 44px;
        padding: 0 10px;
        border: 1px solid var(--rule);
        border-radius: var(--r);
        background: var(--bg);
        color: var(--text);
        font: inherit;
        font-size: 1rem;
        font-variant-numeric: tabular-nums;
    }

    .chip,
    .save,
    .finish,
    .start {
        min-height: 44px;
        padding: 0 14px;
        border-radius: var(--r);
        font: inherit;
        font-size: 0.9rem;
        font-weight: 600;
        cursor: pointer;
    }

    .chip {
        border: 1px solid var(--rule);
        background: var(--surface);
        color: var(--text-2);
    }

    .save {
        border: none;
        background: var(--accent);
        color: var(--on-accent);
    }

    .finish {
        margin-left: auto;
        padding: 0 4px;
        border: none;
        background: none;
        color: var(--accent);
    }

    .next {
        margin-top: 32px;
    }

    .row-h {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
    }

    .row-h h2 {
        margin: 0;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.2rem;
    }

    .more {
        color: var(--accent);
        font-size: 0.9rem;
        text-decoration: none;
    }

    .covers {
        display: flex;
        gap: 14px;
        margin: 12px 0 0;
        padding: 0 0 4px;
        list-style: none;
        overflow-x: auto;
    }

    .covers li {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
    }

    .mini {
        position: relative;
        width: 72px;
        height: 108px;
        border-radius: 2px 4px 4px 2px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
    }

    .start {
        min-height: 32px;
        padding: 0 12px;
        border: 1px solid var(--rule);
        background: var(--surface);
        color: var(--accent);
        font-size: 0.8rem;
    }

    .year {
        display: flex;
        align-items: center;
        gap: 18px;
        margin-top: 32px;
        padding: 18px 20px;
        border: 1px solid var(--border);
        border-radius: var(--r-xl);
        background: var(--surface);
        color: var(--text);
        text-decoration: none;
    }

    .year div {
        flex: 1;
    }

    .year p {
        margin: 0;
    }

    .y-h {
        font-family: var(--font-serif);
        font-size: 1.15rem;
        font-weight: 500;
    }

    .y-pace {
        color: var(--text-2);
        font-size: 0.95rem;
    }

    .arrow {
        font-size: 1.6rem;
        color: var(--text-3);
    }

    @media (max-width: 719px) {
        .card {
            grid-template-columns: 64px 1fr;
            column-gap: 14px;
            padding: 16px;
        }

        .cover {
            grid-row: auto;
            width: 64px;
            height: 96px;
        }

        .act {
            grid-column: 1 / -1;
        }

        .logger {
            flex: 1;
        }

        .on .long {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }

        .on .short {
            display: inline;
        }

        .on input {
            width: 72px;
        }

        .logger .save {
            margin-left: auto;
        }

        .finish {
            margin-left: 0;
        }
    }

    /* The narrowest phones: the field speaks for itself. */
    @media (max-width: 359px) {
        .on .short {
            display: none;
        }

        .on input {
            width: 60px;
        }

        .chip {
            padding: 0 10px;
        }
    }
</style>
