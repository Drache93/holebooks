<script lang="ts">
    import { deserialize } from "$app/forms";
    import { invalidateAll } from "$app/navigation";
    import { initials } from "$lib/cover";

    // Adding a book from anywhere: search Open Library, and one tap adds the
    // result to To read. A long press (or the ⋯ button) asks whether it's
    // being read or already read instead. "Type it in" opens the full form.
    let {
        onclose,
        onadded,
    }: {
        onclose: () => void;
        onadded: (message: string, href: string) => void;
    } = $props();

    interface Candidate {
        title: string;
        author: string;
        isbn?: string;
        totalPages?: number;
        genre?: string;
        coverUrl?: string;
        year?: number;
    }

    const LISTS = [
        { status: "planned", label: "To read" },
        { status: "reading", label: "Reading" },
        { status: "read", label: "Read" },
    ];

    let dialog: HTMLDialogElement;
    let query = $state("");
    let results = $state<Candidate[]>([]);
    let phase = $state<"idle" | "searching" | "done" | "failed">("idle");
    // The result asking which list it goes on, after a long press.
    let choosing = $state<Candidate | null>(null);
    let saving = $state(false);
    let latest = 0;
    let timer: ReturnType<typeof setTimeout>;

    $effect(() => {
        dialog.showModal();
    });

    function onInput() {
        clearTimeout(timer);
        choosing = null;
        if (query.trim().length < 2) {
            results = [];
            phase = "idle";
            return;
        }
        timer = setTimeout(search, 350);
    }

    async function search() {
        const n = ++latest;
        phase = "searching";
        try {
            const r = await fetch(`/api/books/search?q=${encodeURIComponent(query.trim())}`);
            if (n !== latest) return;
            if (!r.ok) throw new Error(String(r.status));
            results = await r.json();
            phase = "done";
        } catch {
            if (n !== latest) return;
            results = [];
            phase = "failed";
        }
    }

    async function add(c: Candidate, status = "planned") {
        saving = true;
        const body = new FormData();
        body.set("title", c.title);
        body.set("author", c.author);
        body.set("status", status);
        for (const [k, v] of [["totalPages", c.totalPages], ["genre", c.genre], ["isbn", c.isbn], ["coverUrl", c.coverUrl]] as const) {
            if (v) body.set(k, String(v));
        }
        const res = await fetch("/add", { method: "POST", body, headers: { "x-sveltekit-action": "true" } });
        const result = deserialize(await res.text());
        saving = false;
        if (result.type !== "success") {
            phase = "failed";
            return;
        }
        const added = (result.data as { added: { id: string; title: string } }).added;
        const list = LISTS.find((l) => l.status === status)!.label;
        await invalidateAll();
        onadded(`Added ${added.title} to ${list}`, `/book/${added.id}`);
        dialog.close();
    }

    // A long press on a result asks which list; a tap adds it to To read.
    let pressTimer: ReturnType<typeof setTimeout> | undefined;
    let pressed = false;
    function down(c: Candidate) {
        pressed = false;
        pressTimer = setTimeout(() => {
            pressed = true;
            choosing = c;
        }, 500);
    }
    function up() {
        clearTimeout(pressTimer);
    }
    function tap(c: Candidate) {
        if (pressed) return;
        add(c);
    }

    const key = (c: Candidate) => c.isbn ?? c.title + c.author;
</script>

<dialog
    bind:this={dialog}
    class="sheet"
    aria-label="Add a book"
    onclose={onclose}
    onclick={(e) => {
        if (e.target === dialog) dialog.close();
    }}
