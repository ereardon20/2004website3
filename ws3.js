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

function rankTier(elo) {
    if (elo === null || elo === undefined) return { name: "Unranked", icon: "unranked.png" };
    if (elo >= 2000) return { name: "Netherite", icon: "netherite.png" };
    if (elo >= 1500) return { name: "Diamond", icon: "diamond.png" };
    if (elo >= 1200) return { name: "Emerald", icon: "emerale.png" };
    if (elo >= 900) return { name: "Gold", icon: "gold.png" };
    if (elo >= 600) return { name: "Iron", icon: "iron.png" };
    return { name: "Coal", icon: "coal.png" };
}

function buildSlides(player, matches) {
    const s = player.statistics.season;
    const played = s.playedMatches.ranked;
    const winRate = played ? Math.round((s.wins.ranked / played) * 100) : 0;
    const hours = Math.round(s.playtime.ranked / 3600000);

    const list = [
        { kicker: "Season recap", big: player.nickname, small: true, caption: "Your Ranked season, wrapped", image: `https://crafthead.net/armor/body/${player.uuid}`, alt: `${player.nickname}'s Minecraft skin`, theme: "intro" },
        { kicker: "You played", big: `${played} matches`, caption: `That's about ${hours} hours of ranked. The grind never stops.`, theme: "hours" },
        { kicker: "Win rate", big: `${winRate}%`, caption: `${s.wins.ranked} wins, ${s.loses.ranked} losses.`, theme: "WL" },
        { kicker: "Your best run", big: formatTime(s.bestTime.ranked), caption: "Spawn to fountain.", theme: "endportal" },
        { kicker: "Longest win streak", big: s.highestWinStreak.ranked, caption: "Unstoppable, at least for a little bit.", theme: "streak" },
        { kicker: "Forfeits", big: s.forfeits.ranked, caption: "We all rage-quit sometimes...", theme: "ff" },
    ];

    const best = findBestSeedType(matches, player.uuid);
    if (best) {
        list.splice(4, 0, {
            kicker: "Your best seed type",
            big: formatSeedName(best.type),
            caption: `Across the past 100 matches, you had a win rate of ${Math.round(best.winRate * 100)}% across ${best.played} matches on this seed type.` +
                (best.fastest ? ` Fastest: ${formatTime(best.fastest)}.` : ""),
            theme: `seed-${best.type.toLowerCase()}`,
        });
    }

    list.push({
        kicker: `${player.nickname}'s season`, theme: "summary", body: `https://crafthead.net/armor/body/${player.uuid}`, crafting: ["bucket.webp", "pearl.webp", "rod.webp", "clock.gif"], tier: rankTier(player.eloRate), summary: [
            ["Peak elo", player.seasonResult?.highest ?? "—"],
            ["Rank", player.eloRank ? `#${player.eloRank}` : "—"],
            ["Win rate", `${winRate}%`],
            ["Best run", s.bestTime.ranked ? formatTime(s.bestTime.ranked) : "—"],
            ["Win streak", s.highestWinStreak.ranked],
            ["Best seed", best ? formatSeedName(best.type) : "—"],
        ],
    });

    return list;
}
const form = document.querySelector("#wrapped-form");
const nameInput = document.querySelector("#wrapped-name");
const quickPicks = document.querySelector("#quick-picks");
const seasonInfo = document.querySelector("#season-info");
const panelExtra = document.querySelector("#panel-extra");

async function loadQuickPicks() {
    try {
        const response = await fetch("https://api.mcsrranked.com/leaderboard");
        const json = await response.json();
        const { season, users } = json.data;

        users.slice(0, 3).forEach((runner) => {
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.className = "quick-pick";

            const head = document.createElement("img");
            head.src = `https://crafthead.net/helm/${runner.uuid}/32`;
            head.alt = "";

            const name = document.createElement("span");
            name.textContent = runner.nickname;

            const elo = document.createElement("span");
            elo.className = "quick-elo";
            elo.textContent = runner.eloRate;

            button.append(head, name, elo);
            button.addEventListener("click", () => {
                nameInput.value = runner.nickname;
                form.requestSubmit();
            });

            item.append(button);
            quickPicks.append(item);
        });

        const daysLeft = Math.ceil((season.endsAt * 1000 - Date.now()) / 86400000);
        seasonInfo.textContent = daysLeft > 0
            ? `Season ${season.number} ends in ${daysLeft} days` : `Season ${season.number}`;
    } catch (error) {
        panelExtra.hidden = true;
    }
}

loadQuickPicks();

