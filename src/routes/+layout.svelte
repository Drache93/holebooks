<script lang="ts">
    // Fonts ship with the app, so it looks the same offline and asks no one.
    import "@fontsource-variable/outfit";
    import "@fontsource-variable/lora";
    import "@fontsource-variable/lora/wght-italic.css";
    import "../app.css";
    import { provideTheme, type ThemeState } from "$lib/theme";
    import { followBack } from "$lib/back";
    import { followChanges } from "$lib/live";

    let { data, children } = $props();

    // svelte-ignore state_referenced_locally
    const theme: ThemeState = $state({ value: data.theme });
    provideTheme(theme);
    followBack();
    followChanges();

    const LIGHT = "#F5F0E6";
    const DARK = "#17130F";
</script>

<svelte:head>
    <link rel="icon" type="image/png" href="/holebooks.png" />
    <link rel="apple-touch-icon" href="/holebooks.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    {#if theme.value === "system"}
        <meta name="theme-color" content={LIGHT} media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content={DARK} media="(prefers-color-scheme: dark)" />
    {:else}
        <meta name="theme-color" content={theme.value === "dark" ? DARK : LIGHT} />
    {/if}
    <title>Holebooks</title>
</svelte:head>

<div class="app">
    {@render children()}
</div>

<style>
    .app {
        min-height: 100dvh;
    }
</style>
