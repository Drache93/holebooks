<script lang="ts">
    import { enhance } from "$app/forms";
    import type { PageProps } from "./$types";
    import type { Book } from "$lib/types";
    import BookCover from "$lib/BookCover.svelte";
    import GoalRing from "$lib/GoalRing.svelte";
    import FinishSheet from "$lib/FinishSheet.svelte";
    import LogSheet from "$lib/LogSheet.svelte";
    import Toast from "$lib/Toast.svelte";
    import { bookColor } from "$lib/cover";
    import { paceLabel } from "$lib/pace";

    // Reading: the books being read, each with the page reached and a way to
    // log the next one, then what's next and how the year is going. An empty
    // library opens on a welcome instead.
    let { data }: PageProps = $props();

    const now = new Date();
    const dateLine = `${now.toLocaleDateString("en-GB", { weekday: "long" })}, ${now.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`;

    let logging = $state<Book | null>(null);
    let finishing = $state<Book | null>(null);
    let toast = $state("");
    // The page typed into each card's field on a wide window, by book id.
    let typed = $state<Record<string, string>>({});

    const pace = $derived(paceLabel(data.stats.read, data.stats.goal));
    const narrow = () => matchMedia("(max-width: 719px)").matches;

    // On a phone, a tap anywhere on a card logs pages.
    function cardTap(e: MouseEvent, book: Book) {
        if (!narrow() || (e.target as Element).closest("button, input, form")) return;
        e.preventDefault();
        logging = book;
    }

    // While the app looks covers up, each one shows as it arrives: the app
    // pushes each change (see $lib/live), and the page loads again.
</script>