const statusText = document.querySelector("#wrapped-status");
const story = document.querySelector("#wrapped-story");
const slideBox = document.querySelector("#slide");
const slideCount = document.querySelector("#slide-count");
const prevBtn = document.querySelector("#prev-slide");
const nextBtn = document.querySelector("#next-slide");
const emptyCard = document.querySelector("#wrapped-empty");

let slides = [];
let current = 0;

function renderSlide() {
    const slide = slides[current];
    slideBox.className = slide.theme ? `slide slide--${slide.theme}` : "slide";

    if (slide.summary) {
        const cells = slide.summary
            .map(([label, value]) => `<div class="summary-cell"><span>${label}</span><strong>${value}</strong></div>`)
            .join("");

        const inputs = slide.crafting
            .map((icon) => `<div class="inv-slot"><img src="${icon}" alt=""></div>`)
            .join("");

        slideBox.innerHTML = `
    <div class="inv-top">
        <div class="inv-preview">
            <img src="${slide.body}" alt="${slide.kicker}" crossorigin="anonymous">
        </div>
        <div class="inv-crafting">
            <p class="inv-label">Crafting</p>
            <div class="inv-row">
                <div class="inv-grid">${inputs}</div>
                <span class="inv-arrow">&rarr;</span>
                <div class="inv-result-wrap">
                    <div class="inv-slot inv-result"><img src="${slide.tier.icon}" alt="${slide.tier.name}"></div>
                    <p class="inv-tier">${slide.tier.name}<br>rank</p>
                </div>
            </div>
        </div>
    </div>
    <p class="slide-kicker">${slide.kicker}</p>
    <div class="summary-grid">${cells}</div>
    <p class="summary-site">Split Decision · MCSR Ranked</p>
`;
    } else {
        slideBox.innerHTML = `
            <p class="slide-kicker">${slide.kicker}</p>
            ${slide.image ? `<img class="slide-img" src="${slide.image}" alt="${slide.alt}">` : ""}
            <p class="slide-big${slide.small ? " slide-big--small" : ""}">${slide.big}</p>
            <p class="slide-caption">${slide.caption}</p>
        `;

        const img = slideBox.querySelector(".slide-img");
        if (img) {
            img.addEventListener("error", () => img.remove());
        }
    }

    slideCount.textContent = `${current + 1} / ${slides.length}`;
    prevBtn.disabled = current === 0;
    nextBtn.disabled = current === slides.length - 1;
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = document.querySelector("#wrapped-name").value.trim();

    statusText.textContent = "Pulling your stats...";
    story.hidden = true;
    emptyCard.hidden = false;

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
        emptyCard.hidden = true;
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

// HIGHER LOWER GAME START HERE
const game = document.querySelector("#game");
const gameOver = document.querySelector("#game-over");
const gameStatus = document.querySelector("#game-status");
const gameOverText = document.querySelector("#game-over-text");
const cardA = document.querySelector("#runner-a");
const cardB = document.querySelector("#runner-b");
const higherBtn = document.querySelector("#higher-btn");
const lowerBtn = document.querySelector("#lower-btn");
const respawnBtn = document.querySelector("#respawn-btn");
const streakEl = document.querySelector("#streak");
const bestEl = document.querySelector("#best");

let leaderboard = [];
let runnerA = null;
let runnerB = null;
let streak = 0;
let mode = "top";
let bestStreak = 0;
const playerLists = { top: [], everyone: [] };

function loadBest() {
    try {
        bestStreak = Number(localStorage.getItem(`bestStreak-${mode}`)) || 0;
    } catch (error) {
        bestStreak = 0;
    }
}

function saveBest() {
    try {
        localStorage.setItem(`bestStreak-${mode}`, bestStreak);
    } catch (error) { }
}

loadBest();

async function getLeaderboard() {
    const response = await fetch("https://api.mcsrranked.com/leaderboard");
    const json = await response.json().catch(() => null);
    if (!response.ok || !json || json.status !== "success") {
        throw new Error("Couldn't load leaderboard");
    }
    return json.data.users;
}

async function getRecentPlayers() {
    const players = {};
    let before = null;

    for (let page = 0; page < 3; page++) {
        let url = "https://api.mcsrranked.com/matches?count=100&type=2";
        if (before) url += `&before=${before}`;

        const response = await fetch(url);
        const json = await response.json().catch(() => null);
        if (!response.ok || !json || json.status !== "success") {
            throw new Error("Couldn't load matches");
        }

        json.data.forEach((match) => {
            match.players.forEach((player) => {
                if (player.eloRate !== null) {
                    players[player.uuid] = player;
                }
            });
        });

        before = json.data[json.data.length - 1].id;
    }

    return Object.values(players);
}

function randomRunner(playerToExclude) {
    let pick;
    do {
        pick = leaderboard[Math.floor(Math.random() * leaderboard.length)];
    }
    while (playerToExclude && pick.uuid === playerToExclude.uuid);
    return pick;
}

function fillCard(card, runner, showElo) {
    const skin = card.querySelector(".runner-skin");
    skin.src = `https://crafthead.net/armor/bust/${runner.uuid}`;
    skin.alt = `${runner.nickname}'s Minecraft skin`;
    card.querySelector(".runner-name").textContent = runner.nickname;
    card.querySelector(".runner-elo").textContent = showElo ? `${runner.eloRate} elo` : "??? elo";
}

function renderRound() {
    fillCard(cardA, runnerA, true);
    fillCard(cardB, runnerB, false);
    showHint(cardA, runnerA);
    showHint(cardB, runnerB);
    higherBtn.disabled = false;
    lowerBtn.disabled = false;
    streakEl.textContent = streak;
    bestEl.textContent = bestStreak;
}

const hintCache = {};

async function getHint(runner) {
    if (hintCache[runner.uuid]) return hintCache[runner.uuid];

    const player = await getPlayer(runner.uuid);
    const s = player.statistics.season;
    const played = s.playedMatches.ranked;

    const hint = {
        bestTime: s.bestTime.ranked,
        winRate: played ? Math.round((s.wins.ranked / played) * 100) : null,
    };

    hintCache[runner.uuid] = hint;
    return hint;
}

function showHint(card, runner) {
    const hintEl = card.querySelector(".runner-hint");
    hintEl.textContent = "Scouting...";
    hintEl.dataset.uuid = runner.uuid;

    getHint(runner)
        .then((hint) => {
            if (hintEl.dataset.uuid !== runner.uuid) return;

            const parts = [];
            if (hint.bestTime) parts.push(`Best time: ${formatTime(hint.bestTime)}`);
            if (hint.winRate !== null) parts.push(`Win rate: ${hint.winRate}%`);
            hintEl.textContent = parts.length ? parts.join("\n") : "No ranked stats this season";
        })
        .catch(() => {
            if (hintEl.dataset.uuid === runner.uuid) {
                hintEl.textContent = "Hint unavailable";
            }
        });
}

async function startGame() {
    gameOver.hidden = true;
    gameStatus.textContent = "Loading the ladder...";

    try {
        if (playerLists[mode].length === 0) {
            playerLists[mode] = mode === "top" ? await getLeaderboard() : await getRecentPlayers();
        }
        leaderboard = playerLists[mode];
    } catch (error) {
        console.error(error);
        gameStatus.textContent = "Couldn't load players. Try again in a moment.";
        return;
    }

    gameStatus.textContent = "";
    streak = 0;
    runnerA = randomRunner();
    runnerB = randomRunner(runnerA);
    game.hidden = false;
    renderRound();
}

function guess(choice) {
    higherBtn.disabled = true;
    lowerBtn.disabled = true;

    cardB.querySelector(".runner-elo").textContent = `${runnerB.eloRate} elo`;

    const isHigher = runnerB.eloRate > runnerA.eloRate;
    const isTie = runnerB.eloRate === runnerA.eloRate;
    const correct = isTie || (choice === "higher") === isHigher;

    cardB.classList.add(correct ? "is-correct" : "is-wrong");

    setTimeout(() => {
        cardB.classList.remove("is-correct", "is-wrong");

        if (correct) {
            streak++;
            if (streak > bestStreak) {
                bestStreak = streak;
                saveBest();
            }
            runnerA = runnerB;
            runnerB = randomRunner(runnerA);
            renderRound();
        }

        else {
            game.hidden = true;
            gameOver.hidden = false;
            gameOverText.textContent = `Your streak was ${streak}. Best: ${bestStreak}.`;
        }
    }, 1200);
}

const modeButtons = document.querySelectorAll("[data-mode]");

function updateModeButtons() {
    modeButtons.forEach((button) => {
        button.classList.toggle("is-selected", button.dataset.mode === mode);
    });
}

modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
        if (button.dataset.mode === mode) return;
        mode = button.dataset.mode;
        loadBest();
        updateModeButtons();
        startGame();
    });
});

updateModeButtons();

higherBtn.addEventListener("click", () => guess("higher"));
lowerBtn.addEventListener("click", () => guess("lower"));
respawnBtn.addEventListener("click", startGame);

function startGameIfNeeded() {
    if (location.hash === "#play" && game.hidden && gameOver.hidden) {
        startGame();
    }
}

window.addEventListener("hashchange", startGameIfNeeded);
startGameIfNeeded();
