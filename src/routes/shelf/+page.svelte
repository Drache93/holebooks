<script lang="ts">
    import { bookColor } from "$lib/cover";
    import type { PageProps } from "./$types";
    import BookCover from "$lib/BookCover.svelte";
    import Toast from "$lib/Toast.svelte";
    import { goto, replaceState, invalidateAll } from "$app/navigation";
    import { page } from "$app/state";

    let { data }: PageProps = $props();

    let q = $state("");

    // Nothing at all to show: no books in any list or any year.
    const libraryEmpty = $derived(
        !data.reading.length &&
            !data.planned.length &&
            !data.read.length &&
            data.years.length <= 1,
    );

    const hits = (title: string, author: string) =>
        !q ||
        title.toLowerCase().includes(q.toLowerCase()) ||
        author.toLowerCase().includes(q.toLowerCase());

    const reading = $derived(
        data.reading.filter((b) => hits(b.title, b.author)),
    );
    const read = $derived(data.read.filter((b) => hits(b.title, b.author)));
    const planned = $derived(
        data.planned.filter((b) => hits(b.title, b.author)),
    );


    const yearIndex = $derived(data.years.indexOf(data.year));
    const prevYear = $derived(yearIndex > 0 ? data.years[yearIndex - 1] : null);
    const nextYear = $derived(
        yearIndex < data.years.length - 1 ? data.years[yearIndex + 1] : null,
    );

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

    function navYear(y: number) {
        goto(`?year=${y}`, { noScroll: true });
    }
</script>

