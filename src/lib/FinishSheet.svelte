<script lang="ts">
    import { enhance } from "$app/forms";
    import type { Book } from "$lib/types";
    import BookCover from "$lib/BookCover.svelte";
    import { bookColor } from "$lib/cover";

    // Finishing a book: stars, a line to remember it by, and the day, in one
    // sheet. On a phone it rises from the bottom; on a wide window it sits in
    // the middle.
    let {
        book,
        count,
        goal,
        onclose,
        onfinished
    }: {
        book: Book;
        // Which book of the year this one will be, and the year's goal.
        count: number;
        goal: number;
        onclose: () => void;
        onfinished: (message: string) => void;
    } = $props();

    const today = new Date().toISOString().slice(0, 10);
    const color = $derived(bookColor(book.id));
    let rating = $state(0);
    let otherDay = $state(false);
    let saving = $state(false);
    let error = $state("");
    let dialog: HTMLDialogElement;

    $effect(() => {
        dialog.showModal();
    });
</script>

<dialog
    bind:this={dialog}
    class="sheet"
    aria-labelledby="finish-title"
    onclose={onclose}
    onclick={(e) => {
        if (e.target === dialog) dialog.close();
    }}
>
    <form
        method="POST"
        action="/book/{book.id}?/markRead"
        use:enhance={() => {
            saving = true;
            error = "";
            return async ({ result, update }) => {
                saving = false;
                if (result.type === "success") {
                    await update({ reset: false });
                    onfinished(`Finished ${book.title}: book ${count} of ${goal} this year`);
                    dialog.close();
                } else {
                    error = "That didn't save. Try again.";
                }
            };
        }}
    >
        <div class="grab" aria-hidden="true"></div>
        <div class="head">
            <div class="cover" style="background:{color.bg}">
                <BookCover title={book.title} {color} small coverUrl={book.coverUrl} coverVersion={book.coverVersion} bookId={book.id} />
            </div>
            <p class="it">Finished{otherDay ? "" : ", today"}</p>
            <h2 id="finish-title">{book.title}</h2>
        </div>

        <fieldset class="stars">
            <legend class="visually-hidden">Your rating</legend>
            {#each [1, 2, 3, 4, 5] as n}
                <label class:on={n <= rating}>
                    <input type="radio" name="rating" value={n} bind:group={rating} />
                    <span aria-hidden="true">★</span>
                    <span class="visually-hidden">{n} {n === 1 ? "star" : "stars"}</span>
                </label>
            {/each}
        </fieldset>

        <label class="visually-hidden" for="finish-notes">A line to remember it by</label>
        <textarea id="finish-notes" name="notes" rows="3" placeholder="A line to remember it by…"></textarea>

        {#if otherDay}
            <label class="day">
                Finished on
                <input type="date" name="dateRead" value={today} max={today} />
            </label>
        {:else}
            <p class="count">
                Book {count} of {goal} this year ·
                <button type="button" class="link" onclick={() => (otherDay = true)}>Not today?</button>
            </p>
        {/if}

        {#if error}<p class="error" role="alert">{error}</p>{/if}

        <div class="buttons">
            <button type="button" class="ghost" onclick={() => dialog.close()}>Not yet</button>
            <button class="primary" disabled={saving}>{saving ? "Saving…" : "Mark as finished"}</button>
        </div>
    </form>
</dialog>

<style>
    .sheet {
        width: min(420px, 100vw);
        max-width: 100vw;
        margin: auto;
        padding: 0;
        border: 1px solid var(--border);
        border-radius: var(--r-xl);
        background: var(--surface);
        color: var(--text);
        box-shadow: var(--shadow-lg);
    }

    .sheet::backdrop {
        background: rgba(10, 12, 18, 0.42);
    }

    form {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 14px 22px 22px;
    }

    .grab {
        display: none;
    }

    @media (max-width: 719px) {
        .sheet {
            margin: auto 0 0;
            width: 100vw;
            border-radius: var(--r-xl) var(--r-xl) 0 0;
            border-bottom: none;
        }

        form {
            padding-bottom: calc(22px + env(safe-area-inset-bottom));
        }

        .grab {
            display: block;
            width: 38px;
            height: 4px;
            margin: 0 auto;
            border-radius: 99px;
            background: var(--rule);
        }
    }

    @media (prefers-reduced-motion: no-preference) {
        .sheet[open] {
            animation: rise 0.22s ease-out;
        }
    }

    @keyframes rise {
        from {
            transform: translateY(24px);
            opacity: 0.6;
        }
    }

    .head {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 4px;
        padding-top: 6px;
    }

    .cover {
        position: relative;
        width: 64px;
        height: 96px;
        border-radius: 2px 4px 4px 2px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
        margin-bottom: 8px;
    }

    .head .it {
        margin: 0;
        font-size: 0.9rem;
    }

    h2 {
        margin: 0;
        font-family: var(--font-serif);
        font-size: 1.35rem;
        font-weight: 500;
        line-height: 1.2;
    }

    .stars {
        display: flex;
        justify-content: center;
        gap: 4px;
        margin: 0;
        padding: 0;
        border: none;
    }

    .stars label {
        font-size: 2.1rem;
        line-height: 1;
        padding: 2px 4px;
        color: var(--text-4);
        cursor: pointer;
        border-radius: var(--r-sm);
    }

    .stars label.on {
        color: var(--accent);
    }

    .stars label:has(:focus-visible) {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }

    .stars input {
        position: absolute;
        opacity: 0;
        width: 1px;
        height: 1px;
    }

    textarea {
        width: 100%;
        padding: 12px 14px;
        border: 1px solid var(--rule);
        border-radius: var(--r);
        background: var(--bg);
        color: var(--text);
        font-family: var(--font-serif);
        font-size: 1rem;
        line-height: 1.5;
        resize: vertical;
    }

    textarea:focus,
    input[type="date"]:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px var(--accent-dim);
    }

    .count {
        margin: 0;
        text-align: center;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .link {
        padding: 0;
        border: none;
        background: none;
        color: var(--accent);
        font-size: inherit;
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    .day {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        font-size: 0.9rem;
        color: var(--text-2);
    }

    .day input {
        padding: 7px 10px;
        border: 1px solid var(--rule);
        border-radius: var(--r-sm);
        background: var(--bg);
        color: var(--text);
    }

    .error {
        margin: 0;
        color: var(--danger);
        font-size: 0.875rem;
        text-align: center;
    }

    .buttons {
        display: flex;
        gap: 8px;
    }

    .buttons button {
        flex: 1;
        padding: 12px 16px;
        border-radius: 99px;
        font-size: 0.95rem;
        font-weight: 600;
    }

    .ghost {
        border: 1px solid var(--rule);
        background: transparent;
        color: var(--text-2);
    }

    .primary {
        border: none;
        background: var(--text);
        color: var(--bg);
    }

    .primary:disabled {
        opacity: 0.7;
    }

    .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
    }
</style>
