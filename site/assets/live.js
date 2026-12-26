// Page script; inline scripts are blocked by the Content-Security-Policy.
const fmt = new Intl.NumberFormat("en-US");
const $ = (id) => document.getElementById(id);
// The back/forward history lives only in memory, so closing or reloading the page clears it.
// Which sites have been seen at all is kept across visits (DL.visited).
let data, byId = {}, hist = { ids: [], pos: -1 };

// Sites Live can show in the chosen time range.
function inRangePool() { return DL.inRange(data).filter((s) => s.embeddable); }
function candidates(category = DL.category) { return inRangePool().filter((s) => DL.inCategory(s, category)); }

// Warming the next site must not change the category of the site still on screen.
function nextCategory() {
  const unseen = (s) => !DL.visited.includes(s.id);
  if (DL.category !== "all" && !candidates().some(unseen) && inRangePool().some(unseen)) return "all";
  return DL.category;
}

function show(site) {
  if (!site) return;
  const frame = $("frame");
  const url = DL.safeUrl(site.url);
  const postUrl = DL.safeUrl(site.post_url);

  if (!url.startsWith("https://")) {
    return empty("This site requires an insecure connection and cannot be framed.");
  }
  try {
    const parsed = new URL(url);
    if (parsed.origin === window.location.origin || parsed.hostname === "deploylist.com" || parsed.hostname === "pigeonflare.github.io") {
      return empty("This site cannot be framed.");
    }
  } catch {
    return empty("Invalid site URL.");
  }

  $("empty").hidden = true;
  frame.hidden = false;
  if (frame.src !== url) {
    $("now").classList.add("loading");
    frame.src = url;
  }

  const siteLink = $("site-link");
  siteLink.textContent = site.domain;
  siteLink.href = url;
  siteLink.title = site.title || site.domain;

  $("votes").textContent = `${fmt.format(site.votes)} ${site.votes === 1 ? "vote" : "votes"}`;

  const hasPost = postUrl !== "about:blank";
  const postLink = $("post-link");
  if (hasPost) postLink.href = postUrl; else postLink.removeAttribute("href");
  postLink.hidden = !hasPost;
  $("meta-sep").hidden = !hasPost;

  DL.markVisited(site.id);
  $("prev").disabled = hist.pos <= 0;
  document.title = `${site.domain} · deploylist live`;
  if (hist.pos === hist.ids.length - 1) prepareNext();
}

// Pick the next random site ahead of time and warm up a connection to it,
// so pressing › loads faster. A site seen before, on this visit or an earlier one, can't come
// up again; once every site has been seen, the one seen longest ago comes next, so the same
// order repeats.
// Sites in the top 50 of the current leaderboard are twice as likely to come up.
let upcoming = null;
function randomPick() {
  const category = nextCategory();
  const list = candidates(category);
  if (!list.length) return null;
  const current = hist.ids[hist.pos];
  const unvisited = list.filter((s) => !DL.visited.includes(s.id));
  // Right after the list starts over, every site is already in this visit's history.
  let fresh = unvisited.filter((s) => !hist.ids.includes(s.id));
  if (!fresh.length) fresh = unvisited.filter((s) => s.id !== current);
  if (!fresh.length) return DL.visited.map((id) => byId[id]).find((s) => s && s.id !== current && list.includes(s)) || list[0];
  const top = new Set(DL.inRange(data).filter((s) => DL.inCategory(s, category)).slice(0, 50));
  const weights = fresh.map((s) => (top.has(s) ? 2 : 1));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < fresh.length; i++) if ((r -= weights[i]) < 0) return fresh[i];
  return fresh[fresh.length - 1];
}

function prepareNext() {
  upcoming = randomPick();
  document.querySelectorAll("link[data-warm]").forEach((l) => l.remove());
  if (!upcoming || !upcoming.url) return;
  try {
    const origin = new URL(upcoming.url).origin;
    if (origin && origin !== "null" && origin !== window.location.origin) {
      const link = Object.assign(document.createElement("link"), { rel: "preconnect", href: origin });
      link.dataset.warm = "";
      document.head.appendChild(link);
      const dnsLink = Object.assign(document.createElement("link"), { rel: "dns-prefetch", href: origin });
      dnsLink.dataset.warm = "";
      document.head.appendChild(dnsLink);
    }
  } catch {}
}

