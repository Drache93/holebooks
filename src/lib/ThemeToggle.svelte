<script lang="ts">
    import { nextTheme, useTheme } from "$lib/theme";

    const theme = useTheme();

    const LABEL = {
        system: "Theme: follows system",
        light: "Theme: light",
        dark: "Theme: dark",
    };
</script>

<button
    type="button"
    class="theme-toggle"
    data-theme-choice={theme.value}
    aria-label={LABEL[theme.value]}
    title={LABEL[theme.value]}
    onclick={() => nextTheme(theme)}
>
    {#if theme.value === "light"}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8" />
            <path
                d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
            />
        </svg>
    {:else if theme.value === "dark"}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
                d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linejoin="round"
            />
        </svg>
    {:else}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.8" />
            <path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" />
        </svg>
    {/if}
</button>

<style>
    .theme-toggle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        padding: 0;
        background: transparent;
        border: 1px solid var(--border);
        border-radius: 50%;
        color: var(--text-3);
        flex-shrink: 0;
        transition:
            color 0.15s,
            border-color 0.15s,
            background 0.15s;
    }

    .theme-toggle:hover {
        color: var(--text);
        background: var(--border-2);
    }
</style>
