/* script.js - corrected and compatible with your HTML/CSS structure
   Assumes:
   - albums listed in "songs/albums.json"
   - each album folder has info.json, cover.jpg and mp3 files
   - HTML contains elements:
     - .cardContainer (for album cards)
     - .songList ul (left playlist)
     - .songinfo and .songtime (playbar info)
     - #play (img), #previous (img), #next (img)
     - .seekbar and .circle inside it
     - .range input (volume slider)
*/

// --- globals ------------------------------------------------
const audio = new Audio();                       // single audio element
let currentSongs = [];                           // array of full paths for current album
let currentIndex = 0;                            // index of currently selected song
let currentAlbum = "";                           // folder path of current album

// --- DOM refs (match your HTML) ----------------------------
const cardContainer = document.querySelector(".cardContainer");
const songListUL   = document.querySelector(".songList ul");
const songInfoEl   = document.querySelector(".songinfo");
const songTimeEl   = document.querySelector(".songtime");
const playBtnImg   = document.getElementById("play");
const prevBtnImg   = document.getElementById("previous");
const nextBtnImg   = document.getElementById("next");
const seekbar      = document.querySelector(".seekbar");
const circle       = document.querySelector(".circle");
const volumeInput  = document.querySelector(".range input");

// Safe checks
if (!cardContainer || !songListUL || !playBtnImg || !seekbar || !circle) {
    console.error("Required DOM elements missing — check your HTML selectors.");
}