<div class="shell">
    <!-- ══ MAIN ══ -->
    <main class="wrap main-content screen">
        <h1 class="page-h">Shelf</h1>
        <!-- Toolbar: search -->
        <div class="shelf-toolbar anim d2">
            <div class="search-wrap">
                <svg
                    class="search-ico"
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                >
                    <circle
                        cx="6.5"
                        cy="6.5"
                        r="5"
                        stroke="currentColor"
                        stroke-width="1.5"
                    />
                    <path
                        d="M10.5 10.5L14 14"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                    />
                </svg>
                <input
                    type="search"
                    placeholder="Search your shelf…"
                    class="search-input"
                    bind:value={q}
                />
            </div>
        </div>

        {#if libraryEmpty}
            <section class="welcome anim d3">
                <h2 class="welcome-title">Your shelf is empty</h2>
                <p class="welcome-text">
                    Add what you're reading now, what you've finished, or what
                    you'd like to read next.
                </p>
                <a href="/add" class="add-btn">Add your first book</a>
            </section>
        {/if}

        <!-- Currently Reading -->
        {#if reading.length > 0}
            <section class="section anim d3">
                <h2 class="section-label">
                    <span class="label-dot" style="background:var(--accent)"
                    ></span>
                    Currently reading
                </h2>
                <div class="reading-grid">
                    {#each reading as book (book.id)}
                        {@const c = bookColor(book.id)}
                        <a href="/book/{book.id}" class="rc">
                            <div class="rc-cover" style="background:{c.bg}">
                                <BookCover
                                    title={book.title}
                                    color={c}
                                    coverUrl={book.coverUrl}
                                    coverVersion={book.coverVersion}
                                    bookId={book.id}
                                />
                            </div>
                            <div class="rc-info">
                                <p class="rc-title">{book.title}</p>
                                <p class="rc-author">{book.author}</p>
                                {#if book.genre}<span class="rc-genre"
                                        >{book.genre}</span
                                    >{/if}
                                <div class="rc-progress-wrap">
                                    <div class="rc-bar">
                                        <div
                                            class="rc-fill"
                                            style="width:{book.progress}%"
                                        ></div>
                                    </div>
                                    <div class="rc-foot">
                                        <span class="rc-pct"
                                            >{book.progress}%</span
                                        >
                                        {#if book.pagesRead && book.totalPages}
                                            <span class="rc-pp"
                                                >{book.pagesRead} / {book.totalPages}
                                                pp</span
                                            >
                                        {/if}
                                    </div>
                                </div>
                            </div>
                        </a>
                    {/each}
                </div>
            </section>
        {/if}

        <!-- Read this year — always shown, with flanking year nav arrows -->
        <section class="section anim d4">
            <h2 class="section-label">
                <span class="label-dot" style="background:var(--green)"></span>
                Read in {data.year}
                {#if read.length > 0}<span class="label-badge"
                        >{read.length}</span
                    >{/if}
            </h2>
            <div class="year-grid-outer">
                <button
                    class="yr-arrow"
                    disabled={prevYear === null}
                    onclick={() => prevYear !== null && navYear(prevYear)}
                    aria-label="Previous year">‹</button
                >

                <div class="year-grid-inner">
                    {#if read.length > 0}
                        <div class="grid">
                            {#each read as book (book.id)}
                                {@const c = bookColor(book.id)}
                                <a href="/book/{book.id}" class="tile">
                                    <div
                                        class="tile-cover"
                                        style="background:{c.bg}"
                                    >
                                        <BookCover
                                            title={book.title}
                                            color={c}
                                            coverUrl={book.coverUrl}
                                            coverVersion={book.coverVersion}
                                            bookId={book.id}
                                            small
                                        />
                                        <span class="tile-check">✓</span>
                                    </div>
                                    <p class="tile-title">{book.title}</p>
                                    <p class="tile-author">{book.author}</p>
                                    {#if book.rating}
                                        <p class="tile-stars">
                                            {"★".repeat(
                                                book.rating,
                                            )}{"☆".repeat(5 - book.rating)}
                                        </p>
                                    {/if}
                                </a>
                            {/each}
                        </div>
                    {:else}
                        <p class="year-empty">
                            {q
                                ? `No matches in ${data.year}`
                                : `No books finished in ${data.year}`}
                        </p>
                    {/if}
                </div>

                <button
                    class="yr-arrow"
                    disabled={nextYear === null}
                    onclick={() => nextYear !== null && navYear(nextYear)}
                    aria-label="Next year">›</button
                >
            </div>
        </section>

        <!-- Want to read -->
        {#if planned.length > 0}
            <section class="section anim d4">
                <h2 class="section-label">
                    <span class="label-dot" style="background:var(--text-3)"
                    ></span>
                    Want to read
                    <span class="label-badge">{planned.length}</span>
                </h2>
                <div class="grid">
                    {#each planned as book (book.id)}
                        {@const c = bookColor(book.id)}
                        <a href="/book/{book.id}" class="tile planned">
                            <div class="tile-cover" style="background:{c.bg}">
                                <BookCover
                                    title={book.title}
                                    color={c}
                                    coverUrl={book.coverUrl}
                                    coverVersion={book.coverVersion}
                                    bookId={book.id}
                                    small
                                />
                            </div>
                            <p class="tile-title">{book.title}</p>
                            <p class="tile-author">{book.author}</p>
                            {#if book.totalPages}<p class="tile-pp">
                                    {book.totalPages} pp
                                </p>{/if}
                        </a>
                    {/each}
                </div>
            </section>
        {/if}

        {#if q && !reading.length && !read.length && !planned.length}
            <p class="empty">No books matching "<em>{q}</em>"</p>
        {/if}

    </main>

    <div style="height:60px"></div>
    {#if data.toast}
        <Toast message={data.toast} ondone={toastDone} />
    {/if}
</div>

<style>
    .shell {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
    }

    /* ══ Main content ══ */
    .main-content {
        flex: 1;
    }

    /* ══ Shelf toolbar ══ */
    .shelf-toolbar {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 18px;
        margin-bottom: 4px;
    }

    .search-wrap {
        flex: 1;
        max-width: 480px;
        position: relative;
    }

    .search-ico {
        position: absolute;
        left: 13px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--text-4);
        pointer-events: none;
    }

    .search-input {
        width: 100%;
        padding: 10px 14px 10px 36px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 99px;
        color: var(--text);
        font-size: 0.9rem;
        outline: none;
        transition:
        border-color 0.15s,
        box-shadow 0.15s;
    }

    .search-input::placeholder {
        color: var(--text-4);
    }

    .search-input:focus {
        border-color: var(--accent);
        box-shadow: 0 0 0 3px var(--accent-dim);
    }

    .add-btn {
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 10px 20px;
        background: var(--text);
        color: var(--bg);
        border-radius: 99px;
        font-weight: 600;
        font-size: 0.875rem;
        white-space: nowrap;
        flex-shrink: 0;
        transition:
        opacity 0.15s,
        transform 0.1s;
    }

    .add-btn:hover {
        opacity: 0.88;
    }
    .add-btn:active {
        transform: scale(0.97);
    }

    /* ══ Sections ══ */
    .section {
        margin-top: 52px;
    }

    .section-label {
        display: flex;
        align-items: baseline;
        gap: 10px;
        margin: 0 0 20px;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--border);
        font-family: var(--font-serif);
        font-size: 1.4rem;
        font-weight: 500;
        line-height: 1.2;
        color: var(--text);
    }

    .label-dot {
        display: none;
    }

    .label-badge {
        font-family: var(--font-ui);
        font-size: 0.8rem;
        font-weight: 500;
        color: var(--text-3);
        font-variant-numeric: tabular-nums;
    }

    /* ══ Year nav ══ */
    .year-grid-outer {
        display: flex;
        align-items: flex-start;
        gap: 2px;
    }

    .yr-arrow {
        flex-shrink: 0;
        width: 36px;
        align-self: stretch;
        min-height: 80px;
        background: none;
        border: none;
        color: var(--text-4);
        font-size: 1.5rem;
        line-height: 1;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--r-sm);
        transition:
            background 0.15s,
            color 0.15s;
        padding: 0;
    }

    .yr-arrow:not([disabled]):hover {
        background: var(--accent-light);
        color: var(--accent);
    }

    .yr-arrow[disabled] {
        opacity: 0.18;
        cursor: default;
    }

    .year-grid-inner {
        flex: 1;
        min-width: 0;
    }

    .welcome {
        margin: 32px 0 40px;
        padding: 40px 24px;
        border: 1px dashed var(--rule);
        border-radius: var(--r-lg);
        text-align: center;
    }

    .welcome-title {
        margin: 0 0 8px;
        font-family: var(--font-serif);
        font-size: 1.6rem;
        font-weight: 500;
        color: var(--text);
    }

    .welcome-text {
        margin: 0 auto 20px;
        max-width: 360px;
        color: var(--text-2);
    }

    .welcome .add-btn {
        display: inline-flex;
    }

    .year-empty {
        padding: 40px 0;
        color: var(--text-4);
        font-size: 0.9rem;
    }

    /* ══ Reading cards ══ */
    .reading-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 0 32px;
    }

    @media (min-width: 600px) {
        .reading-grid {
            grid-template-columns: repeat(2, 1fr);
        }
    }

    @media (min-width: 900px) {
        .reading-grid {
            grid-template-columns: repeat(3, 1fr);
        }
    }

    .rc {
        display: flex;
        gap: 18px;
        align-items: flex-start;
        padding: 16px 0;
        border-bottom: 1px solid var(--border);
        transition: background 0.2s;
    }

    .rc:hover {
        background: linear-gradient(90deg, transparent, var(--accent-dim) 50%, transparent);
    }

    .rc-cover {
        width: 72px;
        min-width: 72px;
        height: 108px;
        border-radius: 2px 3px 3px 2px;
        position: relative;
        overflow: hidden;
        flex-shrink: 0;
        box-shadow: var(--shadow-book);
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .rc-info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }

    .rc-title {
        margin: 0 0 2px;
        font-family: var(--font-serif);
        font-size: 1.15rem;
        font-weight: 500;
        line-height: 1.25;
        color: var(--text);
        display: -webkit-box;
        -webkit-line-clamp: 3;
        line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

    .rc-author {
        margin: 0 0 4px;
        font-size: 0.85rem;
        color: var(--text-2);
        font-weight: 500;
    }

    .rc-genre {
        display: inline-block;
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 0.82rem;
        color: var(--text-3);
        margin-bottom: auto;
    }

    .rc-progress-wrap {
        margin-top: 12px;
    }

    .rc-bar {
        height: 3px;
        background: var(--border);
        border-radius: 99px;
        overflow: hidden;
        margin-bottom: 6px;
    }

    .rc-fill {
        height: 100%;
        background: var(--accent);
        border-radius: 99px;
        transition: width 0.5s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .rc-foot {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
    }

    .rc-pct {
        font-family: var(--font-serif);
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--accent);
    }

    .rc-pp {
        font-size: 0.75rem;
        color: var(--text-3);
        font-variant-numeric: tabular-nums;
    }

    /* ══ Book grid ══ */
    .grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 24px 16px;
    }

    @media (min-width: 460px) {
        .grid {
            grid-template-columns: repeat(4, 1fr);
        }
    }
    @media (min-width: 600px) {
        .grid {
            grid-template-columns: repeat(5, 1fr);
        }
    }
    @media (min-width: 780px) {
        .grid {
            grid-template-columns: repeat(6, 1fr);
        }
    }
    @media (min-width: 960px) {
        .grid {
            grid-template-columns: repeat(7, 1fr);
        }
    }
    @media (min-width: 1200px) {
        .grid {
            grid-template-columns: repeat(8, 1fr);
        }
    }

    .tile {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .tile-cover {
        aspect-ratio: 2/3;
        width: 100%;
        border-radius: 2px 4px 4px 2px;
        position: relative;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
        transition:
            transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),
            box-shadow 0.25s;
    }

    .tile:hover .tile-cover {
        transform: translateY(-4px) rotate(-0.5deg);
        box-shadow: 5px 12px 30px rgba(17, 24, 39, 0.28);
    }

    .tile.planned .tile-cover {
        opacity: 0.72;
    }
    .tile.planned:hover .tile-cover {
        opacity: 1;
    }

    .tile-check {
        position: absolute;
        bottom: 5px;
        right: 5px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--green);
        color: var(--on-accent);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 0.55rem;
        font-weight: 800;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
        z-index: 2;
    }

    .tile-title {
        margin: 0;
        font-family: var(--font-serif);
        font-size: 0.88rem;
        font-weight: 500;
        line-height: 1.25;
        color: var(--text);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

    .tile-author {
        margin: 0;
        font-size: 0.72rem;
        color: var(--text-3);
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .tile-pp {
        margin: 0;
        font-size: 0.68rem;
        color: var(--text-3);
        font-variant-numeric: tabular-nums;
    }

    .tile-stars {
        margin: 0;
        font-size: 0.7rem;
        color: var(--accent);
        letter-spacing: 0.04em;
    }

    /* ══ Empty ══ */
    .empty {
        padding: 60px 0;
        text-align: center;
        color: var(--text-4);
        font-size: 0.95rem;
    }
</style>
