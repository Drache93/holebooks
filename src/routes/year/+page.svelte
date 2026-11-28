<script lang="ts">
    import type { PageProps } from "./$types";
    import BookCover from "$lib/BookCover.svelte";
    import GoalRing from "$lib/GoalRing.svelte";
    import { bookColor } from "$lib/cover";
    import { pace } from "$lib/pace";
    import { byMonth, averageRating } from "$lib/year";

    // The year in books: the ring against the goal, three figures, books by
    // month and every book finished. The goal itself is set in Settings.
    let { data }: PageProps = $props();

    const MONTHS = "JFMAMJJASOND".split("");
    const months = $derived(byMonth(data.read));
    const most = $derived(Math.max(1, ...months));
    const avg = $derived(averageRating(data.read));
    const perBook = $derived(data.stats.read ? Math.round(data.stats.pagesRead / data.stats.read) : 0);
    const ahead = $derived(pace(data.stats.read, data.stats.goal));
    const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
    const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    const month = (i: number) => new Date(2000, i, 1).toLocaleDateString("en-GB", { month: "long" });
</script>

<main class="wrap screen year">
    <h1 class="page-h">{data.year}</h1>

    <div class="summary">
        <span class="ring phone-only"><GoalRing read={data.stats.read} goal={data.stats.goal} size={150} /></span>
        <span class="ring wide-only"><GoalRing read={data.stats.read} goal={data.stats.goal} size={180} /></span>
        <div class="side">
            <dl class="figures">
                <div><dt>pages</dt><dd class="big">{data.stats.pagesRead.toLocaleString("en-GB")}</dd></div>
                <div><dt><span class="phone-only">avg stars</span><span class="wide-only">average stars</span></dt><dd class="big">{avg ?? "–"}</dd></div>
                <div class="phone-only"><dt>pages a book</dt><dd class="big">{perBook.toLocaleString("en-GB")}</dd></div>
                <div class="wide-only">
                    <dt>{data.stats.read >= data.stats.goal ? "goal reached" : ahead >= 0 ? "books ahead of pace" : "books behind pace"}</dt>
                    <dd class="big">{data.stats.read >= data.stats.goal ? "✓" : Math.abs(ahead)}</dd>
                </div>
            </dl>

            <div class="hd phone-only"><h2>Books by month</h2></div>
            <div class="chart">
                <ol class="months" aria-label="Books finished each month">
                    {#each months as n, i}
                        <li class:z={n === 0} style="height:{n ? (n / most) * 60 : 3}px" aria-label="{month(i)}: {n} {n === 1 ? 'book' : 'books'}"></li>
                    {/each}
                </ol>
                <div class="mlab" aria-hidden="true">
                    {#each MONTHS as m}<span>{m}</span>{/each}
                </div>
            </div>
        </div>
    </div>

    <div class="hd"><h2><span class="phone-only">Finished</span><span class="wide-only">Finished this year</span></h2></div>
    {#if data.read.length === 0}
        <p class="it">Nothing finished in {data.year} yet.</p>
    {:else}
        <ul class="list phone-only">
            {#each data.read as book (book.id)}
                {@const c = bookColor(book.id)}
                <li>
                    <a href="/book/{book.id}" class="row">
                        <span class="cover small" style="background:{c.bg}">
                            <BookCover title={book.title} color={c} small coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
                        </span>
                        <span class="what">
                            <span class="ttl">{book.title}</span>
                            {#if book.rating}<span class="stars" aria-label="{book.rating} stars">{stars(book.rating)}</span>{/if}
                        </span>
                        <span class="it date">{day(book.dateRead!)}</span>
                    </a>
                </li>
            {/each}
        </ul>
        <ul class="shelfrow wide-only">
            {#each data.read as book (book.id)}
                {@const c = bookColor(book.id)}
                <li>
                    <a href="/book/{book.id}" aria-label="{book.title}, finished {day(book.dateRead!)}">
                        <span class="cover big-cover" style="background:{c.bg}">
                            <BookCover title={book.title} color={c} coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
                        </span>
                        {#if book.rating}<span class="stars" aria-hidden="true">{stars(book.rating)}</span>{/if}
                        <span class="it date" aria-hidden="true">{day(book.dateRead!)}</span>
                    </a>
                </li>
            {/each}
        </ul>
    {/if}
</main>

<style>
    .wide-only {
        display: none !important;
    }

    @media (min-width: 720px) {
        .wide-only {
            display: revert !important;
        }

        .phone-only {
            display: none !important;
        }
    }

    .page-h {
        margin: 0;
        font-size: 1.6rem;
    }

    .summary {
        display: flex;
        flex-direction: column;
    }

    .ring {
        display: flex;
        justify-content: center;
        margin: 16px 0;
    }

    .figures {
        display: flex;
        justify-content: space-around;
        margin: 0 0 10px;
        text-align: center;
    }

    .figures div {
        display: flex;
        flex-direction: column-reverse;
    }

    dt {
        font-family: var(--font-serif);
        font-style: italic;
        color: var(--text-3);
        font-size: 0.8rem;
    }

    dd {
        margin: 0;
    }

    .big {
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.4rem;
        line-height: 1;
        font-variant-numeric: lining-nums tabular-nums;
    }

    .hd {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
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

    .months {
        display: grid;
        grid-template-columns: repeat(12, 1fr);
        gap: 4px;
        align-items: end;
        height: 70px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .months li {
        border-radius: 2px 2px 0 0;
        background: var(--accent);
        opacity: 0.85;
    }

    .months li.z {
        background: var(--border);
        opacity: 1;
    }

    .mlab {
        display: grid;
        grid-template-columns: repeat(12, 1fr);
        gap: 4px;
        margin-top: 4px;
        font-size: 0.62rem;
        color: var(--text-3);
        text-align: center;
    }

    .it {
        font-family: var(--font-serif);
        font-style: italic;
        color: var(--text-3);
    }

    .list {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 8px 0;
        color: var(--text);
    }

    .cover {
        position: relative;
        flex: none;
        border-radius: 2px 4px 4px 2px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
    }

    .cover.small {
        width: 30px;
        height: 45px;
    }

    .cover.small :global(.cover-initials) {
        font-size: 0.8rem;
    }

    .what {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }

    .ttl {
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 0.9rem;
        line-height: 1.2;
    }

    .stars {
        color: var(--accent);
        letter-spacing: 0.06em;
        font-size: 0.75rem;
    }

    .date {
        font-size: 0.8rem;
    }

    @media (min-width: 720px) {
        .year {
            padding-top: 26px;
        }

        .page-h {
            font-size: 2rem;
        }

        .summary {
            display: grid;
            grid-template-columns: 200px 1fr;
            gap: 36px;
            align-items: center;
            margin-top: 18px;
        }

        .ring {
            margin: 0;
        }

        .figures {
            justify-content: flex-start;
            gap: 36px;
            margin-bottom: 18px;
            text-align: left;
        }

        .figures .big {
            font-size: 2rem;
        }

        dt {
            font-size: 1rem;
        }

        .shelfrow {
            display: flex !important;
            flex-wrap: wrap;
            gap: 18px;
            margin: 0;
            padding: 0;
            list-style: none;
        }

        .shelfrow li {
            width: 90px;
        }

        .shelfrow a {
            display: flex;
            flex-direction: column;
            color: var(--text);
        }

        .big-cover {
            width: 90px;
            height: 135px;
        }

        .shelfrow .stars {
            margin-top: 6px;
        }
    }
</style>
