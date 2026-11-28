<script lang="ts">
    import { enhance } from "$app/forms";
    import type { PageProps } from "./$types";
    import BookCover from "$lib/BookCover.svelte";
    import GoalRing from "$lib/GoalRing.svelte";
    import { bookColor } from "$lib/cover";
    import { paceLabel } from "$lib/pace";
    import { byMonth, averageRating } from "$lib/year";

    let { data, form }: PageProps = $props();

    const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
    const months = $derived(byMonth(data.read));
    const most = $derived(Math.max(1, ...months));
    const stars = $derived(averageRating(data.read));
    const at = $derived(data.years.indexOf(data.year));
    const prev = $derived(at > 0 ? data.years[at - 1] : null);
    const next = $derived(at < data.years.length - 1 ? data.years[at + 1] : null);
    const isNow = $derived(data.year === data.current);

    let editing = $state(false);
</script>

<main class="wrap screen year">
    <div class="year-h">
        <h1 class="page-h">{data.year}</h1>
        <div class="steps">
            {#if prev}<a href="?year={prev}" class="step" aria-label="Year before, {prev}">‹</a>{/if}
            {#if next}<a href="?year={next}" class="step" aria-label="Year after, {next}">›</a>{/if}
        </div>
    </div>

    <section class="summary">
        <GoalRing read={data.stats.read} goal={data.stats.goal} size={132} />
        <div class="facts">
            <p class="pace">
                {isNow ? paceLabel(data.stats.read, data.stats.goal) : `${data.stats.read} of ${data.stats.goal} books`}
            </p>
            <dl>
                <div><dt>Pages</dt><dd>{data.stats.pagesRead.toLocaleString()}</dd></div>
                <div><dt>Average</dt><dd>{stars ? `${stars} ★` : "No stars yet"}</dd></div>
            </dl>
            {#if editing}
                <form
                    method="POST"
                    action="?/goal"
                    class="goal"
                    use:enhance={() =>
                        async ({ result, update }) => {
                            await update({ reset: false });
                            if (result.type === "success") editing = false;
                        }}
                >
                    <input type="hidden" name="year" value={data.year} />
                    <label>
                        Books to read in {data.year}
                        <input type="number" name="goal" min="1" max="999" inputmode="numeric" value={data.stats.goal} />
                    </label>
                    <button class="save">Save</button>
                    <button type="button" class="link" onclick={() => (editing = false)}>Cancel</button>
                </form>
                {#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
            {:else}
                <button type="button" class="link" onclick={() => (editing = true)}>Change goal</button>
            {/if}
        </div>
    </section>

    <section class="months" aria-labelledby="months-h">
        <h2 id="months-h">By month</h2>
        <ol class="chart">
            {#each months as n, i}
                <li aria-label="{new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' })}: {n} {n === 1 ? 'book' : 'books'}">
                    <span class="n" aria-hidden="true">{n || ""}</span>
                    <span class="col" style="height:{(n / most) * 100}%" aria-hidden="true"></span>
                    <span class="m" aria-hidden="true">{MONTHS[i]}</span>
                </li>
            {/each}
        </ol>
    </section>

    <section class="finished" aria-labelledby="fin-h">
        <h2 id="fin-h">Finished</h2>
        {#if data.read.length === 0}
            <p class="it">Nothing finished in {data.year} yet.</p>
        {:else}
            <ul>
                {#each data.read as book (book.id)}
                    {@const c = bookColor(book.id)}
                    <li>
                        <a href="/book/{book.id}" class="row">
                            <span class="mini" style="background:{c.bg}">
                                <BookCover title={book.title} color={c} small coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
                            </span>
                            <span class="what">
                                <span class="t">{book.title}</span>
                                <span class="a">{book.author}</span>
                            </span>
                            <span class="when">
                                {#if book.rating}<span class="stars" aria-label="{book.rating} stars">{"★".repeat(book.rating)}</span>{/if}
                                <span class="d">{new Date(book.dateRead!).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                            </span>
                        </a>
                    </li>
                {/each}
            </ul>
        {/if}
    </section>
</main>

<style>
    .year {
        max-width: 760px;
    }

    .year-h {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }

    .steps {
        display: flex;
        gap: 6px;
    }

    .step {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border: 1px solid var(--rule);
        border-radius: 50%;
        color: var(--text-2);
        font-size: 1.3rem;
        text-decoration: none;
    }

    .summary {
        display: flex;
        align-items: center;
        gap: 24px;
        margin-top: 18px;
        padding: 22px;
        border: 1px solid var(--border);
        border-radius: var(--r-xl);
        background: var(--surface);
    }

    .facts {
        flex: 1;
        min-width: 0;
    }

    .pace {
        margin: 0 0 10px;
        font-family: var(--font-serif);
        font-size: 1.2rem;
        font-weight: 500;
    }

    dl {
        display: flex;
        gap: 28px;
        margin: 0 0 10px;
    }

    dt {
        font-size: 0.8rem;
        color: var(--text-3);
    }

    dd {
        margin: 0;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }

    .link {
        padding: 0;
        min-height: 32px;
        border: none;
        background: none;
        color: var(--accent);
        font: inherit;
        font-size: 0.9rem;
        font-weight: 600;
        cursor: pointer;
    }

    .goal {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 10px;
    }

    .goal label {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.85rem;
        color: var(--text-2);
    }

    .goal input {
        width: 96px;
        min-height: 44px;
        padding: 0 10px;
        border: 1px solid var(--rule);
        border-radius: var(--r);
        background: var(--bg);
        color: var(--text);
        font: inherit;
    }

    .save {
        min-height: 44px;
        padding: 0 16px;
        border: none;
        border-radius: var(--r);
        background: var(--accent);
        color: var(--on-accent);
        font: inherit;
        font-weight: 600;
        cursor: pointer;
    }

    .error {
        color: var(--danger);
        font-size: 0.9rem;
    }

    h2 {
        margin: 32px 0 12px;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.2rem;
    }

    .chart {
        display: grid;
        grid-template-columns: repeat(12, 1fr);
        gap: 6px;
        height: 140px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .chart li {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        align-items: center;
        gap: 4px;
        min-width: 0;
    }

    .col {
        width: 100%;
        max-width: 28px;
        min-height: 2px;
        border-radius: 4px 4px 0 0;
        background: var(--accent);
    }

    .n {
        font-size: 0.75rem;
        color: var(--text-2);
        font-variant-numeric: tabular-nums;
    }

    .m {
        font-size: 0.75rem;
        color: var(--text-3);
    }

    .finished ul {
        margin: 0;
        padding: 0;
        list-style: none;
        border-top: 1px solid var(--border);
    }

    .finished li {
        border-bottom: 1px solid var(--border);
    }

    .row {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 10px 0;
        color: var(--text);
        text-decoration: none;
    }

    .mini {
        position: relative;
        flex: none;
        width: 36px;
        height: 54px;
        border-radius: 2px 3px 3px 2px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .what {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }

    .t {
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .a {
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .when {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        font-size: 0.8rem;
        color: var(--text-3);
    }

    .stars {
        color: var(--accent);
        letter-spacing: 1px;
    }

    @media (max-width: 719px) {
        .summary {
            flex-direction: column;
            align-items: flex-start;
            gap: 16px;
            padding: 18px;
        }
    }
</style>
