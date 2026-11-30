document.addEventListener("DOMContentLoaded", async () => {
    const subtitle = document.getElementById("subtitle");

    if (!subtitle) return;

    try {
        const response = await fetch("/subtitles.txt");

        if (!response.ok) {
            throw new Error("Failed to load subtitles");
        }

        const text = await response.text();

        const subtitles = text
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(line => line.length > 0);

        if (subtitles.length > 0) {
            const random = Math.floor(
                Math.random() * subtitles.length
            );

            subtitle.textContent = subtitles[random];
        }
    } catch (error) {
        console.error("Subtitle error:", error);
    }
});
