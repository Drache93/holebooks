<script lang="ts">
    // Fonts ship with the app, so it looks the same offline and asks no one.
    import "@fontsource-variable/outfit";
    import "@fontsource-variable/lora";
    import "@fontsource-variable/lora/wght-italic.css";
    import "../app.css";
    import { provideTheme, type ThemeState } from "$lib/theme";
    import { followBack } from "$lib/back";
    import { followTitlebar } from "$lib/titlebar";
    import Nav from "$lib/Nav.svelte";
    import AddSheet from "$lib/AddSheet.svelte";
    import Toast from "$lib/Toast.svelte";
    import { page } from "$app/state";
    import { followChanges } from "$lib/live";

    let { data, children } = $props();

    // svelte-ignore state_referenced_locally
    const theme: ThemeState = $state({ value: data.theme });
    provideTheme(theme);
    followBack();
    followTitlebar();
    followChanges();

    // The sections share one bar; a book, the add form and the library pages
    // keep their own, with a way back.
    const SECTIONS = ["/", "/shelf", "/year", "/settings"];
    const sectioned = $derived(SECTIONS.includes(page.url.pathname));
    // An empty library opens on a welcome, with no tab bar on a phone.
    const firstRun = $derived(page.url.pathname === "/" && data.counts.shelf === 0);

    // + Add, on the bar or the round button, opens the add sheet anywhere.
    let adding = $state(false);
    let added = $state<{ message: string; href: string } | null>(null);

    const LIGHT = "#FAF8FB";
    const DARK = "#131016";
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

<div class="app" class:sectioned class:first-run={firstRun}>
    {#if sectioned}<Nav counts={data.counts} {firstRun} onadd={() => (adding = true)} />{/if}
    {@render children()}

    {#if adding}
        <AddSheet onclose={() => (adding = false)} onadded={(message, href) => (added = { message, href })} />
    {/if}
    {#if added}
        {#key added}
            <Toast message={added.message} action={{ label: "Open", href: added.href }} ondone={() => (added = null)} />
        {/key}
    {/if}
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

        .first-run {
            padding-bottom: 0;
            --above-tabbar: 0px;
        }
    }
</style>
