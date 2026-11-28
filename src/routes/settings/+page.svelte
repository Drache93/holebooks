<script lang="ts">
    import { enhance } from "$app/forms";
    import type { PageProps } from "./$types";
    import { setTheme, useTheme, type Theme } from "$lib/theme";

    // Everything that isn't about one book, in one list: the year's goal, the
    // copy in a folder, linked devices, backups, the theme and covers.
    let { data }: PageProps = $props();

    const theme = useTheme();
    const THEMES: { value: Theme; label: string }[] = [
        { value: "system", label: "System" },
        { value: "light", label: "Light" },
        { value: "dark", label: "Dark" },
    ];

    const folderLine = $derived(
        data.folder.path
            ? `${data.folder.path} · ${data.folder.state === "syncing" ? "copying…" : data.folder.error ? "needs a look" : "up to date"}`
            : "Every book and cover, as files you can see",
    );
    const deviceLine = $derived(
        data.devices.length > 1
            ? data.devices.map((d) => (d.self ? `This device` : d.name)).join(" and ")
            : "Only this device",
    );

    let covers = $state("");
    let lookingUp = $state(false);
</script>

<main class="wrap screen settings">
    <h1 class="page-h">Settings</h1>

    <div class="list">
        <div class="setrow">
            <div>Yearly goal<small>Books you want to read in {data.year}</small></div>
            <form method="POST" action="/year?/goal" class="stepper" use:enhance={() => async ({ update }) => update({ reset: false })}>
                <input type="hidden" name="year" value={data.year} />
                <button class="act step" name="goal" value={Math.max(1, data.goal - 1)} aria-label="One fewer book" disabled={data.goal <= 1}>−</button>
                <b class="big" aria-live="polite" aria-label="Goal: {data.goal} books">{data.goal}</b>
                <button class="act step" name="goal" value={Math.min(999, data.goal + 1)} aria-label="One more book" disabled={data.goal >= 999}>+</button>
            </form>
        </div>

        <a class="setrow" href="/library#folder-h">
            <div>Keep a copy in a folder<small>{folderLine}</small></div>
            <span class="it">{data.folder.path ? "On" : "Off"}</span>
        </a>

        <div class="setrow">
            <div>Devices<small>{deviceLine}</small></div>
            <a class="act" href="/devices">Link a device</a>
        </div>

        <div class="setrow">
            <div>Download a backup<small>One zip of every book and cover</small></div>
            <a class="act" href="/library#export-h">Download</a>
        </div>

        <div class="setrow">
            <div>Restore from a backup</div>
            <a class="act" href="/library#import-h">Choose file</a>
        </div>

        <div class="setrow">
            <div id="look">Appearance</div>
            <div class="chips" role="radiogroup" aria-labelledby="look">
                {#each THEMES as t}
                    <button type="button" class="act" role="radio" aria-checked={theme.value === t.value} onclick={() => setTheme(theme, t.value)}>{t.label}</button>
                {/each}
            </div>
        </div>

        <div class="setrow wide-only">
            <div>Find missing covers<small>{covers || "Looks up Open Library for books without art"}</small></div>
            <form
                method="POST"
                action="/library?/covers"
                use:enhance={() => {
                    lookingUp = true;
                    return async ({ result }) => {
                        lookingUp = false;
                        covers = result.type === "success" ? String((result.data as { covers: string }).covers) : "Open Library couldn't be reached";
                    };
                }}
            >
                <button class="act" disabled={lookingUp}>{lookingUp ? "Looking…" : "Look up"}</button>
            </form>
        </div>
    </div>
</main>

<style>
    .page-h {
        margin: 0 0 6px;
        font-size: 1.6rem;
    }

    .setrow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 13px 0;
        border-bottom: 1px solid var(--border);
        color: var(--text);
    }

    .setrow small {
        display: block;
        color: var(--text-3);
        font-size: 0.78rem;
    }

    .it {
        font-family: var(--font-serif);
        font-style: italic;
        color: var(--text-3);
    }

    .stepper {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .step {
        min-width: 32px;
        font-size: 1.3rem;
        text-decoration: none;
    }

    .big {
        min-width: 2ch;
        font-family: var(--font-serif);
        font-weight: 500;
        font-size: 1.2rem;
        text-align: center;
        font-variant-numeric: lining-nums tabular-nums;
    }

    .chips {
        display: flex;
        gap: 14px;
    }

    .wide-only {
        display: none;
    }

    @media (min-width: 720px) {
        .settings {
            padding-top: 26px;
        }

        .page-h {
            font-size: 2rem;
            margin-bottom: 10px;
        }

        /* Two columns of rows, across the whole window. */
        .list {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
            column-gap: 56px;
        }

        .setrow {
            padding: 18px 0;
        }

        .wide-only {
            display: flex;
        }
    }
</style>
