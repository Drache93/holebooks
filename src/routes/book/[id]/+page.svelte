<script lang="ts">
    import { goBack } from "$lib/back";
    import { bookColor } from "$lib/cover";
    import { enhance, deserialize } from "$app/forms";
    import { invalidateAll, goto } from "$app/navigation";
    import { untrack } from "svelte";
    import type { PageProps } from "./$types";
    import BookCover from "$lib/BookCover.svelte";
    import { coverImage } from "$lib/image";

    let { data }: PageProps = $props();

    let book = $state(untrack(() => ({ ...data.book })));
    $effect(() => {
        book = { ...data.book };
    });

    const color = $derived(bookColor(book.id));

    let pagesInput = $state(untrack(() => String(data.book.pagesRead ?? 0)));
    let pctInput = $state(untrack(() => String(data.book.progress ?? 0)));
    let notesInput = $state(untrack(() => data.book.notes ?? ""));
    let hoverRating = $state(0);
    let pendingRating = $state(untrack(() => data.book.rating ?? 0));
    let noteSaved = $state(false);
    let progressSaved = $state(false);
    let ratingSaved = $state(false);
    let submitting = $state(false);
    let editOpen = $state(false);
    let editTitle = $state(untrack(() => data.book.title));
    let editAuthor = $state(untrack(() => data.book.author));
    let editGenre = $state(untrack(() => data.book.genre ?? ""));
    let editPages = $state(untrack(() => String(data.book.totalPages ?? "")));
    let confirmDelete = $state(false);
    let manualEditOpen = $state(false);
    let manualPagesInput = $state(untrack(() => String(data.book.pagesRead ?? '')));
    let finishDate = $state(new Date().toISOString().slice(0, 10));
    let showDatePicker = $state(false);
    let actionError = $state<string | null>(null);
    let coverSaving = $state(false);
    let coverMenu = $state(false);
    const hasCover = $derived(!!(book.coverUrl || book.coverVersion));

    $effect(() => {
        pagesInput = String(book.pagesRead ?? 0);
        pctInput = String(book.progress ?? 0);
        notesInput = book.notes ?? "";
        pendingRating = book.rating ?? 0;
        editTitle = book.title;
        editAuthor = book.author;
        editGenre = book.genre ?? "";
        editPages = String(book.totalPages ?? "");
    });

    const statusLabel = $derived(
        book.status === "reading"
            ? "Reading"
            : book.status === "read"
              ? "Finished"
              : "Want to read",
    );

    function showError(msg: string) {
        actionError = msg;
        setTimeout(() => (actionError = null), 4000);
    }

    function mkEnhance(onSuccess?: () => void) {
        return () =>
            async ({ result, update }: any) => {
                if (result.type === "failure" || result.type === "error") {
                    showError(
                        result.data?.message ??
                            "Something went wrong — check the console",
                    );
                    return;
                }
                await update({ reset: false });
                onSuccess?.();
            };
    }

    // Sends a photo for the cover, made small first, since a phone's photo is
    // megabytes and every synced device keeps a copy.
    async function saveCover(photo: Blob) {
        coverSaving = true;
        try {
            const fd = new FormData();
            fd.set("cover", await coverImage(photo), "cover");
            const res = await fetch("?/setCover", {
                method: "POST",
                body: fd,
                headers: { "x-sveltekit-action": "true" },
            });
            const result = deserialize(await res.text());
            if (result.type === "failure") {
                showError(String(result.data?.message ?? "Couldn’t save the cover"));
            } else if (result.type === "error") {
                showError("Couldn’t save the cover, try again");
            } else {
                await invalidateAll();
            }
        } catch {
            showError("Couldn’t save the cover, try again");
        } finally {
            coverSaving = false;
        }
    }

    // On the phone: Android's file chooser or camera, opened by the app, since
    // its web view has neither. Backing out changes nothing.
    async function fromPhone(how: "pick" | "camera") {
        coverMenu = false;
        const res = await fetch(
            how === "camera" ? "/api/picker?camera" : "/api/picker?type=image/*",
            { method: "POST" },
        ).catch(() => null);
        if (!res || !res.ok) {
            showError(
                how === "camera"
                    ? "Couldn’t open the camera"
                    : "Couldn’t open your photos",
            );
            return;
        }
        if (res.status === 204) return;
        await saveCover(await res.blob());
    }

    async function saveRating(stars: number) {
        pendingRating = stars;
        const fd = new FormData();
        fd.set("rating", String(stars));
        try {
            const res = await fetch("?/setRating", { method: "POST", body: fd });
            if (res.ok) {
                await invalidateAll();
                ratingSaved = true;
                setTimeout(() => (ratingSaved = false), 2000);
            } else {
                showError("Failed to save rating");
            }
        } catch {
            showError("Network error");
        }
    }

    // Quick-add pages — auto-submits directly via fetch
    async function quickAdd(delta: number) {
        if (submitting) return;
        submitting = true;
        const current = book.pagesRead ?? 0;
        const max = book.totalPages ?? 9999;
        const newPages = Math.min(max, Math.max(0, current + delta));
        pagesInput = String(newPages);

        const fd = new FormData();
        fd.set("pagesRead", String(newPages));

        try {
            const res = await fetch(`?/updateProgress`, {
                method: "POST",
                body: fd,
            });
            if (res.ok) {
                await invalidateAll();
                progressSaved = true;
                setTimeout(() => (progressSaved = false), 2000);
            } else {
                showError("Failed to save — try again");
            }
        } catch {
            showError("Network error");
        } finally {
            submitting = false;
        }
    }
