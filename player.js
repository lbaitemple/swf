// SWF Player. Plays files from the swf/ folder, or files opened from the visitor's computer.
// Flash emulation is done by Ruffle (ruffle/ folder, https://ruffle.rs).

window.RufflePlayer = window.RufflePlayer || {};
window.RufflePlayer.config = {
  autoplay: "on",
  letterbox: "on",            // keep the movie's proportions
  openUrlMode: "confirm",     // ask before a movie opens another website
  allowScriptAccess: false,   // movies can't run JavaScript on this page
  polyfills: false,
};

const SWF_DIR = new URL("swf/", document.baseURI);
const PAGE_TITLE = document.title;
const $ = (id) => document.getElementById(id);

let library = [];       // [{ file, title }]
let current = null;     // { file?, title, options }
let player = null;      // Ruffle's API for the movie on stage
let loadId = 0;         // ignores results from a movie the visitor has already left

/* ---------- Library ---------- */

function titleFrom(file) {
  return file.split("/").pop().replace(/\.swf$/i, "").replace(/[-_]+/g, " ").trim() || file;
}

// Accepts only .swf paths that stay inside the swf/ folder, so a shared link
// can't make this page play a file from somewhere else.
function swfUrl(file) {
  if (typeof file !== "string" || !/\.swf$/i.test(file)) return null;
  const url = new URL(file.split("/").map(encodeURIComponent).join("/"), SWF_DIR);
  return url.href.startsWith(SWF_DIR.href) ? url.href : null;
}

async function readLibraryJson() {
  try {
    const res = await fetch("swf/library.json", { cache: "no-cache" });
    return res.ok ? await res.json() : {};
  } catch (err) {
    console.warn("swf/library.json could not be read. Check that it is valid JSON.", err);
    return {};
  }
}

// On username.github.io the repository name is in the address, so the swf/
// folder can be listed through GitHub's public API. With a custom domain,
// set "repo": "owner/name" in swf/library.json.
function repoFromAddress() {
  const host = location.hostname.toLowerCase();
  if (!host.endsWith(".github.io")) return null;
  const owner = host.slice(0, -".github.io".length);
  const first = new URL(".", document.baseURI).pathname.split("/")[1];
  return `${owner}/${first || host}`;
}

async function listFromGitHub(repo) {
  if (!repo) return [];
  const key = "swf-list:" + repo;
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved && Date.now() - saved.at < 5 * 60 * 1000) return saved.files;
  } catch { /* storage unavailable */ }
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/contents/swf`);
    if (!res.ok) return [];
    const files = (await res.json())
      .filter((f) => f.type === "file" && /\.swf$/i.test(f.name))
      .map((f) => f.name);
    try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), files })); } catch { /* same */ }
    return files;
  } catch {
    return [];
  }
}

async function loadLibrary() {
  const json = await readLibraryJson();
  const seen = new Set();
  const add = (file, title) => {
    if (!swfUrl(file) || seen.has(file)) return;
    seen.add(file);
    library.push({ file, title: title || titleFrom(file) });
  };
  for (const item of Array.isArray(json.files) ? json.files : []) {
    if (typeof item === "string") add(item);
    else if (item) add(item.file, item.title);
  }
  drawLibrary();
  for (const file of await listFromGitHub(json.repo || repoFromAddress())) add(file);
  drawLibrary();
}

function drawLibrary() {
  const words = $("filter").value.trim().toLowerCase();
  const shown = library.filter((m) => (m.title + " " + m.file).toLowerCase().includes(words));
  $("list").replaceChildren(...shown.map((movie) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = movie.title;
    button.dataset.file = movie.file;
    button.addEventListener("click", () => playFromLibrary(movie.file, true));
    const li = document.createElement("li");
    li.append(button);
    return li;
  }));
  $("filter").hidden = library.length < 9;
  $("empty").hidden = shown.length > 0;
  $("empty").textContent = library.length
    ? "No titles match that filter."
    : "Nothing here yet. Add .swf files to the swf folder of the repository.";
  markCurrent();
}

function markCurrent() {
  for (const button of $("list").querySelectorAll("button")) {
    if (current && button.dataset.file === current.file) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
}

/* ---------- Playing ---------- */

async function playFromLibrary(file, addToHistory) {
  const url = swfUrl(file);
  if (!url) return showMessage("That link doesn't work", "It has to name a .swf file in this site's swf folder.");
  if (addToHistory) history.pushState(null, "", "?swf=" + encodeURIComponent(file).replaceAll("%2F", "/"));
  const known = library.find((m) => m.file === file);
  await play({
    file,
    title: known ? known.title : titleFrom(file),
    // "base" lets a movie find the files stored next to it.
    options: { url, base: new URL(".", url).href },
  });
}

async function playFromComputer(file) {
  const data = await file.arrayBuffer();
  const magic = String.fromCharCode(...new Uint8Array(data.slice(0, 3)));
  if (!["FWS", "CWS", "ZWS"].includes(magic)) {
    return showMessage("That isn't a SWF file", `${file.name} doesn't contain a Flash movie. Choose a file that ends in .swf.`);
  }
  if (location.search) history.pushState(null, "", location.pathname);
  await play({ title: titleFrom(file.name), options: { data, swfFileName: file.name } });
}

