<script lang="ts">
    import { enhance } from "$app/forms";
    import type { PageProps } from "./$types";
    import { setTheme, useTheme, type Theme } from "$lib/theme";

    let { data }: PageProps = $props();

    const theme = useTheme();
    const THEMES: { value: Theme; label: string }[] = [
        { value: "system", label: "System" },
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
    ];

    let saved = $state(false);
    let error = $state("");
</script>

<main class="wrap screen settings">
    <h1 class="page-h">Settings</h1>

    <section aria-labelledby="goal-h">
        <h2 id="goal-h">Reading goal</h2>
        <form
            method="POST"
            action="/year?/goal"
            class="row"
            use:enhance={() => {
                saved = false;
                error = "";
                return async ({ result, update }) => {
                    await update({ reset: false });
                    if (result.type === "success") saved = true;
                    else error = "Choose a goal from 1 to 999";
                };
            }}
        >
            <input type="hidden" name="year" value={data.year} />
            <label for="goal">Books to read in {data.year}</label>
            <span class="field">
                <input id="goal" type="number" name="goal" min="1" max="999" inputmode="numeric" value={data.goal} />
                <button class="save">Save</button>
            </span>
        </form>
        {#if saved}<p class="note" role="status">Saved. Every linked device sees the new goal.</p>{/if}
        {#if error}<p class="error" role="alert">{error}</p>{/if}
    </section>

    <section aria-labelledby="look-h">
        <h2 id="look-h">Appearance</h2>
        <div class="row">
            <span id="theme-l">Theme</span>
            <div class="seg" role="radiogroup" aria-labelledby="theme-l">
                {#each THEMES as t}
                    <button
                        type="button"
                        role="radio"
                        aria-checked={theme.value === t.value}
                        onclick={() => setTheme(theme, t.value)}>{t.label}</button
                    >
                {/each}
            </div>
        </div>
    </section>

    <section aria-labelledby="lib-h">
        <h2 id="lib-h">Your library</h2>
        <a href="/library" class="row go">
            <span>
                <span class="t">Back up and restore</span>
                <span class="s">Sync to a folder, download a copy, or import from Goodreads</span>
            </span>
            <span class="arrow" aria-hidden="true">›</span>
        </a>
        <a href="/devices" class="row go">
            <span>
                <span class="t">Devices</span>
                <span class="s">Link a phone or computer to share this library</span>
            </span>
            <span class="arrow" aria-hidden="true">›</span>
        </a>
    </section>
</main>

<style>
    .settings {
        max-width: 640px;
    }

    h2 {
        margin: 28px 0 8px;
        font-size: 0.8rem;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--text-3);
    }

    section {
        display: flex;
        flex-direction: column;
    }

    .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        min-height: 60px;
        padding: 10px 16px;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text);
        text-decoration: none;
    }

    section > .row:first-of-type {
        border-radius: var(--r-lg) var(--r-lg) 0 0;
    }

    section > .row:last-of-type {
        border-radius: 0 0 var(--r-lg) var(--r-lg);
    }

    section > .row:only-of-type {
        border-radius: var(--r-lg);
    }

    section > .row + .row {
        border-top: none;
    }

    .field {
        display: flex;
        gap: 8px;
    }

    .field input {
        width: 84px;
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

    .note,
    .error {
        margin: 8px 0 0;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .error {
        color: var(--danger);
    }

    .seg {
        display: inline-flex;
        padding: 3px;
        border-radius: var(--r);
        background: var(--surface-2);
    }

    .seg button {
        min-height: 38px;
        padding: 0 14px;
        border: none;
        border-radius: var(--r-sm);
        background: none;
        color: var(--text-2);
        font: inherit;
        font-size: 0.9rem;
        cursor: pointer;
    }

    .seg button[aria-checked="true"] {
        background: var(--surface);
        color: var(--text);
        font-weight: 600;
        box-shadow: var(--shadow-sm);
    }

    .go {
        flex-wrap: nowrap;
    }

    .go .t {
        display: block;
        font-weight: 600;
    }

    .go .s {
        display: block;
        font-size: 0.85rem;
        color: var(--text-3);
    }

    .arrow {
        font-size: 1.4rem;
        color: var(--text-3);
    }
</style>
