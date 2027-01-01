(() => {
    const frameSelector = ".viewer-native-frame";
    function fitFrame(frame) {
        if (frame.hasAttribute("data-genesis-dynamic")) {
            const plot = frame.querySelector("svg.main-svg");
            const width = Number(plot?.getAttribute("width"));
            const height = Number(plot?.getAttribute("height"));
            if (width && height && frame.style.getPropertyValue("--genesis-ratio") !== width + " / " + height) {
                frame.style.setProperty("--genesis-width", width + "px");
                frame.style.setProperty("--genesis-height", height + "px");
                frame.style.setProperty("--genesis-ratio", width + " / " + height);
            }
        }
        const nativeWidth = parseFloat(getComputedStyle(frame).getPropertyValue("--genesis-width")) || 600;
        if (!frame.clientWidth) return;
        const canvas = frame.querySelector(".viewer-native-canvas");
        const scale = String(Math.min(1, frame.getBoundingClientRect().width / nativeWidth));
        if (canvas && canvas.style.getPropertyValue("--genesis-scale") !== scale) {
            canvas.style.setProperty("--genesis-scale", scale);
        }
    }

    const sizes = new ResizeObserver(entries => entries.forEach(entry => fitFrame(entry.target)));
    function observeTree(root, observe) {
        if (!(root instanceof Element)) return;
        const frames = Array.from(root.querySelectorAll(frameSelector));
        if (root.matches(frameSelector)) frames.push(root);
        frames.forEach(frame => {
            if (observe) {
                sizes.observe(frame);
                fitFrame(frame);
            } else {
                sizes.unobserve(frame);
            }
        });
    }

    function startSizing() {
        observeTree(document.body, true);
        new MutationObserver(records => {
            for (const record of records) {
                record.removedNodes.forEach(node => observeTree(node, false));
                record.addedNodes.forEach(node => observeTree(node, true));
                if (record.target.matches?.(frameSelector)) fitFrame(record.target);
                if (record.type === "childList" || record.target.matches?.("svg.main-svg")) {
                    const frame = record.target.closest?.("[data-genesis-dynamic]");
                    if (frame) fitFrame(frame);
                }
            }
        }).observe(document.body, {childList: true, subtree: true, attributes: true,
                                   attributeFilter: ["style", "width", "height"]});
    }
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startSizing, {once: true});
    } else {
        startSizing();
    }

})();