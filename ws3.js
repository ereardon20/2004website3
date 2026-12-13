const screens = document.querySelectorAll(".screen");
const validScreens = ["home", "wrapped", "play"];

function showScreen() {
    const id = location.hash.slice(1);
    const target = validScreens.includes(id) ? id : "home";

    screens.forEach((screen) => {
        const isTarget = screen.id === target;
        screen.hidden = !isTarget;
        screen.classList.toggle("is-active", isTarget);
    });

    window.scrollTo(0, 0);
}

window.addEventListener("hashchange", showScreen);
showScreen();

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

document.querySelectorAll("[data-door]").forEach((door) => {
    door.addEventListener("click", (event) => {
        if (reduceMotion) return; // just follow the link

        event.preventDefault();
        door.classList.add("is-entering");

        setTimeout(() => {
            door.classList.remove("is-entering");
            location.hash = door.getAttribute("href");
        }, 450);
    });
});

async function getPlayer(name) {
    const response = await fetch(`https://api.mcsrranked.com/users/${encodeURIComponent(name)}`);
    const json = await response.json().catch(() => null);

    if (!response.ok || !json || json.status !== "success") {
        throw new Error("Player not found");
    }
    return json.data;
}

async function getMatches(name) {
    const response = await fetch(`https://api.mcsrranked.com/users/${encodeURIComponent(name)}/matches?count=100&type=2`);
    const json = await response.json().catch(() => null);

    if (!response.ok || !json || json.status !== "success") {
        throw new Error("Couldn't load matches");
    }
    return json.data;
}

function findBestSeedType(matches, uuid) {
    const bySeed = {};

    matches.forEach((match) => {
        if (!match.seed || !match.seed.overworld) return;

        const type = match.seed.overworld;
        if (!bySeed[type]) bySeed[type] = { played: 0, wins: 0, fastest: null };

        const stats = bySeed[type];
        stats.played++;

        if (match.result.uuid === uuid) {
            stats.wins++;
            if (!match.forfeited && (stats.fastest === null || match.result.time < stats.fastest)) {
                stats.fastest = match.result.time;
            }
        }
    });

    let best = null;
    for (const [type, stats] of Object.entries(bySeed)) {
        if (stats.played < 3) continue;
        const winRate = stats.wins / stats.played;
        if (!best || winRate > best.winRate) {
            best = { type: type, winRate: winRate, played: stats.played, wins: stats.wins, fastest: stats.fastest };
        }
    }
    return best;
}

function formatTime(ms) {
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(1).padStart(4, "0");
    return `${minutes}:${seconds}`;
}

function formatSeedName(type) {
    return type
        .toLowerCase()
        .split("_")
        .map((word) => word[0].toUpperCase() + word.slice(1))
        .join(" ");
}

function buildSlides(player, matches) {
    const s = player.statistics.season;
    const played = s.playedMatches.ranked;
    const winRate = played ? Math.round((s.wins.ranked / played) * 100) : 0;
    const hours = Math.round(s.playtime.ranked / 3600000);

    const list = [
        { kicker: "Season recap", big: player.nickname, caption: "Your Ranked season, wrapped", image: `https://crafthead.net/armor/body/${player.uuid}`},
        { kicker: "You played", big: `${played} matches`, caption: `That's about ${hours} hours of ranked. The grind never stops.`},
        { kicker: "Win rate", big: `${winRate}%`, caption: `${s.wins.ranked} wins, ${s.loses.ranked} losses.`},
        { kicker: "Your best run", big: formatTime(s.bestTime.ranked), caption: "Spawn to fountain."},
        { kicker: "Longest win streak", big: s.highestWinStreak.ranked, caption: "Unstoppable, at least for a little bit."},
        { kicker: "Forfeits", big: s.forfeits.ranked, caption: "We all rage-quit sometimes..."},
    ];

    const best = findBestSeedType(matches, player.uuid);
    if (best) {
        list.splice(4, 0, {
            kicker: "Your best seed type",
            big: formatSeedName(best.type),
            caption: `Across the past 100 matches, you had a win rate of ${Math.round(best.winRate * 100)}% across ${best.played} matches on this seed type.` +
                (best.fastest ? ` Fastest: ${formatTime(best.fastest)}.` : ""),
            icon: "icons/chest.png",
            theme: `seed-${best.type.toLowerCase()}`,
        });
    }

    return list;
}
const form = document.querySelector("#wrapped-form");
const statusText = document.querySelector("#wrapped-status");
const story = document.querySelector("#wrapped-story");
const slideBox = document.querySelector("#slide");
const slideCount = document.querySelector("#slide-count");
const prevBtn = document.querySelector("#prev-slide");
const nextBtn = document.querySelector("#next-slide");

let slides = [];
let current = 0;

function renderSlide() {
    const slide = slides[current];
    slideBox.innerHTML = `
    <p class="slide-kicker">${slide.kicker}</p>
    ${slide.image ? `<img class="slide-img" src="${slide.image}" alt="${slide.alt}">` : ""}
    <p class="slide-big">${slide.big}</p>
    <p class="slide-caption">${slide.caption}</p>
  `;
    const img = slideBox.querySelector(".slide-img");
    if (img) {
        img.addEventListener("error", () => img.remove());
    }
    slideCount.textContent = `${current + 1} / ${slides.length}`;
    prevBtn.disabled = current === 0;
    nextBtn.disabled = current === slides.length - 1;
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = document.querySelector("#wrapped-name").value.trim();

    statusText.textContent = "Generating world...";
    story.hidden = true;

    try {
        const [player, matches] = await Promise.all([
            getPlayer(name),
            getMatches(name).catch(() => []),
        ]);
        if (!player.statistics.season.playedMatches.ranked) {
            statusText.textContent = `${player.nickname} hasn't played any ranked matches this season.`;
            return;
        }
        slides = buildSlides(player, matches);
        current = 0;
        renderSlide();
        statusText.textContent = "";
        story.hidden = false;
    } catch (error) {
        statusText.textContent = "Couldn't find that player. Check the spelling and try again.";
    }
});

prevBtn.addEventListener("click", () => { current--; renderSlide(); });
nextBtn.addEventListener("click", () => { current++; renderSlide(); });

document.addEventListener("keydown", (event) => {
    if (story.hidden || location.hash !== "#wrapped") return;
    if (event.key === "ArrowRight" && current < slides.length - 1) { current++; renderSlide(); }
    if (event.key === "ArrowLeft" && current > 0) { current--; renderSlide(); }
});
