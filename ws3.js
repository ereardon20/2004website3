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