async function play(movie) {
  const id = ++loadId;
  clearStage();
  current = movie;
  markCurrent();

  if (location.protocol === "file:") {
    return showMessage("This page needs a web server",
      "Browsers block Flash emulation in pages opened straight from a folder. Publish it on GitHub Pages, or run “python -m http.server” in this folder and open localhost:8000.");
  }
  if (movie.options.url) {
    const res = await fetch(movie.options.url, { method: "HEAD" }).catch(() => null);
    if (id !== loadId) return;
    if (!res || !res.ok) {
      return showMessage(`${movie.title} couldn't be loaded`,
        `There is no swf/${movie.file} on this site. Check the spelling, including capital letters.`);
    }
  }
  if (!window.RufflePlayer.newest) {
    await new Promise((done) => window.addEventListener("load", done, { once: true }));
    if (id !== loadId) return;
  }
  const source = window.RufflePlayer.newest && window.RufflePlayer.newest();
  if (!source) return showMessage("The Flash emulator is missing", "Check that the ruffle folder was uploaded with the rest of the site.");

  $("idle").hidden = true;
  $("title").textContent = movie.title;
  $("facts").replaceChildren();
  $("link").hidden = !movie.file;
  $("properties").hidden = false;
  document.title = `${movie.title} | ${PAGE_TITLE}`;

  const element = source.createPlayer();
  element.addEventListener("loadedmetadata", () => {
    if (id !== loadId) return;
    player.volume = muted ? 0 : 1;   // Ruffle resets the volume for each movie
    showFacts(player.metadata);
    setTimeout(focusMovie);
  });
  $("stage").append(element);
  player = element.ruffle();
  try {
    await player.load(movie.options);
  } catch (err) {
    console.error(err);
    if (id === loadId) showMessage(`${movie.title} couldn't be played`, "The Flash emulator stopped with an error. Details are in the browser console.");
    return;
  }
  if (id === loadId) $("status").textContent = `Playing ${movie.title}`;
}

// Keyboard games only hear the keys while the movie has focus.
function focusMovie() {
  const element = $("stage").querySelector("ruffle-player");
  if (element) element.focus({ preventScroll: true });
}

function clearStage() {
  for (const old of $("stage").querySelectorAll("ruffle-player")) old.remove();
  player = null;
  $("properties").hidden = true;
  $("stage").style.removeProperty("--w");
  $("stage").style.removeProperty("--h");
  document.title = PAGE_TITLE;
}

function showMessage(title, text) {
  loadId++;
  clearStage();
  current = null;
  markCurrent();
  $("idle").hidden = false;
  $("idle-title").textContent = title;
  $("idle-text").textContent = text;
  $("status").textContent = `${title}. ${text}`;
}

function showIdle() {
  showMessage("Drop a SWF file here", "Or pick one from the library. Files you open from your computer stay on your computer.");
}

function showFacts(meta) {
  if (!meta) return;
  if (meta.width > 0 && meta.height > 0) {
    $("stage").style.setProperty("--w", meta.width);
    $("stage").style.setProperty("--h", meta.height);
  }
  const facts = {
    Size: `${Math.round(meta.width)} × ${Math.round(meta.height)}`,
    "Frame rate": `${Math.round(meta.frameRate * 100) / 100} fps`,
    "Flash version": meta.swfVersion,
    ActionScript: meta.isActionScript3 ? "3" : "1 or 2",
  };
  $("facts").replaceChildren(...Object.entries(facts).map(([name, value]) => {
    const row = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = name;
    dd.textContent = value;
    row.append(dt, dd);
    return row;
  }));
}

/* ---------- Controls ---------- */

let muted = false;

$("open").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", () => {
  const [file] = $("file").files;
  if (file) playFromComputer(file);
  $("file").value = "";
});

$("pause").addEventListener("click", () => {
  if (!player) return;
  if (player.isPlaying) player.suspend();
  else player.resume();
});
$("restart").addEventListener("click", () => { if (current) play(current); });
$("mute").addEventListener("click", () => {
  muted = !muted;
  if (player) player.volume = muted ? 0 : 1;
  $("mute").textContent = muted ? "Unmute" : "Mute";
});
$("full").addEventListener("click", () => { if (player) player.requestFullscreen(); });
$("link").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("link").textContent = "Link copied";
  } catch {
    $("link").textContent = "Copy it from the address bar";
  }
  setTimeout(() => { $("link").textContent = "Copy link"; }, 2000);
});

// After a mouse click on a control, give the keyboard back to the movie.
// Keyboard users (detail is 0) keep their place in the controls.
document.querySelector(".controls").addEventListener("click", (e) => { if (e.detail > 0) focusMovie(); });

// The movie can also be paused from Ruffle's own right-click menu, so read the real state.
setInterval(() => {
  if (player) $("pause").textContent = player.isPlaying ? "Pause" : "Play";
}, 250);

$("filter").addEventListener("input", drawLibrary);

let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
addEventListener("dragenter", (e) => {
  if (hasFiles(e)) { dragDepth++; document.body.classList.add("dropping"); }
});
addEventListener("dragleave", (e) => {
  if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("dropping"); }
});
addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("dropping");
  if (e.dataTransfer.files[0]) playFromComputer(e.dataTransfer.files[0]);
});

/* ---------- Start ---------- */

function followAddress() {
  const file = new URLSearchParams(location.search).get("swf");
  if (file) playFromLibrary(file, false);
  else showIdle();
}
addEventListener("popstate", followAddress);

loadLibrary().then(() => {
  // A shared link may have started before its title was known.
  const known = current && library.find((m) => m.file === current.file);
  if (known && known.title !== current.title) {
    current.title = known.title;
    $("title").textContent = known.title;
    document.title = `${known.title} | ${PAGE_TITLE}`;
  }
  markCurrent();
});
followAddress();