</script>

<svelte:window
    onkeydown={(e) => {
        if (e.key === "Escape") coverMenu = false;
    }}
    onclick={(e) => {
        if (coverMenu && !(e.target as Element).closest(".cover-col"))
            coverMenu = false;
    }}
/>

{#snippet cameraIcon()}
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
            d="M2.5 5.5h2l1.2-2h4.6l1.2 2h2v7.5h-11z"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linejoin="round"
        />
        <circle cx="8" cy="9" r="2.3" stroke="currentColor" stroke-width="1.4" />
    </svg>
{/snippet}

<div class="page">
    <!-- ── Nav bar ── -->
    <nav class="topnav">
        <a href="/" class="back" onclick={goBack}>
            <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
            >
                <path
                    d="M10 13L5 8l5-5"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                />
            </svg>
            Back
        </a>
        <span
            class="status-pill"
            class:reading={book.status === "reading"}
            class:read={book.status === "read"}
            class:planned={book.status === "planned"}
        >
            {statusLabel}
        </span>
    </nav>

    {#if actionError}
        <div class="action-error">{actionError}</div>
    {/if}

    <!-- ── Hero ── -->
    <div class="hero">
        <div class="hero-inner">
            <div class="cover-col">
                <div class="cover-box" style="background:{color.bg}">
                    <BookCover
                        title={book.title}
                        {color}
                        coverUrl={book.coverUrl}
                        coverVersion={book.coverVersion}
                        bookId={book.id}
                    />
                    {#if book.status === "read"}
                        <span class="cover-check">✓</span>
                    {/if}
                    {#if coverSaving}
                        <span class="cover-saving" role="status">Saving…</span>
                    {/if}
                </div>
                {#if data.canPick}
                    <button
                        type="button"
                        class="cover-change"
                        class:busy={coverSaving}
                        aria-expanded={coverMenu}
                        aria-controls="cover-menu"
                        onclick={() => (coverMenu = !coverMenu)}
                    >
                        {@render cameraIcon()}
                        {hasCover ? "Change cover" : "Add cover"}
                    </button>
                {:else}
                    <label class="cover-change" class:busy={coverSaving}>
                        {@render cameraIcon()}
                        {hasCover ? "Change cover" : "Add cover"}
                        <input
                            type="file"
                            accept="image/*"
                            class="visually-hidden"
                            disabled={coverSaving}
                            onchange={(e) => {
                                const input = e.currentTarget;
                                const photo = input.files?.[0];
                                input.value = "";
                                if (photo) saveCover(photo);
                            }}
                        />
                    </label>
                {/if}
                {#if coverMenu}
                    <div class="cover-menu" id="cover-menu">
                        <button type="button" onclick={() => fromPhone("pick")}
                            >Choose a photo</button
                        >
                        <button type="button" onclick={() => fromPhone("camera")}
                            >Take a photo</button
                        >
                    </div>
                {/if}
            </div>
            <div class="hero-meta">
                <h1 class="hero-title">{book.title}</h1>
                <p class="hero-author">{book.author}</p>
                <div class="hero-tags">
                    {#if book.genre}<span class="tag">{book.genre}</span>{/if}
                    {#if book.totalPages}<span class="tag"
                            >{book.totalPages} pages</span
                        >{/if}
                </div>
                {#if book.dateStarted}<p class="hero-date">
                        Started {book.dateStarted}
                    </p>{/if}
                {#if book.dateRead}<p class="hero-date">
                        Finished {book.dateRead}
                    </p>{/if}
            </div>
        </div>
    </div>

    <!-- ── Cards ── -->
    <div class="cards-area">
        <div class="cards-col main-col">
            <!-- ── Reading Progress (redesigned stepper) ── -->
            {#if book.status === "reading"}
                <div class="card anim">
                    <p class="card-label">Reading progress</p>

                    <!-- Big progress bar -->
                    <div class="prog-bar-big">
                        <div
                            class="prog-fill-big"
                            style="width:{book.progress}%"
                        ></div>
                    </div>

                    <!-- Page count + percentage -->
                    <div class="prog-count-row">
                        <div class="prog-count">
                            <span class="prog-n">{book.pagesRead ?? 0}</span>
                            {#if book.totalPages}
                                <span class="prog-total">
                                    / {book.totalPages} pages</span
                                >
                            {:else}
                                <span class="prog-total"> pages read</span>
                            {/if}
                        </div>
                        <span class="prog-pct-big">{book.progress}%</span>
                    </div>

                    <!-- Quick-add buttons -->
                    {#if book.totalPages}
                        <div class="quick-add-row">
                            {#each [1, 5, 10, 25, 50] as delta}
                                {@const atMax =
                                    (book.pagesRead ?? 0) >=
                                    (book.totalPages ?? 0)}
                                <button
                                    type="button"
                                    class="qa-btn"
                                    disabled={submitting || atMax}
                                    onclick={() => quickAdd(delta)}
                                    >+{delta}</button
                                >
                            {/each}
                        </div>
                    {/if}

                    <!-- Manual edit expander -->
                    <div class="manual-edit-wrap">
                        <button
                            type="button"
                            class="manual-edit-toggle"
                            onclick={() => (manualEditOpen = !manualEditOpen)}
                            aria-expanded={manualEditOpen}
                        >
                            <svg class="manual-chevron" class:open={manualEditOpen}
                                width="12" height="12" viewBox="0 0 12 12" fill="none">
                                <path d="M4 3l4 3-4 3" stroke="currentColor" stroke-width="1.5"
                                    stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            Manually edit
                        </button>
                        {#if manualEditOpen}
                            <div class="manual-edit-body">
                                <input
                                    type="number"
                                    min="0"
                                    class="text-input num-input-sm"
                                    bind:value={manualPagesInput}
                                    placeholder="pages"
                                />
                                <button
                                    type="button"
                                    class="btn-primary btn-sm"
                                    onclick={async () => {
                                        const fd = new FormData()
                                        fd.set('pagesRead', manualPagesInput)
                                        const res = await fetch('?/updateProgress', { method: 'POST', body: fd })
                                        if (res.ok) { await invalidateAll(); manualEditOpen = false }
                                        else showError('Failed to save')
                                    }}
                                >Save</button>
                            </div>
                        {/if}
                    </div>
                </div>

                <!-- Mark as finished -->
                <div class="card anim">
                    <p class="card-label">Mark as finished</p>
                    <form
                        method="POST"
                        action="?/markRead"
                        use:enhance={mkEnhance()}
                    >
                        <div class="stars-row">
                            {#each [1, 2, 3, 4, 5] as s}
                                <button
                                    type="button"
                                    class="star"
                                    class:on={s <=
                                        (hoverRating || pendingRating)}
                                    onmouseenter={() => (hoverRating = s)}
                                    onmouseleave={() => (hoverRating = 0)}
                                    onclick={() => (pendingRating = s)}
                                    aria-label="{s} star">★</button
                                >
                            {/each}
                        </div>
                        <input
                            type="hidden"
                            name="rating"
                            value={pendingRating || ""}
                        />

                        <div class="date-toggle-row">
                            <button
                                type="button"
                                class="text-link"
                                onclick={() =>
                                    (showDatePicker = !showDatePicker)}
                            >
                                {showDatePicker
                                    ? "Use today"
                                    : "Set a different date"}
                            </button>
                            {#if showDatePicker}
                                <input
                                    type="date"
                                    name="dateRead"
                                    class="date-input"
                                    aria-label="Finished on"
                                    max={new Date().toISOString().slice(0, 10)}
                                    bind:value={finishDate}
                                />
                            {/if}
                        </div>

                        <button class="btn-green">Mark as finished</button>
                    </form>
                </div>

            {/if}

            <!-- Start reading (or read a finished book again) -->
            {#if book.status === "planned"}
                <div class="card anim">
                    <p class="card-label">Ready to start?</p>
                    <p class="card-hint">Move this to your current reads</p>
                    <form
                        method="POST"
                        action="?/startReading"
                        use:enhance={mkEnhance()}
                    >
                        <button class="btn-primary">Start reading</button>
                    </form>
                </div>
            {/if}

            <!-- Rating + manual pages edit (for read books) -->
            {#if book.status === "read"}
                <div class="card anim">
                    <p class="card-label">Your rating</p>
                    <div class="stars-row">
                        {#each [1, 2, 3, 4, 5] as s}
                            <button
                                type="button"
                                class="star"
                                class:on={s <= (hoverRating || pendingRating)}
                                onmouseenter={() => (hoverRating = s)}
                                onmouseleave={() => (hoverRating = 0)}
                                onclick={() => saveRating(s)}
                                aria-label="{s} star">★</button
                            >
                        {/each}
                        {#if ratingSaved}
                            <span class="rating-saved">Saved ✓</span>
                        {/if}
                    </div>

                    <div class="manual-edit-wrap">
                        <button
                            type="button"
                            class="manual-edit-toggle"
                            onclick={() => (manualEditOpen = !manualEditOpen)}
                            aria-expanded={manualEditOpen}
                        >
                            <svg class="manual-chevron" class:open={manualEditOpen}
                                width="12" height="12" viewBox="0 0 12 12" fill="none">
                                <path d="M4 3l4 3-4 3" stroke="currentColor" stroke-width="1.5"
                                    stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            Manually edit pages read
                        </button>
                        {#if manualEditOpen}
                            <div class="manual-edit-body">
                                <input
                                    type="number"
                                    min="0"
                                    class="text-input num-input-sm"
                                    bind:value={manualPagesInput}
                                    placeholder="pages"
                                />
                                <button
                                    type="button"
                                    class="btn-primary btn-sm"
                                    onclick={async () => {
                                        const fd = new FormData()
                                        fd.set('pagesRead', manualPagesInput)
                                        const res = await fetch('?/updateProgress', { method: 'POST', body: fd })
                                        if (res.ok) { await invalidateAll(); manualEditOpen = false }
                                        else showError('Failed to save')
                                    }}
                                >Save</button>
                            </div>
                        {/if}
                    </div>
                </div>
            {/if}

            {#if book.status === "read"}
                <div class="card card-flat anim">
                    <p class="card-label">Read it again?</p>
                    <p class="card-hint">Moves it back to Currently Reading, from page 1</p>
                    <form
                        method="POST"
                        action="?/startReading"
                        use:enhance={mkEnhance()}
                    >
                        <button class="btn-ghost">Start again</button>
                    </form>
                </div>
            {/if}

            <!-- Notes -->
            <div class="card anim">
                <p class="card-label">Notes</p>
                <form
                    method="POST"
                    action="?/saveNotes"
                    enctype="multipart/form-data"
                    use:enhance={mkEnhance(() => {
                        noteSaved = true;
                        setTimeout(() => (noteSaved = false), 2000);
                    })}
                >
                    <textarea
                        name="notes"
                        rows="5"
                        placeholder="Thoughts, quotes, reflections…"
                        class="notes-ta"
                        bind:value={notesInput}
                    ></textarea>
                    <button class="btn-primary btn-sm save-notes"
                        >{noteSaved ? "Saved ✓" : "Save notes"}</button
                    >
                </form>
            </div>
        </div>

        <!-- ── Side column ── -->
        <div class="cards-col side-col">
            <!-- Pause reading -->
            {#if book.status === "reading"}
                <div class="card card-flat anim">
                    <p class="card-label">Pause reading</p>
                    <p class="card-hint">Move back to your Want to Read list</p>
                    <form
                        method="POST"
                        action="?/stopReading"
                        use:enhance={mkEnhance()}
                    >
                        <button class="btn-ghost">Stop reading</button>
                    </form>
                </div>
            {/if}

            <!-- Edit details -->
            <div class="card anim">
                <button
                    class="expand-toggle"
                    onclick={() => (editOpen = !editOpen)}
                    aria-expanded={editOpen}
                >
                    <span class="card-label" style="margin:0">Book details</span
                    >
                    <svg
                        class="chevron"
                        class:open={editOpen}
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                    >
                        <path
                            d="M6 4l4 4-4 4"
                            stroke="currentColor"
                            stroke-width="1.6"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                    </svg>
                </button>

                {#if editOpen}
                    <form
                        method="POST"
                        action="?/editDetails"
                        enctype="multipart/form-data"
                        style="margin-top:16px"
                        use:enhance={mkEnhance(() => {
                            editOpen = false;
                        })}
                    >
                        <div class="edit-field">
                            <label for="ed-title">Title</label>
                            <input
                                id="ed-title"
                                name="title"
                                type="text"
                                required
                                class="text-input"
                                bind:value={editTitle}
                            />
                        </div>
                        <div class="edit-field">
                            <label for="ed-author">Author</label>
                            <input
                                id="ed-author"
                                name="author"
                                type="text"
                                required
                                class="text-input"
                                bind:value={editAuthor}
                            />
                        </div>
                        <div class="edit-field">
                            <label for="ed-genre">Genre</label>
                            <input
                                id="ed-genre"
                                name="genre"
                                type="text"
                                class="text-input"
                                bind:value={editGenre}
                            />
                        </div>
                        <div class="edit-field">
                            <label for="ed-pages">Total pages</label>
                            <input
                                id="ed-pages"
                                name="totalPages"
                                type="number"
                                min="1"
                                class="text-input num-sm"
                                bind:value={editPages}
                            />
                        </div>
                        {#if book.status === "read"}
                            <div class="edit-field">
                                <label for="ed-finished">Finished on</label>
                                <input
                                    id="ed-finished"
                                    name="dateRead"
                                    type="date"
                                    class="text-input"
                                    value={book.dateRead ?? ""}
                                />
                            </div>
                        {/if}
                        <button class="btn-primary">Save changes</button>
                    </form>
                {/if}
            </div>

            <!-- Delete -->
            <div class="delete-area">
                {#if !confirmDelete}
                    <button
                        class="del-trigger"
                        onclick={() => (confirmDelete = true)}
                        >Remove from shelf</button
                    >
                {:else}
                    <div class="del-confirm-box">
                        <p class="del-text">Remove <em>{book.title}</em>?</p>
                        <div class="del-actions">
                            <button
                                class="btn-ghost btn-sm"
                                onclick={() => (confirmDelete = false)}
                                >Cancel</button
                            >
                            <form method="POST" action="?/delete"
                                use:enhance={() => async ({ result, update }) => {
                                    if (result.type === 'failure' || result.type === 'error') {
                                        const message = result.type === 'failure' ? result.data?.message : null
                                        showError(String(message ?? 'Could not remove book'))
                                        return
                                    }
                                    await update()
                                    goto('/shelf')
                                }}>
                                <button class="btn-danger btn-sm">Remove</button
                                >
                            </form>
                        </div>
                    </div>
                {/if}
            </div>
        </div>
    </div>

    <div style="height:48px"></div>
</div>

<style>
    .page {
        min-height: 100dvh;
        background: var(--bg);
    }

    /* ── Nav ── */
    .topnav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        /* As tall as the Mac's title bar, clear of its traffic lights. */
        min-height: calc(var(--bar) + env(safe-area-inset-top));
        padding: env(safe-area-inset-top) var(--page-pad) 0 max(var(--page-pad), var(--lights));
        background: var(--bg);
        border-bottom: 1px solid var(--border);
        position: sticky;
        top: 0;
        z-index: 100;
    }

    .back {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        color: var(--text-2);
        font-size: 0.9rem;
        font-weight: 500;
        transition: color 0.15s;
    }

    .back:hover {
        color: var(--accent);
    }

    .status-pill {
        font-family: var(--font-serif);
        font-size: 0.82rem;
        font-style: italic;
        font-weight: 500;
        padding: 3px 12px;
        border-radius: 99px;
        border: 1px solid var(--border);
        color: var(--text-3);
    }

    .status-pill.reading {
        border-color: var(--accent-border);
        color: var(--accent);
    }
    .status-pill.read {
        border-color: var(--green);
        color: var(--green);
    }
    .status-pill.planned {
        border-color: var(--rule);
        color: var(--text-3);
    }

    /* ── Error banner ── */
    .action-error {
        padding: 10px var(--page-pad);
        background: var(--danger-bg);
        border-bottom: 1px solid var(--danger-border);
        color: var(--danger);
        font-size: 0.875rem;
    }

    /* ── Hero ── */
    .hero {
        background: var(--hero);
        border-bottom: 1px solid var(--border);
    }

    .hero-inner {
        max-width: var(--page-max);
        margin-inline: auto;
        padding: 28px var(--page-pad);
        display: flex;
        gap: 24px;
        align-items: flex-start;
    }

    @media (min-width: 700px) {
        .hero-inner {
            padding-top: 40px;
            padding-bottom: 40px;
            gap: 36px;
        }
    }

    .cover-box {
        width: 104px;
        height: 156px;
        border-radius: 2px 4px 4px 2px;
        position: relative;
        overflow: hidden;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: var(--shadow-book);
    }

    @media (min-width: 700px) {
        .cover-box {
            width: 130px;
            height: 195px;
        }
    }

    /* As wide as the cover, so the button below doesn't push the title. */
    .cover-col {
        width: 100px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
    }
    @media (min-width: 700px) {
        .cover-col {
            width: 130px;
        }
    }

    /* A quiet text action under the cover. */
    .cover-change {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-height: 32px;
        padding: 6px 2px;
        border: none;
        background: none;
        color: var(--text-2);
        font-family: var(--font-serif);
        font-style: italic;
        text-decoration: underline;
        text-decoration-color: var(--rule);
        text-underline-offset: 4px;
        font-size: 0.85rem;
        white-space: nowrap;
        cursor: pointer;
    }
    .cover-change:hover {
        color: var(--accent);
        text-decoration-color: var(--accent);
    }
    .cover-change:focus-visible,
    .cover-change:has(:focus-visible) {
        outline: 2px solid var(--accent-2);
        outline-offset: 2px;
    }
    .cover-change.busy {
        opacity: 0.6;
        pointer-events: none;
    }

    .cover-col {
        position: relative;
    }

    .cover-menu {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        z-index: 10;
        min-width: 170px;
        display: flex;
        flex-direction: column;
        padding: 6px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--r);
        box-shadow: var(--shadow-lg);
    }
    .cover-menu button {
        min-height: 44px;
        padding: 10px 12px;
        border: none;
        border-radius: var(--r-sm);
        background: transparent;
        color: var(--text);
        font-size: 0.9rem;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
    }
    .cover-menu button:hover,
    .cover-menu button:focus-visible {
        background: var(--accent-dim);
        color: var(--accent);
    }

    .cover-saving {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.55);
        color: #fff;
        font-size: 0.8rem;
        font-weight: 600;
        z-index: 3;
    }

    .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
    }

    .cover-check {
        position: absolute;
        bottom: 7px;
        right: 7px;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: var(--green);
        color: var(--on-accent);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 0.65rem;
        font-weight: 800;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3);
        z-index: 2;
    }

    .hero-meta {
        padding-top: 4px;
        flex: 1;
        min-width: 0;
    }

    .hero-title {
        margin: 0 0 6px;
        font-family: var(--font-serif);
        font-size: 1.6rem;
        font-weight: 500;
        line-height: 1.15;
        letter-spacing: -0.01em;
        color: var(--text);
    }

    @media (min-width: 700px) {
        .hero-title {
            font-size: 2.4rem;
        }
    }

    .hero-author {
        margin: 0 0 14px;
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 1.05rem;
        color: var(--text-3);
    }

    .hero-tags {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 8px;
    }

    .tag {
        display: inline-block;
        padding: 2px 10px;
        border: 1px solid var(--border);
        border-radius: 99px;
        font-size: 0.75rem;
        font-weight: 500;
        color: var(--text-2);
    }

    .hero-date {
        margin: 4px 0 0;
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 0.88rem;
        color: var(--text-3);
    }

    /* ── Cards layout ── */
    .cards-area {
        display: flex;
        flex-direction: column;
        gap: 0;
        padding: 20px var(--page-pad);
        max-width: var(--page-max);
        margin-inline: auto;
    }

    @media (min-width: 700px) {
        .cards-area {
            flex-direction: row;
            align-items: flex-start;
            gap: 24px;
            padding-top: 28px;
            padding-bottom: 28px;
        }

        .main-col {
            flex: 1;
            min-width: 0;
        }
        .side-col {
            width: 300px;
            flex-shrink: 0;
        }
    }

    .cards-col {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .side-col {
        margin-top: 12px;
    }

    @media (min-width: 700px) {
        .side-col {
            margin-top: 0;
        }
    }

    /* ── Card ── */
    .card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: var(--r);
        padding: 22px;
    }

    .card-flat {
        background: transparent;
        border-style: dashed;
        border-color: var(--rule);
    }

    .card-label {
        margin: 0 0 14px;
        font-family: var(--font-serif);
        font-size: 1.1rem;
        font-weight: 500;
        color: var(--text);
    }

    .card-hint {
        margin: -8px 0 12px;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    /* ── Progress stepper ── */
    .prog-bar-big {
        height: 4px;
        background: var(--border);
        border-radius: 99px;
        overflow: hidden;
        margin-bottom: 14px;
    }

    .prog-fill-big {
        height: 100%;
        background: var(--accent);
        border-radius: 99px;
        transition: width 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .prog-count-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: 20px;
    }

    .prog-count {
        display: flex;
        align-items: baseline;
        gap: 4px;
    }

    .prog-n {
        font-family: var(--font-serif);
        font-size: 2.6rem;
        font-weight: 500;
        color: var(--text);
        line-height: 1;
        font-variant-numeric: tabular-nums lining-nums;
    }

    .prog-total {
        font-size: 0.9rem;
        color: var(--text-3);
        font-weight: 500;
    }

    .prog-pct-big {
        font-family: var(--font-serif);
        font-size: 1.1rem;
        font-weight: 500;
        color: var(--accent);
        font-variant-numeric: tabular-nums;
    }

    .quick-add-row {
        display: flex;
        gap: 14px;
        margin-bottom: 16px;
    }

    .qa-btn {
        font-family: var(--font-serif);
        font-style: italic;
        font-weight: 400;
        font-size: 1rem;
        color: var(--text-2);
        background: none;
        border: none;
        border-radius: 0;
        padding: 0 2px;
        min-height: 40px;
        text-decoration: underline;
        text-decoration-color: var(--rule);
        text-decoration-thickness: 1px;
        text-underline-offset: 5px;
        cursor: pointer;
        flex: 1;
        font-variant-numeric: lining-nums tabular-nums;
    }

    .qa-btn:not([disabled]):hover {
        color: var(--accent);
        text-decoration-color: var(--accent);
    }

    .qa-btn:not([disabled]):active {
        color: var(--accent);
    }

    .qa-btn[disabled] {
        opacity: 0.35;
        cursor: default;
    }






    /* ── Stars ── */
    .stars-row {
        display: flex;
        gap: 4px;
        margin-bottom: 14px;
    }

    .star {
        font-size: 2rem;
        background: none;
        border: none;
        padding: 0 2px;
        /* Empty stars must still be visible (3:1) so they read as buttons. */
        color: var(--text-4);
        transition:
            color 0.1s,
            transform 0.1s;
        line-height: 1;
        cursor: pointer;
    }

    .star.on {
        color: var(--accent);
    }
    .star:active {
        transform: scale(1.2);
    }

    .rating-saved {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--green);
        align-self: center;
        margin-left: 4px;
    }

    .manual-edit-wrap {
        margin-top: 16px;
        padding-top: 14px;
        border-top: 1px solid var(--border);
    }

    .manual-edit-toggle {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: none;
        border: none;
        padding: 0;
        font-size: 0.78rem;
        color: var(--text-4);
        cursor: pointer;
        transition: color 0.15s;
    }

    .manual-edit-toggle:hover { color: var(--text-2); }

    .manual-chevron {
        transition: transform 0.2s;
        flex-shrink: 0;
    }

    .manual-chevron.open { transform: rotate(90deg); }

    .manual-edit-body {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 10px;
    }

    .num-input-sm {
        width: 90px;
        padding: 8px 10px;
        border: 1px solid var(--border);
        border-radius: var(--r-xs);
        background: var(--surface-2);
        color: var(--text);
        font-size: 0.875rem;
        text-align: right;
        outline: none;
        transition: border-color 0.15s;
    }

    .num-input-sm:focus {
        border-color: var(--accent);
        box-shadow: 0 0 0 3px var(--accent-dim);
    }

    /* ── Date toggle ── */
    .date-toggle-row {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
        flex-wrap: wrap;
    }

    .text-link {
        background: none;
        border: none;
        padding: 0;
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 0.9rem;
        color: var(--accent);
        text-decoration: underline;
        text-decoration-color: var(--accent-border);
        text-underline-offset: 4px;
        cursor: pointer;
    }

    .date-input {
        padding: 5px 9px;
        border: 1px solid var(--border);
        border-radius: var(--r-xs);
        background: var(--surface-2);
        color: var(--text);
        font-size: 0.82rem;
        outline: none;
    }

    .date-input:focus {
        border-color: var(--accent);
    }

    /* ── Buttons ── */
    .btn-primary {
        width: 100%;
        min-height: 46px;
        padding: 0 22px;
        border: none;
        border-radius: 4px;
        background: var(--accent);
        color: var(--on-accent);
        font-family: var(--font-serif);
        font-style: normal;
        font-weight: 500;
        font-size: 1rem;
        text-decoration: none;
        cursor: pointer;
    }

    .btn-primary:hover {
        background: var(--accent-2);
    }
    .btn-primary:active {
        background: var(--accent-2);
    }

    .btn-primary.btn-sm {
        width: auto;
        font-family: var(--font-serif);
        font-style: italic;
        font-weight: 400;
        font-size: 1rem;
        color: var(--text-2);
        background: none;
        border: none;
        border-radius: 0;
        padding: 0 2px;
        min-height: 40px;
        text-decoration: underline;
        text-decoration-color: var(--rule);
        text-decoration-thickness: 1px;
        text-underline-offset: 5px;
        cursor: pointer;
        color: var(--accent);
        font-weight: 500;
        text-decoration-color: var(--accent);
        text-decoration-thickness: 1.5px;
    }

    .btn-green {
        width: 100%;
        min-height: 46px;
        padding: 0 22px;
        border: none;
        border-radius: 4px;
        background: var(--accent);
        color: var(--on-accent);
        font-family: var(--font-serif);
        font-style: normal;
        font-weight: 500;
        font-size: 1rem;
        text-decoration: none;
        cursor: pointer;
    }

    .btn-green:hover {
        background: var(--accent-2);
    }

    .btn-ghost {
        width: 100%;
        font-family: var(--font-serif);
        font-style: italic;
        font-weight: 400;
        font-size: 1rem;
        color: var(--text-2);
        background: none;
        border: none;
        border-radius: 0;
        padding: 0 2px;
        min-height: 40px;
        text-decoration: underline;
        text-decoration-color: var(--rule);
        text-decoration-thickness: 1px;
        text-underline-offset: 5px;
        cursor: pointer;
    }

    .btn-ghost:hover {
        text-decoration-color: currentColor;
    }

    .btn-ghost.btn-sm {
        width: auto;
    }

    .btn-danger {
        font-family: var(--font-serif);
        font-style: italic;
        font-weight: 400;
        font-size: 1rem;
        color: var(--text-2);
        background: none;
        border: none;
        border-radius: 0;
        padding: 0 2px;
        min-height: 40px;
        text-decoration: underline;
        text-decoration-color: var(--rule);
        text-decoration-thickness: 1px;
        text-underline-offset: 5px;
        cursor: pointer;
        color: var(--danger);
        text-decoration-color: var(--danger-border);
    }

    .btn-danger:hover {
        text-decoration-color: currentColor;
    }

    /* ── Notes ── */
    .notes-ta {
        width: 100%;
        padding: 12px 14px;
        border: 1px solid var(--border);
        border-radius: var(--r-sm);
        background: var(--bg);
        color: var(--text);
        font-family: var(--font-serif);
        font-size: 0.98rem;
        line-height: 1.65;
        resize: vertical;
        margin-bottom: 12px;
        outline: none;
        transition: border-color 0.15s;
        box-sizing: border-box;
    }

    .notes-ta:focus {
        border-color: var(--accent);
        box-shadow: 0 0 0 3px var(--accent-dim);
    }

    /* ── Edit details ── */
    .expand-toggle {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: none;
        border: none;
        padding: 0;
        cursor: pointer;
    }

    .chevron {
        color: var(--text-4);
        transition: transform 0.2s;
        flex-shrink: 0;
    }

    .chevron.open {
        transform: rotate(90deg);
    }

    .edit-field {
        display: flex;
        flex-direction: column;
        gap: 5px;
        margin-bottom: 12px;
    }

    .edit-field label {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--text-3);
    }

    .text-input {
        padding: 9px 11px;
        border: 1px solid var(--border);
        border-radius: var(--r-xs);
        background: var(--surface-2);
        color: var(--text);
        font-size: 0.875rem;
        outline: none;
        transition: border-color 0.15s;
        width: 100%;
        box-sizing: border-box;
    }

    .text-input:focus {
        border-color: var(--accent);
        box-shadow: 0 0 0 3px var(--accent-dim);
    }

    .num-sm {
        width: 100px;
    }

    /* ── Delete area ── */
    .delete-area {
        text-align: center;
        padding: 8px 0 4px;
    }

    .del-trigger {
        background: none;
        border: none;
        font-family: var(--font-serif);
        font-style: italic;
        font-size: 0.9rem;
        color: var(--text-3);
        text-decoration: underline;
        text-decoration-color: var(--rule);
        text-underline-offset: 4px;
        cursor: pointer;
        padding: 4px;
        transition: color 0.15s;
    }

    .del-trigger:hover {
        color: var(--danger);
    }

    .del-confirm-box {
        background: var(--surface);
        border: 1px solid var(--danger-border);
        border-radius: var(--r-sm);
        padding: 14px;
    }

    .del-text {
        margin: 0 0 12px;
        font-size: 0.875rem;
        color: var(--text-2);
    }

    .del-actions {
        display: flex;
        gap: 8px;
        justify-content: center;
    }
</style>
