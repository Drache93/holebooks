<script lang="ts">
    // Fonts ship with the app, so it looks the same offline and asks no one.
    import "@fontsource-variable/outfit";
    import "@fontsource-variable/lora";
    import "@fontsource-variable/lora/wght-italic.css";
    import "../app.css";
    import { provideTheme, type ThemeState } from "$lib/theme";
    import { followBack } from "$lib/back";
    import Nav from "$lib/Nav.svelte";
    import { page } from "$app/state";

    let { data, children } = $props();

    // svelte-ignore state_referenced_locally
    const theme: ThemeState = $state({ value: data.theme });
    provideTheme(theme);
    followBack();

    // The sections share one bar; a book, the add form and the library pages
    // keep their own, with a way back.
    const SECTIONS = ["/", "/shelf", "/year", "/settings"];
    const sectioned = $derived(SECTIONS.includes(page.url.pathname));

    const LIGHT = "#F7F8FA";
    const DARK = "#0F1217";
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

<div class="app" class:sectioned>
    {#if sectioned}<Nav />{/if}
    {@render children()}
</div>

<style>
    .app {
        min-height: 100dvh;
    }

    /* Room under the last thing on a section for the phone's tab bar. */
    @media (max-width: 719px) {
        .sectioned {
            padding-bottom: calc(72px + env(safe-area-inset-bottom));
            /* Notes at the foot of the screen sit above the tab bar. */
            --above-tabbar: 64px;
        }
    }
</style>