{#if data.empty}
    <main class="first">
        <p class="it">Welcome to Holebooks</p>
        <h1>What are you reading right now?</h1>
        <p class="by lede">Start with the book on your nightstand. You can add the rest of your shelf later.</p>
        <form action="/add" method="GET" class="search" role="search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
            <input name="q" type="search" aria-label="Search by title, author or ISBN" placeholder="Search by title, author or ISBN…" />
            <input type="hidden" name="status" value="reading" />
        </form>
        <p class="it more phone-only">Moving from another phone? <a href="/devices">Link this device</a> or <a href="/library">restore a backup</a>.</p>
        <p class="it more wide-only">Already use Holebooks on your phone? <a href="/devices">Link this Mac</a> with a code.</p>
    </main>
{:else}
    <main class="wrap screen home">
        <p class="it">{dateLine}</p>
        <h1 class="page-h">Reading now</h1>

        {#if data.reading.length === 0}
            <p class="idle by">Nothing on the go. Open a book from Up next or your shelf to start it.</p>
        {/if}

        <div class="now">
            {#each data.reading as book (book.id)}
                {@const c = bookColor(book.id)}
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                <article class="card" aria-labelledby="t-{book.id}" onclick={(e) => cardTap(e, book)}>
                    <div class="top">
                        <span class="cover" style="background:{c.bg}">
                            <BookCover title={book.title} color={c} coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
                        </span>
                        <div class="what">
                            <h2 id="t-{book.id}" class="ttl"><a href="/book/{book.id}">{book.title}</a></h2>
                            <p class="by">{book.author}</p>
                            <p class="where">
                                <span class="big">{typed[book.id] || (book.pagesRead ?? 0)}</span>
                                {#if book.totalPages}
                                    <span class="by">of {book.totalPages}<span class="phone-only">&nbsp;·&nbsp;{book.progress}%</span></span>
                                {/if}
                            </p>
                        </div>
                    </div>
                    <div class="bar" aria-hidden="true"><i style="width:{book.progress}%"></i></div>

                    <div class="actions phone-only">
                        <button type="button" class="act main grow" onclick={() => (logging = book)}>Log pages</button>
                        <button type="button" class="act" onclick={() => (finishing = book)}>Finished</button>
                    </div>

                    <form
                        class="actions wide-only"
                        method="POST"
                        action="/book/{book.id}?/updateProgress"
                        use:enhance={() => {
                            const at = typed[book.id] || String(book.pagesRead ?? 0);
                            return async ({ result, update }) => {
                                if (result.type === "success") {
                                    await update({ reset: false });
                                    delete typed[book.id];
                                    toast = `Saved: page ${at} of ${book.title}`;
                                } else {
                                    toast = "That didn't save. Try again.";
                                }
                            };
                        }}
                    >
                        <label class="page-field">
                            <span aria-hidden="true">Page</span>
                            <input
                                type="number"
                                name="pagesRead"
                                inputmode="numeric"
                                min="0"
                                max={book.totalPages || undefined}
                                aria-label="I'm on page"
                                placeholder={String(book.pagesRead ?? 0)}
                                value={typed[book.id] ?? ""}
                                oninput={(e) => (typed[book.id] = e.currentTarget.value)}
                            />
                        </label>
                        <button class="act main">Save</button>
                        <button type="button" class="act" onclick={() => (finishing = book)}>Finished</button>
                    </form>
                </article>
            {/each}
        </div>

        <div class="lower">
            {#if data.upNext.length}
                <section class="next" aria-labelledby="next-h">
                    <div class="hd"><h2 id="next-h">Up next</h2><span>{data.upNext.length} to read</span></div>
                    <ul class="covers">
                        {#each data.upNext as book (book.id)}
                            {@const c = bookColor(book.id)}
                            <li>
                                <a href="/book/{book.id}">
                                    <span class="cover" style="background:{c.bg}">
                                        <BookCover title={book.title} color={c} small coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
                                    </span>
                                    <span class="ttl">{book.title}</span>
                                </a>
                            </li>
                        {/each}
                    </ul>
                </section>
            {/if}

            <!-- On a phone, a strip that opens the year. -->
            <a href="/year" class="year-strip phone-only">
                <GoalRing read={data.stats.read} goal={data.stats.goal} size={58} />
                <span>
                    <span class="ttl">{data.stats.read} of {data.stats.goal} this year</span>
                    <span class="by">{pace} · {data.stats.pagesRead.toLocaleString("en-GB")} pages</span>
                </span>
            </a>

            <!-- On a wide window, the year beside Up next. -->
            <section class="year wide-only" aria-labelledby="year-h">
                <div class="hd"><h2 id="year-h"><a href="/year">{data.stats.year}</a></h2><span>{pace}</span></div>
                <div class="year-row">
                    <GoalRing read={data.stats.read} goal={data.stats.goal} size={96} />
                    <p class="by">
                        {data.stats.pagesRead.toLocaleString("en-GB")} pages<br />
                        {data.stats.read} finished{data.stars ? `, avg ${data.stars}★` : ""}
                    </p>
                </div>
            </section>
        </div>
    </main>
{/if}

{#if logging}
    {@const book = logging}
    <LogSheet
        {book}
        onclose={() => (logging = null)}
        onsaved={(m) => (toast = m)}
        onfinish={() => (finishing = book)}
    />
{/if}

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
    .wide-only {
        display: none !important;
    }

    @media (min-width: 720px) {
        .wide-only {
            display: revert !important;
        }

        .actions.wide-only,
        .year-row {
            display: flex !important;
        }

        .phone-only {
            display: none !important;
        }
    }

    .ttl {
        font-family: var(--font-serif);
        font-weight: 500;
        line-height: 1.2;
    }

    .by {
        margin: 0;
        color: var(--text-3);
        font-size: 0.82rem;
    }

    .big {
        font-family: var(--font-serif);
        font-weight: 500;
        line-height: 1;
        font-variant-numeric: lining-nums tabular-nums;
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

    /* ── First run ── */
    .first {
        max-width: 460px;
        margin: 0 auto;
        padding: max(80px, calc(var(--inset-top) + 60px)) 18px 40px;
        text-align: center;
    }

    .first .it {
        margin: 0;
    }

    .first h1 {
        margin: 8px 0 10px;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.7rem;
        line-height: 1.15;
        text-wrap: balance;
    }

    .lede {
        max-width: 240px;
        margin: 0 auto 18px;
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
        text-align: left;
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
        min-height: 42px;
        border: none;
        outline: none;
        background: none;
        color: var(--text);
        font: inherit;
        font-size: 0.9rem;
    }

    .first .more {
        margin-top: 36px;
        font-size: 0.85rem;
    }

    .more a {
        text-decoration: underline;
    }

    @media (min-width: 720px) {
        .first {
            padding-top: 60px;
        }

        .first h1 {
            font-size: 2.2rem;
            margin-bottom: 12px;
        }

        .lede {
            display: none;
        }

        .first .more {
            margin-top: 28px;
            font-size: 1rem;
        }
    }

    /* ── Reading ── */
    .home .it {
        margin: 0;
    }

    .page-h {
        margin: 0;
        font-size: 1.6rem;
    }

    .idle {
        margin-top: 14px;
        font-size: 0.95rem;
    }

    .now {
        display: grid;
        gap: 14px;
        margin-top: 14px;
    }

    .card {
        padding: 16px;
        border: 1px solid var(--border);
        border-radius: 14px;
        background: var(--surface);
        cursor: pointer;
    }

    .top {
        display: flex;
        align-items: flex-start;
        gap: 14px;
    }

    .card .cover {
        width: 64px;
        height: 96px;
    }

    .what {
        flex: 1;
        min-width: 0;
    }

    .card .ttl {
        margin: 0;
        font-size: 1.1rem;
    }

    .card .ttl a {
        color: inherit;
    }

    .where {
        display: flex;
        align-items: baseline;
        gap: 6px;
        margin: 12px 0 0;
    }

    .where .big {
        font-size: 1.8rem;
    }

    .bar {
        height: 4px;
        margin: 12px 0;
        border-radius: 99px;
        background: var(--border);
        overflow: hidden;
    }

    .bar i {
        display: block;
        height: 100%;
        border-radius: 99px;
        background: var(--accent);
    }

    .actions {
        display: flex;
        align-items: center;
        gap: 18px;
    }

    .grow {
        flex: 1;
    }

    .page-field {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 0 10px;
        border: 1px solid var(--border);
        border-radius: 8px;
        color: var(--text-3);
        font-size: 0.85rem;
    }

    .page-field:focus-within {
        border-color: var(--accent);
    }

    .page-field input {
        flex: 1;
        min-width: 0;
        min-height: 34px;
        border: none;
        outline: none;
        background: none;
        color: var(--text);
        font: inherit;
        font-variant-numeric: tabular-nums;
        -moz-appearance: textfield;
        appearance: textfield;
    }

    .page-field input::-webkit-inner-spin-button,
    .page-field input::-webkit-outer-spin-button {
        -webkit-appearance: none;
        margin: 0;
    }

    .page-field input:focus-visible {
        box-shadow: 0 1.5px 0 var(--accent);
    }

    .page-field input::placeholder {
        color: var(--text-3);
    }

    .hd {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        margin: 22px 0 10px;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--border);
    }

    .hd h2 {
        margin: 0;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.15rem;
    }

    .hd span {
        color: var(--text-3);
        font-size: 0.8rem;
    }

    .covers {
        display: flex;
        gap: 10px;
        margin: 0;
        padding: 0;
        list-style: none;
        overflow-x: auto;
        scrollbar-width: none;
    }

    .covers li {
        position: relative;
        flex: none;
        width: 62px;
    }

    .covers a {
        display: block;
        color: var(--text);
    }

    .covers .cover {
        width: 62px;
        height: 93px;
    }

    /* On a phone the cover stands alone; its title is still read out. */
    .covers .ttl {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
    }

    .year-strip {
        display: flex;
        align-items: center;
        gap: 14px;
        margin-top: 20px;
        padding-top: 14px;
        border-top: 1px solid var(--border);
        color: var(--text);
    }

    .year-strip > span {
        display: flex;
        flex-direction: column;
    }

    @media (min-width: 720px) {
        .home {
            padding-top: 26px;
        }

        .page-h {
            font-size: 2rem;
        }

        .now {
            grid-template-columns: 1fr 1fr;
            gap: 18px;
            margin-top: 18px;
        }

        .card {
            padding: 20px;
            cursor: default;
        }

        .top {
            gap: 18px;
        }

        .card .cover {
            width: 84px;
            height: 126px;
        }

        .card .ttl {
            font-size: 1.25rem;
        }

        .card .ttl a:hover {
            text-decoration: underline;
        }

        .where {
            margin-top: 16px;
        }

        .where .big {
            font-size: 2.4rem;
        }

        .bar {
            margin: 14px 0;
        }

        .actions {
            gap: 16px;
        }

        .lower {
            display: grid;
            grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
            gap: 28px;
            margin-top: 8px;
        }

        .covers {
            gap: 14px;
        }

        .covers li {
            width: 74px;
        }

        .covers .cover {
            width: 74px;
            height: 111px;
        }

        .covers .ttl {
            position: static;
            width: auto;
            height: auto;
            overflow: visible;
            clip: auto;
            white-space: normal;
            display: block;
            margin-top: 6px;
            font-size: 0.75rem;
        }

        .year .hd h2 a {
            color: inherit;
        }

        .year-row {
            align-items: center;
            gap: 16px;
        }
    }
</style>