function empty(msg, retry) {
  const frame = $("frame");
  frame.hidden = true;
  frame.removeAttribute("src");
  $("now").classList.remove("loading");
  const box = $("empty");
  box.hidden = false;
  box.textContent = "";
  const p = document.createElement("p");
  p.textContent = msg;
  box.appendChild(p);
  if (retry) {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "lg pill", textContent: "Try again" });
    b.addEventListener("click", retry);
    box.appendChild(b);
  }
  document.title = "deploylist live";
  const siteLink = $("site-link");
  siteLink.textContent = "deploylist live";
  siteLink.removeAttribute("href");
  siteLink.removeAttribute("title");
  $("votes").textContent = "";
  $("post-link").hidden = true;
  $("meta-sep").hidden = true;
  $("prev").disabled = hist.pos <= 0;
}

function next() {
  if (!data) return;
  // Walk forward through history first, then pick a random site, preferring unseen ones.
  if (hist.pos < hist.ids.length - 1) {
    hist.pos++;
    return show(byId[hist.ids[hist.pos]]);
  }
  const category = nextCategory();
  const pick = upcoming && candidates(category).includes(upcoming) && upcoming.id !== hist.ids[hist.pos] ? upcoming : randomPick();
  upcoming = null;
  if (!pick) return empty(DL.range === "week" ? "No live-viewable sites in this category from the last week." : "No live-viewable sites in this category yet.");
  if (category !== DL.category) DL.setCategory(category);
  hist.ids = hist.ids.filter((id) => id !== pick.id);
  hist.ids.push(pick.id);
  // Keep at most as many entries as sites this feed can show.
  const cap = candidates().length;
  if (hist.ids.length > cap) {
    const trim = hist.ids.length - cap;
    hist.ids = hist.ids.slice(trim);
    hist.pos = Math.max(0, hist.pos - trim);
  }
  hist.pos = hist.ids.length - 1;
  show(pick);
}

function prev() {
  if (hist.pos <= 0) return;
  hist.pos--;
  show(byId[hist.ids[hist.pos]]);
}

$("next").addEventListener("click", next);
// Controls fade out over the site and come back on hover (see style.css);
// show them for a moment when Live opens so people know where they are.
document.body.classList.add("peek");
setTimeout(() => document.body.classList.remove("peek"), 2500);
$("prev").addEventListener("click", prev);
// No keyboard shortcuts of Live's own. After a click on ‹ or ›, hand the keyboard to the
// site that loads, so Space, arrows and the rest go to it instead of pressing the button again.
$("frame").addEventListener("load", () => {
  $("now").classList.remove("loading");
  const f = document.activeElement;
  if (!f || f === document.body || f.id === "next" || f.id === "prev") $("frame").focus();
});

let pending = null;
function start() {
  if (data || pending) return;
  empty("Loading sites…");
  pending = DL.loadData().then((d) => {
    data = d;
    (d.sites || []).filter((s) => s.embeddable).forEach((s) => (byId[s.id] = s));
    DL.setCounts(inRangePool());
    // Keep opening All after Games is complete, even if new games arrive later.
    if (DL.category === DL.DEFAULT_CAT && DL.liveDefaultCategory === "all") DL.setCategory("all");
    next();
    // When the category or time range changes, keep the current site if it still fits.
    const refilter = () => {
      const active = byId[hist.ids[hist.pos]];
      if (active && candidates().includes(active)) return prepareNext();
      hist.ids = hist.ids.slice(0, Math.max(0, hist.pos + 1));
      next();
    };
    DL.onCategory(refilter);
    DL.onRange(() => {
      DL.setCounts(inRangePool());
      refilter();
    });
  }).catch(() => {
    pending = null;
    empty("Couldn't load the site list. Check your connection.", start);
  });
}
start();
addEventListener("online", start);
