<script lang="ts">
    // Books read against the year's goal, as a ring with the count inside.
    let { read, goal, size = 120 }: { read: number; goal: number; size?: number } = $props();

    const R = 50;
    const C = 2 * Math.PI * R;
    const filled = $derived(C * Math.min(1, goal > 0 ? read / goal : 0));
</script>

<div class="ring" style="width:{size}px;height:{size}px" role="img" aria-label="{read} of {goal} books">
    <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--border)" stroke-width="8" />
        <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke="var(--accent)"
            stroke-width="8"
            stroke-linecap="round"
            stroke-dasharray="{filled} {C}"
            transform="rotate(-90 60 60)"
        />
    </svg>
    <div class="inside" aria-hidden="true">
        <span class="n" style="font-size:{size / 4}px">{read}</span>
        <span class="of">of {goal}{size >= 90 ? " books" : ""}</span>
    </div>
</div>

<style>
    .ring {
        position: relative;
        flex: none;
    }

    svg {
        width: 100%;
        height: 100%;
    }

    .inside {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        line-height: 1.1;
    }

    .n {
        font-family: var(--font-serif);
        font-weight: 500;
        color: var(--text);
        font-variant-numeric: lining-nums tabular-nums;
    }

    .of {
        font-size: 0.78rem;
        font-family: var(--font-serif);
        font-style: italic;
        color: var(--text-3);
    }
</style>