>
    <div class="inner">
        <div class="grab" aria-hidden="true"></div>
        <h2>Add a book</h2>
        <div class="search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
            <!-- svelte-ignore a11y_autofocus -->
            <input
                type="search"
                aria-label="Search by title, author or ISBN"
                placeholder="Search by title, author or ISBN…"
                bind:value={query}
                oninput={onInput}
                autofocus
            />
        </div>
        <div class="row">
            <a href="/add" class="act" onclick={() => dialog.close()}>Type it in</a>
        </div>

        {#if phase === "searching" && results.length === 0}
            <p class="note" role="status">Searching…</p>
        {:else if phase === "failed"}
            <p class="note" role="status">Open Library couldn't be reached. Try again, or type it in.</p>
        {:else if phase === "done" && results.length === 0}
            <p class="note" role="status">No books found. Check the spelling, or type it in.</p>
        {/if}

        <ul class="results">
            {#each results as c (key(c))}
                <li>
                    {#if choosing === c}
                        <div class="choose" role="group" aria-label="Add {c.title} to">
                            <span class="ttl">{c.title}</span>
                            {#each LISTS as l}
                                <button type="button" class="act main" disabled={saving} onclick={() => add(c, l.status)}>{l.label}</button>
                            {/each}
                        </div>
                    {:else}
                        <button
                            type="button"
                            class="result"
                            disabled={saving}
                            onpointerdown={() => down(c)}
                            onpointerup={up}
                            onpointerleave={up}
                            oncontextmenu={(e) => {
                                e.preventDefault();
                                choosing = c;
                            }}
                            onclick={() => tap(c)}
                        >
                            {#if c.coverUrl}
                                <img src={c.coverUrl} alt="" class="thumb" />
                            {:else}
                                <span class="thumb blank" aria-hidden="true">{initials(c.title)}</span>
                            {/if}
                            <span class="what">
                                <span class="ttl"><span class="sr">Add </span>{c.title}</span>
                                <span class="by"><span class="sr">by </span>{[c.author, c.totalPages && `${c.totalPages} pages`].filter(Boolean).join(" · ")}<span class="sr">, to To read</span></span>
                            </span>
                            <span class="plus" aria-hidden="true">+</span>
                        </button>
                        <button type="button" class="more" aria-label="Add {c.title} to another list" onclick={() => (choosing = c)}>⋯</button>
                    {/if}
                </li>
            {/each}
        </ul>

        <p class="it hint">One tap adds it to To read. Long-press to add as reading or read.</p>
    </div>
</dialog>

<style>
    .sheet {
        width: min(440px, 100vw);
        max-width: 100vw;
        height: min(640px, 88dvh);
        margin: auto;
        padding: 0;
        border: 1px solid var(--border);
        border-radius: 22px;
        background: var(--surface);
        color: var(--text);
        box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.15);
    }

    .sheet::backdrop {
        background: rgba(20, 12, 24, 0.38);
    }

    .inner {
        padding: 10px 20px 26px;
    }

    .grab {
        width: 38px;
        height: 4px;
        margin: 0 auto 14px;
        border-radius: 99px;
        background: var(--border);
    }

    @media (max-width: 719px) {
        .sheet {
            width: 100vw;
            height: 88dvh;
            margin: auto 0 0;
            border-radius: 22px 22px 0 0;
            border-bottom: none;
        }

        .inner {
            padding-bottom: calc(26px + env(safe-area-inset-bottom));
        }
    }

    @media (prefers-reduced-motion: no-preference) {
        .sheet[open] {
            animation: up 0.22s ease-out;
        }
    }

    @keyframes up {
        from {
            transform: translateY(40px);
            opacity: 0.4;
        }
    }

    h2 {
        margin: 0 0 10px;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.2rem;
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

    .search input::-webkit-search-cancel-button {
        -webkit-appearance: none;
    }

    .search input {
        flex: 1;
        min-width: 0;
        min-height: 40px;
        border: none;
        outline: none;
        background: none;
        color: var(--text);
        font: inherit;
        font-size: 0.9rem;
    }

    .row {
        display: flex;
        gap: 6px;
        margin: 10px 0;
    }

    .note {
        margin: 12px 0;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .results {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .results li {
        display: flex;
        align-items: center;
        border-bottom: 1px solid var(--border);
    }

    .result {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 0;
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        -webkit-touch-callout: none;
        user-select: none;
    }

    .thumb {
        flex: none;
        width: 30px;
        height: 45px;
        border-radius: 2px 3px 3px 2px;
        object-fit: cover;
        background: var(--surface-2);
    }

    .blank {
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: var(--font-serif);
        font-size: 10px;
        color: var(--text-3);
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

    .by {
        font-size: 0.82rem;
        color: var(--text-3);
    }

    .plus {
        color: var(--accent);
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 1.3rem;
        padding: 0 4px;
    }

    .more {
        min-width: 32px;
        min-height: 44px;
        border: none;
        background: none;
        color: var(--text-3);
        font-size: 1rem;
    }

    .choose {
        flex: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 20px;
        padding: 10px 0;
    }

    .choose .ttl {
        flex-basis: 100%;
    }

    .hint {
        margin-top: 12px;
        font-size: 0.85rem;
    }
</style>
