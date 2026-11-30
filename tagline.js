document.addEventListener("DOMContentLoaded", async () => {
    const tagline = document.querySelector("[data-tagline]");
    if (!tagline) return;

    try {
        const response = await fetch("/taglines.txt");
        if (!response.ok) return;

        const taglines = (await response.text())
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean);

        if (taglines.length) {
            tagline.textContent =
                taglines[Math.floor(Math.random() * taglines.length)];
        }
    } catch (error) {
        console.error("Tagline error:", error);
    }
});