// --- helper: format seconds to MM:SS ------------------------
function formatTime(sec) {
    if (!sec || isNaN(sec)) return "00:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}

// --- load album list (albums.json) and render cards --------
async function loadAlbums() {
    try {
        const res = await fetch("songs/albums.json");
        const data = await res.json();                 // { "albums": ["songs/ncs", ...] }
        cardContainer.innerHTML = "";

        for (const folder of data.albums) {
            try {
                const infoRes = await fetch(`${folder}/info.json`);
                const info = await infoRes.json();

                // create card DOM (same structure you used previously)
                const card = document.createElement("div");
                card.className = "card";
                card.dataset.folder = folder; // store folder path

                card.innerHTML = `
                    <div class="play">▶</div>
                    <img src="${folder}/${info.cover}" alt="${info.title}">
                    <h2>${info.title}</h2>
                    <p>${info.description}</p>
                `;

                // clicking a card loads that album's songs
                card.addEventListener("click", () => {
                    loadSongs(folder, info);
                });

                cardContainer.appendChild(card);
            } catch (err) {
                console.warn("Album info.json missing or invalid for", folder, err);
            }
        }
    } catch (err) {
        console.error("Could not load songs/albums.json", err);
    }
}

// --- loadSongs: populate left playlist from folder/info.json ---
async function loadSongs(folder, info) {
    // folder is like "songs/angry_mood"; info is parsed info.json (optional)
    currentAlbum = folder;

    // If `info` not provided (we called directly), fetch it
    if (!info) {
        try {
            const r = await fetch(`${folder}/info.json`);
            info = await r.json();
        } catch (err) {
            console.error("Could not load info.json for", folder, err);
            return;
        }
    }

    // build full paths for songs (folder + filename)
    currentSongs = (info.songs || []).map(s => `${folder}/${s}`);
    currentIndex = 0;

    // render left playlist
    songListUL.innerHTML = "";
    currentSongs.forEach((fullPath, idx) => {
        const fileName = decodeURIComponent(fullPath.split("/").pop());
        const li = document.createElement("li");
        li.className = "playlist-item";
        li.innerHTML = `
            <img class="invert" width="24" src="img/music.svg" alt="">
            <div class="info"><div>${fileName}</div></div>
            <div class="playnow">
                <button class="playnow-btn" data-index="${idx}">Play</button>
            </div>
        `;
        // clicking the whole li plays; clicking Play button also plays
        li.addEventListener("click", (ev) => {
            // avoid double handling when clicking the button - use dataset index
            const btn = ev.target.closest(".playnow-btn");
            if (btn) {
                const i = Number(btn.dataset.index);
                playSong(i);
            } else {
                playSong(idx);
            }
        });
        songListUL.appendChild(li);
    });

    // preload first song (but don't autoplay)
    if (currentSongs.length) {
        setSongByIndex(0, /*autoplay*/ false);
    } else {
        // clear UI
        songInfoEl.textContent = "";
        songTimeEl.textContent = "00:00 / 00:00";
        audio.src = "";
    }
}

// --- setSongByIndex: set audio.src but optionally autoplay ----
function setSongByIndex(index, autoplay = true) {
    if (!currentSongs.length) return;
    currentIndex = Math.max(0, Math.min(index, currentSongs.length - 1));
    audio.src = currentSongs[currentIndex];
    audio.load(); // load metadata
    songInfoEl.textContent = decodeURIComponent(currentSongs[currentIndex].split("/").pop());
    // update UI immediately for duration (may be NaN until loadedmetadata)
    songTimeEl.textContent = `00:00 / ${formatTime(audio.duration)}`;
    if (autoplay) {
        // play() returns a promise — handle potential errors
        audio.play().catch(err => {
            console.warn("Play was prevented by browser autoplay policy:", err);
            updatePlayIcon();
        });
    } else {
        updatePlayIcon();
    }
}

// convenience wrapper
function playSong(index) { setSongByIndex(index, true); }

// --- previous / next handlers --------------------------------
prevBtnImg.addEventListener("click", () => {
    if (!currentSongs.length) return;
    currentIndex = (currentIndex - 1 + currentSongs.length) % currentSongs.length;
    setSongByIndex(currentIndex, true);
});
nextBtnImg.addEventListener("click", () => {
    if (!currentSongs.length) return;
    currentIndex = (currentIndex + 1) % currentSongs.length;
    setSongByIndex(currentIndex, true);
});

// --- play/pause button ---------------------------------------
playBtnImg.addEventListener("click", () => {
    // if no song loaded yet but album exists, load first
    if (!audio.src && currentSongs.length) {
        setSongByIndex(0, true);
        return;
    }
    if (audio.paused) {
        audio.play().catch(err => console.warn("play prevented:", err));
    } else {
        audio.pause();
    }
});

// update play button icon according to state
function updatePlayIcon() {
    if (!playBtnImg) return;
    playBtnImg.src = audio.paused ? "img/play.svg" : "img/pause.svg";
}

// ensure icon updates on play/pause events
audio.addEventListener("play", updatePlayIcon);
audio.addEventListener("pause", updatePlayIcon);
audio.addEventListener("ended", () => {
    // auto advance when a track ends
    if (currentSongs.length) {
        currentIndex = (currentIndex + 1) % currentSongs.length;
        setSongByIndex(currentIndex, true);
    }
});

// --- metadata/time updates & seekbar movement ----------------
audio.addEventListener("loadedmetadata", () => {
    // set total duration once metadata available
    songTimeEl.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
});

audio.addEventListener("timeupdate", () => {
    // protect against division by zero / NaN
    const dur = audio.duration || 0;
    const cur = audio.currentTime || 0;
    // update time text
    songTimeEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
    // move circle; ensure percentage is 0..100
    const pct = dur ? (cur / dur) * 100 : 0;
    // clamp and set left
    const leftPct = Math.max(0, Math.min(100, pct));
    circle.style.left = leftPct + "%";
});

// --- seek by clicking the bar --------------------------------
seekbar.addEventListener("click", (e) => {
    // use bounding rect & clientX for robust offset even when bar has padding/margin
    const rect = seekbar.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = clickX / rect.width;
    const dur = audio.duration || 0;
    if (dur) {
        audio.currentTime = Math.max(0, Math.min(dur, pct * dur));
    }
});

// --- volume control ------------------------------------------
if (volumeInput) {
    // ensure default values exist
    if (!volumeInput.hasAttribute("min")) volumeInput.min = 0;
    if (!volumeInput.hasAttribute("max")) volumeInput.max = 100;
    if (!volumeInput.value) volumeInput.value = 50;
    audio.volume = volumeInput.value / 100;

    // update on input
    volumeInput.addEventListener("input", (e) => {
        audio.volume = Number(e.target.value) / 100;
    });
}

// --- initialize: load albums and auto-load first album (if any) -
(async function init() {
    await loadAlbums();
    // try to auto-load first album listed in albums.json (if not already)
    try {
        const res = await fetch("songs/albums.json");
        const data = await res.json();
        if (data.albums && data.albums.length) {
            // load the first album (this will populate left side list)
            // only auto-load audio if it has songs
            await loadSongs(data.albums[0]);
        }
    } catch (err) {
        console.warn("Could not auto-load first album:", err);
    }
})();

// --- mute/unmute toggle --------------------------------------
const muteBtn = document.getElementById("mute");
let lastVolume = currentSong.volume; // store last volume before mute

if (muteBtn) {
    muteBtn.addEventListener("click", () => {
        if (currentSong.muted || currentSong.volume === 0) {
            // unmute
            currentSong.muted = false;
            currentSong.volume = lastVolume || 0.5;
            if (volumeInput) volumeInput.value = currentSong.volume * 100;
            muteBtn.src = "img/volume.svg"; // icon for unmuted
        } else {
            // mute
            lastVolume = currentSong.volume;
            currentSong.muted = true;
            currentSong.volume = 0;
            if (volumeInput) volumeInput.value = 0;
            muteBtn.src = "img/mute.svg"; // icon for muted
        }
    });
}
