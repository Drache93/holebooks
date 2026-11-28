<script lang="ts">
    import { deserialize } from "$app/forms";
    import { invalidateAll } from "$app/navigation";
    import type { Book } from "$lib/types";
    import BookCover from "$lib/BookCover.svelte";
    import { bookColor } from "$lib/cover";

    // Logging pages on a phone: say the page you're on with the number pad,
    // or jump ahead, then save. People remember where their bookmark is, not
    // how many pages they read.
    let {
        book,
        onclose,
        onsaved,
        onfinish,
    }: {
        book: Book;
        onclose: () => void;
        onsaved: (message: string) => void;
        // "Finished it": the sheet closes and the finish sheet opens.
        onfinish: () => void;
    } = $props();

    const color = $derived(bookColor(book.id));
    const was = $derived(book.pagesRead ?? 0);
    let entry = $state("");
    let saving = $state(false);
    let error = $state("");
    let dialog: HTMLDialogElement;

    const page = $derived(entry === "" ? was : Number(entry));
    const today = $derived(page - was);

    $effect(() => {
        dialog.showModal();
    });

    function cap(n: number) {
        return book.totalPages ? Math.min(book.totalPages, n) : n;
    }

    function key(k: string) {
        if (k === "⌫") entry = entry.slice(0, -1);
        else if (entry.length < 5) entry = String(cap(Number(entry + k)));
    }

    function jump(n: number) {
        entry = String(cap(page + n));
    }

    async function save() {
        saving = true;
        error = "";
        const body = new FormData();
        body.set("pagesRead", String(page));
        const res = await fetch(`/book/${book.id}?/updateProgress`, {
            method: "POST",
            body,
            headers: { "x-sveltekit-action": "true" },
        });
        const result = deserialize(await res.text());
        saving = false;
        if (result.type !== "success") {
            error = "That didn't save. Try again.";
            return;
        }
        await invalidateAll();
        onsaved(`Saved: page ${page} of ${book.title}`);
        dialog.close();
    }
</script>

<dialog
    bind:this={dialog}
    class="sheet"
    aria-labelledby="log-title"
    onclose={onclose}
    onclick={(e) => {
        if (e.target === dialog) dialog.close();
    }}
    onkeydown={(e) => {
        if (/^[0-9]$/.test(e.key)) key(e.key);
        else if (e.key === "Backspace") key("⌫");
        else if (e.key === "Enter") save();
    }}
>
    <div class="inner">
        <div class="grab" aria-hidden="true"></div>
        <div class="head">
            <span class="cover" style="background:{color.bg}">
                <BookCover title={book.title} {color} small coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
            </span>
            <span class="what">
                <span id="log-title" class="ttl">{book.title}</span>
                <span class="by">Last time: page {was}{book.totalPages ? ` of ${book.totalPages}` : ""}</span>
            </span>
        </div>

        <div class="now">
            <span class="it">I'm on page</span>
            <output class="big" class:faint={entry === ""} aria-live="polite" aria-label="Page {page}">{page}</output>
            <span class="by">{entry !== "" && today > 0 ? `+${today} pages today` : "type a page, or tap a jump"}</span>
        </div>

        <div class="jumps">
            {#each [5, 10, 25] as n}
                <button type="button" class="act" onclick={() => jump(n)}>+{n}</button>
            {/each}
            <button type="button" class="act main" onclick={() => { dialog.close(); onfinish(); }}>Finished it</button>
        </div>

        <div class="keys">
            {#each ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"] as k}
                {#if k === ""}
                    <span></span>
                {:else}
                    <button type="button" onclick={() => key(k)} aria-label={k === "⌫" ? "Delete" : k}>{k}</button>
                {/if}
            {/each}
        </div>

        {#if error}<p class="error" role="alert">{error}</p>{/if}
        <button type="button" class="solid wide save" disabled={saving} onclick={save}>
            {saving ? "Saving…" : `Save page ${page}`}
        </button>
    </div>
</dialog>

<style>
    .sheet {
        width: min(380px, 100vw);
        max-width: 100vw;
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

    .head {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .cover {
        position: relative;
        flex: none;
        width: 40px;
        height: 60px;
        border-radius: 2px 3px 3px 2px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
    }

    .what {
        min-width: 0;
        display: flex;
        flex-direction: column;
    }

    .ttl {
        font-family: var(--font-serif);
        font-weight: 500;
        line-height: 1.2;
    }

    .by {
        font-size: 0.82rem;
        color: var(--text-3);
    }

    .now {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin: 16px 0 4px;
        text-align: center;
    }

    .big {
        margin-top: 2px;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 3rem;
        line-height: 1;
        font-variant-numeric: lining-nums tabular-nums;
    }

    .big.faint {
        color: var(--text-3);
    }

    .jumps {
        display: flex;
        justify-content: center;
        gap: 20px;
        margin-top: 10px;
    }

    .keys {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 4px 14px;
        margin-top: 10px;
    }

    .keys button {
        min-height: 48px;
        border: none;
        border-bottom: 1px solid var(--border);
        background: none;
        color: var(--text);
        font-family: var(--font-serif);
        font-size: 1.3rem;
        font-variant-numeric: lining-nums tabular-nums;
        -webkit-tap-highlight-color: transparent;
    }

    .keys button:active {
        color: var(--accent);
        border-bottom-color: var(--accent);
    }

    .save {
        margin-top: 16px;
    }

    .error {
        margin: 10px 0 0;
        color: var(--danger);
        font-size: 0.85rem;
        text-align: center;
    }
</style>
